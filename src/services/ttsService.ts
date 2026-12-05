/**
 * ttsService.ts
 *
 * Shared text-to-speech service for Windows system voices and local cloned voices.
 * Provides playback controls and voice listing for every Orbit speech response.
 */
import {
  synthesizeCustomVoice,
  synthesizeWarmFriendlyVoice,
  WARM_FRIENDLY_VOICE_URI,
} from "./customVoiceService";

export interface TtsState {
  isSpeaking: boolean;
  isPaused: boolean;
  currentText: string | null;
  error: string | null;
}

const VOICE_URI_STORAGE_KEY = "orbit.tts.voice-uri.v1";
const SPEECH_RATE_STORAGE_KEY = "orbit.tts.speech-rate.v1";
const SPEECH_CACHE_DATABASE = "orbit-speech-cache";
const SPEECH_CACHE_STORE = "audio";
const STARTUP_GREETING_CACHE_KEY = "startup-greeting";

type StoredSpeechAudio = { signature: string; audio: ArrayBuffer };

function speechText(text: string): string {
  return text
    .replace(/[*_#`~[\]]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\n+/g, ". ")
    .trim();
}

function speechCacheSignature(text: string, rate: number): string {
  return `${WARM_FRIENDLY_VOICE_URI}\n${rate}\n${text}`;
}

function openSpeechCache(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(SPEECH_CACHE_DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(SPEECH_CACHE_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open the speech cache."));
  });
}

async function loadStartupGreeting(signature: string): Promise<Uint8Array | null> {
  if (typeof indexedDB === "undefined") return null;
  const database = await openSpeechCache();
  return new Promise((resolve, reject) => {
    const request = database
      .transaction(SPEECH_CACHE_STORE, "readonly")
      .objectStore(SPEECH_CACHE_STORE)
      .get(STARTUP_GREETING_CACHE_KEY);
    request.onsuccess = () => {
      const value: unknown = request.result;
      database.close();
      if (
        typeof value === "object"
        && value !== null
        && "signature" in value
        && value.signature === signature
        && "audio" in value
        && value.audio instanceof ArrayBuffer
      ) {
        resolve(new Uint8Array(value.audio));
      } else {
        resolve(null);
      }
    };
    request.onerror = () => {
      database.close();
      reject(request.error ?? new Error("Could not read the speech cache."));
    };
  });
}

async function saveStartupGreeting(signature: string, audio: Uint8Array): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const database = await openSpeechCache();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(SPEECH_CACHE_STORE, "readwrite");
    transaction.objectStore(SPEECH_CACHE_STORE).put(
      { signature, audio: audio.slice().buffer } satisfies StoredSpeechAudio,
      STARTUP_GREETING_CACHE_KEY,
    );
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not save the speech cache."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Speech cache saving was aborted."));
    };
  });
}

class TextToSpeechService {
  private synth: SpeechSynthesis | null = null;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private voices: SpeechSynthesisVoice[] = [];
  private selectedVoiceUri: string | null = null;
  private speechRate: number = 1.0;
  private autoSpeakEnabled: boolean = false;
  private listeners: Array<(state: TtsState) => void> = [];
  private customAudio: HTMLAudioElement | null = null;
  private customAudioUrl: string | null = null;
  private customText: string | null = null;
  private customSpeaking = false;
  private customPaused = false;
  private customGeneration = 0;
  private lastError: string | null = null;
  private preparedWarmFriendlyAudio: { signature: string; bytes: Uint8Array } | null = null;
  private preparingWarmFriendlyAudio: { signature: string; promise: Promise<void> } | null = null;

  constructor() {
    if (typeof window !== "undefined") {
      try {
        this.selectedVoiceUri = window.localStorage.getItem(VOICE_URI_STORAGE_KEY);
        const savedRate = Number(window.localStorage.getItem(SPEECH_RATE_STORAGE_KEY));
        if (Number.isFinite(savedRate) && savedRate >= 0.5 && savedRate <= 2) {
          this.speechRate = savedRate;
        }
      } catch (error) {
        console.warn("[TTS] Could not load saved voice settings:", error);
      }
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      this.synth = window.speechSynthesis;
      this.loadVoices();
      if (this.synth.onvoiceschanged !== undefined) {
        this.synth.onvoiceschanged = () => this.loadVoices();
      }
    }
  }

  private loadVoices() {
    if (!this.synth) return;
    try {
      this.voices = this.synth.getVoices();
    } catch {
      this.voices = [];
    }
  }

  public isSupported(): boolean {
    return !!(typeof window !== "undefined" && "speechSynthesis" in window);
  }

  public getVoices(): SpeechSynthesisVoice[] {
    if (this.voices.length === 0 && this.synth) {
      this.loadVoices();
    }
    return this.voices;
  }

