/**
 * voiceService.ts
 *
 * Windows WebView2 Speech Recognition & Voice Dictation Service.
 * Captures microphone audio using the standard MediaRecorder API and transcribes
 * via Groq Whisper (whisper-large-v3-turbo ~200ms) or OpenAI Whisper on the Rust backend.
 * Bypasses Google's locked Web Speech cloud endpoint to prevent "network" errors in WebView2.
 */

import { dbService } from "./dbService";

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string" && error.trim()) return error;
  if (
    typeof error === "object"
    && error !== null
    && "message" in error
    && typeof error.message === "string"
    && error.message.trim()
  ) {
    return error.message;
  }
  return fallback;
}

export interface VoiceRecognitionStatus {
  isSupported: boolean;
  isListening: boolean;
  isTranscribing: boolean;
  inputLevel: number;
  error: string | null;
}

export interface VoiceRecognitionOptions {
  autoStopAfterSilenceMs?: number;
  initialSpeechTimeoutMs?: number;
  maxRecordingMs?: number;
  discardIfNoSpeech?: boolean;
  keepStream?: boolean;
  isCancelled?: () => boolean;
}

class VoiceRecognitionService {
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private audioChunks: Blob[] = [];
  private isListening = false;
  private isStarting = false;
  private startGeneration = 0;
  private isTranscribing = false;
  private inputLevel = 0;
  private silenceMonitorId: number | null = null;
  private maxRecordingTimeoutId: number | null = null;
  private audioContext: AudioContext | null = null;
  private speechDetected = false;
  private discardIfNoSpeech = false;
  private wakeSessionId = 0;
  private statusListeners: Array<(status: VoiceRecognitionStatus) => void> = [];

  private onTranscriptCallback: ((text: string, isFinal: boolean) => void) | null = null;
  private onErrorCallback: ((error: string) => void) | null = null;
  private onEndCallback: (() => void) | null = null;

  public isSupported(): boolean {
    return !!(
      typeof navigator !== "undefined" &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === "function" &&
      typeof window.MediaRecorder !== "undefined"
    );
  }

  public getStatus(): VoiceRecognitionStatus {
    return {
      isSupported: this.isSupported(),
      isListening: this.isListening,
      isTranscribing: this.isTranscribing,
      inputLevel: this.inputLevel,
      error: null,
    };
  }

  public onStatusChange(callback: (status: VoiceRecognitionStatus) => void): () => void {
    this.statusListeners.push(callback);
    callback(this.getStatus());
    return () => {
      this.statusListeners = this.statusListeners.filter((cb) => cb !== callback);
    };
  }

  private notify(error: string | null = null) {
    const status: VoiceRecognitionStatus = {
      isSupported: this.isSupported(),
      isListening: this.isListening,
      isTranscribing: this.isTranscribing,
      inputLevel: this.inputLevel,
      error,
    };
    for (const listener of this.statusListeners) {
      try {
        listener(status);
      } catch {
        // ignore
      }
    }
  }

  /**
   * Starts recording audio from the microphone.
   * Call `stopListening()` manually, or enable silence detection, to transcribe with Groq Whisper.
   */
  public async startListeningAsync(
    onTranscript: (text: string, isFinal: boolean) => void,
    onError: (errorMessage: string) => void,
    onEnd?: () => void,
    options: VoiceRecognitionOptions = {}
  ): Promise<boolean> {
    if (!this.isSupported()) {
      const msg = "Microphone audio recording is not supported in this runtime environment.";
      onError(msg);
      this.notify(msg);
      return false;
    }

    if (this.isStarting || this.isListening || this.isTranscribing) return false;

    const generation = ++this.startGeneration;
    this.isStarting = true;

    this.onTranscriptCallback = onTranscript;
    this.onErrorCallback = onError;
    this.onEndCallback = onEnd || null;
    this.audioChunks = [];
    this.speechDetected = false;
    this.discardIfNoSpeech = options.discardIfNoSpeech ?? false;
    this.inputLevel = 0;
    let endNotified = false;
    const notifyEnd = () => {
      if (endNotified) return;
      endNotified = true;
      this.onEndCallback?.();
    };

    try {
      const existingStream = this.mediaStream;
      const stream = existingStream ?? await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      if (generation !== this.startGeneration || options.isCancelled?.()) {
        if (!existingStream) stream.getTracks().forEach((track) => track.stop());
        return false;
      }

      this.mediaStream = stream;

      // Pick best supported MIME type
      let mimeType = "audio/webm";
      if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
        mimeType = "audio/webm;codecs=opus";
      } else if (MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")) {
        mimeType = "audio/ogg;codecs=opus";
      } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
        mimeType = "audio/mp4";
      }

