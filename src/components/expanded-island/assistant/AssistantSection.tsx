import type { FormEvent, RefObject } from "react";
import type { Conversation, ConversationMessage } from "@/services/dbService";
import type { AccentThemeConfig } from "@/utils/accentThemes";
import { AssistantToolbar } from "./components/AssistantToolbar";
import { AssistantMessageList } from "./components/AssistantMessageList";
import { AssistantInputForm } from "./components/AssistantInputForm";

interface AssistantSectionProps {
  accent: AccentThemeConfig;
  conversations: Conversation[];
  activeConversationId: number | null;
  messages: ConversationMessage[];
  assistantInput: string;
  onInputChange: (value: string) => void;
  isSendingMessage: boolean;
  assistantMicActive: boolean;
  playingMessageId: number | null;
  chatBottomRef: RefObject<HTMLDivElement | null>;
  onNewConversation: () => void;
  onSelectConversation: (id: number) => void;
  onDeleteConversation: (id: number, e: React.MouseEvent) => void;
  onSendMessage: (message: string) => Promise<void>;
  onMicClick: () => void;
  onToggleTts: (text: string, msgId: number) => void;
}

export function AssistantSection({
  accent,
  conversations,
  activeConversationId,
  messages,
  assistantInput,
  onInputChange,
  isSendingMessage,
  assistantMicActive,
  playingMessageId,
  chatBottomRef,
  onNewConversation,
  onSelectConversation,
  onDeleteConversation,
  onSendMessage,
  onMicClick,
  onToggleTts,
}: AssistantSectionProps) {
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSendMessage(assistantInput);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-2">
      <AssistantToolbar
        conversations={conversations}
        activeConversationId={activeConversationId}
        onNewConversation={onNewConversation}
        onSelectConversation={onSelectConversation}
        onDeleteConversation={onDeleteConversation}
      />

      <AssistantMessageList
        messages={messages}
        playingMessageId={playingMessageId}
        chatBottomRef={chatBottomRef}
        onSelectPrompt={onInputChange}
        onToggleTts={onToggleTts}
      />

      <AssistantInputForm
        accent={accent}
        value={assistantInput}
        onChange={onInputChange}
        isSending={isSendingMessage}
        micActive={assistantMicActive}
        onSubmit={handleSubmit}
        onMicClick={onMicClick}
      />
    </div>
  );
}

