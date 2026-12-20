import { BookOpen, ExternalLink } from "lucide-react";
import type { StoryClusterWithArticles } from "@/services/dbService";
import type { AccentThemeConfig } from "@/utils/accentThemes";
import { formatRelativeTime, getTodayLabel, openSafeUrl } from "../../shared";

interface DailyBriefingCardProps {
  accent: AccentThemeConfig;
  topStory?: StoryClusterWithArticles;
  isLoadingStories: boolean;
  onOpenBriefings: () => void;
}

export function DailyBriefingCard({
  accent,
  topStory,
  isLoadingStories,
  onOpenBriefings,
}: DailyBriefingCardProps) {
  return (
    <section
      className="rounded-[6px] border border-border bg-card px-3 py-2.5 shadow-sm ring-1 ring-foreground/5"
      aria-label="Daily briefing"
    >
      <div className="mb-1.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-card-foreground">
          <BookOpen className={`h-3 w-3 ${accent.text}`} />
          Daily Briefing
        </div>
        <span className="text-[9px] text-muted-foreground">{getTodayLabel()}</span>
      </div>
      {topStory ? (
        <>
          <button
            type="button"
            onClick={() => topStory.articles[0] && openSafeUrl(topStory.articles[0].article_url)}
            className="block max-w-full truncate text-left text-xs font-semibold text-card-foreground hover:underline focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {topStory.cluster.title}
          </button>
          <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-muted-foreground">
            {topStory.cluster.simple_summary || topStory.cluster.what_happened}
          </p>
          <div className="mt-1.5 flex items-center justify-between text-[9px] text-muted-foreground">
            <span>
              {topStory.articles[0]?.publisher || "Orbit news sources"} ·{" "}
              {formatRelativeTime(topStory.cluster.created_at)}
            </span>
            <button type="button" onClick={onOpenBriefings} className="text-foreground hover:underline">
              Read briefing <ExternalLink className="ml-0.5 inline h-2.5 w-2.5" />
            </button>
          </div>
        </>
      ) : (
        <p className="text-[9px] text-muted-foreground">
          {isLoadingStories
            ? "Preparing your latest briefing…"
            : "Sync news sources to prepare your first briefing."}
        </p>
      )}
    </section>
  );
}

