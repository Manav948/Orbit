import { openUrl } from "@tauri-apps/plugin-opener";
import { isTauriEnvironment, tauriBridge } from "./tauriBridge";

const APPROVED_SITES: Record<string, { name: string; url: string }> = {
  amazon: { name: "Amazon India", url: "https://www.amazon.in/" },
  canva: { name: "Canva", url: "https://www.canva.com/" },
  "chat gpt": { name: "ChatGPT", url: "https://chatgpt.com/" },
  chatgpt: { name: "ChatGPT", url: "https://chatgpt.com/" },
  docs: { name: "Google Docs", url: "https://docs.google.com/" },
  facebook: { name: "Facebook", url: "https://www.facebook.com/" },
  flipkart: { name: "Flipkart", url: "https://www.flipkart.com/" },
  "google calendar": { name: "Google Calendar", url: "https://calendar.google.com/" },
  "google docs": { name: "Google Docs", url: "https://docs.google.com/" },
  "google drive": { name: "Google Drive", url: "https://drive.google.com/" },
  google: { name: "Google", url: "https://www.google.com/" },
  "google gemini": { name: "Gemini", url: "https://gemini.google.com/app" },
  "google maps": { name: "Google Maps", url: "https://maps.google.com/" },
  "google meet": { name: "Google Meet", url: "https://meet.google.com/" },
  "google search": { name: "Google", url: "https://www.google.com/" },
  "google sheets": { name: "Google Sheets", url: "https://sheets.google.com/" },
  "google slides": { name: "Google Slides", url: "https://slides.google.com/" },
  "google photos": { name: "Google Photos", url: "https://photos.google.com/" },
  "google translate": { name: "Google Translate", url: "https://translate.google.com/" },
  drive: { name: "Google Drive", url: "https://drive.google.com/" },
  gemini: { name: "Gemini", url: "https://gemini.google.com/app" },
  "gemini ai": { name: "Gemini", url: "https://gemini.google.com/app" },
  github: { name: "GitHub", url: "https://github.com/" },
  "git hub": { name: "GitHub", url: "https://github.com/" },
  gmail: { name: "Gmail", url: "https://mail.google.com/" },
  "google mail": { name: "Gmail", url: "https://mail.google.com/" },
  instagram: { name: "Instagram", url: "https://www.instagram.com/" },
  linkedin: { name: "LinkedIn", url: "https://www.linkedin.com/feed/" },
  "linked in": { name: "LinkedIn", url: "https://www.linkedin.com/feed/" },
  maps: { name: "Google Maps", url: "https://maps.google.com/" },
  meet: { name: "Google Meet", url: "https://meet.google.com/" },
  netflix: { name: "Netflix", url: "https://www.netflix.com/" },
  notion: { name: "Notion", url: "https://www.notion.so/" },
  outlook: { name: "Outlook", url: "https://outlook.office.com/mail/" },
  reddit: { name: "Reddit", url: "https://www.reddit.com/" },
  slack: { name: "Slack", url: "https://slack.com/signin" },
  spotify: { name: "Spotify", url: "https://open.spotify.com/" },
  teams: { name: "Microsoft Teams", url: "https://teams.microsoft.com/" },
  trello: { name: "Trello", url: "https://trello.com/" },
  twitter: { name: "X", url: "https://x.com/" },
  whatsapp: { name: "WhatsApp Web", url: "https://web.whatsapp.com/" },
  "whatsapp web": { name: "WhatsApp Web", url: "https://web.whatsapp.com/" },
  x: { name: "X", url: "https://x.com/" },
  youtube: { name: "YouTube", url: "https://www.youtube.com/" },
  "you tube": { name: "YouTube", url: "https://www.youtube.com/" },
  yt: { name: "YouTube", url: "https://www.youtube.com/" },
};

async function openApprovedExternalUrl(url: string): Promise<void> {
  if (isTauriEnvironment()) {
    await openUrl(url);
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

function normalizeVoiceCommand(message: string): string {
  return message
    .trim()
    .replace(/^(?:(?:hey|hi)\s+)?(?:orbit|oribit|orbi)[\s,.:;!?-]+/i, "")
    .replace(/^(?:can|could)\s+you\s+/i, "")
    .replace(/^please\s+/i, "")
    .replace(/[.!?]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function runApprovedDesktopCommand(message: string): Promise<string | null> {
  const command = normalizeVoiceCommand(message);

  if (/^(?:open|launch|start|run)\s+(?:google\s+)?chrome(?:\s+(?:browser|app))?$/i.test(command)) {
    if (await tauriBridge.launchChrome()) {
      return "Opened Google Chrome.";
    }

    await openApprovedExternalUrl("https://www.google.com/chrome/");
    return "Chrome was not found. I opened the official download page in your default browser.";
  }

  const playMatch = command.match(
    /^(?:open\s+(?:youtube|you tube|yt)\s+and\s+)?play\s+(.+?)(?:\s+(?:on|in)\s+(?:youtube|you tube|yt|youtube music))?$/i,
  );
  const youtubeSearchMatch = command.match(
    /^search(?:\s+youtube|\s+you tube|\s+yt)?\s+for\s+(.+?)(?:\s+on\s+(?:youtube|you tube|yt))?$/i,
  );
  const songOrQuery = (playMatch?.[1] ?? youtubeSearchMatch?.[1])?.trim();
  if (songOrQuery) {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(songOrQuery)}`;
    await openApprovedExternalUrl(url);
    return `Opened YouTube results for “${songOrQuery}”. Choose a result to start playback if it does not play automatically.`;
  }

  const webSearchMatch = command.match(
    /^(?:search (?:the )?web for|search google for|google search for)\s+(.+)$/i,
  );
  if (webSearchMatch?.[1]) {
    const url = `https://www.google.com/search?q=${encodeURIComponent(webSearchMatch[1].trim())}`;
    await openApprovedExternalUrl(url);
    return `Opened Google results for “${webSearchMatch[1].trim()}”.`;
  }

  if (/^(?:what(?:'s| is) the time|what time is it|current time|tell me the time)$/i.test(command)) {
    const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date());
    return `It is ${time}.`;
  }

  if (/^(?:what(?:'s| is) the date|what date is it|today's date|tell me (?:today's )?date)$/i.test(command)) {
    const date = new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(new Date());
    return `Today is ${date}.`;
  }

  const openSiteMatch = command.match(
    /^(?:open|go to|launch|visit)\s+(?:(?:the|my)\s+)?(.+)$/i,
  );
  const siteName = openSiteMatch?.[1]
    .replace(/\s+(?:page|website|site|profile)$/i, "")
    .trim()
    .toLowerCase();
  const site = siteName ? APPROVED_SITES[siteName] : undefined;
  if (site) {
    await openApprovedExternalUrl(site.url);
    return `Opened ${site.name} in your browser.`;
  }

  return null;
}
