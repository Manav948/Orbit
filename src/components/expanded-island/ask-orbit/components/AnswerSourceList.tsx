import { ArrowUpRight, ExternalLink } from "lucide-react";
import type { AiAnswer } from "@/services/dbService";
import { openSafeUrl } from "../../shared";

interface AnswerSourceListProps {
  answer: AiAnswer;
}

export function AnswerSourceList({ answer }: AnswerSourceListProps) {
  if (
    answer.sources.length === 0 &&
    answer.web_sources.length === 0 &&
    answer.market_data_sources.length === 0
  ) {
    return null;
  }

  return (
    <div className="space-y-2 border-t border-white/[0.07] pt-2">
      {answer.sources.length > 0 && (
        <div className="space-y-1">
          <span className="text-[9px] font-semibold uppercase tracking-wider text-neutral-400">
            Orbit sources
          </span>
          <div className="flex flex-wrap gap-1">
            {answer.sources.slice(0, 6).map((source) => (
              <button
                key={source.id}
                type="button"
                onClick={() => openSafeUrl(source.article_url)}
                className="inline-flex items-center gap-1 rounded border border-white/[0.06] bg-white/[0.04] px-1.5 py-0.5 text-[9px] text-amber-300 hover:bg-white/[0.08]"
              >
                {source.publisher || "Source"}
                <ArrowUpRight className="h-2.5 w-2.5 opacity-60" />
              </button>
            ))}
          </div>
        </div>
      )}

      {answer.web_sources.length > 0 && (
        <div className="space-y-1">
          <span className="text-[9px] font-semibold uppercase tracking-wider text-neutral-400">
            Fresh web sources
          </span>
          <div className="flex flex-wrap gap-1">
            {answer.web_sources.map((source) => (
              <button
                key={source.url}
                type="button"
                onClick={() => openSafeUrl(source.url)}
                className="inline-flex items-center gap-1 rounded border border-sky-400/15 bg-sky-400/[0.05] px-1.5 py-0.5 text-[9px] text-sky-300 hover:bg-sky-400/[0.1]"
              >
                {source.title}
                <ExternalLink className="h-2.5 w-2.5 opacity-60" />
              </button>
            ))}
          </div>
        </div>
      )}

      {answer.market_data_sources.length > 0 && (
        <div className="text-[9px] text-neutral-400">
          Live market quotes:{" "}
          {answer.market_data_sources
            .map((source) => `${source.symbol} · ${source.provider}`)
            .join(", ")}
        </div>
      )}
    </div>
  );
}

