import { useState, useRef, useCallback } from "react";
import { dbService, type Article } from "@/services/dbService";
import {
  isWithinDateFilter,
  type DateFilter,
} from "@/components/DynamicIsland/marketFormatters";
import {
  PAGE_SIZE,
  VIEW_CACHE_TTL_MS,
  type NewsFilterCategory,
  type SortMode,
} from "../../shared";

interface UseNewsFeedOptions {
  newsFilter: NewsFilterCategory;
  publisherFilter: string;
  searchQuery: string;
  sortMode: SortMode;
  dateFilter: DateFilter;
}

export function useNewsFeed({
  newsFilter,
  publisherFilter,
  searchQuery,
  sortMode,
  dateFilter,
}: UseNewsFeedOptions) {
  const [articles, setArticles] = useState<Article[]>([]);
  const [isLoadingArticles, setIsLoadingArticles] = useState(true);
  const [articlesError, setArticlesError] = useState<string | null>(null);
  const [articleOffset, setArticleOffset] = useState(0);
  const [hasMoreArticles, setHasMoreArticles] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [totalArticleCount, setTotalArticleCount] = useState(0);

  const articlesCache = useRef(
    new Map<
      string,
      { data: Article[]; hasMore: boolean; nextOffset: number; fetchedAt: number }
    >(),
  );
  const articlesRequestId = useRef(0);

  const loadArticles = useCallback(
    async (reset = true, forceRefresh = false) => {
      const requestId = reset ? ++articlesRequestId.current : articlesRequestId.current;
      const cat = newsFilter === "all" ? "all" : newsFilter;
      const pub = publisherFilter === "all" ? "all" : publisherFilter;
      const query = searchQuery.trim();
      const key = `${cat}:${pub}:${query}:${sortMode}:${dateFilter}`;
      const cached = reset ? articlesCache.current.get(key) : undefined;
      if (cached) {
        setArticles(cached.data);
        setTotalArticleCount(cached.data.length);
        setArticleOffset(cached.nextOffset);
        setHasMoreArticles(cached.hasMore);
        setIsLoadingArticles(false);
        if (!forceRefresh && Date.now() - cached.fetchedAt < VIEW_CACHE_TTL_MS) return;
      } else if (reset && articlesCache.current.size === 0) {
        setIsLoadingArticles(true);
      }
      if (reset) {
        setArticlesError(null);
        setArticleOffset(0);
      } else {
        setIsLoadingMore(true);
      }
      try {
        const category = newsFilter === "all" ? undefined : newsFilter;
        const publisher = publisherFilter === "all" ? undefined : publisherFilter;
        const sq = query || undefined;
        const offset = reset ? 0 : articleOffset;
        const list = await dbService.getArticlesPaginated(
          category,
          publisher,
          sq,
          sortMode,
          PAGE_SIZE + 1,
          offset,
        );
        const hasMore = list.length > PAGE_SIZE;
        const page = hasMore ? list.slice(0, PAGE_SIZE) : list;
        const filtered = page.filter((a) =>
          isWithinDateFilter(a.published_at || a.fetched_at, dateFilter),
        );
        if (reset) {
          articlesCache.current.set(key, {
            data: filtered,
            hasMore,
            nextOffset: offset + page.length,
            fetchedAt: Date.now(),
          });
        }
        if (requestId === articlesRequestId.current) {
          if (reset) {
            setArticles(filtered);
            setTotalArticleCount(filtered.length);
          } else {
            const existing = articlesCache.current.get(key);
            const seenIds = new Set(existing?.data.map((article) => article.id) ?? []);
            const additions = filtered.filter((article) => !seenIds.has(article.id));
            const combined = [...(existing?.data ?? []), ...additions];
            articlesCache.current.set(key, {
              data: combined,
              hasMore,
              nextOffset: offset + page.length,
              fetchedAt: Date.now(),
            });
            setArticles(combined);
            setTotalArticleCount(combined.length);
          }
          setHasMoreArticles(hasMore);
          setArticleOffset(offset + page.length);
        }
      } catch (err) {
        if (requestId === articlesRequestId.current) {
          setArticlesError(err instanceof Error ? err.message : "Failed to load dispatches.");
        }
      } finally {
        if (requestId === articlesRequestId.current) {
          setIsLoadingArticles(false);
          setIsLoadingMore(false);
        }
      }
    },
    [newsFilter, publisherFilter, searchQuery, sortMode, dateFilter, articleOffset],
  );

  const handleLoadMore = useCallback(() => {
    if (!isLoadingMore && hasMoreArticles) {
      void loadArticles(false);
    }
  }, [hasMoreArticles, isLoadingMore, loadArticles]);

  const invalidateArticlesCache = useCallback(() => {
    for (const [key, value] of articlesCache.current) {
      articlesCache.current.set(key, { ...value, fetchedAt: 0 });
    }
  }, []);

  return {
    articles,
    isLoadingArticles,
    articlesError,
    hasMoreArticles,
    isLoadingMore,
    totalArticleCount,
    loadArticles,
    handleLoadMore,
    invalidateArticlesCache,
  };
}
