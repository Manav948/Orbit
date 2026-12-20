import { useState, useCallback } from "react";
import { dbService, type AiAnswer } from "@/services/dbService";
import { ttsService } from "@/services/ttsService";
import type { AnswerViewMode } from "../../shared";

interface UseAskOrbitOptions {
  onError: (message: string | null) => void;
}

export function useAskOrbit({ onError }: UseAskOrbitOptions) {
  const [isAskingAi, setIsAskingAi] = useState(false);
  const [aiAnswer, setAiAnswer] = useState<AiAnswer | null>(null);
  const [answerViewMode, setAnswerViewMode] = useState<AnswerViewMode>("direct");

  const askQuestion = useCallback(
    async (query: string, speakResponse = false) => {
      const text = query.trim();
      if (!text || isAskingAi) return;
      setIsAskingAi(true);
      setAiAnswer(null);
      onError(null);
      try {
        const answer = await dbService.askQuestion(text);
        setAiAnswer(answer);
        setAnswerViewMode("direct");
        if (speakResponse || ttsService.isAutoSpeakEnabled()) {
          ttsService.speak(answer.answer);
        }
      } catch (err) {
        onError(err instanceof Error ? err.message : "Ask Orbit failed.");
      } finally {
        setIsAskingAi(false);
      }
    },
    [isAskingAi, onError],
  );

  const clearAnswer = useCallback(() => setAiAnswer(null), []);

  return {
    isAskingAi,
    aiAnswer,
    answerViewMode,
    setAnswerViewMode,
    askQuestion,
    clearAnswer,
  };
}

