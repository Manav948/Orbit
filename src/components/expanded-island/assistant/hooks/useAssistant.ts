import { useState, useRef, useCallback, useEffect } from "react";
import {
  dbService,
  type Conversation,
  type ConversationMessage,
} from "@/services/dbService";
import { runApprovedDesktopCommand } from "@/services/desktopVoiceCommands";
import { voiceService } from "@/services/voiceService";
import { ttsService } from "@/services/ttsService";
import { VIEW_CACHE_TTL_MS } from "../../shared";

interface UseAssistantOptions {
  active: boolean;
  onError: (message: string) => void;
}

export function useAssistant({ active, onError }: UseAssistantOptions) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [assistantInput, setAssistantInput] = useState("");
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [assistantMicActive, setAssistantMicActive] = useState(false);

  const conversationsFetchedAt = useRef(0);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  const loadConversations = useCallback(
    async (forceRefresh = false) => {
      if (
        !forceRefresh &&
        conversationsFetchedAt.current > 0 &&
        Date.now() - conversationsFetchedAt.current < VIEW_CACHE_TTL_MS
      ) {
        return;
      }
      try {
        const list = await dbService.getConversations(20);
        setConversations(list);
        conversationsFetchedAt.current = Date.now();
        if (list.length > 0) {
          const targetId =
            activeConversationId && list.some((c) => c.id === activeConversationId)
              ? activeConversationId
              : list[0].id;
          setActiveConversationId(targetId);
          const msgs = await dbService.getConversationMessages(targetId);
          setMessages(msgs);
        } else {
          setMessages([]);
        }
      } catch (err) {
        console.warn("Failed to load conversations:", err);
      }
    },
    [activeConversationId],
  );

  useEffect(() => {
    if (active) {
      chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, active]);

  const sendAssistantMessage = useCallback(
    async (message: string, speakResponse = false) => {
      const text = message.trim();
      if (!text || isSendingMessage) return;

      setIsSendingMessage(true);
      setAssistantInput("");

      const tempUserMsg: ConversationMessage = {
        id: Date.now(),
        conversation_id: activeConversationId || 0,
        role: "user",
        content: text,
        created_at: "Just now",
      };
      setMessages((prev) => [...prev, tempUserMsg]);

      try {
        const desktopCommandReply = await runApprovedDesktopCommand(text);
        if (desktopCommandReply) {
          const assistantMsg: ConversationMessage = {
            id: Date.now() + 1,
            conversation_id: activeConversationId || 0,
            role: "assistant",
            content: desktopCommandReply,
            created_at: "Just now",
          };
          setMessages((prev) => [...prev, assistantMsg]);
          if (speakResponse) ttsService.speak(desktopCommandReply);
          return;
        }

        const reply = await dbService.sendAssistantMessage(
          text,
          activeConversationId || undefined,
        );
        setActiveConversationId(reply.conversation_id);

        const assistantMsg: ConversationMessage = {
          id: reply.message_id,
          conversation_id: reply.conversation_id,
          role: "assistant",
          content: reply.content,
          sources_json: reply.sources.length > 0 ? JSON.stringify(reply.sources) : undefined,
          created_at: reply.created_at,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        await loadConversations();

        const hasAssistantAnswer =
          reply.model !== "error-fallback" && reply.model !== "local-preview";
        if (hasAssistantAnswer && (speakResponse || ttsService.isAutoSpeakEnabled())) {
          ttsService.speak(reply.content);
        }
      } catch (err) {
        const errMsg: ConversationMessage = {
          id: Date.now() + 1,
          conversation_id: activeConversationId || 0,
          role: "assistant",
          content: `Error: ${
            err instanceof Error
              ? err.message
              : "Assistant response failed. Check Settings > Multi-Provider AI."
          }`,
          created_at: "Just now",
        };
        setMessages((prev) => [...prev, errMsg]);
      } finally {
        setIsSendingMessage(false);
      }
    },
    [activeConversationId, isSendingMessage, loadConversations],
  );

  const handleSelectConversation = useCallback(async (id: number) => {
    setActiveConversationId(id);
    try {
      const msgs = await dbService.getConversationMessages(id);
      setMessages(msgs);
    } catch {
      // ignore
    }
  }, []);

  const handleNewConversation = useCallback(() => {
    setActiveConversationId(null);
    setMessages([]);
    setAssistantInput("");
  }, []);

  const handleDeleteConversation = useCallback(
    async (id: number, e: React.MouseEvent) => {
      e.stopPropagation();
      try {
        await dbService.deleteConversation(id);
        if (activeConversationId === id) {
          handleNewConversation();
        }
        await loadConversations();
      } catch {
        // ignore
      }
    },
    [activeConversationId, handleNewConversation, loadConversations],
  );

  const handleMicAssistant = useCallback(async () => {
    if (assistantMicActive) {
      voiceService.stopListening();
      setAssistantMicActive(false);
    } else {
      setAssistantMicActive(true);
      const started = await voiceService.startListening(
        (transcript) => {
          setAssistantInput(transcript);
          void sendAssistantMessage(transcript, true);
        },
        (err) => {
          onError(err);
          if (
            err.startsWith("Automatic silence detection is unavailable") ||
            err.startsWith("Automatic stop unavailable:")
          ) {
            return;
          }
          setAssistantMicActive(false);
        },
        () => setAssistantMicActive(false),
        { autoStopAfterSilenceMs: 1800 },
      );
      if (!started) setAssistantMicActive(false);
    }
  }, [assistantMicActive, onError, sendAssistantMessage]);

  return {
    conversations,
    activeConversationId,
    messages,
    assistantInput,
    setAssistantInput,
    isSendingMessage,
    assistantMicActive,
    chatBottomRef,
    loadConversations,
    sendAssistantMessage,
    handleSelectConversation,
    handleNewConversation,
    handleDeleteConversation,
    handleMicAssistant,
  };
}
