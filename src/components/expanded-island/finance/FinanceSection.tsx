import type { FormEvent } from "react";
import { DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { StockQuote } from "@/services/dbService";
import { IndianIndicesSection } from "./components/IndianIndicesSection";
import { GlobalWatchlistSection } from "./components/GlobalWatchlistSection";

interface FinanceSectionProps {
  quotes: StockQuote[];
  indianIndices: StockQuote[];
  usdInrQuote: StockQuote | null;
  isLoadingQuotes: boolean;
  isUpdatingIndianIndices: boolean;
  indianMarketStatus: { isOpen: boolean; message: string };
  indianMarketError: string | null;
  exchangeRateError: string | null;
  financeError: string | null;
  quickAddSymbol: string;
  onQuickAddSymbolChange: (value: string) => void;
  onAddWatchlistTicker: (e: FormEvent) => void;
}

export function FinanceSection({
  quotes,
  indianIndices,
  usdInrQuote,
  isLoadingQuotes,
  isUpdatingIndianIndices,
  indianMarketStatus,
  indianMarketError,
  exchangeRateError,
  financeError,
  quickAddSymbol,
  onQuickAddSymbolChange,
  onAddWatchlistTicker,
}: FinanceSectionProps) {
  return (
    <div className="flex-1 flex flex-col min-h-0 space-y-2">
      <div className="flex items-center justify-between shrink-0 gap-3 pb-0.5">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white flex items-center gap-1.5">
            <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
            <span>Markets</span>
          </div>
          <p className="text-[9px] text-neutral-500 mt-0.5">
            USD watchlist values in INR · Indian indices in points
          </p>
        </div>

        <form onSubmit={onAddWatchlistTicker} className="flex items-center space-x-1.5 shrink-0">
          <Input
            type="text"
            placeholder="Ticker (e.g. NVDA)"
            value={quickAddSymbol}
            onChange={(e) => onQuickAddSymbolChange(e.target.value)}
            className="h-7 text-[10px] font-mono bg-black/60 border-white/[0.1] rounded-lg px-2 text-white w-28 uppercase"
          />
          <Button
            type="submit"
            size="xs"
            disabled={!quickAddSymbol.trim()}
            className="h-7 px-2.5 text-[10px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-semibold"
          >
            Add
          </Button>
        </form>
      </div>

      <div className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-0">
        <IndianIndicesSection
          indianIndices={indianIndices}
          isLoadingQuotes={isLoadingQuotes}
          isUpdatingIndianIndices={isUpdatingIndianIndices}
          indianMarketStatus={indianMarketStatus}
          indianMarketError={indianMarketError}
        />

        <GlobalWatchlistSection
          quotes={quotes}
          usdInrQuote={usdInrQuote}
          isLoadingQuotes={isLoadingQuotes}
          exchangeRateError={exchangeRateError}
          financeError={financeError}
        />
      </div>
    </div>
  );
}

