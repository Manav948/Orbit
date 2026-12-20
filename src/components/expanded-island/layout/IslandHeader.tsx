import {
  Settings,
  X,
  ChevronUp,
  BookOpen,
  RefreshCw,
  Sparkles,
  Bot,
  Radio,
  TrendingUp,
  Activity,
} from "lucide-react";
import { OrbitLogo } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import type { AccentThemeConfig } from "@/utils/accentThemes";
import type { IslandViewMode } from "../shared";

interface IslandHeaderProps {
  activeView: IslandViewMode;
  onChangeView: (view: IslandViewMode) => void;
  accent: AccentThemeConfig;
  isSyncing: boolean;
  isProcessingAi: boolean;
  isLoadingQuotes: boolean;
  onRefresh: () => void;
  onOpenSettings: () => void;
  onCollapse: () => void;
  onCloseWindow: () => void;
}

export function IslandHeader({
  activeView,
  onChangeView,
  accent,
  isSyncing,
  isProcessingAi,
  isLoadingQuotes,
  onRefresh,
  onOpenSettings,
  onCollapse,
  onCloseWindow,
}: IslandHeaderProps) {
  const refreshTooltip =
    activeView === "intelligence" || activeView === "home"
      ? "Re-process AI Intelligence"
      : activeView === "finance"
      ? "Refresh Quotes"
      : "Sync RSS Feeds";

  return (
    <div
      data-tauri-drag-region
      className="flex items-center justify-between px-4 pt-2.5 pb-2 cursor-move bg-background border-b border-border shrink-0"
    >
      {/* Brand & View Mode Toggle */}
      <div className="flex items-center space-x-3" data-tauri-drag-region="false">
        <div className="flex items-center space-x-2 pointer-events-none">
          <div className="w-6 h-6 rounded-[5px] bg-muted border border-border flex items-center justify-center text-foreground">
            <OrbitLogo className="w-3.5 h-3.5" />
          </div>
          <span className="font-semibold text-xs tracking-tight text-foreground">Orbit</span>
        </div>

        <Separator orientation="vertical" className="h-3.5 bg-white/[0.1]" />

        <SegmentedControl
          label="Main views"
          compact
          value={activeView}
          onValueChange={(view) => onChangeView(view as IslandViewMode)}
          options={[
            { value: "home", label: "Home", leading: <Activity className="w-2.5 h-2.5" /> },
            { value: "intelligence", label: "AI Stories", leading: <Sparkles className="w-2.5 h-2.5" /> },
            { value: "assistant", label: "Assistant", leading: <Bot className="w-2.5 h-2.5" /> },
            { value: "briefings", label: "Briefings", leading: <BookOpen className="w-2.5 h-2.5" /> },
            { value: "finance", label: "Markets", leading: <TrendingUp className="w-2.5 h-2.5" /> },
            { value: "news", label: "Dispatches", leading: <Radio className="w-2.5 h-2.5" /> },
          ]}
        />
      </div>

      {/* Header Right Actions */}
      <div className="flex items-center space-x-1" data-tauri-drag-region="false">
        {activeView !== "storage" && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  disabled={isSyncing || isProcessingAi}
                  onClick={onRefresh}
                  className={`rounded-lg transition-all ${
                    isSyncing || isProcessingAi
                      ? "text-amber-400"
                      : `text-neutral-400 hover:${accent.textLight} hover:bg-white/[0.06]`
                  }`}
                />
              }
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncing || isProcessingAi || isLoadingQuotes ? "animate-spin" : ""}`}
              />
            </TooltipTrigger>
            <TooltipContent side="bottom">{refreshTooltip}</TooltipContent>
          </Tooltip>
        )}

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={onOpenSettings}
                className={`text-neutral-400 hover:${accent.textLight} hover:bg-white/[0.06] rounded-lg`}
              />
            }
          >
            <Settings className="w-3.5 h-3.5" />
          </TooltipTrigger>
          <TooltipContent side="bottom">Settings & AI Configuration</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={onCollapse}
                className="text-neutral-400 hover:text-neutral-200 hover:bg-white/[0.06] rounded-lg"
              />
            }
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </TooltipTrigger>
          <TooltipContent side="bottom">Collapse to Pill (Esc)</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                onClick={onCloseWindow}
                className="text-neutral-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg"
              />
            }
          >
            <X className="w-3.5 h-3.5" />
          </TooltipTrigger>
          <TooltipContent side="bottom">Hide to Tray</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}

