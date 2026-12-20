import { useState } from "react";
import type { StoryClusterWithArticles } from "@/services/dbService";
import type { AccentThemeConfig } from "@/utils/accentThemes";
import type { HomeDetail, IslandViewMode, NewsFilterCategory } from "../shared";
import { QuickToolsGrid } from "./components/QuickToolsGrid";
import { DailyBriefingCard } from "./components/DailyBriefingCard";
import { SystemStatusCard } from "./components/SystemStatusCard";

interface HomeSectionProps {
  accent: AccentThemeConfig;
  briefingsCount: number;
  quotesCount: number;
  topStory?: StoryClusterWithArticles;
  isLoadingStories: boolean;
  onNavigateView: (view: IslandViewMode) => void;
  onSelectNewsCategory: (category: NewsFilterCategory) => void;
}

export function HomeSection({
  accent,
  briefingsCount,
  quotesCount,
  topStory,
  isLoadingStories,
  onNavigateView,
  onSelectNewsCategory,
}: HomeSectionProps) {
  const [homeDetail, setHomeDetail] = useState<HomeDetail>("briefing");

  return (
    <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5">
      <QuickToolsGrid
        accent={accent}
        homeDetail={homeDetail}
        briefingsCount={briefingsCount}
        quotesCount={quotesCount}
        onNavigateView={onNavigateView}
        onSelectNewsCategory={onSelectNewsCategory}
        onSelectSystemDetail={() => setHomeDetail("system")}
      />

      {homeDetail === "briefing" && (
        <DailyBriefingCard
          accent={accent}
          topStory={topStory}
          isLoadingStories={isLoadingStories}
          onOpenBriefings={() => onNavigateView("briefings")}
        />
      )}

      {homeDetail === "system" && <SystemStatusCard />}
    </div>
  );
}

