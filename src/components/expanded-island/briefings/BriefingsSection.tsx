import { AlertTriangle, BookOpen, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Briefing } from "@/services/dbService";
import type { AccentThemeConfig } from "@/utils/accentThemes";
import {
  BRIEFING_TTS_MESSAGE_ID,
  formatRelativeTime,
  type BriefingDuration,
  type BriefingType,
} from "../shared";
import { BriefingToolbar } from "./components/BriefingToolbar";
import { BriefingArchiveBar } from "./components/BriefingArchiveBar";
import { renderBriefing } from "./utils/renderBriefing";

interface BriefingsSectionProps {
  accent: AccentThemeConfig;
  briefings: Briefing[];
  briefingsError: string | null;
  selectedBriefingType: BriefingType;
  onChangeType: (type: BriefingType) => void;
  selectedBriefingLength: BriefingDuration;
  onChangeLength: (length: BriefingDuration) => void;
  isGeneratingBriefing: boolean;
  activeBriefing: Briefing | null;
  onSelectBriefing: (briefing: Briefing) => void;
  onGenerateBriefing: () => void;
  onToggleTts: (text: string, msgId: number) => void;
}

export function BriefingsSection({
  accent,
  briefings,
  briefingsError,
  selectedBriefingType,
  onChangeType,
  selectedBriefingLength,
  onChangeLength,
  isGeneratingBriefing,
  activeBriefing,
  onSelectBriefing,
  onGenerateBriefing,
  onToggleTts,
}: BriefingsSectionProps) {
  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-2.5">
      <BriefingToolbar
        accent={accent}
        selectedBriefingType={selectedBriefingType}
        onChangeType={onChangeType}
        selectedBriefingLength={selectedBriefingLength}
        onChangeLength={onChangeLength}
        isGenerating={isGeneratingBriefing}
        onGenerate={onGenerateBriefing}
      />

      {briefingsError && (
        <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-300 flex items-center gap-2 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span className="flex-1">{briefingsError}</span>
        </div>
      )}

      <BriefingArchiveBar
        briefings={briefings}
        activeBriefingId={activeBriefing?.id}
        onSelectBriefing={onSelectBriefing}
      />

      <div className="flex-1 overflow-y-auto pr-1 min-h-0 space-y-2">
        {activeBriefing ? (
          <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-3">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold text-amber-300 text-xs">{activeBriefing.title}</span>
              <div className="flex items-center space-x-2 text-neutral-400">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => onToggleTts(activeBriefing.summary, BRIEFING_TTS_MESSAGE_ID)}
                  className="text-neutral-400 hover:text-amber-300 h-5 w-5"
                  title="Read Briefing Aloud"
                >
                  <Volume2 className="w-3 h-3" />
                </Button>
                <span>{formatRelativeTime(activeBriefing.created_at)}</span>
              </div>
            </div>

            <div className="text-[13px] text-neutral-200 leading-relaxed space-y-2 font-sans">
              {renderBriefing(activeBriefing.summary)}
            </div>
          </div>
        ) : (
          <div className="h-44 flex flex-col items-center justify-center text-center p-4 rounded-2xl bg-white/[0.01] border border-white/[0.04] space-y-2">
            <BookOpen className="w-8 h-8 text-neutral-500 stroke-[1.2]" />
            <p className="text-xs font-medium text-white">No Briefings Generated Yet</p>
            <Button
              size="xs"
              disabled={isGeneratingBriefing}
              onClick={onGenerateBriefing}
              className="h-7 text-xs bg-amber-400 hover:bg-amber-300 text-neutral-950 font-semibold cursor-pointer"
            >
              Compile First Briefing
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

