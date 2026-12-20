import type { ReactNode } from "react";
import {
  Activity,
  BookOpen,
  Bot,
  HardDrive,
  Radio,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { AccentThemeConfig } from "@/utils/accentThemes";
import type { HomeDetail, IslandViewMode, NewsFilterCategory } from "../../shared";

interface QuickToolsGridProps {
  accent: AccentThemeConfig;
  homeDetail: HomeDetail;
  briefingsCount: number;
  quotesCount: number;
  onNavigateView: (view: IslandViewMode) => void;
  onSelectNewsCategory: (category: NewsFilterCategory) => void;
  onSelectSystemDetail: () => void;
}

export function QuickToolsGrid({
  accent,
  homeDetail,
  briefingsCount,
  quotesCount,
  onNavigateView,
  onSelectNewsCategory,
  onSelectSystemDetail,
}: QuickToolsGridProps) {
  const tools: Array<{
    id: string;
    title: string;
    detail: string;
    icon: ReactNode;
    action: () => void;
  }> = [
    {
      id: "ask",
      title: "Ask Orbit",
      detail: "Search, reason, get an answer.",
      icon: <Sparkles className="h-3.5 w-3.5" />,
      action: () => onNavigateView("assistant"),
    },
    {
      id: "briefing",
      title: "News briefing",
      detail: briefingsCount ? `${briefingsCount} briefings available` : "Your daily digest",
      icon: <BookOpen className="h-3.5 w-3.5" />,
      action: () => onNavigateView("briefings"),
    },
    {
      id: "world",
      title: "World news",
      detail: "Global headlines, concise.",
      icon: <Radio className="h-3.5 w-3.5" />,
      action: () => onSelectNewsCategory("world"),
    },
    {
      id: "technology",
      title: "Technology & AI",
      detail: "Models, hardware, research.",
      icon: <Bot className="h-3.5 w-3.5" />,
      action: () => onSelectNewsCategory("technology"),
    },
    {
      id: "finance",
      title: "Finance snapshot",
      detail: quotesCount ? `${quotesCount} watchlist assets` : "Markets at a glance",
      icon: <TrendingUp className="h-3.5 w-3.5" />,
      action: () => onNavigateView("finance"),
    },
    {
      id: "system",
      title: "System status",
      detail: "Runtime and app health",
      icon: <Activity className="h-3.5 w-3.5" />,
      action: onSelectSystemDetail,
    },
    {
      id: "storage",
      title: "Drive storage",
      detail: "Space use and large files",
      icon: <HardDrive className="h-3.5 w-3.5" />,
      action: () => onNavigateView("storage"),
    },
  ];

  return (
    <div className="grid grid-cols-3 gap-1.5">
      {tools.map((tool) => {
        const selected = homeDetail === tool.id || (tool.id === "briefing" && homeDetail === "briefing");
        return (
          <button
            key={tool.id}
            type="button"
            onClick={tool.action}
            aria-pressed={selected}
            className={`group flex h-[60px] min-w-0 items-start gap-2.5 rounded-[6px] border px-3 py-2.5 text-left transition-colors duration-150 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              selected
                ? "border-foreground/35 bg-background ring-1 ring-foreground/10"
                : "border-border bg-card hover:border-foreground/30 hover:bg-secondary"
            }`}
          >
            <span className={`mt-0.5 shrink-0 ${selected ? accent.text : "text-muted-foreground"}`}>
              {tool.icon}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-medium text-foreground">{tool.title}</span>
              <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">{tool.detail}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

