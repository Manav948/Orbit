import { useState, useRef, useCallback } from "react";
import { dbService, type Briefing } from "@/services/dbService";
import {
  VIEW_CACHE_TTL_MS,
  type BriefingDuration,
  type BriefingType,
} from "../../shared";

interface UseBriefingsOptions {
  onStatus?: (message: string) => void;
}

export function useBriefings({ onStatus }: UseBriefingsOptions = {}) {
  const [briefings, setBriefings] = useState<Briefing[]>([]);
  const [briefingsError, setBriefingsError] = useState<string | null>(null);
  const [selectedBriefingType, setSelectedBriefingType] = useState<BriefingType>("morning");
  const [selectedBriefingLength, setSelectedBriefingLength] =
    useState<BriefingDuration>("standard");
  const [isGeneratingBriefing, setIsGeneratingBriefing] = useState(false);
  const [activeBriefing, setActiveBriefing] = useState<Briefing | null>(null);

  const briefingsCache = useRef<{ data: Briefing[]; fetchedAt: number } | null>(null);

  const loadBriefings = useCallback(
    async (forceRefresh = false) => {
      const cached = briefingsCache.current;
      if (cached) {
        setBriefings(cached.data);
        if (cached.data.length > 0 && !activeBriefing) setActiveBriefing(cached.data[0]);
        if (!forceRefresh && Date.now() - cached.fetchedAt < VIEW_CACHE_TTL_MS) return;
      }
      setBriefingsError(null);
      try {
        const list = await dbService.getBriefings(undefined, undefined, 10);
        briefingsCache.current = { data: list, fetchedAt: Date.now() };
        setBriefings(list);
        if (list.length > 0 && !activeBriefing) {
          setActiveBriefing(list[0]);
        }
      } catch (err) {
        setBriefingsError(err instanceof Error ? err.message : "Failed to load briefings.");
      }
    },
    [activeBriefing],
  );

  const handleGenerateBriefing = useCallback(async () => {
    if (isGeneratingBriefing) return;
    setIsGeneratingBriefing(true);
    setBriefingsError(null);
    try {
      const briefing = await dbService.generateBriefing(
        selectedBriefingType,
        selectedBriefingLength,
      );
      setActiveBriefing(briefing);
      await loadBriefings();
      onStatus?.(`Generated ${briefing.title}`);
    } catch (err) {
      setBriefingsError(
        err instanceof Error ? err.message : "Failed to compile briefing. Check AI settings.",
      );
    } finally {
      setIsGeneratingBriefing(false);
    }
  }, [isGeneratingBriefing, loadBriefings, onStatus, selectedBriefingLength, selectedBriefingType]);

  const invalidateBriefingsCache = useCallback(() => {
    if (briefingsCache.current) {
      briefingsCache.current = { ...briefingsCache.current, fetchedAt: 0 };
    }
  }, []);

  return {
    briefings,
    briefingsError,
    selectedBriefingType,
    setSelectedBriefingType,
    selectedBriefingLength,
    setSelectedBriefingLength,
    isGeneratingBriefing,
    activeBriefing,
    setActiveBriefing,
    loadBriefings,
    handleGenerateBriefing,
    invalidateBriefingsCache,
  };
}

