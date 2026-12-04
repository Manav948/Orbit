import { invoke } from "@tauri-apps/api/core";

export interface CustomVoiceProfile {
  id: string;
  name: string;
  builtIn?: boolean;
}

export const WARM_FRIENDLY_VOICE_URI = "kokoro:af_heart";

interface StoredCustomVoiceProfile extends CustomVoiceProfile {
  extension: string;
}

const PROFILE_STORAGE_KEY = "orbit.custom-voice-profiles.v1";
const BUNDLED_PROFILES_KEY = "orbit.custom-voice-bundled-profiles.v1";
const MAX_REFERENCE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_EXTENSIONS = new Set(["wav", "mp3", "m4a", "ogg", "flac"]);

function readProfiles(): StoredCustomVoiceProfile[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((profile): profile is StoredCustomVoiceProfile => (
      typeof profile === "object"
      && profile !== null
      && "id" in profile
      && typeof profile.id === "string"
      && "name" in profile
      && typeof profile.name === "string"
      && "extension" in profile
      && typeof profile.extension === "string"
    ));
  } catch (error) {
    console.warn("Could not read saved custom voice profiles:", error);
    return [];
  }
}

function storeProfiles(profiles: StoredCustomVoiceProfile[]): void {
  localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profiles));
}

function extensionOf(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

async function saveSample(
  profile: StoredCustomVoiceProfile,
  bytes: Uint8Array,
): Promise<void> {
  await invoke("save_custom_voice_sample", {
    profileId: profile.id,
    extension: profile.extension,
    bytes: Array.from(bytes),
  });
}

export async function listCustomVoices(): Promise<CustomVoiceProfile[]> {
  return readProfiles().map(({ id, name, builtIn }) => ({ id, name, builtIn }));
}

export async function addCustomVoice(file: File): Promise<CustomVoiceProfile> {
  const extension = extensionOf(file.name);
  if (!ACCEPTED_EXTENSIONS.has(extension)) {
    throw new Error("Choose a WAV, MP3, M4A, OGG, or FLAC audio sample.");
  }
  if (file.size === 0 || file.size > MAX_REFERENCE_BYTES) {
    throw new Error("Voice samples must be between 1 byte and 10 MB.");
  }

  const profile: StoredCustomVoiceProfile = {
    id: crypto.randomUUID(),
    name: file.name.replace(/\.[^.]+$/, "") || "Custom voice",
    extension,
  };
  const bytes = new Uint8Array(await file.arrayBuffer());
  await saveSample(profile, bytes);
  try {
    storeProfiles([...readProfiles(), profile]);
  } catch (error) {
    await invoke("delete_custom_voice_sample", { profileId: profile.id });
    throw error;
  }
  return { id: profile.id, name: profile.name };
}

export async function removeCustomVoice(profileId: string): Promise<void> {
  const profile = readProfiles().find((item) => item.id === profileId);
  if (!profile) return;
  if (profile.builtIn) {
    throw new Error("Bundled voice samples cannot be removed.");
  }
  await invoke("delete_custom_voice_sample", { profileId });
  storeProfiles(readProfiles().filter((item) => item.id !== profileId));
}

export async function ensureBundledCustomVoices(): Promise<CustomVoiceProfile[]> {
  if (localStorage.getItem(BUNDLED_PROFILES_KEY) !== "true") {
    const profiles = readProfiles();
    const bundled = [
      { name: "Female 3", path: "/audio/Female%203.mp3" },
      { name: "Male 3", path: "/audio/male%203.mp3" },
    ];

    for (const sample of bundled) {
      if (profiles.some((profile) => profile.name === sample.name)) continue;
      const response = await fetch(sample.path);
      if (!response.ok) {
        throw new Error(`Could not load bundled voice sample "${sample.name}".`);
      }
      const profile: StoredCustomVoiceProfile = {
        id: crypto.randomUUID(),
        name: sample.name,
        extension: "mp3",
        builtIn: true,
      };
      await saveSample(profile, new Uint8Array(await response.arrayBuffer()));
      profiles.push(profile);
    }

    storeProfiles(profiles);
    localStorage.setItem(BUNDLED_PROFILES_KEY, "true");
  }
  return listCustomVoices();
}

export async function getCustomVoiceEngineStatus(): Promise<boolean> {
  const status = await invoke<{ installed: boolean }>("custom_voice_engine_status");
  return status.installed;
}

export async function installCustomVoiceEngine(licenseAccepted: boolean): Promise<void> {
  await invoke("install_custom_voice_engine", { licenseAccepted });
}

export async function getWarmFriendlyVoiceStatus(): Promise<boolean> {
  const status = await invoke<{ installed: boolean }>("kokoro_voice_engine_status");
  return status.installed;
}

export async function installWarmFriendlyVoice(): Promise<void> {
  await invoke("install_kokoro_voice_engine");
}

export async function warmupWarmFriendlyVoice(): Promise<void> {
  await invoke("warmup_kokoro_voice_engine");
}

export async function synthesizeCustomVoice(
  profileId: string,
  text: string,
  speed: number,
): Promise<Uint8Array> {
  const bytes = await invoke<number[]>("synthesize_custom_voice", { profileId, text, speed });
  return Uint8Array.from(bytes);
}

export async function synthesizeWarmFriendlyVoice(
  text: string,
  speed: number,
): Promise<Uint8Array> {
  const bytes = await invoke<number[]>("synthesize_kokoro_voice", { text, speed });
  return Uint8Array.from(bytes);
}
