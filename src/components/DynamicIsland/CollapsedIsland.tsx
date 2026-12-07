import { useEffect, useState } from "react";
import { Mic, ChevronDown, Loader2, X, BookOpen, Minus, CheckCircle2, AlertTriangle, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { OrbitLogo } from "../icons";
import { ttsService, type TtsState } from "../../services/ttsService";
import { AnswerContent } from "./AnswerContent";
import { VoiceWaveform } from "../ui/voice-waveform";
import type { AiAnswer } from "../../services/dbService";

interface CollapsedIslandProps {
  onExpand: () => void;
  wakeListening: boolean;
  wakeListeningError: string | null;
  voiceSessionActive: boolean;
  voiceListening: boolean;
  voiceTranscribing: boolean;
  voiceInputLevel: number;
  assistantResponding: boolean;
  onStopSpeech: () => void;
  voiceQuestion: string | null;
  voiceLog: VoiceLogEntry[];
  voiceLogOpen: boolean;
  voiceAnswer: AiAnswer | null;
  voiceAnswerLoading: boolean;
  voiceAnswerError: string | null;
  voiceActionResponse: string | null;
  voiceAnswerMinimized: boolean;
  onOpenVoiceAnswer: () => void;
  onToggleVoiceLog: () => void;
  onClearVoiceLog: () => void;
  onMinimizeVoiceAnswer: () => void;
  onDismissVoiceAnswer: () => void;
  isStorageScanning: boolean;
  storageScanNotice: { kind: "success" | "error"; message: string } | null;
  onOpenStorage: () => void;
}

export interface VoiceLogEntry {
  timestamp: string;
  kind: "info" | "error";
  message: string;
}

export function CollapsedIsland({
  onExpand,
  wakeListening,
  wakeListeningError,
  voiceSessionActive,
  voiceListening,
  voiceTranscribing,
  voiceInputLevel,
  assistantResponding,
  onStopSpeech,
  voiceQuestion,
  voiceLog,
  voiceLogOpen,
  voiceAnswer,
  voiceAnswerLoading,
  voiceAnswerError,
  voiceActionResponse,
  voiceAnswerMinimized,
  onOpenVoiceAnswer,
  onToggleVoiceLog,
  onClearVoiceLog,
  onMinimizeVoiceAnswer,
  onDismissVoiceAnswer,
  isStorageScanning,
  storageScanNotice,
  onOpenStorage,
}: CollapsedIslandProps) {
  const [speechState, setSpeechState] = useState<TtsState>(() => ttsService.getState());
  const hasVoiceAnswer = voiceQuestion !== null;
  const isDetailedView = voiceLogOpen || hasVoiceAnswer && !voiceAnswerMinimized;
  const isSpeaking = speechState.isSpeaking;
  const isVoiceActive = wakeListening || voiceListening || voiceTranscribing;
  const showSideWaveform = !voiceLogOpen && (!hasVoiceAnswer || voiceAnswerMinimized);
  const compactWaveform = hasVoiceAnswer && voiceAnswerMinimized;
  const showStorageStatus = isStorageScanning || storageScanNotice !== null;

  useEffect(() => ttsService.onStateChange(setSpeechState), []);

  return (
    <div className="relative flex w-[280px] justify-center items-center">
      <div
        data-tauri-drag-region
        onClick={hasVoiceAnswer ? onOpenVoiceAnswer : onExpand}
        className={`group relative z-10 px-2.5 bg-background hover:bg-muted border border-border hover:border-foreground/30 ${
          isDetailedView
            ? "w-[280px] rounded-[8px]"
            : "w-[320px] h-[40px] rounded-full"
        } cursor-pointer transition-colors duration-150 select-none`}
      >
        <div className="relative flex h-[40px] items-center justify-between gap-2" data-tauri-drag-region="false">
          <div
            className={`flex min-w-0 flex-1 items-center gap-2 ${
              showSideWaveform && !showStorageStatus ? "max-w-[96px] overflow-hidden" : ""
            }`}
          >
            <OrbitLogo className="h-[17px] w-[17px] shrink-0 text-foreground" />
            <span className="shrink-0 font-semibold text-xs tracking-tight text-foreground pointer-events-none">Orbit</span>
            {(voiceLogOpen || hasVoiceAnswer && !showSideWaveform) && (
              <span className="min-w-0 truncate text-[10px] text-muted-foreground">
                {voiceLogOpen
                  ? "Voice logbook"
                  : voiceAnswerLoading
                  ? "Thinking..."
                  : voiceActionResponse
                    ? "Command complete"
                    : voiceAnswer
                      ? "Voice answer"
                      : voiceAnswerError
                        ? "Answer unavailable"
                        : "Voice question"}
              </span>
            )}
          </div>

          {showSideWaveform && !showStorageStatus && (
            <div
              className={`pointer-events-none absolute left-1/2 top-1/2 flex h-7 ${
                compactWaveform ? "w-[64px]" : "w-[84px]"
              } -translate-x-1/2 -translate-y-1/2 items-center justify-center ${
                isSpeaking ? "text-primary/80 dark:text-white/80" : "text-foreground/80"
              }`}
              aria-hidden
            >
              <VoiceWaveform
                state={isSpeaking ? "speaking" : voiceListening ? "recording" : isVoiceActive ? "listening" : "idle"}
                bars={compactWaveform ? 18 : 24}
                height={compactWaveform ? 14 : 18}
                inputLevel={voiceInputLevel}
                className="items-center justify-center gap-[1.5px]"
              />
            </div>
          )}

          {showSideWaveform && showStorageStatus && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onOpenStorage();
              }}
              title={isStorageScanning ? "Storage scan running — open results" : "Open storage scan results"}
              className="absolute left-1/2 top-1/2 z-20 flex h-7 w-[142px] -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-1.5 rounded-full bg-muted/80 px-2 text-[9px] text-foreground shadow-sm"
            >
              {isStorageScanning ? (
                <Loader2 className="h-3 w-3 shrink-0 animate-spin text-sky-300" />
              ) : storageScanNotice?.kind === "success" ? (
                <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-300" />
              ) : (
                <AlertTriangle className="h-3 w-3 shrink-0 text-amber-300" />
              )}
              <span className="truncate">
                {isStorageScanning
                  ? "Scanning C:..."
                  : storageScanNotice?.kind === "success"
                  ? storageScanNotice.message.replace(/^Storage scan complete · /, "")
                  : "Scan issue · View"}
              </span>
            </button>
          )}

          <div className="flex items-center space-x-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={(event) => {
                event.stopPropagation();
                onToggleVoiceLog();
              }}
              className="rounded-full text-muted-foreground hover:text-foreground hover:bg-accent"
              title={voiceLogOpen ? "Close voice logbook" : "Open voice logbook"}
              aria-label={voiceLogOpen ? "Close voice logbook" : "Open voice logbook"}
            >
              <BookOpen className="h-3.5 w-3.5" />
            </Button>

            <Tooltip>
              <TooltipTrigger
                render={
                  <span
                    aria-label={
                      assistantResponding
                        ? "Orbit is responding; follow-up commands are available afterward"
                        : voiceTranscribing
                        ? "Transcribing voice command"
                        : voiceListening
                          ? "Listening to voice command"
                          : voiceSessionActive
                            ? "Listening for voice commands until Orbit closes"
                          : wakeListening
                            ? "Listening for Orbit"
                            : "Wake-word listening paused"
                    }
                    className={`flex h-6 w-6 items-center justify-center rounded-full ${
                      assistantResponding
                        ? "text-amber-400"
                        : isVoiceActive
                          ? "text-primary"
                          : "text-muted-foreground"
                    }`}
                  />
                }
              >
                <Mic className="h-3.5 w-3.5" />
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                <span>
                  {wakeListeningError
                    || (assistantResponding
                      ? "Orbit is responding. Follow-up commands work after it finishes."
                      : voiceTranscribing
                      ? "Transcribing your voice command..."
                      : voiceListening
                        ? "Listening to your voice..."
                        : voiceSessionActive
                          ? "Listening for commands; say “Orbit” again only after reopening the pill."
                        : wakeListening
                          ? "Listening for “Orbit”..."
                          : "Wake-word listening paused")}
                </span>
              </TooltipContent>
            </Tooltip>

            {isSpeaking && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={(event) => {
                  event.stopPropagation();
                  onStopSpeech();
                }}
                className="rounded-full text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                title="Stop Orbit speaking"
                aria-label="Stop Orbit speaking"
              >
                <Square className="h-3 w-3 fill-current" />
              </Button>
            )}

            {hasVoiceAnswer && voiceAnswerMinimized ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpenVoiceAnswer();
                  }}
                  className="rounded-full text-muted-foreground hover:text-foreground hover:bg-accent"
                  title="Read answer"
                  aria-label="Read answer"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={(event) => {
                    event.stopPropagation();
                    onDismissVoiceAnswer();
                  }}
                  className="rounded-full text-muted-foreground hover:text-foreground hover:bg-accent"
                  title="Close answer"
                  aria-label="Close answer"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </>
            ) : hasVoiceAnswer ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={(event) => {
                    event.stopPropagation();
                    onMinimizeVoiceAnswer();
                  }}
                  className="rounded-full text-muted-foreground hover:text-foreground hover:bg-accent"
                  title="Minimize answer"
                  aria-label="Minimize answer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={(event) => {
                    event.stopPropagation();
                    onDismissVoiceAnswer();
                  }}
                  className="rounded-full text-muted-foreground hover:text-foreground hover:bg-accent"
                  title="Close answer"
                  aria-label="Close answer"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </>
            ) : (
              <div className="text-muted-foreground group-hover:text-foreground transition-colors pointer-events-none pl-0.5">
                <ChevronDown className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
              </div>
            )}
          </div>
        </div>

        {isDetailedView && (
          <div
            onClick={(event) => event.stopPropagation()}
            className="relative border-t border-border pb-3 pt-2"
          >
            {voiceLogOpen ? (
              <>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-medium text-foreground">Voice logbook</div>
                    <div className="text-[9px] text-muted-foreground">Recent activity only; audio is never saved.</div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={onClearVoiceLog}
                    className="h-6 px-2 text-[9px] text-muted-foreground"
                  >
                    Clear
                  </Button>
                </div>
                <div className="max-h-[120px] space-y-1.5 overflow-y-auto pr-1 text-[10px] leading-relaxed">
                  {voiceLog.length === 0 ? (
                    <p className="py-2 text-muted-foreground">
                      Voice transcripts, actions, and recognition errors will appear here.
                    </p>
                  ) : (
                    [...voiceLog].reverse().map((entry, index) => (
                      <div key={`${entry.timestamp}-${index}`} className="flex gap-2">
                        <time className="shrink-0 text-muted-foreground">{entry.timestamp}</time>
                        <p className={entry.kind === "error" ? "break-words text-rose-300" : "break-words text-foreground/90"}>
                          {entry.message}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="mb-1 truncate text-[9px] text-muted-foreground" title={voiceQuestion ?? undefined}>
                  {voiceQuestion}
                </div>
                <div className="max-h-[130px] overflow-y-auto pr-1 text-[11px] leading-relaxed text-foreground">
                  {voiceAnswerLoading ? (
                    <div className="flex items-center gap-2 py-2 text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-foreground" />
                      <span>Checking current sources...</span>
                    </div>
                  ) : voiceActionResponse ? (
                    <p className="text-muted-foreground">{voiceActionResponse}</p>
                  ) : voiceAnswer ? (
                    <AnswerContent content={voiceAnswer.answer} />
                  ) : (
                    <p className="text-muted-foreground">{voiceAnswerError || "Orbit couldn't answer that question."}</p>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
