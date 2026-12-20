import { useState, useRef, useCallback } from "react";
import { dbService, type StoryClusterWithArticles } from "@/services/dbService";
import {
  VIEW_CACHE_TTL_MS,
  type NewsFilterCategory,
  type NewsRegion,
  type SortMode,
} from "../../shared";

interface UseAIStoriesOptions {
  newsFilter: NewsFilterCategory;
  newsRegion: NewsRegion;
  sortMode: SortMode;
  onStatus?: (message: string) => void;
}

export function useAIStories({
  newsFilter,
  newsRegion,
  sortMode,
  onStatus,
}: UseAIStoriesOptions) {
  const [stories, setStories] = useState<StoryClusterWithArticles[]>([]);
  const [isLoadingStories, setIsLoadingStories] = useState(true);
  const [storiesError, setStoriesError] = useState<string | null>(null);
  const [isProcessingAi, setIsProcessingAi] = useState(false);

  const storiesCache = useRef(
    new Map<string, { data: StoryClusterWithArticles[]; fetchedAt: number }>(),
  );
  const storiesRequestId = useRef(0);

  const loadStories = useCallback(
    async (forceRefresh = false) => {
      const requestId = ++storiesRequestId.current;
      const categoryKey = newsFilter === "all" ? "all" : newsFilter;
      const key = `${newsRegion}:${categoryKey}:${sortMode}`;
      const cached = storiesCache.current.get(key);
      if (cached) {
        setStories(cached.data);
        setIsLoadingStories(false);
        if (!forceRefresh && Date.now() - cached.fetchedAt < VIEW_CACHE_TTL_MS) return;
      } else if (storiesCache.current.size === 0) {
        setIsLoadingStories(true);
      }
      setStoriesError(null);
      try {
        const cat = newsFilter === "all" ? undefined : newsFilter;
        const data = forceRefresh
          ? await dbService.processNewsIntelligence(cat, 30, true)
          : await dbService.getAiStories(
              cat,
              undefined,
              sortMode === "importance" ? "importance" : undefined,
              20,
            );

        const inRegion = (story: StoryClusterWithArticles) =>
          newsRegion === "world"
            ? !story.articles.some((article) => article.publisher?.startsWith("India: "))
            : story.articles.some((article) => article.publisher?.startsWith("India: "));
        const regionalData = data.filter(inRegion);

        let result = regionalData;
        if (regionalData.length === 0 && !forceRefresh) {
          const processed = await dbService.processNewsIntelligence(cat, 30, false);
          result = processed.filter(inRegion);
        }
        storiesCache.current.set(key, { data: result, fetchedAt: Date.now() });
        if (requestId === storiesRequestId.current) setStories(result);
      } catch (err) {
        if (requestId === storiesRequestId.current) {
          setStoriesError(
            err instanceof Error ? err.message : "Failed to load AI story clusters.",
          );
        }
      } finally {
        if (requestId === storiesRequestId.current) setIsLoadingStories(false);
      }
    },
    [newsFilter, newsRegion, sortMode],
  );

  const handleProcessAiIntelligence = useCallback(async () => {
    if (isProcessingAi) return;
    setIsProcessingAi(true);
    setStoriesError(null);
    try {
      await loadStories(true);
      onStatus?.("AI Intelligence clusters updated");
    } catch (err) {
      setStoriesError(
        err instanceof Error ? err.message : "Failed to update AI intelligence clusters.",
      );
    } finally {
      setIsProcessingAi(false);
    }
  }, [isProcessingAi, loadStories, onStatus]);

  const invalidateStoriesCache = useCallback(() => {
    for (const [key, value] of storiesCache.current) {
      storiesCache.current.set(key, { ...value, fetchedAt: 0 });
    }
  }, []);

  return {
    stories,
    isLoadingStories,
    storiesError,
    isProcessingAi,
    loadStories,
    handleProcessAiIntelligence,
    invalidateStoriesCache,
  };
}

