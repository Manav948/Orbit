import { ArrowDownUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  FILTER_TABS,
  type ExplanationMode,
  type NewsFilterCategory,
  type NewsRegion,
  type SortMode,
} from "../../shared";

interface StoryFilterBarProps {
  newsRegion: NewsRegion;
  onChangeRegion: (region: NewsRegion) => void;
  sortMode: SortMode;
  onChangeSortMode: (mode: SortMode) => void;
  newsFilter: NewsFilterCategory;
  onChangeNewsFilter: (filter: NewsFilterCategory) => void;
  explanationMode: ExplanationMode;
  onChangeExplanationMode: (mode: ExplanationMode) => void;
}

export function StoryFilterBar({
  newsRegion,
  onChangeRegion,
  sortMode,
  onChangeSortMode,
  newsFilter,
  onChangeNewsFilter,
  explanationMode,
  onChangeExplanationMode,
}: StoryFilterBarProps) {
  return (
    <div className="flex shrink-0 flex-col gap-1.5 pb-1">
      <div className="flex items-center justify-between gap-2">
        <div
          role="group"
          aria-label="News region"
          className="flex items-center gap-1 rounded-lg border border-border/70 bg-card/60 p-0.5"
        >
          {(["world", "india"] as NewsRegion[]).map((region) => (
            <Button
              key={region}
              variant={newsRegion === region ? "secondary" : "ghost"}
              size="xs"
              aria-pressed={newsRegion === region}
              onClick={() => {
                if (newsRegion === region) return;
                onChangeRegion(region);
              }}
              className={`h-6 px-2.5 text-[10px] rounded-md capitalize ${
                newsRegion === region
                  ? "bg-secondary text-foreground border border-border shadow-none"
                  : "text-muted-foreground"
              }`}
            >
              {region === "world" ? "World News" : "India News"}
            </Button>
          ))}
        </div>

        <div
          role="group"
          aria-label="Story sorting"
          className="flex items-center gap-0.5 rounded-lg border border-border/70 bg-card/60 p-0.5"
        >
          {(["latest", "importance"] as SortMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={sortMode === mode}
              onClick={() => onChangeSortMode(mode)}
              className={`flex h-6 items-center gap-1 rounded-md px-2 text-[10px] font-medium transition-colors cursor-pointer ${
                sortMode === mode
                  ? "bg-secondary text-foreground border border-border"
                  : "border border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {mode === "latest" ? <ArrowDownUp className="h-2.5 w-2.5" /> : null}
              <span>{mode === "latest" ? "Latest" : "Impact"}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto no-scrollbar">
          {FILTER_TABS.map((tab) => {
            const isSelected = newsFilter === tab.id;
            return (
              <Button
                key={tab.id}
                variant={isSelected ? "secondary" : "ghost"}
                size="xs"
                onClick={() => onChangeNewsFilter(tab.id)}
                className={`h-6 px-2 text-[10px] rounded-md shrink-0 transition-colors ${
                  isSelected
                    ? "bg-secondary text-foreground border border-border font-medium shadow-none"
                    : "text-muted-foreground hover:text-foreground hover:bg-white/[0.04]"
                }`}
              >
                {tab.label}
              </Button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Summary detail"
          className="flex shrink-0 items-center gap-0.5 rounded-lg border border-border/70 bg-card/60 p-0.5"
        >
          {(["simple", "detailed", "decision"] as ExplanationMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={explanationMode === mode}
              onClick={() => onChangeExplanationMode(mode)}
              className={`h-6 rounded-md px-2 text-[10px] font-medium transition-colors cursor-pointer ${
                explanationMode === mode
                  ? "bg-secondary text-foreground border border-border"
                  : "border border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {mode.charAt(0).toUpperCase() + mode.slice(1)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

