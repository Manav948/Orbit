import { openUrl } from "@tauri-apps/plugin-opener";
import { isTauriEnvironment } from "@/services/tauriBridge";

export async function openSafeUrl(url: string): Promise<void> {
  try {
    const trimmed = url.trim();
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
      console.warn("Blocked non-HTTP link navigation for security:", url);
      return;
    }
    if (isTauriEnvironment()) {
      await openUrl(trimmed);
    } else {
      window.open(trimmed, "_blank", "noopener,noreferrer");
    }
  } catch {
    // ignore
  }
}

export function formatRelativeTime(dateStr: string | null): string {
  if (!dateStr) return "Recent";
  try {
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${Math.floor(diffHours / 24)}d ago`;
  } catch {
    return "Recent";
  }
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function getTodayLabel(): string {
  return new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

