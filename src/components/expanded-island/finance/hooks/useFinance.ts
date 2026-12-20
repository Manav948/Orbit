import { useState, useRef, useCallback, useEffect, type FormEvent } from "react";
import { dbService, type StockQuote } from "@/services/dbService";
import { getIndianMarketStatus } from "@/components/DynamicIsland/marketFormatters";
import { INDIAN_INDEX_REFRESH_INTERVAL_MS, VIEW_CACHE_TTL_MS } from "../../shared";

interface UseFinanceOptions {
  active: boolean;
}

export function useFinance({ active }: UseFinanceOptions) {
  const [quotes, setQuotes] = useState<StockQuote[]>([]);
  const [indianIndices, setIndianIndices] = useState<StockQuote[]>([]);
  const [usdInrQuote, setUsdInrQuote] = useState<StockQuote | null>(null);
  const [isLoadingQuotes, setIsLoadingQuotes] = useState(false);
  const [financeError, setFinanceError] = useState<string | null>(null);
  const [indianMarketError, setIndianMarketError] = useState<string | null>(null);
  const [exchangeRateError, setExchangeRateError] = useState<string | null>(null);
  const [indianMarketStatus, setIndianMarketStatus] = useState(getIndianMarketStatus);
  const [isUpdatingIndianIndices, setIsUpdatingIndianIndices] = useState(false);
  const [quickAddSymbol, setQuickAddSymbol] = useState("");

  const indianIndexRequestInFlight = useRef(false);
  const financeFetchedAt = useRef(0);

  const refreshIndianIndices = useCallback(async () => {
    if (indianIndexRequestInFlight.current) return;

    indianIndexRequestInFlight.current = true;
    setIsUpdatingIndianIndices(true);
    try {
      const results = await Promise.allSettled([
        dbService.getFinanceQuote("^BSESN"),
        dbService.getFinanceQuote("^NSEI"),
      ]);
      const indexResults = [
        { symbol: "^BSESN", name: "Sensex", result: results[0] },
        { symbol: "^NSEI", name: "Nifty 50", result: results[1] },
      ];
      const isUsableIndex = (result: PromiseSettledResult<StockQuote>) =>
        result.status === "fulfilled" &&
        result.value.currency === "INR" &&
        result.value.provider !== "Sample Market Data" &&
        Number.isFinite(result.value.price) &&
        result.value.price > 0;
      const availableIndices = indexResults.flatMap(({ result }) =>
        isUsableIndex(result) && result.status === "fulfilled" ? [result.value] : [],
      );
      const unavailableIndices = indexResults
        .filter(({ result }) => !isUsableIndex(result))
        .map(({ name }) => name);

      if (availableIndices.length > 0) {
        setIndianIndices((current) => {
          const bySymbol = new Map(current.map((quote) => [quote.symbol, quote]));
          for (const quote of availableIndices) bySymbol.set(quote.symbol, quote);
          return ["^BSESN", "^NSEI"].flatMap((symbol) => {
            const quote = bySymbol.get(symbol);
            return quote ? [quote] : [];
          });
        });
      }

      setIndianMarketError(
        unavailableIndices.length > 0
          ? `${unavailableIndices.includes("Sensex") ? "BSE data is unavailable; showing the previous quote if available. " : ""}Could not refresh ${unavailableIndices.join(" and ")}.`
          : null,
      );
    } finally {
      indianIndexRequestInFlight.current = false;
      setIsUpdatingIndianIndices(false);
    }
  }, []);

  const loadFinanceQuotes = useCallback(
    async (forceRefresh = false) => {
      if (
        !forceRefresh &&
        quotes.length > 0 &&
        Date.now() - financeFetchedAt.current < VIEW_CACHE_TTL_MS
      ) {
        return;
      }
      setIsLoadingQuotes(true);
      setFinanceError(null);
      setExchangeRateError(null);

      const indicesRequest = refreshIndianIndices();
      const [watchlistResult, exchangeRateResult] = await Promise.allSettled([
        dbService.getWatchlistQuotes(),
        dbService.getFinanceQuote("USDINR=X"),
      ]);

      if (watchlistResult.status === "fulfilled") {
        setQuotes(watchlistResult.value);
      } else {
        setFinanceError(
          watchlistResult.reason instanceof Error
            ? watchlistResult.reason.message
            : "Failed to fetch global market quotes.",
        );
      }

      if (
        exchangeRateResult.status === "fulfilled" &&
        exchangeRateResult.value.currency === "INR" &&
        exchangeRateResult.value.provider !== "Sample Market Data"
      ) {
        setUsdInrQuote(exchangeRateResult.value);
      } else {
        setUsdInrQuote(null);
        setExchangeRateError("USD/INR rate unavailable. USD assets remain in their source currency.");
      }

      await indicesRequest;
      financeFetchedAt.current = Date.now();
      setIsLoadingQuotes(false);
    },
    [quotes.length, refreshIndianIndices],
  );

  useEffect(() => {
    if (!active) return;

    const refreshDuringMarketSession = () => {
      const status = getIndianMarketStatus();
      setIndianMarketStatus(status);
      if (status.isOpen) void refreshIndianIndices();
    };
    refreshDuringMarketSession();
    const intervalId = window.setInterval(
      refreshDuringMarketSession,
      INDIAN_INDEX_REFRESH_INTERVAL_MS,
    );

    return () => window.clearInterval(intervalId);
  }, [active, refreshIndianIndices]);

  const handleAddWatchlistTicker = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      const sym = quickAddSymbol.trim().toUpperCase();
      if (!sym) return;
      try {
        const cfg = await dbService.getFinanceConfig();
        if (!cfg.watchlist.includes(sym)) {
          const updated = [...cfg.watchlist, sym];
          await dbService.saveWatchlist(updated);
          setQuickAddSymbol("");
          await loadFinanceQuotes(true);
        }
      } catch {
        // ignore
      }
    },
    [loadFinanceQuotes, quickAddSymbol],
  );

  return {
    quotes,
    indianIndices,
    usdInrQuote,
    isLoadingQuotes,
    financeError,
    indianMarketError,
    exchangeRateError,
    indianMarketStatus,
    isUpdatingIndianIndices,
    quickAddSymbol,
    setQuickAddSymbol,
    loadFinanceQuotes,
    handleAddWatchlistTicker,
  };
}
