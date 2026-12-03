import { useEffect, useState } from "react";
import { Mic, ChevronDown, Loader2, X, BookOpen, Minus, CheckCircle2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { OrbitLogo } from "../icons";
import { voiceService } from "../../services/voiceService";
import { ttsService, type TtsState } from "../../services/ttsService";
import { AnswerContent } from "./AnswerContent";
import { VoiceWaveform } from "../ui/voice-waveform";
import type { AiAnswer } from "../../services/dbService";

interface CollapsedIslandProps {
  onExpand: () => void;
  onVoiceQuery: (query: string) => void;
  voiceQuestion: string | null;
  voiceAnswer: AiAnswer | null;
  voiceAnswerLoading: boolean;
  voiceAnswerError: string | null;
  voiceActionResponse: string | null;
  voiceAnswerMinimized: boolean;
  onOpenVoiceAnswer: () => void;
  onMinimizeVoiceAnswer: () => void;
  onDismissVoiceAnswer: () => void;
  isStorageScanning: boolean;
  storageScanNotice: { kind: "success" | "error"; message: string } | null;
  onOpenStorage: () => void;
}

export function CollapsedIsland({
  onExpand,
  onVoiceQuery,
  voiceQuestion,
  voiceAnswer,
  voiceAnswerLoading,
  voiceAnswerError,
  voiceActionResponse,
  voiceAnswerMinimized,
  onOpenVoiceAnswer,
  onMinimizeVoiceAnswer,
  onDismissVoiceAnswer,
  isStorageScanning,
  storageScanNotice,
  onOpenStorage,
}: CollapsedIslandProps) {
  const [micPulse, setMicPulse] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [speechState, setSpeechState] = useState<TtsState>(() => ttsService.getState());
  const hasVoiceAnswer = voiceQuestion !== null;
  const isSpeaking = speechState.isSpeaking;
  const showSideWaveform = !hasVoiceAnswer || voiceAnswerMinimized;
  const compactWaveform = hasVoiceAnswer && voiceAnswerMinimized;
  const showStorageStatus = isStorageScanning || storageScanNotice !== null;

  useEffect(() => ttsService.onStateChange(setSpeechState), []);

  const handleMicClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (micPulse) {
      voiceService.stopListening();
      setMicPulse(false);
      return;
    }

    setMicError(null);
    setMicPulse(true);
    const started = await voiceService.startListening(
      (transcript) => {
        setMicPulse(false);
        onVoiceQuery(transcript);
      },
      (error) => {
        setMicError(error);
        if (error.startsWith("Automatic silence detection is unavailable") || error.startsWith("Automatic stop unavailable:")) {
          return;
        }
        setMicPulse(false);
      },
      () => setMicPulse(false),
      { autoStopAfterSilenceMs: 1800 },
    );
    if (!started) setMicPulse(false);
  };

  return (
    <div className="relative flex w-[280px] justify-center items-center">
      <div
        data-tauri-drag-region
        onClick={hasVoiceAnswer ? onOpenVoiceAnswer : onExpand}
        className={`group relative z-10 px-2.5 bg-background hover:bg-muted border border-border hover:border-foreground/30 ${
          hasVoiceAnswer && !voiceAnswerMinimized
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
            {hasVoiceAnswer && !showSideWaveform && (
              <span className="min-w-0 truncate text-[10px] text-muted-foreground">
                {voiceAnswerLoading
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
                state={micPulse ? "listening" : isSpeaking ? "speaking" : "idle"}
                bars={compactWaveform ? 18 : 24}
                height={compactWaveform ? 14 : 18}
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
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={handleMicClick}
                    className={`rounded-full transition-all duration-200 ${
                      micPulse
                        ? "bg-secondary text-secondary-foreground ring-1 ring-ring"
                        : "text-muted-foreground hover:text-foreground hover:bg-accent"
                    }`}
                  />
                }
              >
                <Mic className={`w-3.5 h-3.5 ${micPulse ? "orbit-accent-icon" : ""}`} />
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                <span>{micError || (micPulse ? "Listening... pause to ask Orbit" : "Ask Orbit by voice")}</span>
              </TooltipContent>
            </Tooltip>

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

        {hasVoiceAnswer && !voiceAnswerMinimized && (
          <div
            onClick={(event) => event.stopPropagation()}
            className="relative border-t border-border pb-3 pt-2"
          >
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
          </div>
        )}
      </div>
    </div>
  );
}
