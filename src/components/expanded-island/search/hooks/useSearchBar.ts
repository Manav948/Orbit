import { useState, useRef, useCallback, type FormEvent } from "react";
import { voiceService } from "@/services/voiceService";
import type { IslandViewMode } from "../../shared";

interface UseSearchBarOptions {
  activeView: IslandViewMode;
  onAskOrbit: (query: string, speakResponse?: boolean) => Promise<void>;
  onSearchNews: () => void;
  onClearAnswer: () => void;
  onError: (message: string) => void;
}

export function useSearchBar({
  activeView,
  onAskOrbit,
  onSearchNews,
  onClearAnswer,
  onError,
}: UseSearchBarOptions) {
  const [searchQuery, setSearchQuery] = useState("");
  const [micActive, setMicActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      const query = searchQuery.trim();
      if (!query) return;

      if (activeView === "news") {
        onSearchNews();
        return;
      }

      await onAskOrbit(query);
    },
    [activeView, onAskOrbit, onSearchNews, searchQuery],
  );

  const handleClear = useCallback(() => {
    setSearchQuery("");
    onClearAnswer();
    inputRef.current?.focus();
  }, [onClearAnswer]);

  const handleMicSearch = useCallback(async () => {
    if (micActive) {
      voiceService.stopListening();
      setMicActive(false);
    } else {
      setMicActive(true);
      const started = await voiceService.startListening(
        (transcript) => {
          setSearchQuery(transcript);
          if (activeView !== "news") {
            void onAskOrbit(transcript, true);
          }
        },
        (err) => {
          onError(err);
          if (
            err.startsWith("Automatic silence detection is unavailable") ||
            err.startsWith("Automatic stop unavailable:")
          ) {
            return;
          }
          setMicActive(false);
        },
        () => setMicActive(false),
        { autoStopAfterSilenceMs: 1800 },
      );
      if (!started) setMicActive(false);
    }
  }, [activeView, micActive, onAskOrbit, onError]);

  return {
    searchQuery,
    setSearchQuery,
    micActive,
    inputRef,
    handleSubmit,
    handleClear,
    handleMicSearch,
  };
}