  public setVoice(voiceUri: string) {
    this.selectedVoiceUri = voiceUri;
    try {
      window.localStorage.setItem(VOICE_URI_STORAGE_KEY, voiceUri);
    } catch (error) {
      console.warn("[TTS] Could not save selected voice:", error);
    }
  }

  public getVoice(): string | null {
    return this.selectedVoiceUri;
  }

  public setRate(rate: number) {
    this.speechRate = Math.max(0.5, Math.min(2.0, rate));
    try {
      window.localStorage.setItem(SPEECH_RATE_STORAGE_KEY, String(this.speechRate));
    } catch (error) {
      console.warn("[TTS] Could not save speech rate:", error);
    }
  }

  public getRate(): number {
    return this.speechRate;
  }

  public setAutoSpeak(enabled: boolean) {
    this.autoSpeakEnabled = enabled;
  }

  public isAutoSpeakEnabled(): boolean {
    return this.autoSpeakEnabled;
  }

  public async prepareWarmFriendlyVoice(text: string): Promise<void> {
    if (this.selectedVoiceUri !== WARM_FRIENDLY_VOICE_URI) return;
    const cleanText = speechText(text);
    if (!cleanText) return;

    const rate = this.speechRate;
    const signature = speechCacheSignature(cleanText, rate);
    if (this.preparedWarmFriendlyAudio?.signature === signature) return;
    if (this.preparingWarmFriendlyAudio?.signature === signature) {
      await this.preparingWarmFriendlyAudio.promise;
      return;
    }

    const promise = (async () => {
      try {
        const cachedAudio = await loadStartupGreeting(signature);
        if (cachedAudio) {
          this.preparedWarmFriendlyAudio = { signature, bytes: cachedAudio };
          return;
        }
      } catch (error) {
        console.warn("[TTS] Could not read the prepared greeting cache:", error);
      }

      let bytes: Uint8Array;
      try {
        bytes = await synthesizeWarmFriendlyVoice(cleanText, rate);
      } catch (error) {
        this.lastError = error instanceof Error
          ? error.message
          : "Warm Friendly voice synthesis failed.";
        this.notify();
        throw error;
      }
      this.preparedWarmFriendlyAudio = { signature, bytes };
      void saveStartupGreeting(signature, bytes).catch((error: unknown) => {
        console.warn("[TTS] Could not save the prepared greeting cache:", error);
      });
    })();
    this.preparingWarmFriendlyAudio = { signature, promise };
    try {
      await promise;
    } finally {
      if (this.preparingWarmFriendlyAudio?.promise === promise) {
        this.preparingWarmFriendlyAudio = null;
      }
    }
  }

  public getState(): TtsState {
    return {
      isSpeaking: this.customSpeaking || !!(this.synth && this.synth.speaking && !this.synth.paused),
      isPaused: this.customPaused || !!(this.synth && this.synth.paused),
      currentText: this.customText ?? (this.currentUtterance ? this.currentUtterance.text : null),
      error: this.lastError,
    };
  }

