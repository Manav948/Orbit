use serde::Serialize;
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize)]
pub struct ChromeProfile {
    pub directory: String,
    pub name: String,
}

#[tauri::command]
pub fn launch_chrome() -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        let mut candidates = Vec::new();
        for variable in ["PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"] {
            if let Some(root) = std::env::var_os(variable) {
                candidates.push(
                    PathBuf::from(root)
                        .join("Google")
                        .join("Chrome")
                        .join("Application")
                        .join("chrome.exe"),
                );
            }
        }

        for path in candidates {
            if path.is_file() {
                std::process::Command::new(&path)
                    .spawn()
                    .map_err(|e| format!("Failed to launch Chrome at {}: {e}", path.display()))?;
                return Ok(true);
            }
        }
    }

    Ok(false)
}

#[tauri::command]
pub fn launch_chrome_to_url(url: String) -> Result<bool, String> {
    if url.len() > 2048 {
        return Err("Only secure website addresses can be opened in Chrome.".to_string());
    }
    let parsed =
        url::Url::parse(&url).map_err(|error| format!("Invalid website address: {error}"))?;
    if parsed.scheme() != "https"
        || parsed.host_str().is_none()
        || !parsed.username().is_empty()
        || parsed.password().is_some()
    {
        return Err("Only secure website addresses can be opened in Chrome.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        for variable in ["PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"] {
            let Some(root) = std::env::var_os(variable) else {
                continue;
            };
            let path = PathBuf::from(root)
                .join("Google")
                .join("Chrome")
                .join("Application")
                .join("chrome.exe");
            if path.is_file() {
                std::process::Command::new(&path)
                    .arg(&url)
                    .spawn()
                    .map_err(|error| format!("Failed to open the website in Chrome: {error}"))?;
                return Ok(true);
            }
        }
    }

    Ok(false)
}

#[tauri::command]
pub fn list_chrome_profiles() -> Result<Vec<ChromeProfile>, String> {
    #[cfg(target_os = "windows")]
    {
        let Some(local_app_data) = std::env::var_os("LOCALAPPDATA") else {
            return Ok(Vec::new());
        };
        let local_state_path = PathBuf::from(local_app_data)
            .join("Google")
            .join("Chrome")
            .join("User Data")
            .join("Local State");
        if !local_state_path.is_file() {
            return Ok(Vec::new());
        }

        let contents = fs::read_to_string(&local_state_path)
            .map_err(|error| format!("Could not read Chrome profiles: {error}"))?;
        let state: serde_json::Value = serde_json::from_str(&contents)
            .map_err(|error| format!("Chrome profile data is invalid: {error}"))?;
        let mut profiles = state
            .pointer("/profile/info_cache")
            .and_then(serde_json::Value::as_object)
            .map(|cache| {
                cache
                    .iter()
                    .map(|(directory, details)| ChromeProfile {
                        directory: directory.clone(),
                        name: details
                            .get("name")
                            .and_then(serde_json::Value::as_str)
                            .filter(|name| !name.trim().is_empty())
                            .unwrap_or(directory)
                            .to_string(),
                    })
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();
        profiles.sort_by(|left, right| left.directory.cmp(&right.directory));
        return Ok(profiles);
    }

    #[cfg(not(target_os = "windows"))]
    Ok(Vec::new())
}

#[tauri::command]
pub fn launch_chrome_profile(profile_directory: String) -> Result<bool, String> {
    let profiles = list_chrome_profiles()?;
    if !profiles
        .iter()
        .any(|profile| profile.directory == profile_directory)
    {
        return Err("That Chrome profile is no longer available.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        let mut candidates = Vec::new();
        for variable in ["PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"] {
            if let Some(root) = std::env::var_os(variable) {
                candidates.push(
                    PathBuf::from(root)
                        .join("Google")
                        .join("Chrome")
                        .join("Application")
                        .join("chrome.exe"),
                );
            }
        }

        for path in candidates {
            if path.is_file() {
                std::process::Command::new(&path)
                    .arg(format!("--profile-directory={profile_directory}"))
                    .spawn()
                    .map_err(|error| {
                        format!(
                            "Failed to launch Chrome profile at {}: {error}",
                            path.display()
                        )
                    })?;
                return Ok(true);
            }
        }
    }

    Ok(false)
}

