import { useState, useCallback } from "react";
import { ttsService } from "@/services/ttsService";

export function useTtsPlayback() {
  const [playingMessageId, setPlayingMessageId] = useState<number | null>(null);

  const toggleTts = useCallback(
    (text: string, msgId: number) => {
      if (playingMessageId === msgId) {
        ttsService.stop();
        setPlayingMessageId(null);
      } else {
        setPlayingMessageId(msgId);
        ttsService.speak(text, () => setPlayingMessageId(null));
      }
    },
    [playingMessageId],
  );

  return { playingMessageId, toggleTts };
}

