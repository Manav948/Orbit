import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getImportanceBadge } from "@/components/DynamicIsland/marketFormatters";
import type { Article } from "@/services/dbService";
import { formatRelativeTime, openSafeUrl } from "../../shared";

interface ArticleCardProps {
  article: Article;
}

export function ArticleCard({ article }: ArticleCardProps) {
  const badge = getImportanceBadge(article.title, article.publisher);

  return (
    <div
      onClick={() => openSafeUrl(article.article_url)}
      className="group p-2.5 rounded-2xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.06] hover:border-white/[0.14] transition-all cursor-pointer space-y-1"
    >
      <div className="flex items-center justify-between text-[10px] text-neutral-400">
        <div className="flex items-center space-x-1.5">
          <span className="font-semibold text-white/90 group-hover:text-amber-300 transition-colors">
            {article.publisher || "Trusted Publisher"}
          </span>
          <span>•</span>
          <Badge
            variant="outline"
            className="h-3.5 px-1 py-0 text-[8px] uppercase tracking-wider bg-white/[0.04] border-white/[0.08] text-neutral-300 rounded"
          >
            {article.category}
          </Badge>
          <Badge variant="outline" className={`h-3.5 px-1 py-0 text-[8px] rounded ${badge.cls}`}>
            {badge.label}
          </Badge>
        </div>

        <div className="flex items-center space-x-1 text-neutral-500">
          <span>{formatRelativeTime(article.published_at || article.fetched_at)}</span>
          <ExternalLink className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 transition-opacity ml-1 text-neutral-300" />
        </div>
      </div>

      <h3 className="text-xs font-medium text-white group-hover:text-amber-200 transition-colors leading-snug line-clamp-2">
        {article.title}
      </h3>

      {article.description && (
        <p className="text-[10px] text-neutral-400 line-clamp-2 leading-relaxed">
          {article.description}
        </p>
      )}
    </div>
  );
}

