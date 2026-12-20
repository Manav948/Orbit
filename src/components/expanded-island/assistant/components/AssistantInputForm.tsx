import type { FormEvent } from "react";
import { CornerDownLeft, Mic, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { AccentThemeConfig } from "@/utils/accentThemes";

interface AssistantInputFormProps {
  accent: AccentThemeConfig;
  value: string;
  onChange: (value: string) => void;
  isSending: boolean;
  micActive: boolean;
  onSubmit: (e: FormEvent) => void;
  onMicClick: () => void;
}

export function AssistantInputForm({
  accent,
  value,
  onChange,
  isSending,
  micActive,
  onSubmit,
  onMicClick,
}: AssistantInputFormProps) {
  return (
    <form
      onSubmit={onSubmit}
      className={`group flex items-center bg-white/[0.03] border border-white/[0.08] hover:border-white/[0.14] rounded-2xl px-3 py-1.5 shadow-inner shrink-0 ${accent.ring}`}
    >
      <Input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Ask Orbit or click the microphone to speak..."
        className="h-7 border-0 bg-transparent px-0 py-0 text-xs font-medium text-white placeholder:text-neutral-500 focus-visible:ring-0 shadow-none flex-1"
      />

      <div className="flex items-center space-x-1 shrink-0 ml-2">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={onMicClick}
                className={`rounded-lg transition-all ${
                  micActive
                    ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40 animate-pulse"
                    : "text-neutral-400 hover:text-white hover:bg-white/[0.06]"
                }`}
              />
            }
          >
            <Mic className="w-3 h-3" />
          </TooltipTrigger>
          <TooltipContent side="top">
            Speak a question, open LinkedIn/YouTube, or search for a song
          </TooltipContent>
        </Tooltip>

        <Button
          type="submit"
          variant="ghost"
          size="icon-xs"
          disabled={!value.trim() || isSending}
          className="text-neutral-400 hover:text-white hover:bg-white/[0.06] rounded-lg disabled:opacity-40"
        >
          {isSending ? (
            <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
          ) : (
            <CornerDownLeft className="w-3 h-3" />
          )}
        </Button>
      </div>
    </form>
  );
}

