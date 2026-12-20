import { ArrowDownUp, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { DateFilter } from "@/components/DynamicIsland/marketFormatters";
import type { AccentThemeConfig } from "@/utils/accentThemes";
import { FILTER_TABS, type NewsFilterCategory, type SortMode } from "../shared";

interface FilterSortSectionProps {
  accent: AccentThemeConfig;
  newsFilter: NewsFilterCategory;
  onChangeNewsFilter: (filter: NewsFilterCategory) => void;
  publishers: string[];
  publisherFilter: string;
  onChangePublisherFilter: (publisher: string) => void;
  dateFilter: DateFilter;
  onChangeDateFilter: (date: DateFilter) => void;
  sortMode: SortMode;
  onToggleSortMode: () => void;
  activeFiltersCount: number;
  onClearFilters: () => void;
}

export function FilterSortSection({
  accent,
  newsFilter,
  onChangeNewsFilter,
  publishers,
  publisherFilter,
  onChangePublisherFilter,
  dateFilter,
  onChangeDateFilter,
  sortMode,
  onToggleSortMode,
  activeFiltersCount,
  onClearFilters,
}: FilterSortSectionProps) {
  return (
    <>
      <div className="flex items-center space-x-1 overflow-x-auto pb-0.5 shrink-0 no-scrollbar">
        {FILTER_TABS.map((tab) => {
          const isSelected = newsFilter === tab.id;
          return (
            <Button
              key={tab.id}
              variant={isSelected ? "secondary" : "ghost"}
              size="xs"
              onClick={() => onChangeNewsFilter(tab.id)}
              className={`h-6 px-2.5 text-[10px] rounded-lg shrink-0 transition-all ${
                isSelected
                  ? `${accent.bgSubtle} ${accent.textLight} border ${accent.borderSubtle} font-semibold shadow-xs`
                  : "text-neutral-400 hover:text-neutral-200 hover:bg-white/[0.04]"
              }`}
            >
              {tab.label}
            </Button>
          );
        })}
      </div>

      <div className="flex items-center justify-between shrink-0 gap-2">
        <div className="flex items-center space-x-1.5">
          {publishers.length > 0 && (
            <Select
              value={publisherFilter}
              onValueChange={(value) => {
                if (value !== null) onChangePublisherFilter(value);
              }}
            >
              <SelectTrigger className="h-6 max-w-[130px] rounded-lg border-white/[0.1] bg-black/60 px-2 text-[9px] text-neutral-300">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="start" className="border-border bg-popover text-popover-foreground">
                <SelectItem value="all" className="text-[10px]">All Publishers</SelectItem>
                <SelectSeparator />
                {publishers.map((p) => (
                  <SelectItem key={p} value={p} className="text-[10px]">{p}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <div className="flex items-center space-x-0.5 bg-black/40 p-0.5 rounded-lg border border-white/[0.06]">
            {(["all", "today", "24h", "7d"] as DateFilter[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onChangeDateFilter(d)}
                className={`px-1.5 py-0.5 text-[9px] rounded font-medium cursor-pointer transition-all ${
                  dateFilter === d
                    ? `${accent.bgSubtle} ${accent.textLight} border ${accent.borderSubtle}`
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {d === "all" ? "All" : d === "today" ? "Today" : d === "24h" ? "24h" : "7d"}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center space-x-1">
          <button
            type="button"
            onClick={onToggleSortMode}
            className={`flex items-center gap-1 px-2 py-0.5 text-[9px] rounded-lg border cursor-pointer transition-all ${
              sortMode === "importance"
                ? `${accent.bgSubtle} ${accent.textLight} ${accent.borderSubtle}`
                : "bg-white/[0.03] border-white/[0.06] text-neutral-400 hover:text-white"
            }`}
          >
            <ArrowDownUp className="w-2.5 h-2.5" />
            <span>{sortMode === "importance" ? "By Impact" : "By Latest"}</span>
          </button>

          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={onClearFilters}
              className="flex items-center gap-1 px-1.5 py-0.5 text-[9px] rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 hover:text-rose-200 cursor-pointer"
            >
              <Filter className="w-2.5 h-2.5" />
              <span>Clear ({activeFiltersCount})</span>
            </button>
          )}
        </div>
      </div>
    </>
  );
}

