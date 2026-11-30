import { invoke } from "@tauri-apps/api/core";
import { isTauriEnvironment, normalizeError } from "./tauriBridge";

export interface DriveUsage {
  name: string;
  total_bytes: number;
  free_bytes: number;
}

export interface LargeFile {
  path: string;
  size_bytes: number;
  category: "browser_cache" | "browser_data" | "windows_managed" | "review";
}

export interface LargeFolder {
  path: string;
  size_bytes: number;
}

export interface StorageScanReport {
  drives: DriveUsage[];
  scanned_root: string;
  scanned_files: number;
  scanned_bytes: number;
  skipped_entries: number;
  browser_profile_bytes: number;
  browser_cache_bytes: number;
  large_files: LargeFile[];
  large_folders: LargeFolder[];
}

function requireTauri(): void {
  if (!isTauriEnvironment()) {
    throw normalizeError("Storage analysis is available only in the Windows desktop app.");
  }
}

export const storageService = {
  async getDriveUsage(): Promise<DriveUsage[]> {
    requireTauri();
    try {
      return await invoke<DriveUsage[]>("get_drive_usage");
    } catch (error) {
      throw normalizeError(error);
    }
  },

  async scanCDrive(): Promise<StorageScanReport> {
    requireTauri();
    try {
      return await invoke<StorageScanReport>("scan_c_drive");
    } catch (error) {
      throw normalizeError(error);
    }
  },
};
