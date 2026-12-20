import { ChevronRight } from "lucide-react";
import type { Briefing } from "@/services/dbService";

interface BriefingArchiveBarProps {
  briefings: Briefing[];
  activeBriefingId: number | undefined;
  onSelectBriefing: (briefing: Briefing) => void;
}

export function BriefingArchiveBar({
  briefings,
  activeBriefingId,
  onSelectBriefing,
}: BriefingArchiveBarProps) {
  if (briefings.length <= 1) return null;

  return (
    <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 text-[10px] shrink-0 no-scrollbar">
      <span className="text-neutral-500 text-[9px] shrink-0">Archive:</span>
      {briefings.map((b) => (
        <button
          key={b.id}
          type="button"
          onClick={() => onSelectBriefing(b)}
          className={`px-2 py-0.5 rounded-md text-[9px] truncate max-w-[150px] cursor-pointer transition-all flex items-center gap-1 ${
            activeBriefingId === b.id
              ? "bg-amber-400/20 text-amber-200 border border-amber-400/30"
              : "bg-white/[0.03] text-neutral-400 hover:text-white border border-white/[0.05]"
          }`}
        >
          <ChevronRight className="w-2.5 h-2.5 opacity-60 shrink-0" />
          <span className="truncate">{b.title}</span>
        </button>
      ))}
    </div>
  );
}

