import { Activity, TrendingDown, TrendingUp } from "lucide-react";
import { CandlestickChart } from "@/components/DynamicIsland/CandlestickChart";
import {
  formatIndexValue,
  formatIndianMarketTime,
} from "@/components/DynamicIsland/marketFormatters";
import type { StockQuote } from "@/services/dbService";

interface IndianIndicesSectionProps {
  indianIndices: StockQuote[];
  isLoadingQuotes: boolean;
  isUpdatingIndianIndices: boolean;
  indianMarketStatus: { isOpen: boolean; message: string };
  indianMarketError: string | null;
}

export function IndianIndicesSection({
  indianIndices,
  isLoadingQuotes,
  isUpdatingIndianIndices,
  indianMarketStatus,
  indianMarketError,
}: IndianIndicesSectionProps) {
  const sensexQuote = indianIndices.find((quote) => quote.symbol === "^BSESN");

  return (
    <section className="space-y-1.5">
      <div className="flex items-center justify-between">
        <h3 className="text-[10px] font-semibold uppercase tracking-wide text-neutral-300 flex items-center gap-1.5">
          <Activity className="w-3 h-3 text-emerald-400" />
          Indian indices
        </h3>
        <div className="ml-auto flex w-full max-w-[55%] shrink-0 flex-col items-end text-right">
          <p
            className={`max-w-full text-right text-[9px] font-medium ${
              indianMarketStatus.isOpen ? "text-emerald-300" : "text-neutral-300"
            }`}
          >
            {isUpdatingIndianIndices ? "Checking quotes…" : indianMarketStatus.message}
          </p>
          <p className="max-w-full text-right text-[9px] text-neutral-500">
            {sensexQuote?.source_timestamp
              ? `Updated ${formatIndianMarketTime(sensexQuote.source_timestamp * 1000)} IST · ${sensexQuote.provider}`
              : "Source timestamp unavailable"}
          </p>
        </div>
      </div>

      {indianMarketError && (
        <div className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[9px] text-rose-300">
          {indianMarketError}
        </div>
      )}

      {isLoadingQuotes && indianIndices.length === 0 ? (
        <div className="grid grid-cols-2 gap-2">
          {[0, 1].map((n) => (
            <div key={n} className="h-24 rounded-xl bg-white/[0.02] border border-white/[0.04] animate-pulse" />
          ))}
        </div>
      ) : indianIndices.length > 0 ? (
        <div className="grid grid-cols-2 gap-2">
          {indianIndices.map((index) => {
            const isPositive = index.change_percent >= 0;
            const isSensex = index.symbol === "^BSESN";
            return (
              <article
                key={index.symbol}
                className="p-2.5 rounded-xl bg-white/[0.025] border border-white/[0.07] min-w-0 transition-colors duration-300"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[9px] font-semibold tracking-wide text-neutral-300">
                    {isSensex ? "SENSEX" : "NIFTY 50"}
                  </span>
                  <span className="text-[8px] text-neutral-500">{isSensex ? "BSE" : "NSE"}</span>
                </div>
                <div className="flex items-center justify-between gap-1 mt-1">
                  <div className="min-w-0">
                    <div className="font-mono text-sm font-semibold tabular-nums text-white">
                      {formatIndexValue(index.price)}
                    </div>
                    <div
                      className={`flex items-center gap-0.5 text-[9px] font-mono ${
                        isPositive ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {isPositive ? (
                        <TrendingUp className="w-2.5 h-2.5 text-emerald-400" />
                      ) : (
                        <TrendingDown className="w-2.5 h-2.5 text-rose-400" />
                      )}
                      <span className="tabular-nums">
                        {isPositive ? "+" : "−"}
                        {formatIndexValue(Math.abs(index.change))}
                        <span className="text-neutral-400">
                          {" "}
                          ({isPositive ? "+" : "−"}
                          {Math.abs(index.change_percent).toFixed(2)}%)
                        </span>
                      </span>
                    </div>
                  </div>
                  <div className="hidden sm:block shrink-0">
                    <CandlestickChart candles={index.candles} axisCurrency={null} />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1 border-t border-white/[0.06] mt-1.5 pt-1.5 text-[8px] text-neutral-500">
                  <span>Open {formatIndexValue(index.open)}</span>
                  <span>Prev close {formatIndexValue(index.previous_close)}</span>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="px-3 py-2 rounded-xl bg-white/[0.015] border border-white/[0.05] text-[9px] text-neutral-400">
          Live Sensex and Nifty 50 quotes will appear here when the market-data provider responds.
        </div>
      )}
    </section>
  );
}

