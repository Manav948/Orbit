import { useState, useCallback, useEffect } from "react";
import { dbService } from "@/services/dbService";
import type { DateFilter } from "@/components/DynamicIsland/marketFormatters";
import type {
  ExplanationMode,
  NewsFilterCategory,
  NewsRegion,
  SortMode,
} from "../../shared";

export function useNewsFilters() {
  const [newsFilter, setNewsFilter] = useState<NewsFilterCategory>("all");
  const [newsRegion, setNewsRegion] = useState<NewsRegion>("world");
  const [explanationMode, setExplanationMode] = useState<ExplanationMode>("simple");
  const [publishers, setPublishers] = useState<string[]>([]);
  const [publisherFilter, setPublisherFilter] = useState<string>("all");
  const [sortMode, setSortMode] = useState<SortMode>("latest");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");

  const loadPublishers = useCallback(async () => {
    try {
      const list = await dbService.getPublishers();
      setPublishers(list);
    } catch {
      // non-critical
    }
  }, []);

  useEffect(() => {
    void loadPublishers();
  }, [loadPublishers]);

  const activeFiltersCount =
    (publisherFilter !== "all" ? 1 : 0) +
    (sortMode !== "latest" ? 1 : 0) +
    (dateFilter !== "all" ? 1 : 0);

  const resetNewsFilters = useCallback(() => {
    setPublisherFilter("all");
    setSortMode("latest");
    setDateFilter("all");
  }, []);

  return {
    newsFilter,
    setNewsFilter,
    newsRegion,
    setNewsRegion,
    explanationMode,
    setExplanationMode,
    publishers,
    publisherFilter,
    setPublisherFilter,
    sortMode,
    setSortMode,
    dateFilter,
    setDateFilter,
    activeFiltersCount,
    resetNewsFilters,
  };
}

