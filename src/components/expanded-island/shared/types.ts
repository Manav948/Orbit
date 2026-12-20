import type { StorageScanReport } from "@/services/storageService";
import type { UserPreferences } from "@/types/desktop";
import type { AccentThemeConfig } from "@/utils/accentThemes";

export interface StorageScanNotice {
  kind: "success" | "error";
  message: string;
}

export interface ExpandedIslandProps {
  onCollapse: () => void;
  onOpenSettings: () => void;
  onCloseWindow: () => void;
  preferences: UserPreferences;
  accent: AccentThemeConfig;
  startOnStorage: boolean;
  storageScanReport: StorageScanReport | null;
  isStorageScanning: boolean;
  storageScanError: string | null;
  storageScanNotice: StorageScanNotice | null;
  onStorageScan: () => void;
  onDismissStorageNotice: () => void;
  newsRefreshVersion: number;
  automaticNewsSyncError: string | null;
}

export type IslandViewMode =
  | "home"
  | "intelligence"
  | "assistant"
  | "briefings"
  | "finance"
  | "news"
  | "storage";

export type NewsFilterCategory =
  | "all"
  | "world"
  | "business"
  | "finance"
  | "technology"
  | "ai"
  | "science"
  | "cybersecurity";

export type NewsRegion = "world" | "india";
export type ExplanationMode = "simple" | "detailed" | "decision";
export type BriefingType = "morning" | "latest" | "overnight" | "technology" | "finance" | "world";
export type BriefingDuration = "short" | "standard" | "detailed";
export type SortMode = "latest" | "importance";
export type HomeDetail = "briefing" | "system";
export type AnswerViewMode = "direct" | "simple" | "decision";

export interface FilterTab {
  id: NewsFilterCategory;
  label: string;
}

