import { openUrl } from "@tauri-apps/plugin-opener";
import { isTauriEnvironment, tauriBridge, type ChromeProfile } from "./tauriBridge";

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
  "youtube music": { name: "YouTube Music", url: "https://music.youtube.com/" },
  "you tube music": { name: "YouTube Music", url: "https://music.youtube.com/" },
  yt: { name: "YouTube", url: "https://www.youtube.com/" },
};

let pendingChromeProfileChoice: { profiles: ChromeProfile[]; expiresAt: number } | null = null;
let pendingFileSearch: { matches: string[]; expiresAt: number } | null = null;
let lastDesktopCommand: string | null = null;
const CHROME_PROFILE_CHOICE_TIMEOUT_MS = 30_000;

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
    .replace(/^(?:(?:please|kindly)\s+)?(?:can|could|would|will)\s+you\s+/i, "")
    .replace(/^(?:please|kindly)\s+/i, "")
    .replace(/[.,!?;:]+$/, "")
    .replace(/\s+(?:please|kindly)$/i, "")
    .replace(/[.,!?;:]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function isAwaitingDesktopChoice(): boolean {
  if (pendingChromeProfileChoice && Date.now() >= pendingChromeProfileChoice.expiresAt) {
    pendingChromeProfileChoice = null;
  }
  if (pendingFileSearch && Date.now() >= pendingFileSearch.expiresAt) {
    pendingFileSearch = null;
  }
  return pendingChromeProfileChoice !== null || pendingFileSearch !== null;
}

function chromeProfileChoicePrompt(profiles: ChromeProfile[], lead = "I found these Chrome profiles.") {
  const choices = profiles
    .map((profile, index) => `${index + 1}, ${profile.name}`)
    .join("; ");
  return `${lead} ${choices}. Say a number or profile name within 30 seconds, or say cancel.`;
}

function selectedChromeProfile(command: string, profiles: ChromeProfile[]): ChromeProfile | null {
  const normalized = command.toLowerCase().replace(/^profile\s+/, "").trim();
  const numericChoice = normalized.match(/^(?:the\s+)?(?:number\s+)?(\d+)(?:st|nd|rd|th)?(?:\s+(?:one|profile))?$/);
  if (numericChoice) {
    return profiles[Number(numericChoice[1]) - 1] ?? null;
  }

  const ordinals = [
    /^(?:the\s+)?(?:first|1st|one)(?:\s+(?:one|profile))?$/,
    /^(?:the\s+)?(?:second|2nd|two)(?:\s+(?:one|profile))?$/,
    /^(?:the\s+)?(?:third|3rd|three)(?:\s+(?:one|profile))?$/,
    /^(?:the\s+)?(?:fourth|4th|four)(?:\s+(?:one|profile))?$/,
    /^(?:the\s+)?(?:fifth|5th|five)(?:\s+(?:one|profile))?$/,
  ];
  const ordinalIndex = ordinals.findIndex((pattern) => pattern.test(normalized));
  if (ordinalIndex >= 0) return profiles[ordinalIndex] ?? null;

  return profiles.find((profile) => profile.name.toLowerCase() === normalized) ?? null;
}

function selectedResultIndex(command: string, count: number): number | null {
  const normalized = command.toLowerCase().replace(/^open\s+/, "").trim();
  const numericChoice = normalized.match(/^(?:the\s+)?(?:number\s+)?(\d+)(?:st|nd|rd|th)?(?:\s+(?:one|file|folder|result|item))?$/);
  if (numericChoice) {
    const index = Number(numericChoice[1]) - 1;
    return index >= 0 && index < count ? index : null;
  }

  const ordinals = [
    /^(?:the\s+)?(?:first|1st|one)(?:\s+(?:one|file|folder|result|item))?$/,
    /^(?:the\s+)?(?:second|2nd|two)(?:\s+(?:one|file|folder|result|item))?$/,
    /^(?:the\s+)?(?:third|3rd|three)(?:\s+(?:one|file|folder|result|item))?$/,
    /^(?:the\s+)?(?:fourth|4th|four)(?:\s+(?:one|file|folder|result|item))?$/,
    /^(?:the\s+)?(?:fifth|5th|five)(?:\s+(?:one|file|folder|result|item))?$/,
  ];
  const index = ordinals.findIndex((pattern) => pattern.test(normalized));
  return index >= 0 && index < count ? index : null;
}

export async function runApprovedDesktopCommand(message: string): Promise<string | null> {
  const command = normalizeVoiceCommand(message);
  if (/^(?:retry|try again|repeat that)$/i.test(command)) {
    if (!lastDesktopCommand) return "There isn't a previous desktop command to retry.";
    return executeApprovedDesktopCommand(lastDesktopCommand);
  }

  try {
    const response = await executeApprovedDesktopCommand(message);
    if (response && !/^(?:cancel|never mind|nevermind|stop|no)$/i.test(command)) {
      lastDesktopCommand = message;
    }
    return response;
  } catch (error) {
    lastDesktopCommand = message;
    throw error;
  }
}

async function executeApprovedDesktopCommand(message: string): Promise<string | null> {
  const command = normalizeVoiceCommand(message);
  if (/^(?:cancel|never mind|nevermind|stop)$/i.test(command)
      && !isAwaitingDesktopChoice()) {
    return "There isn't a pending choice to cancel.";
  }

  if (/^(?:what can you do|what commands (?:can i use|do you support)|list (?:voice )?commands|help me with voice commands)$/i.test(command)) {
    return "Try open Notepad, Calculator, File Explorer, Task Manager, Settings, YouTube, or a supported website; lock my computer; show desktop; take a screenshot; switch to Chrome or VS Code; switch tabs; play or stop music; change volume; search for files; or ask me a question.";
  }

  if (isAwaitingDesktopChoice() && pendingChromeProfileChoice) {
    if (/^(?:cancel|never mind|nevermind|stop|no)$/i.test(command)) {
      pendingChromeProfileChoice = null;
      return "Okay, cancelled opening a Chrome profile.";
    }

    const profile = selectedChromeProfile(command, pendingChromeProfileChoice.profiles);
    if (profile) {
      pendingChromeProfileChoice = null;
      if (await tauriBridge.launchChromeProfile(profile.directory)) {
        return `Opened Chrome profile ${profile.name}.`;
      }
      return "I couldn't find the Chrome installation for that profile.";
    }

    pendingChromeProfileChoice.expiresAt = Date.now() + CHROME_PROFILE_CHOICE_TIMEOUT_MS;
    return chromeProfileChoicePrompt(
      pendingChromeProfileChoice.profiles,
      "I didn't catch that choice.",
    );
  }

  if (pendingFileSearch && Date.now() >= pendingFileSearch.expiresAt) {
    pendingFileSearch = null;
  }
  if (pendingFileSearch) {
    if (/^(?:cancel|never mind|nevermind|stop|no)$/i.test(command)) {
      pendingFileSearch = null;
      return "Okay, cancelled opening a search result.";
    }

    const index = selectedResultIndex(command, pendingFileSearch.matches.length);
    if (index !== null) {
      const selectedPath = pendingFileSearch.matches[index];
      pendingFileSearch = null;
      const result = await tauriBridge.runDesktopAction("open_search_result", selectedPath);
      return result.message;
    }

    return `Say a result number from 1 to ${pendingFileSearch.matches.length}, or say cancel.`;
  }

  const multiStepSiteMatch = command.match(
    /^(?:open|launch|start)\s+(?:google\s+)?chrome\s+and\s+(?:go to|open|visit)\s+(.+)$/i,
  );
  if (multiStepSiteMatch) {
    const siteName = multiStepSiteMatch[1].replace(/\s+(?:page|website|site)$/i, "").trim().toLowerCase();
    const site = APPROVED_SITES[siteName];
    if (!site) return "I don't recognize that site yet. Try open YouTube, open Calculator, or volume up.";

    const openedChrome = await tauriBridge.launchChromeToUrl(site.url);
    if (!openedChrome) await openApprovedExternalUrl(site.url);
    return openedChrome
      ? `Opened ${site.name} in Google Chrome.`
      : `Chrome was not found, so I opened ${site.name} in your default browser.`;
  }

  const fileSearchMatch = command.match(
    /^(?:search|find)\s+(?:(?:for|my)\s+)?(?:(?:a|the|some)\s+)?(?:files?|folders?|documents?)\s+(?:for|named|called)?\s*(.+)$/i,
  );
  if (fileSearchMatch?.[1]) {
    const result = await tauriBridge.runDesktopAction("search_files", fileSearchMatch[1].trim());
    if (result.matches.length === 0) return result.message;

    pendingFileSearch = {
      matches: result.matches,
      expiresAt: Date.now() + CHROME_PROFILE_CHOICE_TIMEOUT_MS,
    };
    const choices = result.matches
      .map((path, index) => `${index + 1}, ${path.split(/[\\/]/).pop() ?? path}`)
      .join("; ");
    return `${result.message} ${choices}. Say a number to open one, or say cancel.`;
  }

  if (/^(?:how many|count|number of)\s+(?:(?:chrome|google chrome|browser|vs\s*code|visual studio code)\s+)?(?:the\s+)?(?:open\s+)?tabs?(?:(?:\s+(?:are\s+)?open)|(?:\s+do i have open))?(?:\s+(?:in|on)\s+(?:google\s+)?(?:chrome|browser|vs\s*code|visual studio code))?$/i.test(command)) {
    return "I can switch tabs in Chrome or VS Code, but I can't reliably count open tabs yet. Say next tab or previous tab.";
  }

  const appSwitchTargets: Array<[RegExp, string]> = [
    [/^(?:switch|go|move|focus|bring|show|activate)\s+(?:(?:over\s+)?to\s+)?(?:the\s+)?(?:visual studio code|vs[\s-]*code|vscode|code editor|editor)(?:\s+(?:app|window|editor))?$/i, "vscode"],
    [/^(?:switch|go|move|focus|bring|show|activate)\s+(?:(?:over\s+)?to\s+)?(?:the\s+)?(?:(?:google|my)\s+)?chrome(?:\s+(?:browser|app|window))?$/i, "chrome"],
    [/^(?:switch|go|move|focus|bring|show|activate)\s+(?:(?:over\s+)?to\s+)?(?:the\s+)?(?:(?:microsoft|my)\s+)?edge(?:\s+(?:browser|app|window))?$/i, "edge"],
  ];
  for (const [pattern, target] of appSwitchTargets) {
    if (pattern.test(command)) {
      const result = await tauriBridge.runDesktopAction("focus_app", target);
      return result.message;
    }
  }

  const youtubeSwitchMatch = command.match(
    /^(?:switch|go|move|focus|bring|show|activate)(?:\s+(?:over\s+)?to)?\s+(?:the\s+)?(youtube(?:\s+music)?|you\s+tube(?:\s+music)?|yt(?:\s+music)?)(?:\s+(?:app|site|website|tab))?(?:\s+from\s+(?:vs\s*code|visual studio code|code editor))?$/i,
  );
  if (youtubeSwitchMatch) {
    const isYoutubeMusic = /\s+music$/i.test(youtubeSwitchMatch[1]);
    const destination = isYoutubeMusic
      ? { name: "YouTube Music", url: "https://music.youtube.com/" }
      : APPROVED_SITES.youtube;
    const openedChrome = await tauriBridge.launchChromeToUrl(destination.url);
    if (!openedChrome) await openApprovedExternalUrl(destination.url);
    return `Switched to ${destination.name}${openedChrome ? " in Chrome" : " in your browser"}.`;
  }

  if (/^(?:(?:no|not this one|not that one|that's not the one|wrong one)[,\s]*)?(?:(?:open|show|try|switch to|go to)\s+)?(?:the\s+)?(?:other|another|previous|last|one before)(?:\s+(?:tab|one))?(?:\s+(?:that i left|i left|i was using))?$/i.test(command)
      || /^(?:switch back|go back to the other one)$/i.test(command)) {
    const result = await tauriBridge.runDesktopAction("switch_tab", "previous");
    return result.message;
  }

  const numberedTabMatch = command.match(
    /^(?:(?:switch|go)\s+(?:to\s+)?|open\s+)?(?:the\s+)?(?:(\d+)(?:st|nd|rd|th)?|(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth))\s+(?:browser\s+)?tabs?$|^(?:switch|go)\s+(?:to\s+)?(?:the\s+)?tabs?\s+(?:number\s+)?(\d+)$/i,
  );
  if (numberedTabMatch) {
    const ordinals: Record<string, string> = {
      first: "1",
      second: "2",
      third: "3",
      fourth: "4",
      fifth: "5",
      sixth: "6",
      seventh: "7",
      eighth: "8",
      ninth: "9",
    };
    const tabNumber = numberedTabMatch[1]
      ?? (numberedTabMatch[2] ? ordinals[numberedTabMatch[2].toLowerCase()] : numberedTabMatch[3]);
    if (Number(tabNumber) >= 1 && Number(tabNumber) <= 9) {
      const result = await tauriBridge.runDesktopAction("switch_tab", tabNumber);
      return result.message;
    }
  }

  const switchTabMatch = command.match(
    /^(?:switch(?:\s+(?:over\s+)?to)?|go\s+to|move\s+to)\s+(?:(next|previous|prev|back|other|another)\s+)?(?:the\s+)?(?:(?:browser|editor)\s+)?tabs?(?:\s+(?:in|on)\s+(?:google\s+)?(?:chrome|browser|vs\s*code|visual studio code))?$/i,
  );
  const directionalTabMatch = command.match(
    /^(next|previous|prev|back|other|another)\s+(?:(?:browser|editor)\s+)?tabs?(?:\s+(?:in|on)\s+(?:google\s+)?(?:chrome|browser|vs\s*code|visual studio code))?$/i,
  );
  if (switchTabMatch || directionalTabMatch) {
    const direction = (switchTabMatch?.[1] ?? directionalTabMatch?.[1] ?? "next")
      .toLowerCase()
      .replace("prev", "previous")
      .replace("back", "previous")
      .replace(/^(?:other|another)$/, "previous");
    const result = await tauriBridge.runDesktopAction("switch_tab", direction);
    return result.message;
  }

  const directDesktopActions: Array<[RegExp, string]> = [
    [/^(?:open|launch|start)\s+(?:the\s+)?notepad$/i, "open_notepad"],
    [/^(?:open|launch|start)\s+(?:the\s+)?calculator$/i, "open_calculator"],
    [/^(?:open|launch|start)\s+(?:file explorer|explorer)$/i, "open_file_explorer"],
    [/^(?:open|launch|start)\s+(?:the\s+)?task manager$/i, "open_task_manager"],
    [/^(?:open|show)\s+(?:windows )?settings$/i, "open_system_settings"],
    [/^(?:open|launch|start)\s+(?:microsoft\s+)?edge$/i, "open_edge"],
    [/^(?:lock|lock my|lock the)\s+(?:computer|pc|screen|workstation)$|^lock screen$/i, "lock_workstation"],
    [/^(?:show|go to)\s+(?:the\s+)?desktop$|^minimize all windows$/i, "show_desktop"],
    [/^(?:take|capture|make)\s+(?:a\s+)?(?:screenshot|screen shot)$|^open snipping tool$/i, "take_screenshot"],
    [/^(?:open|show)\s+(?:(?:the\s+)?display|brightness)\s+settings$|^(?:increase|decrease|change)\s+brightness$/i, "open_display_settings"],
    [/^(?:open|show)\s+(?:(?:the\s+)?sound|audio)\s+settings$/i, "open_sound_settings"],
    [/^(?:open|show)\s+(?:(?:the\s+)?network|wi-?fi|internet)\s+settings$/i, "open_network_settings"],
    [/^(?:open|show)\s+(?:(?:the\s+)?bluetooth)\s+settings$/i, "open_bluetooth_settings"],
    [/^(?:volume up|turn (?:the )?volume up|increase (?:the )?volume|louder)$/i, "volume_up"],
    [/^(?:volume down|turn (?:the )?volume down|decrease (?:the )?volume|quieter)$/i, "volume_down"],
    [/^(?:mute|mute (?:the )?volume|toggle mute|unmute)$/i, "volume_mute"],
    [/^(?:stop|halt|end)(?:\s+playing)?(?:\s+(?:the|this|that))?(?:\s+youtube)?\s+(?:song|music|media|playback|audio|track)(?:\s+(?:now|please))?$/i, "media_stop"],
    [/^(?:play|start|resume)(?:\s+(?:(?:the\s+)?(?:song|music|media|playback)|(?:youtube|you\s+tube|yt)(?:\s+music)?))?(?:\s+(?:on|in)\s+(?:youtube|you\s+tube|yt|youtube\s+music))?$/i, "media_play"],
    [/^pause(?:\s+(?:the\s+)?(?:song|music|media|playback))?$/i, "media_play_pause"],
    [/^(?:next track|next song|skip track)$/i, "media_next"],
    [/^(?:previous track|previous song|go back a track)$/i, "media_previous"],
    [/^(?:switch|change) (?:to the )?(?:next )?(?:window|app)$/i, "switch_window"],
  ];
  for (const [pattern, action] of directDesktopActions) {
    if (pattern.test(command)) {
      const result = await tauriBridge.runDesktopAction(action);
      return action === "open_display_settings"
        && /brightness/i.test(command)
        && !/settings/i.test(command)
        ? "Opened Display settings. Adjust the brightness there."
        : result.message;
    }
  }

  if (/^(?:open|launch|start|run)\s+(?:google\s+)?chrome(?:\s+(?:browser|app))?$/i.test(command)) {
    const profiles = await tauriBridge.listChromeProfiles();
    if (profiles.length > 1) {
      pendingChromeProfileChoice = {
        profiles,
        expiresAt: Date.now() + CHROME_PROFILE_CHOICE_TIMEOUT_MS,
      };
      return chromeProfileChoicePrompt(profiles);
    }
    if (profiles.length === 1) {
      if (await tauriBridge.launchChromeProfile(profiles[0].directory)) {
        return `Opened Chrome profile ${profiles[0].name}.`;
      }
      return "Chrome was not found. I couldn't open that profile.";
    }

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

  if (
    !/[a-z0-9]/i.test(command)
    || /^(?:(?:dash|hyphen|underscore|dot|period|comma)\s*){1,6}$/i.test(command)
  ) {
    return "I didn't catch that. Try saying open YouTube, open Calculator, or volume up.";
  }

  if (/^(?:open|launch|start|run|go to|switch|change|turn|increase|decrease|volume|mute|unmute|pause|play|resume|next|previous|find|search|close|minimize|maximize|select|choose|set|enable|disable)\b/i.test(command)) {
    return "I don't recognize that command yet. Try open YouTube, open Calculator, or volume up.";
  }

  return null;
}
