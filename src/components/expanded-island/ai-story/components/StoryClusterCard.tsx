import { ArrowUpRight, MessageSquarePlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { StoryClusterWithArticles } from "@/services/dbService";
import type { AccentThemeConfig } from "@/utils/accentThemes";
import { formatRelativeTime, openSafeUrl, type ExplanationMode } from "../../shared";

interface StoryClusterCardProps {
  story: StoryClusterWithArticles;
  explanationMode: ExplanationMode;
  accent: AccentThemeConfig;
  onChatWithAssistant: (title: string) => void;
}

export function StoryClusterCard({
  story,
  explanationMode,
  accent,
  onChatWithAssistant,
}: StoryClusterCardProps) {
  const { cluster, articles: clusterArticles } = story;
  const activeExplanation =
    explanationMode === "simple"
      ? cluster.simple_summary || cluster.what_happened
      : explanationMode === "detailed"
      ? cluster.detailed_summary || cluster.why_it_happened
      : cluster.decision_summary || cluster.why_it_matters;

  return (
    <div className="group p-3.5 rounded-xl bg-card border border-border/80 hover:border-foreground/20 transition-colors space-y-2.5">
      <div className="flex items-center justify-between text-[10px]">
        <div className="flex items-center space-x-1.5">
          <Badge
            variant="outline"
            className="h-[18px] px-1.5 py-0 text-[8px] uppercase tracking-wider bg-secondary/70 border-border text-muted-foreground rounded font-semibold"
          >
            {cluster.category}
          </Badge>
          <Badge
            variant="outline"
            className={`h-[18px] px-1.5 py-0 text-[8px] font-medium rounded gap-1 ${
              cluster.importance_score >= 80
                ? "bg-amber-400/10 text-amber-200/90 border-amber-400/20"
                : "bg-secondary text-muted-foreground border-border"
            }`}
          >
            ★ {cluster.importance_score} Impact
          </Badge>
          {clusterArticles.length > 1 && (
            <span className="text-[9px] text-neutral-400">
              • {clusterArticles.length} sources
            </span>
          )}
        </div>
        <span className="text-neutral-500 text-[10px]">
          {formatRelativeTime(cluster.created_at)}
        </span>
      </div>

      <h3 className="text-[13px] font-semibold text-foreground leading-snug tracking-[-0.01em]">
        {cluster.title}
      </h3>

      <div className="space-y-1 border-l border-border pl-3 py-0.5">
        <p className="text-[11px] text-muted-foreground leading-[1.65]">{activeExplanation}</p>
      </div>

      <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[10px]">
        <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar">
          {clusterArticles.slice(0, 3).map((art) => (
            <button
              key={art.id}
              type="button"
              onClick={() => openSafeUrl(art.article_url)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.04] hover:bg-white/[0.08] text-neutral-300 hover:text-white border border-white/[0.06] text-[9px] cursor-pointer"
            >
              <span>{art.publisher || "Wire"}</span>
              <ArrowUpRight className="w-2.5 h-2.5 opacity-60" />
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onChatWithAssistant(cluster.title)}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[9px] font-medium cursor-pointer ${accent.bgSubtle} ${accent.textLight} border ${accent.borderSubtle}`}
        >
          <MessageSquarePlus className="w-2.5 h-2.5" />
          <span>Chat with Assistant</span>
        </button>
      </div>
    </div>
  );
}