      const recorder = new MediaRecorder(stream, { mimeType });
      this.mediaRecorder = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      recorder.onstop = async () => {
        this.isListening = false;
        this.stopSilenceMonitor();
        if (!options.keepStream) this.cleanupStream();

        if (this.audioChunks.length === 0 || (this.discardIfNoSpeech && !this.speechDetected)) {
          this.audioChunks = [];
          this.discardIfNoSpeech = false;
          this.inputLevel = 0;
          notifyEnd();
          this.notify(null);
          return;
        }

        // Process audio with Whisper
        this.isTranscribing = true;
        this.inputLevel = 0;
        this.notify(null);

        try {
          const audioBlob = new Blob(this.audioChunks, { type: mimeType });
          const arrayBuffer = await audioBlob.arrayBuffer();
          const bytes = Array.from(new Uint8Array(arrayBuffer));

          const transcript = await dbService.transcribeAudio(bytes, mimeType);
          if (this.onTranscriptCallback && transcript.trim()) {
            this.onTranscriptCallback(transcript.trim(), true);
          }
        } catch (err) {
          const errMsg = getErrorMessage(err, "Audio transcription failed.");
          if (this.onErrorCallback) {
            this.onErrorCallback(errMsg);
          }
          this.notify(errMsg);
        } finally {
          this.isTranscribing = false;
          this.audioChunks = [];
          this.discardIfNoSpeech = false;
          this.speechDetected = false;
          this.inputLevel = 0;
          notifyEnd();
          this.notify(null);
        }
      };

      recorder.onerror = () => {
        this.isListening = false;
        this.stopSilenceMonitor();
        if (!options.keepStream) this.cleanupStream();
        const msg = "Audio recording error.";
        if (this.onErrorCallback) this.onErrorCallback(msg);
        this.notify(msg);
        notifyEnd();
      };

