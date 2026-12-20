import type { RefObject } from "react";
import { ArrowUpRight, Bot, CheckCircle2, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnswerContent } from "@/components/DynamicIsland/AnswerContent";
import type { Article, ConversationMessage } from "@/services/dbService";
import { openSafeUrl } from "../../shared";

interface AssistantMessageListProps {
  messages: ConversationMessage[];
  playingMessageId: number | null;
  chatBottomRef: RefObject<HTMLDivElement | null>;
  onSelectPrompt: (prompt: string) => void;
  onToggleTts: (text: string, msgId: number) => void;
}

const STARTER_PROMPTS = [
  "What happened in AI this week?",
  "Summarize recent tech earnings",
  "Why are chip stocks moving?",
];

export function AssistantMessageList({
  messages,
  playingMessageId,
  chatBottomRef,
  onSelectPrompt,
  onToggleTts,
}: AssistantMessageListProps) {
  return (
    <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-0">
      {messages.length === 0 ? (
        <div className="h-44 flex flex-col items-center justify-center text-center p-4 rounded-2xl bg-white/[0.01] border border-white/[0.04] space-y-2">
          <Bot className="w-8 h-8 text-sky-400 stroke-[1.2]" />
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-white">Ask Orbit</p>
            <p className="text-[10px] text-neutral-400 max-w-sm">
              Ask about recent news, current events, technology & AI breakthroughs, or company stock data.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 justify-center pt-1">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onSelectPrompt(prompt)}
                className="px-2 py-1 text-[9px] rounded-lg bg-white/[0.03] hover:bg-white/[0.08] text-neutral-300 border border-white/[0.06] cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      ) : (
        messages.map((m) => {
          const isUser = m.role === "user";
          let sources: Article[] = [];
          if (m.sources_json) {
            try {
              const parsed = JSON.parse(m.sources_json);
              if (Array.isArray(parsed)) sources = parsed;
            } catch {
              sources = [];
            }
          }

          return (
            <div
              key={m.id}
              className={`flex flex-col ${isUser ? "items-end" : "items-start"} space-y-1`}
            >
              <div
                className={`max-w-[85%] p-3 rounded-2xl text-xs leading-relaxed ${
                  isUser
                    ? "bg-white/[0.08] border border-white/[0.12] text-white rounded-br-sm"
                    : "bg-card border border-border text-card-foreground rounded-bl-sm space-y-2"
                }`}
              >
                {isUser ? (
                  <div className="whitespace-pre-wrap">{m.content}</div>
                ) : (
                  <AnswerContent content={m.content} />
                )}

                {sources.length > 0 && (
                  <div className="pt-2 border-t border-white/[0.06] space-y-1">
                    <span className="text-[9px] text-neutral-400 flex items-center gap-1 font-semibold uppercase tracking-wider">
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                      Grounded in Verified Dispatches:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {sources.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => openSafeUrl(s.article_url)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.04] hover:bg-white/[0.08] text-[9px] text-amber-300 border border-white/[0.06] cursor-pointer"
                        >
                          <span>{s.publisher || "Source"}</span>
                          <ArrowUpRight className="w-2.5 h-2.5 opacity-60" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!isUser && (
                  <div className="flex items-center justify-between pt-1 text-[9px] text-neutral-500">
                    <span className="italic">Distinguishes verified news from AI reasoning</span>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => onToggleTts(m.content, m.id)}
                      className="text-neutral-400 hover:text-amber-300 h-5 w-5"
                      title={playingMessageId === m.id ? "Stop Speech" : "Read Aloud"}
                    >
                      {playingMessageId === m.id ? (
                        <Square className="w-2.5 h-2.5 text-rose-400" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          );
        })
      )}
      <div ref={chatBottomRef} />
    </div>
  );
}

