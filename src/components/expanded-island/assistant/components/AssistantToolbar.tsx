import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Conversation } from "@/services/dbService";

interface AssistantToolbarProps {
  conversations: Conversation[];
  activeConversationId: number | null;
  onNewConversation: () => void;
  onSelectConversation: (id: number) => void;
  onDeleteConversation: (id: number, e: React.MouseEvent) => void;
}

export function AssistantToolbar({
  conversations,
  activeConversationId,
  onNewConversation,
  onSelectConversation,
  onDeleteConversation,
}: AssistantToolbarProps) {
  return (
    <div className="flex items-center justify-between shrink-0 pb-1 gap-2">
      <div className="flex items-center space-x-2 truncate">
        <Button
          variant="outline"
          size="xs"
          onClick={onNewConversation}
          className="h-6 px-2 text-[10px] rounded-lg border-white/[0.1] hover:bg-white/[0.06] text-neutral-300 gap-1"
        >
          <Plus className="w-3 h-3 text-amber-400" />
          <span>New Chat</span>
        </Button>

        {conversations.length > 0 && (
          <Select
            value={activeConversationId ? String(activeConversationId) : ""}
            onValueChange={(value) => {
              if (value !== null) onSelectConversation(Number(value));
            }}
          >
            <SelectTrigger className="h-6 max-w-[200px] rounded-lg border-white/[0.1] bg-black/60 px-2 text-[10px] text-neutral-300">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="start" className="border-border bg-popover text-popover-foreground">
              {conversations.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <div className="flex items-center space-x-2 text-[10px] text-neutral-400">
        <span className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          Multi-Provider Assistant
        </span>
        {activeConversationId && (
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={(e) => onDeleteConversation(activeConversationId, e)}
            className="text-neutral-500 hover:text-rose-400 h-5 w-5"
            title="Delete Chat"
          >
            <Trash2 className="w-3 h-3" />
          </Button>
        )}
      </div>
    </div>
  );
}

