import type { ChangeEvent, FormEvent, RefObject } from "react";
import { Search, Mic, X, CornerDownLeft, RefreshCw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import type { AccentThemeConfig } from "@/utils/accentThemes";
import type { IslandViewMode } from "../shared";

interface SearchSectionProps {
  activeView: IslandViewMode;
  accent: AccentThemeConfig;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  micActive: boolean;
  isAskingAi: boolean;
  onSubmit: (e: FormEvent) => void;
  onClear: () => void;
  onMicClick: () => void;
}

export function SearchSection({
  activeView,
  accent,
  searchQuery,
  onSearchQueryChange,
  inputRef,
  micActive,
  isAskingAi,
  onSubmit,
  onClear,
  onMicClick,
}: SearchSectionProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="group relative flex items-center bg-background border border-input hover:border-foreground/30 focus-within:border-ring rounded-[6px] px-3 py-1.5 transition-colors duration-150 shrink-0"
    >
      <Search
        className={`w-3.5 h-3.5 text-neutral-400 group-focus-within:${accent.text} mr-2.5 shrink-0 transition-colors`}
      />

      <Input
        ref={inputRef}
        type="text"
        value={searchQuery}
        onChange={(e: ChangeEvent<HTMLInputElement>) => onSearchQueryChange(e.target.value)}
        placeholder={
          activeView === "news"
            ? "Search raw dispatches by keyword or publisher..."
            : "Ask Orbit (e.g. Why did NVIDIA decline? What happened in AI?)..."
        }
        className="h-7 border-0 bg-transparent px-0 py-0 text-xs font-medium text-white placeholder:text-neutral-500 focus-visible:ring-0 focus-visible:border-0 shadow-none"
      />

      <div className="flex items-center space-x-1 shrink-0 ml-2">
        {searchQuery && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onClear}
            className="text-neutral-400 hover:text-white rounded-md"
          >
            <X className="w-3 h-3" />
          </Button>
        )}

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={onMicClick}
                className={`rounded-lg transition-all duration-200 ${
                  micActive
                    ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40 animate-pulse"
                    : "text-neutral-400 hover:text-white hover:bg-white/[0.06]"
                }`}
              />
            }
          >
            <Mic className="w-3 h-3" />
          </TooltipTrigger>
          <TooltipContent side="top">Voice Input</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="submit"
                variant="ghost"
                size="icon-xs"
                disabled={!searchQuery.trim() || isAskingAi}
                className="text-neutral-400 hover:text-white hover:bg-white/[0.06] rounded-lg disabled:opacity-40"
              />
            }
          >
            {isAskingAi ? (
              <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
            ) : (
              <CornerDownLeft className="w-3 h-3" />
            )}
          </TooltipTrigger>
          <TooltipContent side="top">Ask Orbit (Enter)</TooltipContent>
        </Tooltip>
      </div>
    </form>
  );
}