  public onStateChange(listener: (state: TtsState) => void): () => void {
    this.listeners.push(listener);
    listener(this.getState());
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify() {
    const state = this.getState();
    for (const listener of this.listeners) {
      listener(state);
    }
  }

  /**
   * Speak clean plain text (markdown symbols stripped for natural voice readout).
   */
  public speak(text: string, onEnd?: () => void): boolean {
    const cleanText = speechText(text);

    if (!cleanText) return false;

    this.stop();
    this.lastError = null;
    if (this.selectedVoiceUri?.startsWith("custom:")) {
      const profileId = this.selectedVoiceUri.slice("custom:".length);
      if (!profileId) return false;
      const generation = this.customGeneration;
      this.customText = cleanText;
      this.customSpeaking = true;
      this.customPaused = false;
      this.notify();
      void this.speakCustomVoice(profileId, cleanText, generation, onEnd);
      return true;
    }
    if (this.selectedVoiceUri === WARM_FRIENDLY_VOICE_URI) {
      const generation = this.customGeneration;
      this.customText = cleanText;
      this.customSpeaking = true;
      this.customPaused = false;
      this.notify();
      void this.speakWarmFriendlyVoice(cleanText, generation, onEnd);
      return true;
    }

    if (!this.synth || !this.isSupported()) return false;

    try {
      this.loadVoices();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = this.speechRate;

      if (this.selectedVoiceUri) {
        const found = this.voices.find((v) => v.voiceURI === this.selectedVoiceUri || v.name === this.selectedVoiceUri);
        if (found) {
          utterance.voice = found;
        }
      }

      utterance.onstart = () => this.notify();
      utterance.onpause = () => this.notify();
      utterance.onresume = () => this.notify();

      utterance.onend = () => {
        this.currentUtterance = null;
        this.notify();
        if (onEnd) onEnd();
      };

      utterance.onerror = (e) => {
        console.warn("[TTS] Utterance error:", e);
        this.currentUtterance = null;
        if (e.error !== "canceled" && e.error !== "interrupted") {
          this.lastError = "Windows speech synthesis could not speak this response.";
        }
        this.notify();
        if (onEnd) onEnd();
      };

      this.currentUtterance = utterance;
      this.synth.speak(utterance);
      this.notify();
      return true;
    } catch (err) {
      console.warn("[TTS] Failed to execute speech synthesis:", err);
      return false;
    }
  }

  private async speakCustomVoice(
    profileId: string,
    text: string,
    generation: number,
    onEnd?: () => void,
  ): Promise<void> {
    try {
      const bytes = await synthesizeCustomVoice(profileId, text, this.speechRate);
      await this.playGeneratedAudio(bytes, generation, onEnd);
    } catch (error) {
      if (generation !== this.customGeneration) return;
      this.lastError = error instanceof Error ? error.message : "Local custom-voice synthesis failed.";
      console.error("[TTS] Custom voice synthesis failed:", error);
      this.finishCustomSpeech(generation, onEnd);
    }
  }

  private async speakWarmFriendlyVoice(
    text: string,
    generation: number,
    onEnd?: () => void,
  ): Promise<void> {
    try {
      const signature = speechCacheSignature(text, this.speechRate);
      const bytes = this.preparedWarmFriendlyAudio?.signature === signature
        ? this.preparedWarmFriendlyAudio.bytes
        : await synthesizeWarmFriendlyVoice(text, this.speechRate);
      await this.playGeneratedAudio(bytes, generation, onEnd);
    } catch (error) {
      if (generation !== this.customGeneration) return;
      this.lastError = error instanceof Error ? error.message : "Warm Friendly voice synthesis failed.";
      console.error("[TTS] Warm Friendly voice synthesis failed:", error);
      this.finishCustomSpeech(generation, onEnd);
    }
  }

  private async playGeneratedAudio(
    bytes: Uint8Array,
    generation: number,
    onEnd?: () => void,
  ): Promise<void> {
    if (generation !== this.customGeneration) return;
    const audioUrl = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: "audio/wav" }));
    const audio = new Audio(audioUrl);
    this.customAudio = audio;
    this.customAudioUrl = audioUrl;

    audio.onplay = () => this.notify();
    audio.onpause = () => {
      this.customPaused = audio.paused;
      this.notify();
    };
    audio.onended = () => this.finishCustomSpeech(generation, onEnd);
    audio.onerror = () => {
      this.lastError = "Orbit generated speech but could not play the audio.";
      this.finishCustomSpeech(generation, onEnd);
    };
    await audio.play();
  }

  private finishCustomSpeech(generation: number, onEnd?: () => void): void {
    if (generation !== this.customGeneration) return;
    this.customSpeaking = false;
    this.customPaused = false;
    this.customText = null;
    this.customAudio = null;
    if (this.customAudioUrl) {
      URL.revokeObjectURL(this.customAudioUrl);
      this.customAudioUrl = null;
    }
    this.notify();
    onEnd?.();
  }

  public pause() {
    if (this.customAudio && !this.customAudio.paused) {
      this.customAudio.pause();
      this.customPaused = true;
      this.notify();
      return;
    }
    if (this.synth && this.synth.speaking && !this.synth.paused) {
      this.synth.pause();
      this.notify();
    }
  }

  public resume() {
    if (this.customAudio?.paused) {
      this.customAudio.play().catch((error: unknown) => {
        this.lastError = error instanceof Error ? error.message : "Could not resume custom-voice playback.";
        this.notify();
      });
      this.customPaused = false;
      this.notify();
      return;
    }
    if (this.synth && this.synth.paused) {
      this.synth.resume();
      this.notify();
    }
  }

  public stop() {
    this.customGeneration += 1;
    this.lastError = null;
    if (this.customAudio) {
      this.customAudio.onended = null;
      this.customAudio.onerror = null;
      this.customAudio.pause();
      this.customAudio.src = "";
      this.customAudio = null;
    }
    if (this.customAudioUrl) {
      URL.revokeObjectURL(this.customAudioUrl);
      this.customAudioUrl = null;
    }
    this.customSpeaking = false;
    this.customPaused = false;
    this.customText = null;
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {
        // ignore
      }
      this.currentUtterance = null;
    }
    this.notify();
  }
}

export const ttsService = new TextToSpeechService();

