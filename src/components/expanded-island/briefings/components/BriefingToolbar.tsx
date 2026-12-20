import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AccentThemeConfig } from "@/utils/accentThemes";
import {
  BRIEFING_TYPE_OPTIONS,
  type BriefingDuration,
  type BriefingType,
} from "../../shared";

interface BriefingToolbarProps {
  accent: AccentThemeConfig;
  selectedBriefingType: BriefingType;
  onChangeType: (type: BriefingType) => void;
  selectedBriefingLength: BriefingDuration;
  onChangeLength: (length: BriefingDuration) => void;
  isGenerating: boolean;
  onGenerate: () => void;
}

export function BriefingToolbar({
  accent,
  selectedBriefingType,
  onChangeType,
  selectedBriefingLength,
  onChangeLength,
  isGenerating,
  onGenerate,
}: BriefingToolbarProps) {
  return (
    <div className="flex items-center justify-between shrink-0 gap-2 pb-1">
      <div className="flex items-center space-x-1 overflow-x-auto no-scrollbar">
        {BRIEFING_TYPE_OPTIONS.map((type) => (
          <button
            key={type.id}
            type="button"
            onClick={() => onChangeType(type.id)}
            className={`px-2 py-1 text-[10px] rounded-lg font-medium transition-all cursor-pointer ${
              selectedBriefingType === type.id
                ? `${accent.bgSubtle} ${accent.textLight} border ${accent.borderSubtle}`
                : "text-neutral-400 hover:text-white bg-white/[0.02]"
            }`}
          >
            {type.label}
          </button>
        ))}
      </div>

      <div className="flex items-center space-x-1.5 shrink-0">
        <Select
          value={selectedBriefingLength}
          onValueChange={(value) => {
            if (value !== null) onChangeLength(value as BriefingDuration);
          }}
        >
          <SelectTrigger className="h-6 rounded-lg border-white/[0.1] bg-black/60 px-2 text-[10px] text-neutral-300">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="border-border bg-popover text-popover-foreground">
            <SelectItem value="short">Short (2m)</SelectItem>
            <SelectItem value="standard">Standard (5m)</SelectItem>
            <SelectItem value="detailed">Detailed (10m)</SelectItem>
          </SelectContent>
        </Select>

        <Button
          size="xs"
          disabled={isGenerating}
          onClick={onGenerate}
          className="h-6 text-[10px] px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-neutral-950 font-semibold gap-1 cursor-pointer"
        >
          <Sparkles className={`w-3 h-3 ${isGenerating ? "animate-spin" : ""}`} />
          <span>{isGenerating ? "Compiling..." : "Generate"}</span>
        </Button>
      </div>
    </div>
  );
}

