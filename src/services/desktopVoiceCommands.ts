import { openUrl } from "@tauri-apps/plugin-opener";
import { isTauriEnvironment } from "./tauriBridge";

async function openApprovedExternalUrl(url: string): Promise<void> {
  if (isTauriEnvironment()) {
    await openUrl(url);
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export async function runApprovedDesktopCommand(message: string): Promise<string | null> {
  const command = message
    .trim()
    .replace(/^(?:(?:hey|hi)\s+)?(?:orbit|oribit|orbi)[\s,.:;!?-]+/i, "")
    .replace(/^can\s+you\s+/i, "")
    .replace(/^please\s+/i, "")
    .replace(/[.!?]+$/, "")
    .replace(/\s+/g, " ")
    .trim();

  if (/^(?:open|go to|launch)\s+(?:my\s+)?linked[\s-]?in(?:\s+page)?$/i.test(command)) {
    await openApprovedExternalUrl("https://www.linkedin.com/feed/");
    return "Opened LinkedIn in your browser.";
  }

  const playMatch = command.match(
    /^(?:open\s+(?:youtube|yt)\s+and\s+)?play\s+(.+?)(?:\s+(?:on|in)\s+(?:youtube|yt|youtube music))?$/i,
  );
  const searchMatch = command.match(
    /^search(?:\s+youtube)?\s+for\s+(.+?)(?:\s+on\s+(?:youtube|yt))?$/i,
  );
  const songOrQuery = (playMatch?.[1] ?? searchMatch?.[1])?.trim();
  if (songOrQuery) {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(songOrQuery)}`;
    await openApprovedExternalUrl(url);
    return `Opened YouTube results for “${songOrQuery}”. Choose a result to start playback if it does not play automatically.`;
  }

  if (/^(?:open|go to|launch)\s+(?:youtube|yt)(?:\s+page)?$/i.test(command)) {
    await openApprovedExternalUrl("https://www.youtube.com/");
    return "Opened YouTube in your browser.";
  }

  return null;
}
