import type { BriefingType, FilterTab } from "./types";

export const PAGE_SIZE = 20;
export const VIEW_CACHE_TTL_MS = 2 * 60 * 1000;
export const INDIAN_INDEX_REFRESH_INTERVAL_MS = 30_000;

export const FILTER_TABS: FilterTab[] = [
  { id: "all", label: "All Topics" },
  { id: "world", label: "World" },
  { id: "technology", label: "Technology" },
  { id: "ai", label: "AI" },
  { id: "finance", label: "Finance" },
  { id: "business", label: "Business" },
];

export const BRIEFING_TYPE_OPTIONS: Array<{ id: BriefingType; label: string }> = [
  { id: "morning", label: "Morning" },
  { id: "latest", label: "Latest" },
  { id: "overnight", label: "Overnight" },
  { id: "technology", label: "Tech & AI" },
  { id: "finance", label: "Finance" },
  { id: "world", label: "World" },
];

export const BRIEFING_TTS_MESSAGE_ID = 888888;
export const ASK_ORBIT_TTS_MESSAGE_ID = 999999;

