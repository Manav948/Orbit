import { DollarSign, TrendingDown, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CandlestickChart } from "@/components/DynamicIsland/CandlestickChart";
import { formatCurrencyValue } from "@/components/DynamicIsland/marketFormatters";
import type { StockQuote } from "@/services/dbService";

interface GlobalWatchlistSectionProps {
  quotes: StockQuote[];
  usdInrQuote: StockQuote | null;
  isLoadingQuotes: boolean;
  exchangeRateError: string | null;
  financeError: string | null;
}

export function GlobalWatchlistSection({
  quotes,
  usdInrQuote,
  isLoadingQuotes,
  exchangeRateError,
  financeError,
}: GlobalWatchlistSectionProps) {
  return (
    <section className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[10px] font-semibold uppercase tracking-wide text-neutral-300 flex items-center gap-1.5">
          <DollarSign className="w-3 h-3 text-emerald-400" />
          Global watchlist{" "}
          <span className="font-normal normal-case tracking-normal text-neutral-500">
            · {quotes.length} assets
          </span>
        </h3>
        <span className="text-[8px] text-neutral-500 text-right">
          {usdInrQuote
            ? `USD/INR ${formatCurrencyValue(usdInrQuote.price, "INR")}`
            : "Native currency until FX is available"}
        </span>
      </div>

      {exchangeRateError && (
        <div className="px-2.5 py-1 rounded-lg bg-white/[0.025] border border-white/[0.06] text-[9px] text-neutral-400">
          {exchangeRateError}
        </div>
      )}
      {financeError && (
        <div className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[9px] text-rose-300">
          {financeError}
        </div>
      )}

      {isLoadingQuotes && quotes.length === 0 ? (
        <div className="space-y-2 py-1">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-16 rounded-xl bg-white/[0.02] border border-white/[0.04] animate-pulse" />
          ))}
        </div>
      ) : quotes.length > 0 ? (
        <div className="space-y-1.5">
          {quotes.map((quote) => {
            const conversionRate = quote.currency === "USD" ? usdInrQuote?.price : undefined;
            const displayCurrency = conversionRate ? "INR" : quote.currency;
            const multiplier = conversionRate ?? 1;
            const displayedQuote: StockQuote = {
              ...quote,
              price: quote.price * multiplier,
              change: quote.change * multiplier,
              open: quote.open * multiplier,
              high: quote.high * multiplier,
              low: quote.low * multiplier,
              previous_close: quote.previous_close * multiplier,
              candles: quote.candles.map((candle) => ({
                ...candle,
                open: candle.open * multiplier,
                high: candle.high * multiplier,
                low: candle.low * multiplier,
                close: candle.close * multiplier,
              })),
            };
            const isPositive = quote.change_percent >= 0;
            return (
              <article
                key={quote.symbol}
                className="p-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.04] border border-white/[0.06] hover:border-white/[0.12] transition-colors flex items-center justify-between gap-2"
              >
                <div className="truncate min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold text-white">{quote.symbol}</span>
                    <span className="text-[9px] text-neutral-400 truncate">{quote.name}</span>
                    {quote.is_delayed && (
                      <Badge
                        variant="outline"
                        className="text-[7px] px-1 py-0 bg-white/[0.04] text-neutral-400 border-white/[0.08]"
                      >
                        May be delayed
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[8px] text-neutral-500 pt-0.5">
                    <span>Open {formatCurrencyValue(displayedQuote.open, displayCurrency)}</span>
                    <span>High {formatCurrencyValue(displayedQuote.high, displayCurrency)}</span>
                    <span>Low {formatCurrencyValue(displayedQuote.low, displayCurrency)}</span>
                  </div>
                </div>

                <div className="hidden sm:block shrink-0">
                  <CandlestickChart candles={displayedQuote.candles} axisCurrency={displayCurrency} />
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[11px] font-mono font-bold text-white">
                    {formatCurrencyValue(displayedQuote.price, displayCurrency)}
                  </div>
                  <div
                    className={`inline-flex items-center gap-0.5 text-[9px] font-mono font-semibold ${
                      isPositive ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {isPositive ? (
                      <TrendingUp className="w-2.5 h-2.5 text-emerald-400" />
                    ) : (
                      <TrendingDown className="w-2.5 h-2.5 text-rose-400" />
                    )}
                    <span>
                      {isPositive ? "+" : "−"}
                      {formatCurrencyValue(Math.abs(displayedQuote.change), displayCurrency)}
                      <span className="text-neutral-400">
                        {" "}
                        ({isPositive ? "+" : "−"}
                        {Math.abs(quote.change_percent).toFixed(2)}%)
                      </span>
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="h-24 flex flex-col items-center justify-center text-center p-3 rounded-xl bg-white/[0.01] border border-white/[0.04] space-y-1">
          <TrendingUp className="w-5 h-5 text-neutral-500 stroke-[1.2]" />
          <p className="text-[10px] font-medium text-white">No assets in watchlist</p>
          <p className="text-[9px] text-neutral-400">
            Add a ticker above or configure a provider in Settings.
          </p>
        </div>
      )}
    </section>
  );
}

