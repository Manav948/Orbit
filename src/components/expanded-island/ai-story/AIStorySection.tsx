import { AlertTriangle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { StoryClusterWithArticles } from "@/services/dbService";
import type { AccentThemeConfig } from "@/utils/accentThemes";
import { StoryFilterBar } from "../filter-sort";
import type {
  ExplanationMode,
  NewsFilterCategory,
  NewsRegion,
  SortMode,
} from "../shared";
import { StoryClusterCard } from "./components/StoryClusterCard";
import { StorySkeletonList } from "./components/StorySkeletonList";

interface AIStorySectionProps {
  accent: AccentThemeConfig;
  stories: StoryClusterWithArticles[];
  isLoadingStories: boolean;
  storiesError: string | null;
  newsRegion: NewsRegion;
  onChangeRegion: (region: NewsRegion) => void;
  sortMode: SortMode;
  onChangeSortMode: (mode: SortMode) => void;
  newsFilter: NewsFilterCategory;
  onChangeNewsFilter: (filter: NewsFilterCategory) => void;
  explanationMode: ExplanationMode;
  onChangeExplanationMode: (mode: ExplanationMode) => void;
  onProcessAiIntelligence: () => void;
  onChatWithAssistant: (title: string) => void;
}

export function AIStorySection({
  accent,
  stories,
  isLoadingStories,
  storiesError,
  newsRegion,
  onChangeRegion,
  sortMode,
  onChangeSortMode,
  newsFilter,
  onChangeNewsFilter,
  explanationMode,
  onChangeExplanationMode,
  onProcessAiIntelligence,
  onChatWithAssistant,
}: AIStorySectionProps) {
  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-2.5">
      <StoryFilterBar
        newsRegion={newsRegion}
        onChangeRegion={onChangeRegion}
        sortMode={sortMode}
        onChangeSortMode={onChangeSortMode}
        newsFilter={newsFilter}
        onChangeNewsFilter={onChangeNewsFilter}
        explanationMode={explanationMode}
        onChangeExplanationMode={onChangeExplanationMode}
      />

      {storiesError && (
        <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-300 flex items-center gap-2 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span className="flex-1">{storiesError}</span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-0">
        {isLoadingStories ? (
          <StorySkeletonList />
        ) : stories.length > 0 ? (
          stories.map((story) => (
            <StoryClusterCard
              key={story.cluster.id}
              story={story}
              explanationMode={explanationMode}
              accent={accent}
              onChatWithAssistant={onChatWithAssistant}
            />
          ))
        ) : (
          <div className="h-44 flex flex-col items-center justify-center text-center p-4 rounded-2xl bg-white/[0.01] border border-white/[0.04] space-y-2">
            <Sparkles className="w-8 h-8 text-amber-400/80 stroke-[1.2]" />
            <p className="text-xs font-medium text-white">No AI Story Clusters Available</p>
            <Button
              variant="outline"
              size="xs"
              onClick={onProcessAiIntelligence}
              className={`h-7 text-xs ${accent.bgSubtle} border ${accent.borderSubtle} ${accent.textLight}`}
            >
              Generate AI Intelligence
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

