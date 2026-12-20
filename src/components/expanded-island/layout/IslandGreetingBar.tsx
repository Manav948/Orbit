import { getGreeting, getTodayLabel } from "../shared";

interface IslandGreetingBarProps {
  storiesCount: number;
  articlesCount: number;
  totalArticleCount: number;
  quotesCount: number;
}

export function IslandGreetingBar({
  storiesCount,
  articlesCount,
  totalArticleCount,
  quotesCount,
}: IslandGreetingBarProps) {
  return (
    <div className="flex items-center justify-between shrink-0">
      <div className="space-y-0">
        <p className="text-[9px] text-neutral-500 uppercase tracking-widest">{getTodayLabel()}</p>
        <p className="text-xs font-semibold text-white leading-tight">
          {getGreeting()} —{" "}
          <span className="text-muted-foreground">
            {storiesCount > 0 ? `${storiesCount} stories synthesized` : "Ready for your intelligence stream"}
          </span>
        </p>
      </div>
      <div className="flex items-center space-x-2 text-[10px] text-neutral-500">
        {articlesCount > 0 && (
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
            {totalArticleCount} dispatches
          </span>
        )}

        {quotesCount > 0 && (
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400 inline-block" />
            {quotesCount} assets
          </span>
        )}
      </div>
    </div>
  );
}

