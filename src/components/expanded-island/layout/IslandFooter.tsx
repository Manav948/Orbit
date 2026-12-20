import { ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import type { AccentThemeConfig } from "@/utils/accentThemes";

interface IslandFooterProps {
  storiesCount: number;
  conversationsCount: number;
  quotesCount: number;
  globalShortcut: string;
  accent: AccentThemeConfig;
  onCollapse: () => void;
}

export function IslandFooter({
  storiesCount,
  conversationsCount,
  quotesCount,
  globalShortcut,
  accent,
  onCollapse,
}: IslandFooterProps) {
  return (
    <>
      <Separator className="bg-white/[0.06]" />
      <div className="flex items-center justify-between px-5 py-2.5 bg-black/40 text-[10px] text-neutral-400 shrink-0">
        <div className="flex items-center space-x-2">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <span>
            {storiesCount} AI Stories • {conversationsCount} Chats • {quotesCount} Watchlist Assets
          </span>
        </div>

        <div className="flex items-center space-x-3">
          <span className="text-neutral-500">
            Shortcut:{" "}
            <kbd className={`px-1.5 py-0.5 rounded bg-white/[0.06] ${accent.textLight} font-mono text-[9px]`}>
              {globalShortcut}
            </kbd>
          </span>
          <Button
            variant="ghost"
            size="xs"
            onClick={onCollapse}
            className={`h-5 px-2 ${accent.textLight} hover:bg-white/[0.06] gap-1`}
          >
            <span>Collapse</span>
            <ChevronUp className="w-3 h-3" />
          </Button>
        </div>
      </div>
    </>
  );
}

