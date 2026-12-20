import { Bot, Volume2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AnswerContent } from "@/components/DynamicIsland/AnswerContent";
import type { AiAnswer } from "@/services/dbService";
import { ASK_ORBIT_TTS_MESSAGE_ID, type AnswerViewMode } from "../shared";
import { AnswerSourceList } from "./components/AnswerSourceList";

interface AskOrbitSectionProps {
  aiAnswer: AiAnswer;
  answerViewMode: AnswerViewMode;
  onChangeViewMode: (mode: AnswerViewMode) => void;
  onToggleTts: (text: string, msgId: number) => void;
  onClose: () => void;
}

export function AskOrbitSection({
  aiAnswer,
  answerViewMode,
  onChangeViewMode,
  onToggleTts,
  onClose,
}: AskOrbitSectionProps) {
  const activeText =
    answerViewMode === "simple"
      ? aiAnswer.simple_explanation || aiAnswer.answer
      : answerViewMode === "decision"
      ? aiAnswer.decision_explanation || aiAnswer.answer
      : aiAnswer.answer;

  return (
    <div className="p-3.5 rounded-2xl bg-[#0e1017] border border-amber-400/30 shadow-lg space-y-2.5 animate-in fade-in slide-in-from-top-2 duration-200 shrink-0">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Badge
            variant="outline"
            className="text-[9px] bg-amber-400/15 text-amber-300 border-amber-400/30 gap-1"
          >
            <Bot className="w-2.5 h-2.5" />
            <span>Orbit Answer</span>
          </Badge>
          <span className="text-[11px] font-medium text-white truncate max-w-[300px]">
            &ldquo;{aiAnswer.question}&rdquo;
          </span>
        </div>

        <div className="flex items-center space-x-1">
          <div className="flex items-center space-x-0.5 bg-black/40 p-0.5 rounded-lg border border-white/[0.06]">
            {(["direct", "simple", "decision"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChangeViewMode(mode)}
                className={`px-1.5 py-0.5 text-[9px] rounded font-medium cursor-pointer ${
                  answerViewMode === mode
                    ? "bg-amber-400/20 text-amber-200"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {mode === "direct" ? "Direct" : mode === "simple" ? "Simple" : "Strategic"}
              </button>
            ))}
          </div>

          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => onToggleTts(activeText, ASK_ORBIT_TTS_MESSAGE_ID)}
            className="text-neutral-400 hover:text-amber-300 h-5 w-5 rounded"
            title="Speak Answer"
          >
            <Volume2 className="w-3 h-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={onClose}
            className="text-neutral-400 hover:text-white h-5 w-5 rounded"
          >
            ✕
          </Button>
        </div>
      </div>

      <div className="text-xs text-neutral-200 leading-relaxed">
        <AnswerContent content={activeText} />
      </div>

      <AnswerSourceList answer={aiAnswer} />
    </div>
  );
}

