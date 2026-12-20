import { AlertTriangle, Newspaper } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DateFilter } from "@/components/DynamicIsland/marketFormatters";
import type { Article } from "@/services/dbService";
import type { AccentThemeConfig } from "@/utils/accentThemes";
import { FilterSortSection } from "../filter-sort";
import type { NewsFilterCategory, SortMode } from "../shared";
import { ArticleCard } from "./components/ArticleCard";

interface NewsSectionProps {
  accent: AccentThemeConfig;
  articles: Article[];
  isLoadingArticles: boolean;
  articlesError: string | null;
  hasMoreArticles: boolean;
  isLoadingMore: boolean;
  isSyncing: boolean;
  newsFilter: NewsFilterCategory;
  onChangeNewsFilter: (filter: NewsFilterCategory) => void;
  publishers: string[];
  publisherFilter: string;
  onChangePublisherFilter: (publisher: string) => void;
  dateFilter: DateFilter;
  onChangeDateFilter: (date: DateFilter) => void;
  sortMode: SortMode;
  onToggleSortMode: () => void;
  activeFiltersCount: number;
  onClearFilters: () => void;
  onLoadMore: () => void;
  onManualSync: () => void;
}

export function NewsSection({
  accent,
  articles,
  isLoadingArticles,
  articlesError,
  hasMoreArticles,
  isLoadingMore,
  isSyncing,
  newsFilter,
  onChangeNewsFilter,
  publishers,
  publisherFilter,
  onChangePublisherFilter,
  dateFilter,
  onChangeDateFilter,
  sortMode,
  onToggleSortMode,
  activeFiltersCount,
  onClearFilters,
  onLoadMore,
  onManualSync,
}: NewsSectionProps) {
  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-2">
      <FilterSortSection
        accent={accent}
        newsFilter={newsFilter}
        onChangeNewsFilter={onChangeNewsFilter}
        publishers={publishers}
        publisherFilter={publisherFilter}
        onChangePublisherFilter={onChangePublisherFilter}
        dateFilter={dateFilter}
        onChangeDateFilter={onChangeDateFilter}
        sortMode={sortMode}
        onToggleSortMode={onToggleSortMode}
        activeFiltersCount={activeFiltersCount}
        onClearFilters={onClearFilters}
      />

      {articlesError && !isLoadingArticles && (
        <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-300 flex items-center gap-2 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span className="flex-1">{articlesError}</span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-0">
        {isLoadingArticles ? (
          <div className="space-y-2 py-2">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="p-3 rounded-2xl bg-white/[0.02] border border-white/[0.04] animate-pulse space-y-1.5"
              >
                <div className="h-3 w-32 bg-white/[0.08] rounded" />
                <div className="h-4 w-full bg-white/[0.05] rounded" />
              </div>
            ))}
          </div>
        ) : articles.length > 0 ? (
          <>
            {articles.map((art) => (
              <ArticleCard key={art.id} article={art} />
            ))}

            {hasMoreArticles && (
              <button
                type="button"
                onClick={onLoadMore}
                disabled={isLoadingMore}
                className="w-full py-2 text-[10px] rounded-xl border border-white/[0.06] hover:border-white/[0.12] hover:bg-white/[0.03] text-neutral-400 hover:text-white transition-all cursor-pointer"
              >
                {isLoadingMore ? "Loading more dispatches..." : "Load more dispatches"}
              </button>
            )}
          </>
        ) : (
          <div className="h-44 flex flex-col items-center justify-center text-center p-4 rounded-2xl bg-white/[0.01] border border-white/[0.04] space-y-2">
            <Newspaper className="w-8 h-8 text-neutral-500 stroke-[1.2]" />
            <p className="text-xs font-medium text-white">No articles found in this stream</p>
            <Button
              variant="outline"
              size="xs"
              disabled={isSyncing}
              onClick={onManualSync}
              className={`h-7 text-xs ${accent.bgSubtle} border ${accent.borderSubtle} ${accent.textLight}`}
            >
              Sync Feeds Now
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