      recorder.start(250); // collect in 250ms chunks
      this.isListening = true;
      if (options.maxRecordingMs) {
        this.maxRecordingTimeoutId = window.setTimeout(() => {
          if (this.isListening) this.stopListening();
        }, options.maxRecordingMs);
      }
      if (options.autoStopAfterSilenceMs) {
        this.startSilenceMonitor(
          stream,
          options.autoStopAfterSilenceMs,
          options.initialSpeechTimeoutMs,
        );
      }
      this.notify(null);
      return true;
    } catch (err: unknown) {
      this.isListening = false;
      this.cleanupStream();

      let userMessage = "Could not access microphone.";
      if (err instanceof Error) {
        if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
          userMessage = "Microphone access denied. Please allow microphone permissions in Windows Settings > Privacy > Microphone.";
        } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
          userMessage = "No microphone hardware detected. Please connect an audio input device.";
        } else {
          userMessage = `Microphone error: ${err.message}`;
        }
      }

      if (this.onErrorCallback) this.onErrorCallback(userMessage);
      this.notify(userMessage);
      return false;
    } finally {
      this.isStarting = false;
    }
  }

  /**
   * Synchronous signature wrapper for compatibility with callers.
   */
  public startListening(
    onTranscript: (text: string, isFinal: boolean) => void,
    onError: (errorMessage: string) => void,
    onEnd?: () => void,
    options: VoiceRecognitionOptions = {}
  ): Promise<boolean> {
    return this.startListeningAsync(onTranscript, onError, onEnd, options);
  }

  public startWakeWordListening(
    onTranscript: (text: string) => void,
    onError: (errorMessage: string) => void,
  ): () => void {
    let stopped = false;
    let restartTimer: number | null = null;
    let restartAfterError = false;
    const sessionId = ++this.wakeSessionId;

    const scheduleRestart = (delayMs: number) => {
      if (stopped || sessionId !== this.wakeSessionId) return;
      if (restartTimer !== null) window.clearTimeout(restartTimer);
      restartTimer = window.setTimeout(() => {
        restartTimer = null;
        void listen();
      }, delayMs);
    };

    const stop = () => {
      if (stopped) return;
      stopped = true;
      if (sessionId === this.wakeSessionId) this.wakeSessionId += 1;
      if (restartTimer !== null) {
        window.clearTimeout(restartTimer);
        restartTimer = null;
      }
      if (this.isListening) {
        if (!this.speechDetected) this.discardIfNoSpeech = true;
        this.stopListening();
      }
      this.cleanupStream();
    };

    const reportError = (error: string) => {
      if (stopped) return;
      onError(error);
      if (/access denied|no microphone hardware|not supported|unavailable in this runtime/i.test(error)) {
        stop();
        return;
      }
      restartAfterError = true;
    };

    const listen = async () => {
      if (stopped || sessionId !== this.wakeSessionId) return;
      const started = await this.startListeningAsync(
        (transcript) => {
          if (!stopped) onTranscript(transcript);
        },
        reportError,
        () => {
          const delay = restartAfterError ? 1200 : 350;
          restartAfterError = false;
          scheduleRestart(delay);
        },
        {
          autoStopAfterSilenceMs: 1200,
          initialSpeechTimeoutMs: 1200,
          maxRecordingMs: 8000,
          discardIfNoSpeech: true,
          keepStream: true,
          isCancelled: () => stopped || sessionId !== this.wakeSessionId,
        },
      );

      if (stopped && started && this.isListening) {
        if (!this.speechDetected) this.discardIfNoSpeech = true;
        this.stopListening();
      } else if (!started && !stopped) {
        if (!restartAfterError) reportError("Could not start wake-word listening.");
        scheduleRestart(1200);
      }
    };

    void listen();
    return stop;
  }

  /**
   * Stop listening and trigger transcription of recorded speech.
   */
  public stopListening() {
    if (this.isStarting) this.startGeneration += 1;
    this.stopSilenceMonitor();
    if (this.mediaRecorder && this.isListening) {
      try {
        if (this.mediaRecorder.state !== "inactive") {
          this.mediaRecorder.stop();
        }
      } catch {
        // ignore
      }
    }
    this.isListening = false;
  }

  private cleanupStream() {
    this.stopSilenceMonitor();
    if (this.mediaStream) {
      try {
        this.mediaStream.getTracks().forEach((track) => track.stop());
      } catch {
        // ignore
      }
      this.mediaStream = null;
    }
  }

  private startSilenceMonitor(
    stream: MediaStream,
    silenceTimeoutMs: number,
    initialSpeechTimeoutMs?: number,
  ) {
    if (typeof window.AudioContext === "undefined") {
      const message = "Automatic silence detection is unavailable in this runtime.";
      this.onErrorCallback?.(message);
      this.notify(message);
      this.stopListening();
      return;
    }

    try {
      const context = new window.AudioContext();
      this.audioContext = context;
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      if (context.state === "suspended") {
        void context.resume().catch((err: unknown) => {
          const message = err instanceof Error ? err.message : "Audio context could not resume.";
          this.stopSilenceMonitor();
          this.onErrorCallback?.(`Automatic silence detection is unavailable: ${message}`);
          this.notify(message);
          this.stopListening();
        });
      }

      const samples = new Uint8Array(analyser.fftSize);
      let speechDetected = false;
      let speechCandidateFrames = 0;
      let silenceStartedAt: number | null = null;
      const monitorStartedAt = Date.now();

      this.silenceMonitorId = window.setInterval(() => {
        if (!this.isListening) {
          this.stopSilenceMonitor();
          return;
        }

        analyser.getByteTimeDomainData(samples);
        const sumSquares = samples.reduce((sum, sample) => {
          const normalized = (sample - 128) / 128;
          return sum + normalized * normalized;
        }, 0);
        const volume = Math.sqrt(sumSquares / samples.length);

        const nextInputLevel = Math.min(1, volume / 0.12);
        if (Math.abs(nextInputLevel - this.inputLevel) >= 0.035) {
          this.inputLevel = nextInputLevel;
          this.notify(null);
        }

        if (volume >= 0.016) {
          speechCandidateFrames += 1;
          if (speechCandidateFrames >= 2) {
            speechDetected = true;
            this.speechDetected = true;
            silenceStartedAt = null;
          }
        } else if (!speechDetected) {
          speechCandidateFrames = 0;
          if (
            initialSpeechTimeoutMs &&
            Date.now() - monitorStartedAt >= initialSpeechTimeoutMs
          ) {
            this.stopListening();
          }
        } else {
          silenceStartedAt ??= Date.now();
          if (Date.now() - silenceStartedAt >= silenceTimeoutMs) {
            this.stopListening();
          }
        }
      }, 120);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Audio silence detection failed.";
      this.stopSilenceMonitor();
      this.onErrorCallback?.(`Automatic silence detection is unavailable: ${message}`);
      this.notify(message);
      this.stopListening();
    }
  }

  private stopSilenceMonitor() {
    if (this.silenceMonitorId !== null) {
      window.clearInterval(this.silenceMonitorId);
      this.silenceMonitorId = null;
    }
    if (this.maxRecordingTimeoutId !== null) {
      window.clearTimeout(this.maxRecordingTimeoutId);
      this.maxRecordingTimeoutId = null;
    }
    if (this.audioContext) {
      const context = this.audioContext;
      this.audioContext = null;
      void context.close().catch((err: unknown) => {
        console.warn("[Voice] Failed to close silence monitor audio context:", err);
      });
    }
  }
}

export const voiceService = new VoiceRecognitionService();
