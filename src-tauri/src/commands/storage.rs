use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

const MAX_LARGE_FILES: usize = 25;
const MAX_LARGE_FOLDERS: usize = 20;
const MAX_FOLDER_DEPTH: usize = 4;

#[derive(Debug, Clone, Serialize)]
pub struct DriveUsage {
    pub name: String,
    pub total_bytes: u64,
    pub free_bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct LargeFile {
    pub path: String,
    pub size_bytes: u64,
    pub category: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct LargeFolder {
    pub path: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct StorageScanReport {
    pub drives: Vec<DriveUsage>,
    pub scanned_root: String,
    pub scanned_files: u64,
    pub scanned_bytes: u64,
    pub skipped_entries: u64,
    pub browser_profile_bytes: u64,
    pub browser_cache_bytes: u64,
    pub large_files: Vec<LargeFile>,
    pub large_folders: Vec<LargeFolder>,
}

#[tauri::command]
pub fn get_drive_usage() -> Result<Vec<DriveUsage>, String> {
    list_fixed_drive_usage()
}

#[tauri::command]
pub async fn scan_c_drive() -> Result<StorageScanReport, String> {
    tauri::async_runtime::spawn_blocking(scan_c_drive_sync)
        .await
        .map_err(|error| format!("The storage scan task failed: {error}"))?
}

fn scan_c_drive_sync() -> Result<StorageScanReport, String> {
    let root = PathBuf::from(r"C:\");
    let root_entries = fs::read_dir(&root)
        .map_err(|error| format!("Could not start scanning C:\\: {error}"))?;
    let browser_roots = browser_profile_roots();
    let mut skipped_entries = 0;
    let mut scanned_files = 0;
    let mut scanned_bytes = 0;
    let mut browser_profile_bytes = 0;
    let mut browser_cache_bytes = 0;
    let mut largest_files = Vec::new();
    let mut folder_sizes: HashMap<String, u64> = HashMap::new();
    let mut pending = Vec::new();

    for entry in root_entries {
        let entry = match entry {
            Ok(entry) => entry,
            Err(_) => {
                skipped_entries += 1;
                continue;
            }
        };
        let path = entry.path();
        let metadata = match fs::symlink_metadata(&path) {
            Ok(metadata) => metadata,
            Err(_) => {
                skipped_entries += 1;
                continue;
            }
        };
        if is_reparse_point(&metadata) {
            skipped_entries += 1;
            continue;
        }

        if metadata.is_dir() {
            pending.push(path);
        } else if metadata.is_file() {
            record_file(
                &path,
                metadata.len(),
                &browser_roots,
                &mut scanned_files,
                &mut scanned_bytes,
                &mut browser_profile_bytes,
                &mut browser_cache_bytes,
                &mut largest_files,
                &mut folder_sizes,
            );
        }
    }

    while let Some(directory) = pending.pop() {
        let entries = match fs::read_dir(&directory) {
            Ok(entries) => entries,
            Err(_) => {
                skipped_entries += 1;
                continue;
            }
        };

        for entry in entries {
            let entry = match entry {
                Ok(entry) => entry,
                Err(_) => {
                    skipped_entries += 1;
                    continue;
                }
            };
            let path = entry.path();
            let metadata = match fs::symlink_metadata(&path) {
                Ok(metadata) => metadata,
                Err(_) => {
                    skipped_entries += 1;
                    continue;
                }
            };
            if is_reparse_point(&metadata) {
                skipped_entries += 1;
                continue;
            }

            if metadata.is_dir() {
                pending.push(path);
            } else if metadata.is_file() {
                record_file(
                    &path,
                    metadata.len(),
                    &browser_roots,
                    &mut scanned_files,
                    &mut scanned_bytes,
                    &mut browser_profile_bytes,
                    &mut browser_cache_bytes,
                    &mut largest_files,
                    &mut folder_sizes,
                );
            }
        }
    }

    largest_files.sort_by(|left, right| right.size_bytes.cmp(&left.size_bytes));
    let mut large_folders: Vec<LargeFolder> = folder_sizes
        .into_iter()
        .map(|(path, size_bytes)| LargeFolder {
            path,
            size_bytes,
        })
        .collect();
    large_folders.sort_by(|left, right| right.size_bytes.cmp(&left.size_bytes));

    Ok(StorageScanReport {
        drives: list_fixed_drive_usage()?,
        scanned_root: root.display().to_string(),
        scanned_files,
        scanned_bytes,
        skipped_entries,
        browser_profile_bytes,
        browser_cache_bytes,
        large_files: largest_files,
        large_folders: large_folders
            .into_iter()
            .take(MAX_LARGE_FOLDERS)
            .collect(),
    })
}

#[allow(clippy::too_many_arguments)]
fn record_file(
    path: &Path,
    size_bytes: u64,
    browser_roots: &[String],
    scanned_files: &mut u64,
    scanned_bytes: &mut u64,
    browser_profile_bytes: &mut u64,
    browser_cache_bytes: &mut u64,
    largest_files: &mut Vec<LargeFile>,
    folder_sizes: &mut HashMap<String, u64>,
) {
    *scanned_files += 1;
    *scanned_bytes = scanned_bytes.saturating_add(size_bytes);
    let drive_root = Path::new(r"C:\");
    let mut parent = path.parent();
    let mut distance_from_file = 0;
    while let Some(directory) = parent {
        if directory == drive_root {
            break;
        }

        let depth_from_drive = directory
            .strip_prefix(drive_root)
            .map(|relative| relative.components().count())
            .unwrap_or(usize::MAX);
        if distance_from_file < MAX_FOLDER_DEPTH || depth_from_drive <= MAX_FOLDER_DEPTH {
            let folder_size = folder_sizes
                .entry(directory.to_string_lossy().into_owned())
                .or_default();
            *folder_size = folder_size.saturating_add(size_bytes);
        }

        distance_from_file += 1;
        parent = directory.parent();
    }

    let path_text = path.to_string_lossy().into_owned();
    let category = file_category(&path_text, browser_roots);
    match category {
        "browser_cache" => {
            *browser_cache_bytes = browser_cache_bytes.saturating_add(size_bytes);
            *browser_profile_bytes = browser_profile_bytes.saturating_add(size_bytes);
        }
        "browser_data" => {
            *browser_profile_bytes = browser_profile_bytes.saturating_add(size_bytes);
        }
        _ => {}
    }

    let file = LargeFile {
        path: path_text,
        size_bytes,
        category: category.to_string(),
    };
    if largest_files.len() < MAX_LARGE_FILES {
        largest_files.push(file);
    } else if let Some((smallest_index, smallest)) = largest_files
        .iter()
        .enumerate()
        .min_by_key(|(_, current)| current.size_bytes)
    {
        if size_bytes > smallest.size_bytes {
            largest_files[smallest_index] = file;
        }
    }
}

fn file_category(path: &str, browser_roots: &[String]) -> &'static str {
    let normalized = path.to_lowercase().replace('/', "\\");
    if let Some(relative) = browser_roots.iter().find_map(|root| {
        let root = root.to_lowercase().replace('/', "\\");
        let Some(relative) = normalized.strip_prefix(&root) else {
            return None;
        };
        if !relative.starts_with('\\') {
            return None;
        }
        Some(relative)
    }) {
        if relative.split('\\').any(is_browser_cache_directory) {
            return "browser_cache";
        }
        return "browser_data";
    }

    if normalized.starts_with(r"c:\windows\")
        || matches!(
            normalized.as_str(),
            r"c:\pagefile.sys" | r"c:\hiberfil.sys" | r"c:\swapfile.sys"
        )
    {
        return "windows_managed";
    }

    "review"
}

fn is_browser_cache_directory(name: &str) -> bool {
    matches!(
        name,
        "cache"
            | "cache2"
            | "cachestorage"
            | "code cache"
            | "gpucache"
            | "shadercache"
            | "grshadercache"
            | "dawncache"
            | "startupcache"
    )
}

fn browser_profile_roots() -> Vec<String> {
    let mut roots = Vec::new();
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        let local = PathBuf::from(local);
        for relative in [
            r"Google\Chrome\User Data",
            r"Microsoft\Edge\User Data",
            r"BraveSoftware\Brave-Browser\User Data",
        ] {
            roots.push(local.join(relative).to_string_lossy().into_owned());
        }
    }
    if let Some(roaming) = std::env::var_os("APPDATA") {
        roots.push(
            PathBuf::from(roaming)
                .join(r"Mozilla\Firefox\Profiles")
                .to_string_lossy()
                .into_owned(),
        );
    }
    roots
}

fn is_reparse_point(metadata: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        return metadata.file_attributes() & 0x400 != 0;
    }
    #[cfg(not(windows))]
    {
        metadata.file_type().is_symlink()
    }
}

#[cfg(windows)]
fn list_fixed_drive_usage() -> Result<Vec<DriveUsage>, String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;

    #[link(name = "kernel32")]
    extern "system" {
        fn GetLogicalDrives() -> u32;
        fn GetDriveTypeW(root_path: *const u16) -> u32;
        fn GetDiskFreeSpaceExW(
            directory_name: *const u16,
            free_bytes_available: *mut u64,
            total_bytes: *mut u64,
            total_free_bytes: *mut u64,
        ) -> i32;
    }

    let mask = unsafe { GetLogicalDrives() };
    if mask == 0 {
        return Err(format!(
            "Could not enumerate Windows drives: {}",
            std::io::Error::last_os_error()
        ));
    }

    let mut drives = Vec::new();
    for index in 0..26 {
        if mask & (1 << index) == 0 {
            continue;
        }
        let letter = char::from(b'A' + index as u8);
        let name = format!("{letter}:\\");
        let wide: Vec<u16> = OsStr::new(&name).encode_wide().chain(Some(0)).collect();
        if unsafe { GetDriveTypeW(wide.as_ptr()) } != 3 {
            continue;
        }

        let mut total_bytes = 0;
        let mut total_free_bytes = 0;
        let mut _free_bytes_available = 0;
        let success = unsafe {
            GetDiskFreeSpaceExW(
                wide.as_ptr(),
                &mut _free_bytes_available,
                &mut total_bytes,
                &mut total_free_bytes,
            )
        };
        if success == 0 {
            return Err(format!(
                "Could not read space usage for {name}: {}",
                std::io::Error::last_os_error()
            ));
        }
        drives.push(DriveUsage {
            name,
            total_bytes,
            free_bytes: total_free_bytes,
        });
    }

    Ok(drives)
}

#[cfg(not(windows))]
fn list_fixed_drive_usage() -> Result<Vec<DriveUsage>, String> {
    Err("Drive storage analysis is available only in the Windows desktop app.".to_string())
}

#[cfg(test)]
mod tests {
    use super::file_category;

    #[test]
    fn identifies_browser_cache_without_classifying_the_whole_profile() {
        let roots = vec![r"c:\users\test\appdata\local\google\chrome\user data".to_string()];

        assert_eq!(
            file_category(
                r"C:\Users\test\AppData\Local\Google\Chrome\User Data\Default\Cache\data_0",
                &roots
            ),
            "browser_cache"
        );
        assert_eq!(
            file_category(
                r"C:\Users\test\AppData\Local\Google\Chrome\User Data\Default\Cookies",
                &roots
            ),
            "browser_data"
        );
    }

    #[test]
    fn flags_windows_managed_files_for_caution() {
        assert_eq!(
            file_category(r"C:\Windows\WinSxS\component.dll", &[]),
            "windows_managed"
        );
        assert_eq!(
            file_category(r"C:\pagefile.sys", &[]),
            "windows_managed"
        );
    }
}
