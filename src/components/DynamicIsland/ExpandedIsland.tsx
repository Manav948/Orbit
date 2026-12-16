import { useState, useRef, useEffect, useCallback, type FormEvent, type ChangeEvent } from "react";
import {
  Search,
  Mic,
  Settings,
  X,
  ChevronUp,
  BookOpen,
  CornerDownLeft,
  Volume2,
  RefreshCw,
  ExternalLink,
  Shield,
  Newspaper,
  Radio,
  Sparkles,
  Bot,
  ArrowUpRight,
  CheckCircle2,
  ArrowDownUp,
  Filter,
  AlertTriangle,
  MessageSquarePlus,
  ChevronRight,
  Plus,
  Trash2,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Square,
  Activity,
  HardDrive,
} from "lucide-react";
import { OrbitLogo } from "../icons";
import { AnswerContent } from "./AnswerContent";
import { StorageAnalyzer } from "../StorageAnalyzer";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { openUrl } from "@tauri-apps/plugin-opener";
import { listen } from "@tauri-apps/api/event";
import {
  dbService,
  type Article,
  type SyncReport,
  type StoryClusterWithArticles,
  type Briefing,
  type AiAnswer,
  type Conversation,
  type ConversationMessage,
  type StockQuote,
  type StockCandle,
} from "../../services/dbService";
import { isTauriEnvironment } from "../../services/tauriBridge";
import { runApprovedDesktopCommand } from "../../services/desktopVoiceCommands";
import type { StorageScanReport } from "../../services/storageService";
import { voiceService } from "../../services/voiceService";
import { ttsService } from "../../services/ttsService";
import type { UserPreferences } from "../../types/desktop";
import type { AccentThemeConfig } from "../../utils/accentThemes";

interface ExpandedIslandProps {
  onCollapse: () => void;
  onOpenSettings: () => void;
  onCloseWindow: () => void;
  preferences: UserPreferences;
  accent: AccentThemeConfig;
  startOnStorage: boolean;
  storageScanReport: StorageScanReport | null;
  isStorageScanning: boolean;
  storageScanError: string | null;
  storageScanNotice: { kind: "success" | "error"; message: string } | null;
  onStorageScan: () => void;
  onDismissStorageNotice: () => void;
  newsRefreshVersion: number;
  automaticNewsSyncError: string | null;
}

type IslandViewMode = "home" | "intelligence" | "assistant" | "briefings" | "finance" | "news" | "storage";
type NewsFilterCategory = "all" | "world" | "business" | "finance" | "technology" | "ai" | "science" | "cybersecurity";
type NewsRegion = "world" | "india";
type ExplanationMode = "simple" | "detailed" | "decision";
type BriefingType = "morning" | "latest" | "overnight" | "technology" | "finance" | "world";
type BriefingDuration = "short" | "standard" | "detailed";
type SortMode = "latest" | "importance";
type DateFilter = "all" | "today" | "24h" | "7d";
type HomeDetail = "briefing" | "system";

const PAGE_SIZE = 20;
const VIEW_CACHE_TTL_MS = 2 * 60 * 1000;
const INDIAN_INDEX_REFRESH_INTERVAL_MS = 30_000;
const INDIA_TIME_ZONE = "Asia/Kolkata";
const INDIAN_MARKET_HOLIDAYS: Record<string, string> = {
  "2026-01-26": "Republic Day",
  "2026-03-04": "Holi",
  "2026-03-26": "Ram Navami",
  "2026-03-31": "Mahavir Jayanti",
  "2026-04-03": "Good Friday",
  "2026-04-14": "Dr. B. R. Ambedkar Jayanti",
  "2026-05-01": "Maharashtra Day",
  "2026-05-27": "Bakri Id",
  "2026-06-26": "Muharram",
  "2026-09-14": "Ganesh Chaturthi",
  "2026-10-02": "Gandhi Jayanti",
  "2026-10-20": "Dussehra",
  "2026-11-10": "Diwali-Balipratipada",
  "2026-11-24": "Guru Nanak Jayanti",
  "2026-12-25": "Christmas",
};
const RECURRING_INDIAN_MARKET_HOLIDAYS: Record<string, string> = {
  "01-26": "Republic Day",
  "05-01": "Maharashtra Day",
  "08-15": "Independence Day",
  "10-02": "Gandhi Jayanti",
  "12-25": "Christmas",
};

interface IndianMarketStatus {
  isOpen: boolean;
  message: string;
}

function getIndianMarketHolidayName(dateKey: string): string | undefined {
  const listedHoliday = INDIAN_MARKET_HOLIDAYS[dateKey];
  if (listedHoliday) return listedHoliday;
  return RECURRING_INDIAN_MARKET_HOLIDAYS[dateKey.slice(5)];
}

function getIndianDateParts(date: Date) {
  return new Map(
    new Intl.DateTimeFormat("en-IN", {
      timeZone: INDIA_TIME_ZONE,
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  );
}

function getIndianMarketStatus(date = new Date()): IndianMarketStatus {
  const parts = getIndianDateParts(date);
  const todayKey = `${parts.get("year")}-${parts.get("month")}-${parts.get("day")}`;
  const weekday = parts.get("weekday") ?? "";
  const minutes = Number(parts.get("hour")) * 60 + Number(parts.get("minute"));
  const holidayName = getIndianMarketHolidayName(todayKey);
  const isWeekday = weekday !== "Sat" && weekday !== "Sun";

  if (!holidayName && isWeekday && minutes >= 9 * 60 + 15 && minutes < 15 * 60 + 30) {
    return { isOpen: true, message: "Market open · quotes refresh every 30 sec" };
  }

  let nextSessionOffset = holidayName || !isWeekday || minutes >= 15 * 60 + 30 ? 1 : 0;
  let nextSession: { key: string; weekday: string } | undefined;
  while (nextSessionOffset <= 14) {
    const candidate = new Date(Date.UTC(
      Number(parts.get("year")),
      Number(parts.get("month")) - 1,
      Number(parts.get("day")) + nextSessionOffset,
    ));
    const candidateParts = getIndianDateParts(candidate);
    const candidateKey = `${candidateParts.get("year")}-${candidateParts.get("month")}-${candidateParts.get("day")}`;
    const candidateWeekday = candidateParts.get("weekday") ?? "";
    if (
      candidateWeekday !== "Sat" &&
      candidateWeekday !== "Sun" &&
      !getIndianMarketHolidayName(candidateKey)
    ) {
      nextSession = { key: candidateKey, weekday: candidateWeekday };
      break;
    }
    nextSessionOffset += 1;
  }

  let nextSessionLabel = "the next trading day";
  if (nextSession) {
    if (nextSessionOffset === 0) {
      nextSessionLabel = "today";
    } else if (nextSessionOffset === 1) {
      nextSessionLabel = "tomorrow";
    } else {
      const [year, month, day] = nextSession.key.split("-").map(Number);
      nextSessionLabel = new Intl.DateTimeFormat("en-IN", {
        timeZone: INDIA_TIME_ZONE,
        weekday: "long",
        month: "short",
        day: "numeric",
      }).format(new Date(Date.UTC(year, month - 1, day, 12)));
    }
  }

  const nextOpen = `Next session ${nextSessionLabel} at 9:15 AM IST.`;
  if (holidayName) {
    return { isOpen: false, message: `Today is ${holidayName}; the market is closed. ${nextOpen}` };
  }
  if (!isWeekday) {
    return { isOpen: false, message: `Market closed today (${weekday === "Sat" ? "Saturday" : "Sunday"}). ${nextOpen}` };
  }
  if (minutes < 9 * 60 + 15) {
    return { isOpen: false, message: `Market opens today at 9:15 AM IST.` };
  }
  return { isOpen: false, message: `Market closed for today. ${nextOpen}` };
}

function renderBriefing(summary: string) {
  const lines = summary
    .replace(/^Automated synthesis of \d+ dispatches compiled locally\.?\s*/i, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return lines.map((line, index) => {
    const heading = line.match(/^#{1,6}\s+(.+)$/);
    const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (heading) {
      return <h3 key={index} className="pt-2 text-sm font-semibold text-white">{heading[1]}</h3>;
    }
    if (bullet) {
      return <p key={index} className="pl-3 before:mr-2 before:text-amber-300 before:content-['•']">{bullet[1]}</p>;
    }
    return <p key={index}>{line.replace(/^Executive Briefing\s*\([^)]*\):?\s*/i, "")}</p>;
  });
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getTodayLabel(): string {
  return new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function formatCurrencyValue(value: number, currency: string): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatIndexValue(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatIndianMarketTime(timestamp: number): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: INDIA_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h12",
  }).format(timestamp ? new Date(timestamp) : new Date());
}

function isWithinDateFilter(dateStr: string | null, filter: DateFilter): boolean {
  if (filter === "all" || !dateStr) return true;
  const articleDate = new Date(dateStr).getTime();
  const now = Date.now();
  if (filter === "today") {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    return articleDate >= startOfDay.getTime();
  }
  if (filter === "24h") return now - articleDate <= 86_400_000;
  if (filter === "7d") return now - articleDate <= 7 * 86_400_000;
  return true;
}

function getImportanceBadge(title: string, publisher: string | null | undefined) {
  const lc = title.toLowerCase();
  const majorPublishers = ["reuters", "bbc", "ap", "associated press", "bloomberg", "wsj", "ft"];
  const isBreaking =
    lc.includes("breaking") ||
    lc.includes("urgent") ||
    lc.includes("alert") ||
    lc.includes("crisis") ||
    lc.includes("emergency");
  const isTop = !isBreaking && majorPublishers.some((p) => (publisher || "").toLowerCase().includes(p));
  if (isBreaking) return { label: "Breaking", cls: "bg-rose-500/15 text-rose-300 border-rose-500/30" };
  if (isTop) return { label: "Top Source", cls: "bg-sky-400/15 text-sky-300 border-sky-400/30" };
  return { label: "Dispatch", cls: "bg-white/[0.04] text-neutral-400 border-white/[0.08]" };
}

export function ExpandedIsland({
  onCollapse,
  onOpenSettings,
  onCloseWindow,
  preferences,
  accent,
  startOnStorage,
  storageScanReport,
  isStorageScanning,
  storageScanError,
  storageScanNotice,
  onStorageScan,
  onDismissStorageNotice,
  newsRefreshVersion,
  automaticNewsSyncError,
}: ExpandedIslandProps) {
  // ── Navigation & View ──────────────────────────────────────────────────────
  const [activeView, setActiveView] = useState<IslandViewMode>(startOnStorage ? "storage" : "home");
  const [homeDetail, setHomeDetail] = useState<HomeDetail>("briefing");
  const [newsFilter, setNewsFilter] = useState<NewsFilterCategory>("all");
  const [newsRegion, setNewsRegion] = useState<NewsRegion>("world");
  const [explanationMode, setExplanationMode] = useState<ExplanationMode>("simple");

  // ── Search & Ask Orbit ───────────────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState("");
  const [isAskingAi, setIsAskingAi] = useState(false);
  const [aiAnswer, setAiAnswer] = useState<AiAnswer | null>(null);
  const [answerViewMode, setAnswerViewMode] = useState<"direct" | "simple" | "decision">("direct");
  const [micActive, setMicActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // ── Publisher Filter & Sort ───────────────────────────────────────────────
  const [publishers, setPublishers] = useState<string[]>([]);
  const [publisherFilter, setPublisherFilter] = useState<string>("all");
  const [sortMode, setSortMode] = useState<SortMode>("latest");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");

  // ── AI Story Clusters ─────────────────────────────────────────────────────
  const [stories, setStories] = useState<StoryClusterWithArticles[]>([]);
  const [isLoadingStories, setIsLoadingStories] = useState(true);
  const [storiesError, setStoriesError] = useState<string | null>(null);
  const [isProcessingAi, setIsProcessingAi] = useState(false);
  const storiesCache = useRef(new Map<string, { data: StoryClusterWithArticles[]; fetchedAt: number }>());
  const storiesRequestId = useRef(0);

  // ── Daily Briefings ───────────────────────────────────────────────────────
  const [briefings, setBriefings] = useState<Briefing[]>([]);
  const [briefingsError, setBriefingsError] = useState<string | null>(null);
  const [selectedBriefingType, setSelectedBriefingType] = useState<BriefingType>("morning");
  const [selectedBriefingLength, setSelectedBriefingLength] = useState<BriefingDuration>("standard");
  const [isGeneratingBriefing, setIsGeneratingBriefing] = useState(false);
  const [activeBriefing, setActiveBriefing] = useState<Briefing | null>(null);
  const briefingsCache = useRef<{ data: Briefing[]; fetchedAt: number } | null>(null);

  // ── Conversational Assistant State ────────────────────────────────────────
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const conversationsFetchedAt = useRef(0);
  const [assistantInput, setAssistantInput] = useState("");
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [assistantMicActive, setAssistantMicActive] = useState(false);
  const [playingMessageId, setPlayingMessageId] = useState<number | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // ── Finance Intelligence State ────────────────────────────────────────────
  const [quotes, setQuotes] = useState<StockQuote[]>([]);
  const [indianIndices, setIndianIndices] = useState<StockQuote[]>([]);
  const [usdInrQuote, setUsdInrQuote] = useState<StockQuote | null>(null);
  const [isLoadingQuotes, setIsLoadingQuotes] = useState(false);
  const [financeError, setFinanceError] = useState<string | null>(null);
  const [indianMarketError, setIndianMarketError] = useState<string | null>(null);
  const [exchangeRateError, setExchangeRateError] = useState<string | null>(null);
  const [indianMarketStatus, setIndianMarketStatus] = useState(getIndianMarketStatus);
  const isIndianMarketOpen = indianMarketStatus.isOpen;
  const sensexQuote = indianIndices.find((quote) => quote.symbol === "^BSESN");
  const [isUpdatingIndianIndices, setIsUpdatingIndianIndices] = useState(false);
  const indianIndexRequestInFlight = useRef(false);
  const [quickAddSymbol, setQuickAddSymbol] = useState("");
  const financeFetchedAt = useRef(0);

  // ── Raw Articles ──────────────────────────────────────────────────────────
  const [articles, setArticles] = useState<Article[]>([]);
  const [isLoadingArticles, setIsLoadingArticles] = useState(true);
  const [articlesError, setArticlesError] = useState<string | null>(null);
  const [articleOffset, setArticleOffset] = useState(0);
  const articlesCache = useRef(new Map<string, { data: Article[]; hasMore: boolean; nextOffset: number; fetchedAt: number }>());
  const articlesRequestId = useRef(0);
  const [hasMoreArticles, setHasMoreArticles] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // ── Sync Status ───────────────────────────────────────────────────────────
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [totalArticleCount, setTotalArticleCount] = useState(0);

  // ─────────────────────────────────────────────────────────────────────────
  // Data Loaders
  // ─────────────────────────────────────────────────────────────────────────

  const loadPublishers = useCallback(async () => {
    try {
      const list = await dbService.getPublishers();
      setPublishers(list);
    } catch {
      // non-critical
    }
  }, []);

  const loadStories = useCallback(
    async (forceRefresh = false) => {
      const requestId = ++storiesRequestId.current;
      const categoryKey = newsFilter === "all" ? "all" : newsFilter;
      const key = `${newsRegion}:${categoryKey}:${sortMode}`;
      const cached = storiesCache.current.get(key);
      if (cached) {
        setStories(cached.data);
        setIsLoadingStories(false);
        if (!forceRefresh && Date.now() - cached.fetchedAt < VIEW_CACHE_TTL_MS) return;
      } else if (storiesCache.current.size === 0) {
        setIsLoadingStories(true);
      }
      setStoriesError(null);
      try {
        const cat = newsFilter === "all" ? undefined : newsFilter;
        const data = forceRefresh
          ? await dbService.processNewsIntelligence(cat, 30, true)
          : await dbService.getAiStories(cat, undefined, sortMode === "importance" ? "importance" : undefined, 20);

        const inRegion = (story: StoryClusterWithArticles) => newsRegion === "world"
          ? !story.articles.some((article) => article.publisher?.startsWith("India: "))
          : story.articles.some((article) => article.publisher?.startsWith("India: "));
        const regionalData = data.filter(inRegion);

        let result = regionalData;
        if (regionalData.length === 0 && !forceRefresh) {
          const processed = await dbService.processNewsIntelligence(cat, 30, false);
          result = processed.filter(inRegion);
        }
        storiesCache.current.set(key, { data: result, fetchedAt: Date.now() });
        if (requestId === storiesRequestId.current) setStories(result);
      } catch (err) {
        if (requestId === storiesRequestId.current) setStoriesError(err instanceof Error ? err.message : "Failed to load AI story clusters.");
      } finally {
        if (requestId === storiesRequestId.current) setIsLoadingStories(false);
      }
    },
    [newsFilter, newsRegion, sortMode]
  );

  const loadArticles = useCallback(
    async (reset = true, forceRefresh = false) => {
      const requestId = reset ? ++articlesRequestId.current : articlesRequestId.current;
      const cat = newsFilter === "all" ? "all" : newsFilter;
      const pub = publisherFilter === "all" ? "all" : publisherFilter;
      const query = searchQuery.trim();
      const key = `${cat}:${pub}:${query}:${sortMode}:${dateFilter}`;
      const cached = reset ? articlesCache.current.get(key) : undefined;
      if (cached) {
        setArticles(cached.data);
        setTotalArticleCount(cached.data.length);
        setArticleOffset(cached.nextOffset);
        setHasMoreArticles(cached.hasMore);
        setIsLoadingArticles(false);
        if (!forceRefresh && Date.now() - cached.fetchedAt < VIEW_CACHE_TTL_MS) return;
      } else if (reset && articlesCache.current.size === 0) {
        setIsLoadingArticles(true);
      }
      if (reset) {
        setArticlesError(null);
        setArticleOffset(0);
      } else {
        setIsLoadingMore(true);
      }
      try {
        const category = newsFilter === "all" ? undefined : newsFilter;
        const publisher = publisherFilter === "all" ? undefined : publisherFilter;
        const sq = query || undefined;
        const offset = reset ? 0 : articleOffset;
        const list = await dbService.getArticlesPaginated(category, publisher, sq, sortMode, PAGE_SIZE + 1, offset);
        const hasMore = list.length > PAGE_SIZE;
        const page = hasMore ? list.slice(0, PAGE_SIZE) : list;
        const filtered = page.filter((a) => isWithinDateFilter(a.published_at || a.fetched_at, dateFilter));
        if (reset) {
          articlesCache.current.set(key, { data: filtered, hasMore, nextOffset: offset + page.length, fetchedAt: Date.now() });
        }
        if (requestId === articlesRequestId.current) {
          if (reset) {
            setArticles(filtered);
            setTotalArticleCount(filtered.length);
          } else {
            const existing = articlesCache.current.get(key);
            const seenIds = new Set(existing?.data.map((article) => article.id) ?? []);
            const additions = filtered.filter((article) => !seenIds.has(article.id));
            const combined = [...(existing?.data ?? []), ...additions];
            articlesCache.current.set(key, {
              data: combined,
              hasMore,
              nextOffset: offset + page.length,
              fetchedAt: Date.now(),
            });
            setArticles(combined);
            setTotalArticleCount(combined.length);
          }
          setHasMoreArticles(hasMore);
          setArticleOffset(offset + page.length);
        }
      } catch (err) {
        if (requestId === articlesRequestId.current) setArticlesError(err instanceof Error ? err.message : "Failed to load dispatches.");
      } finally {
        if (requestId === articlesRequestId.current) {
          setIsLoadingArticles(false);
          setIsLoadingMore(false);
        }
      }
    },
    [newsFilter, publisherFilter, searchQuery, sortMode, dateFilter, articleOffset]
  );

  const loadBriefings = useCallback(async (forceRefresh = false) => {
    const cached = briefingsCache.current;
    if (cached) {
      setBriefings(cached.data);
      if (cached.data.length > 0 && !activeBriefing) setActiveBriefing(cached.data[0]);
      if (!forceRefresh && Date.now() - cached.fetchedAt < VIEW_CACHE_TTL_MS) return;
    }
    setBriefingsError(null);
    try {
      const list = await dbService.getBriefings(undefined, undefined, 10);
      briefingsCache.current = { data: list, fetchedAt: Date.now() };
      setBriefings(list);
      if (list.length > 0 && !activeBriefing) {
        setActiveBriefing(list[0]);
      }
    } catch (err) {
      setBriefingsError(err instanceof Error ? err.message : "Failed to load briefings.");
    }
  }, [activeBriefing]);

  const loadStoriesRef = useRef(loadStories);
  const loadArticlesRef = useRef(loadArticles);
  const loadBriefingsRef = useRef(loadBriefings);
  useEffect(() => { loadStoriesRef.current = loadStories; }, [loadStories]);
  useEffect(() => { loadArticlesRef.current = loadArticles; }, [loadArticles]);
  useEffect(() => { loadBriefingsRef.current = loadBriefings; }, [loadBriefings]);

  const loadConversations = useCallback(async (forceRefresh = false) => {
    if (!forceRefresh && conversationsFetchedAt.current > 0 && Date.now() - conversationsFetchedAt.current < VIEW_CACHE_TTL_MS) return;
    try {
      const list = await dbService.getConversations(20);
      setConversations(list);
      conversationsFetchedAt.current = Date.now();
      if (list.length > 0) {
        const targetId =
          activeConversationId && list.some((c) => c.id === activeConversationId)
            ? activeConversationId
            : list[0].id;
        setActiveConversationId(targetId);
        const msgs = await dbService.getConversationMessages(targetId);
        setMessages(msgs);
      } else {
        setMessages([]);
      }
    } catch (err) {
      console.warn("Failed to load conversations:", err);
    }
  }, [activeConversationId, conversations.length]);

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

  const loadFinanceQuotes = useCallback(async (forceRefresh = false) => {
    if (!forceRefresh && quotes.length > 0 && Date.now() - financeFetchedAt.current < VIEW_CACHE_TTL_MS) return;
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
      setFinanceError(watchlistResult.reason instanceof Error ? watchlistResult.reason.message : "Failed to fetch global market quotes.");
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
  }, [quotes.length, refreshIndianIndices]);

  // ── On mount: load publishers
  useEffect(() => {
    loadPublishers();
  }, [loadPublishers]);

  // ── Reload when active view changes
  useEffect(() => {
    if (activeView === "home" || activeView === "intelligence") {
      loadStories();
    } else if (activeView === "news") {
      loadArticles(true);
    } else if (activeView === "briefings") {
      loadBriefings();
    } else if (activeView === "assistant") {
      setSyncError(null);
      loadConversations();
    } else if (activeView === "finance") {
      loadFinanceQuotes();
    }
  }, [activeView, loadStories, loadArticles, loadBriefings, loadConversations, loadFinanceQuotes]);

  useEffect(() => {
    if (activeView !== "finance") return;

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
  }, [activeView, refreshIndianIndices]);

  useEffect(() => {
    if (newsRefreshVersion === 0) return;
    for (const [key, value] of storiesCache.current) storiesCache.current.set(key, { ...value, fetchedAt: 0 });
    for (const [key, value] of articlesCache.current) articlesCache.current.set(key, { ...value, fetchedAt: 0 });
    if (briefingsCache.current) briefingsCache.current = { ...briefingsCache.current, fetchedAt: 0 };
    if (activeView === "home" || activeView === "intelligence") void loadStoriesRef.current();
    else if (activeView === "news") void loadArticlesRef.current(true);
    else if (activeView === "briefings") void loadBriefingsRef.current();
  }, [newsRefreshVersion, activeView]);

  // Scroll to bottom of assistant messages
  useEffect(() => {
    if (activeView === "assistant") {
      chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, activeView]);

  // Listen for background auto-clustering from RSS sync
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("stories-refreshed", () => {
      for (const [key, value] of storiesCache.current) storiesCache.current.set(key, { ...value, fetchedAt: 0 });
      if (briefingsCache.current) briefingsCache.current = { ...briefingsCache.current, fetchedAt: 0 };
      if (activeView === "home" || activeView === "intelligence") void loadStoriesRef.current(false);
      else if (activeView === "briefings") void loadBriefingsRef.current();
    })
      .then((unsub) => {
        unlisten = unsub;
      })
      .catch(() => {});

    return () => {
      if (unlisten) unlisten();
    };
  }, [activeView]);

  // ─────────────────────────────────────────────────────────────────────────
  // Handlers
  // ─────────────────────────────────────────────────────────────────────────

  const handleManualSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncError(null);
    setSyncStatus("Fetching live feeds...");
    try {
      const report: SyncReport = await dbService.syncNewsFeeds();
      const newCount = Number(report.new_articles);
      const prunedCount = Number(report.pruned_articles);
      const updateMessage = newCount > 0 ? `Updated • ${newCount} new dispatches` : "Feeds up-to-date";
      setSyncStatus(
        prunedCount > 0
          ? `${updateMessage} • removed ${prunedCount} older than 24 hours`
          : updateMessage,
      );
      if (report.errors && report.errors.length > 0) {
        setSyncError(`Warning: ${report.errors.length} feeds had timeouts or errors`);
      }
      await loadArticles(true, true);
      if (activeView === "intelligence" || newCount > 0) {
        await loadStories(true);
      }
      if (activeView === "briefings") {
        await loadBriefings();
      }
    } catch {
      setSyncError("Feed sync or 24-hour cleanup failed. Showing cached dispatches.");
    } finally {
      setIsSyncing(false);
      setTimeout(() => setSyncStatus(null), 5000);
    }
  };

  const handleProcessAiIntelligence = async () => {
    if (isProcessingAi) return;
    setIsProcessingAi(true);
    setStoriesError(null);
    try {
      await loadStories(true);
      setSyncStatus("AI Intelligence clusters updated");
      setTimeout(() => setSyncStatus(null), 4000);
    } catch (err) {
      setStoriesError(err instanceof Error ? err.message : "Failed to update AI intelligence clusters.");
    } finally {
      setIsProcessingAi(false);
    }
  };

  const handleGenerateBriefing = async () => {
    if (isGeneratingBriefing) return;
    setIsGeneratingBriefing(true);
    setBriefingsError(null);
    try {
      const briefing = await dbService.generateBriefing(selectedBriefingType, selectedBriefingLength);
      setActiveBriefing(briefing);
      await loadBriefings();
      setSyncStatus(`Generated ${briefing.title}`);
      setTimeout(() => setSyncStatus(null), 4000);
    } catch (err) {
      setBriefingsError(err instanceof Error ? err.message : "Failed to compile briefing. Check AI settings.");
    } finally {
      setIsGeneratingBriefing(false);
    }
  };

  const askQuestion = useCallback(async (query: string, speakResponse = false) => {
    const text = query.trim();
    if (!text || isAskingAi) return;
    setIsAskingAi(true);
    setAiAnswer(null);
    setSyncError(null);
    try {
      const answer = await dbService.askQuestion(text);
      setAiAnswer(answer);
      setAnswerViewMode("direct");
      if (speakResponse || ttsService.isAutoSpeakEnabled()) {
        ttsService.speak(answer.answer);
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : "Ask Orbit failed.");
    } finally {
      setIsAskingAi(false);
    }
  }, [isAskingAi]);

  const handleQuestionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;

    if (activeView === "news") {
      loadArticles(true);
      return;
    }

    await askQuestion(query);
  };

  // ── Assistant Chat Handlers ───────────────────────────────────────────────
  const sendAssistantMessage = async (message: string, speakResponse = false) => {
    const text = message.trim();
    if (!text || isSendingMessage) return;

    setIsSendingMessage(true);
    setAssistantInput("");

    // Optimistically add user message to feed
    const tempUserMsg: ConversationMessage = {
      id: Date.now(),
      conversation_id: activeConversationId || 0,
      role: "user",
      content: text,
      created_at: "Just now",
    };
    setMessages((prev) => [...prev, tempUserMsg]);

    try {
      const desktopCommandReply = await runApprovedDesktopCommand(text);
      if (desktopCommandReply) {
        const assistantMsg: ConversationMessage = {
          id: Date.now() + 1,
          conversation_id: activeConversationId || 0,
          role: "assistant",
          content: desktopCommandReply,
          created_at: "Just now",
        };
        setMessages((prev) => [...prev, assistantMsg]);
        if (speakResponse) ttsService.speak(desktopCommandReply);
        return;
      }

      const reply = await dbService.sendAssistantMessage(text, activeConversationId || undefined);
      setActiveConversationId(reply.conversation_id);

      const assistantMsg: ConversationMessage = {
        id: reply.message_id,
        conversation_id: reply.conversation_id,
        role: "assistant",
        content: reply.content,
        sources_json: reply.sources.length > 0 ? JSON.stringify(reply.sources) : undefined,
        created_at: reply.created_at,
      };

      setMessages((prev) => [...prev, assistantMsg]);
      await loadConversations();

      const hasAssistantAnswer = reply.model !== "error-fallback" && reply.model !== "local-preview";
      if (hasAssistantAnswer && (speakResponse || ttsService.isAutoSpeakEnabled())) {
        ttsService.speak(reply.content);
      }
    } catch (err) {
      const errMsg: ConversationMessage = {
        id: Date.now() + 1,
        conversation_id: activeConversationId || 0,
        role: "assistant",
        content: `Error: ${err instanceof Error ? err.message : "Assistant response failed. Check Settings > Multi-Provider AI."}`,
        created_at: "Just now",
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setIsSendingMessage(false);
    }
  };

  const handleSendAssistant = async (e: FormEvent) => {
    e.preventDefault();
    await sendAssistantMessage(assistantInput);
  };

  const handleSelectConversation = async (id: number) => {
    setActiveConversationId(id);
    try {
      const msgs = await dbService.getConversationMessages(id);
      setMessages(msgs);
    } catch {
      // ignore
    }
  };

  const handleNewConversation = () => {
    setActiveConversationId(null);
    setMessages([]);
    setAssistantInput("");
  };

  const handleDeleteConversation = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await dbService.deleteConversation(id);
      if (activeConversationId === id) {
        handleNewConversation();
      }
      await loadConversations();
    } catch {
      // ignore
    }
  };

  const handleToggleTts = (text: string, msgId: number) => {
    if (playingMessageId === msgId) {
      ttsService.stop();
      setPlayingMessageId(null);
    } else {
      setPlayingMessageId(msgId);
      ttsService.speak(text, () => setPlayingMessageId(null));
    }
  };

  // ── Voice Input Handlers ──────────────────────────────────────────────────
  const handleMicSearch = async () => {
    if (micActive) {
      voiceService.stopListening();
      setMicActive(false);
    } else {
      setMicActive(true);
      const started = await voiceService.startListening(
        (transcript) => {
          setSearchQuery(transcript);
          if (activeView !== "news") {
            void askQuestion(transcript, true);
          }
        },
        (err) => {
          setSyncError(err);
          if (err.startsWith("Automatic silence detection is unavailable") || err.startsWith("Automatic stop unavailable:")) {
            return;
          }
          setMicActive(false);
        },
        () => setMicActive(false),
        { autoStopAfterSilenceMs: 1800 }
      );
      if (!started) setMicActive(false);
    }
  };

  const handleMicAssistant = async () => {
    if (assistantMicActive) {
      voiceService.stopListening();
      setAssistantMicActive(false);
    } else {
      setAssistantMicActive(true);
      const started = await voiceService.startListening(
        (transcript) => {
          setAssistantInput(transcript);
          void sendAssistantMessage(transcript, true);
        },
        (err) => {
          setSyncError(err);
          if (err.startsWith("Automatic silence detection is unavailable") || err.startsWith("Automatic stop unavailable:")) {
            return;
          }
          setAssistantMicActive(false);
        },
        () => setAssistantMicActive(false),
        { autoStopAfterSilenceMs: 1800 }
      );
      if (!started) setAssistantMicActive(false);
    }
  };

  // ── Finance Handlers ──────────────────────────────────────────────────────
  const handleAddWatchlistTicker = async (e: FormEvent) => {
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
  };

  const handleOpenArticle = async (url: string) => {
    try {
      const trimmed = url.trim();
      if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
        console.warn("Blocked non-HTTP link navigation for security:", url);
        return;
      }
      if (isTauriEnvironment()) {
        await openUrl(trimmed);
      } else {
        window.open(trimmed, "_blank", "noopener,noreferrer");
      }
    } catch {
      // ignore
    }
  };

  const handleLoadMore = () => {
    if (!isLoadingMore && hasMoreArticles) {
      loadArticles(false);
    }
  };

  const formatTime = (dateStr: string | null) => {
    if (!dateStr) return "Recent";
    try {
      const diffMs = Date.now() - new Date(dateStr).getTime();
      const diffMins = Math.floor(diffMs / 60000);
      if (diffMins < 1) return "Just now";
      if (diffMins < 60) return `${diffMins}m ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      return `${Math.floor(diffHours / 24)}d ago`;
    } catch {
      return "Recent";
    }
  };

  const filterTabs: Array<{ id: NewsFilterCategory; label: string }> = [
    { id: "all", label: "All Topics" },
    { id: "world", label: "World" },
    { id: "technology", label: "Technology" },
    { id: "ai", label: "AI" },
    { id: "finance", label: "Finance" },
    { id: "business", label: "Business" },
  ];

  const activeFiltersCount =
    (publisherFilter !== "all" ? 1 : 0) +
    (sortMode !== "latest" ? 1 : 0) +
    (dateFilter !== "all" ? 1 : 0);

  const renderCandlestickChart = (candles: StockCandle[], axisCurrency: string | null = "USD") => {
    if (!candles.length) return null;

    const width = 164;
    const height = 68;
    const plotTop = 6;
    const plotBottom = 47;
    const left = 5;
    const plotRight = 126;
    const plotWidth = plotRight - left;
    const min = Math.min(...candles.map((candle) => candle.low));
    const max = Math.max(...candles.map((candle) => candle.high));
    const range = max - min || Math.max(Math.abs(max) * 0.02, 1);
    const y = (price: number) => plotBottom - ((price - min) / range) * (plotBottom - plotTop);
    const step = plotWidth / candles.length;
    const bodyWidth = Math.min(8, step * 0.48);
    const gridLines = [plotTop, (plotTop + plotBottom) / 2, plotBottom];
    const priceLevels = [max, (max + min) / 2, min];
    const firstDate = new Date(candles[0].timestamp * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const lastDate = new Date(candles[candles.length - 1].timestamp * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const formatAxisPrice = (price: number) => {
      const compact = price >= 1_000_000
        ? `${(price / 1_000_000).toFixed(1)}M`
        : price >= 1000
        ? `${(price / 1000).toFixed(1)}k`
        : price.toFixed(price < 1 ? 3 : 2);
      const symbol = axisCurrency === "INR" ? "₹" : axisCurrency === "USD" ? "$" : "";
      return `${symbol}${compact}`;
    };

    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`OHLC candlestick chart with ${candles.length} trading sessions`}
        className="shrink-0 overflow-visible"
      >
        <title>Daily open, high, low, and close prices</title>
        {gridLines.map((lineY) => (
          <line
            key={lineY}
            x1={left}
            y1={lineY}
            x2={plotRight}
            y2={lineY}
            stroke="var(--border)"
            strokeWidth="0.7"
            opacity="0.75"
          />
        ))}
        {priceLevels.map((price, index) => (
          <text
            key={index}
            x={plotRight + 5}
            y={gridLines[index] + 2.5}
            fontSize="7"
            fill="var(--muted-foreground)"
          >
            {formatAxisPrice(price)}
          </text>
        ))}
        {candles.map((candle, index) => {
          const centerX = left + step * (index + 0.5);
          const openY = y(candle.open);
          const closeY = y(candle.close);
          const rising = candle.close > candle.open;
          const falling = candle.close < candle.open;
          const color = rising ? "var(--market-up)" : falling ? "var(--market-down)" : "var(--muted-foreground)";
          const bodyTop = Math.min(openY, closeY);
          const bodyHeight = Math.max(1.5, Math.abs(openY - closeY));

          return (
            <g key={candle.timestamp} aria-label={`Open ${candle.open}, high ${candle.high}, low ${candle.low}, close ${candle.close}`}>
              <line
                x1={centerX}
                y1={y(candle.high)}
                x2={centerX}
                y2={y(candle.low)}
                stroke={color}
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <rect
                x={centerX - bodyWidth / 2}
                y={bodyTop}
                width={bodyWidth}
                height={bodyHeight}
                fill={color}
                rx="0.6"
              />
              <title>{`${new Date(candle.timestamp * 1000).toLocaleDateString()}: O ${candle.open}, H ${candle.high}, L ${candle.low}, C ${candle.close}`}</title>
            </g>
          );
        })}
        <text x={left} y="62" fontSize="7" fill="var(--muted-foreground)">{firstDate}</text>
        <text x={plotRight} y="62" fontSize="7" fill="var(--muted-foreground)" textAnchor="end">{lastDate}</text>
      </svg>
    );
  };

  return (
    <Card
      onClick={(e) => e.stopPropagation()}
      className="orbit-panel relative w-[680px] h-[520px] p-0 gap-0 bg-background border-border hover:border-foreground/30 rounded-[10px] overflow-hidden transition-colors duration-150 text-foreground select-none flex flex-col"
    >
      {/* ── Top Header Bar ──────────────────────────────────────────────── */}
      <div
        data-tauri-drag-region
        className="flex items-center justify-between px-4 pt-2.5 pb-2 cursor-move bg-background border-b border-border shrink-0"
      >
        {/* Brand & View Mode Toggle */}
        <div className="flex items-center space-x-3" data-tauri-drag-region="false">
          <div className="flex items-center space-x-2 pointer-events-none">
            <div className="w-6 h-6 rounded-[5px] bg-muted border border-border flex items-center justify-center text-foreground">
              <OrbitLogo className="w-3.5 h-3.5" />
            </div>
            <span className="font-semibold text-xs tracking-tight text-foreground">Orbit</span>
          </div>

          <Separator orientation="vertical" className="h-3.5 bg-white/[0.1]" />

          {/* Utility and content views */}
          <div className="flex items-center space-x-0.5 bg-background p-0.5 rounded-[6px] border border-border">
            {[
              { id: "home" as IslandViewMode, label: "Home", icon: <Activity className="w-2.5 h-2.5" /> },
              { id: "intelligence" as IslandViewMode, label: "AI Stories", icon: <Sparkles className="w-2.5 h-2.5" /> },
              { id: "assistant" as IslandViewMode, label: "Assistant", icon: <Bot className="w-2.5 h-2.5" /> },
              { id: "briefings" as IslandViewMode, label: "Briefings", icon: <BookOpen className="w-2.5 h-2.5" /> },
              { id: "finance" as IslandViewMode, label: "Markets", icon: <TrendingUp className="w-2.5 h-2.5 text-emerald-400" /> },
              { id: "news" as IslandViewMode, label: "Dispatches", icon: <Radio className="w-2.5 h-2.5" /> },
            ].map((tab) => {
              const active = activeView === tab.id;
              return (
                <Button
                  key={tab.id}
                  variant={active ? "secondary" : "ghost"}
                  size="xs"
                  onClick={() => setActiveView(tab.id)}
                  className={`h-5 px-2 text-[10px] rounded-lg gap-1 ${
                    active
                      ? "bg-secondary text-secondary-foreground border border-border font-medium"
                        : "text-neutral-400 hover:text-white"
                  }`}
                >
                  <span className={active ? accent.text : "text-muted-foreground"}>{tab.icon}</span>
                  <span>{tab.label}</span>
                </Button>
              );
            })}
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center space-x-1" data-tauri-drag-region="false">
          {activeView !== "storage" && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    disabled={isSyncing || isProcessingAi}
                    onClick={
                      activeView === "intelligence" || activeView === "home"
                        ? handleProcessAiIntelligence
                        : activeView === "finance"
                        ? () => loadFinanceQuotes(true)
                        : handleManualSync
                    }
                    className={`rounded-lg transition-all ${
                      isSyncing || isProcessingAi
                        ? "text-amber-400"
                        : `text-neutral-400 hover:${accent.textLight} hover:bg-white/[0.06]`
                    }`}
                  />
                }
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing || isProcessingAi || isLoadingQuotes ? "animate-spin" : ""}`} />
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {activeView === "intelligence" || activeView === "home" ? "Re-process AI Intelligence" : activeView === "finance" ? "Refresh Quotes" : "Sync RSS Feeds"}
              </TooltipContent>
            </Tooltip>
          )}

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={onOpenSettings}
                  className={`text-neutral-400 hover:${accent.textLight} hover:bg-white/[0.06] rounded-lg`}
                />
              }
            >
              <Settings className="w-3.5 h-3.5" />
            </TooltipTrigger>
            <TooltipContent side="bottom">Settings & AI Configuration</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={onCollapse}
                  className="text-neutral-400 hover:text-neutral-200 hover:bg-white/[0.06] rounded-lg"
                />
              }
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </TooltipTrigger>
            <TooltipContent side="bottom">Collapse to Pill (Esc)</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={onCloseWindow}
                  className="text-neutral-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg"
                />
              }
            >
              <X className="w-3.5 h-3.5" />
            </TooltipTrigger>
            <TooltipContent side="bottom">Hide to Tray</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* ── Main Content Area ──────────────────────────────────────────── */}
      <CardContent className="px-5 py-3 flex-1 flex flex-col space-y-2 overflow-hidden min-h-0">

        {/* Top greeting header (in non-assistant modes) */}
        {activeView !== "assistant" && activeView !== "storage" && (
          <div className="flex items-center justify-between shrink-0">
            <div className="space-y-0">
              <p className="text-[9px] text-neutral-500 uppercase tracking-widest">{getTodayLabel()}</p>
              <p className="text-xs font-semibold text-white leading-tight">
                {getGreeting()} —{" "}
                <span className="text-muted-foreground">
                  {stories.length > 0 ? `${stories.length} stories synthesized` : "Ready for your intelligence stream"}
                </span>
              </p>
            </div>
            <div className="flex items-center space-x-2 text-[10px] text-neutral-500">
              {articles.length > 0 && (
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                  {totalArticleCount} dispatches
                </span>
              )}

              {quotes.length > 0 && (
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400 inline-block" />
                  {quotes.length} assets
                </span>
              )}
            </div>
          </div>
        )}

        {/* Global Search Bar (used in Stories, Briefings, News) */}
        {activeView !== "assistant" && activeView !== "finance" && activeView !== "storage" && activeView !== "intelligence" && (
          <form
            onSubmit={handleQuestionSubmit}
            className="group relative flex items-center bg-background border border-input hover:border-foreground/30 focus-within:border-ring rounded-[6px] px-3 py-1.5 transition-colors duration-150 shrink-0"
          >
            <Search className={`w-3.5 h-3.5 text-neutral-400 group-focus-within:${accent.text} mr-2.5 shrink-0 transition-colors`} />

            <Input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
              placeholder={
                activeView === "news"
                  ? "Search raw dispatches by keyword or publisher..."
                  : "Ask Orbit (e.g. Why did NVIDIA decline? What happened in AI?)..."
              }
              className="h-7 border-0 bg-transparent px-0 py-0 text-xs font-medium text-white placeholder:text-neutral-500 focus-visible:ring-0 focus-visible:border-0 shadow-none"
            />

            <div className="flex items-center space-x-1 shrink-0 ml-2">
              {searchQuery && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => {
                    setSearchQuery("");
                    setAiAnswer(null);
                    inputRef.current?.focus();
                  }}
                  className="text-neutral-400 hover:text-white rounded-md"
                >
                  <X className="w-3 h-3" />
                </Button>
              )}

              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={handleMicSearch}
                      className={`rounded-lg transition-all duration-200 ${
                        micActive
                          ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40 animate-pulse"
                          : "text-neutral-400 hover:text-white hover:bg-white/[0.06]"
                      }`}
                    />
                  }
                >
                  <Mic className="w-3 h-3" />
                </TooltipTrigger>
                <TooltipContent side="top">Voice Input</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="submit"
                      variant="ghost"
                      size="icon-xs"
                      disabled={!searchQuery.trim() || isAskingAi}
                      className="text-neutral-400 hover:text-white hover:bg-white/[0.06] rounded-lg disabled:opacity-40"
                    />
                  }
                >
                  {isAskingAi ? (
                    <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
                  ) : (
                    <CornerDownLeft className="w-3 h-3" />
                  )}
                </TooltipTrigger>
                <TooltipContent side="top">Ask Orbit (Enter)</TooltipContent>
              </Tooltip>
            </div>
          </form>
        )}

        {automaticNewsSyncError && activeView !== "storage" && (
          <div
            role="alert"
            className="shrink-0 rounded-md border border-amber-500/20 bg-amber-500/[0.06] px-2.5 py-1.5 text-[9px] text-amber-200"
          >
            News refresh completed with feed errors. Cached news is still available. {automaticNewsSyncError}
          </div>
        )}

        {/* Sync / Status Banners */}
        {syncStatus && (
          <div className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-300 flex items-center justify-between shrink-0">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {syncStatus}
            </span>
            <Button variant="ghost" size="xs" onClick={() => setSyncStatus(null)} className="h-4 px-1 text-[9px] text-emerald-400">
              ✕
            </Button>
          </div>
        )}

        {syncError && (
          <div className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-300 flex items-center justify-between shrink-0">
            <span className="flex items-center gap-1.5">
              <Shield className="w-3 h-3 text-amber-400" />
              {syncError}
            </span>
            <Button variant="ghost" size="xs" onClick={() => setSyncError(null)} className="h-4 px-1 text-[9px] text-amber-400">
              ✕
            </Button>
          </div>
        )}

        {/* ── CONVERSATIONAL Q&A RESULT (In Stories View) ──────────────── */}
        {aiAnswer && (activeView === "intelligence" || activeView === "home") && (
          <div className="p-3.5 rounded-2xl bg-[#0e1017] border border-amber-400/30 shadow-lg space-y-2.5 animate-in fade-in slide-in-from-top-2 duration-200 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Badge variant="outline" className="text-[9px] bg-amber-400/15 text-amber-300 border-amber-400/30 gap-1">
                  <Bot className="w-2.5 h-2.5" />
                  <span>Orbit Answer</span>
                </Badge>
                <span className="text-[11px] font-medium text-white truncate max-w-[300px]">
                  &ldquo;{aiAnswer.question}&rdquo;
                </span>
              </div>

              <div className="flex items-center space-x-1">
                <div className="flex items-center space-x-0.5 bg-black/40 p-0.5 rounded-lg border border-white/[0.06]">
                  {(["direct", "simple", "decision"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setAnswerViewMode(mode)}
                      className={`px-1.5 py-0.5 text-[9px] rounded font-medium cursor-pointer ${
                        answerViewMode === mode
                          ? "bg-amber-400/20 text-amber-200"
                          : "text-neutral-400 hover:text-white"
                      }`}
                    >
                      {mode === "direct" ? "Direct" : mode === "simple" ? "Simple" : "Strategic"}
                    </button>
                  ))}
                </div>

                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => {
                    const textToSpeak =
                      answerViewMode === "simple"
                        ? aiAnswer.simple_explanation || aiAnswer.answer
                        : answerViewMode === "decision"
                        ? aiAnswer.decision_explanation || aiAnswer.answer
                        : aiAnswer.answer;
                    handleToggleTts(textToSpeak, 999999);
                  }}
                  className="text-neutral-400 hover:text-amber-300 h-5 w-5 rounded"
                  title="Speak Answer"
                >
                  <Volume2 className="w-3 h-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setAiAnswer(null)}
                  className="text-neutral-400 hover:text-white h-5 w-5 rounded"
                >
                  ✕
                </Button>
              </div>
            </div>

            <div className="text-xs text-neutral-200 leading-relaxed">
              <AnswerContent
                content={
                  answerViewMode === "simple"
                    ? aiAnswer.simple_explanation || aiAnswer.answer
                    : answerViewMode === "decision"
                    ? aiAnswer.decision_explanation || aiAnswer.answer
                    : aiAnswer.answer
                }
              />
            </div>
            {(aiAnswer.sources.length > 0 || aiAnswer.web_sources.length > 0 || aiAnswer.market_data_sources.length > 0) && (
              <div className="space-y-2 border-t border-white/[0.07] pt-2">
                {aiAnswer.sources.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[9px] font-semibold uppercase tracking-wider text-neutral-400">
                      Orbit sources
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {aiAnswer.sources.slice(0, 6).map((source) => (
                        <button
                          key={source.id}
                          type="button"
                          onClick={() => handleOpenArticle(source.article_url)}
                          className="inline-flex items-center gap-1 rounded border border-white/[0.06] bg-white/[0.04] px-1.5 py-0.5 text-[9px] text-amber-300 hover:bg-white/[0.08]"
                        >
                          {source.publisher || "Source"}
                          <ArrowUpRight className="h-2.5 w-2.5 opacity-60" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {aiAnswer.web_sources.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[9px] font-semibold uppercase tracking-wider text-neutral-400">
                      Fresh web sources
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {aiAnswer.web_sources.map((source) => (
                        <button
                          key={source.url}
                          type="button"
                          onClick={() => handleOpenArticle(source.url)}
                          className="inline-flex items-center gap-1 rounded border border-sky-400/15 bg-sky-400/[0.05] px-1.5 py-0.5 text-[9px] text-sky-300 hover:bg-sky-400/[0.1]"
                        >
                          {source.title}
                          <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {aiAnswer.market_data_sources.length > 0 && (
                  <div className="text-[9px] text-neutral-400">
                    Live market quotes: {aiAnswer.market_data_sources
                      .map((source) => `${source.symbol} · ${source.provider}`)
                      .join(", ")}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── QUICK SPACE: utility grid and focused briefing card ───────── */}
        {activeView === "home" && (
          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5">
            <div className="grid grid-cols-3 gap-1.5">
              {[
                {
                  id: "ask",
                  title: "Ask Orbit",
                  detail: "Search, reason, get an answer.",
                  icon: <Sparkles className="h-3.5 w-3.5" />,
                  action: () => setActiveView("assistant"),
                },
                {
                  id: "briefing",
                  title: "News briefing",
                  detail: briefings.length ? `${briefings.length} briefings available` : "Your daily digest",
                  icon: <BookOpen className="h-3.5 w-3.5" />,
                  action: () => setActiveView("briefings"),
                },
                {
                  id: "world",
                  title: "World news",
                  detail: "Global headlines, concise.",
                  icon: <Radio className="h-3.5 w-3.5" />,
                  action: () => {
                    setNewsFilter("world");
                    setActiveView("news");
                  },
                },
                {
                  id: "technology",
                  title: "Technology & AI",
                  detail: "Models, hardware, research.",
                  icon: <Bot className="h-3.5 w-3.5" />,
                  action: () => {
                    setNewsFilter("technology");
                    setActiveView("news");
                  },
                },
                {
                  id: "finance",
                  title: "Finance snapshot",
                  detail: quotes.length ? `${quotes.length} watchlist assets` : "Markets at a glance",
                  icon: <TrendingUp className="h-3.5 w-3.5" />,
                  action: () => setActiveView("finance"),
                },
                {
                  id: "system",
                  title: "System status",
                  detail: "Runtime and app health",
                  icon: <Activity className="h-3.5 w-3.5" />,
                  action: () => setHomeDetail("system"),
                },
                {
                  id: "storage",
                  title: "Drive storage",
                  detail: "Space use and large files",
                  icon: <HardDrive className="h-3.5 w-3.5" />,
                  action: () => setActiveView("storage"),
                },
              ].map((tool) => {
                const selected = homeDetail === tool.id || (tool.id === "briefing" && homeDetail === "briefing");
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={tool.action}
                    className={`group flex h-[54px] min-w-0 items-start gap-2 rounded-[6px] border px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                      selected
                        ? "border-foreground/40 bg-secondary"
                          : "border-border bg-card hover:border-foreground/30 hover:bg-accent"
                    }`}
                  >
                    <span className={`mt-0.5 shrink-0 ${selected ? accent.text : "text-muted-foreground"}`}>{tool.icon}</span>
                    <span className="min-w-0">
                        <span className="block truncate text-[10px] font-medium text-foreground">{tool.title}</span>
                        <span className="mt-0.5 block truncate text-[8px] text-muted-foreground">{tool.detail}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {homeDetail === "briefing" && (
              <section className="rounded-[6px] border border-border bg-card px-3 py-2.5" aria-label="Daily briefing">
                <div className="mb-1.5 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-card-foreground">
                    <BookOpen className={`h-3 w-3 ${accent.text}`} />
                    Daily Briefing
                  </div>
                  <span className="text-[8px] text-muted-foreground">{getTodayLabel()}</span>
                </div>
                {stories[0] ? (
                  <>
                    <button
                      type="button"
                      onClick={() => stories[0].articles[0] && handleOpenArticle(stories[0].articles[0].article_url)}
                      className="block max-w-full truncate text-left text-[10px] font-medium text-card-foreground hover:underline focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {stories[0].cluster.title}
                    </button>
                    <p className="mt-1 line-clamp-2 text-[9px] leading-relaxed text-muted-foreground">
                      {stories[0].cluster.simple_summary || stories[0].cluster.what_happened}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between text-[8px] text-muted-foreground">
                      <span>{stories[0].articles[0]?.publisher || "Orbit news sources"} · {formatTime(stories[0].cluster.created_at)}</span>
                      <button type="button" onClick={() => setActiveView("briefings")} className="text-foreground hover:underline">
                        Read briefing <ExternalLink className="ml-0.5 inline h-2.5 w-2.5" />
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-[9px] text-muted-foreground">
                    {isLoadingStories ? "Preparing your latest briefing…" : "Sync news sources to prepare your first briefing."}
                  </p>
                )}
              </section>
            )}

            {homeDetail === "system" && (
              <section className="flex items-center justify-between rounded-[6px] border border-border bg-card px-3 py-2.5">
                <div>
                  <p className="text-[10px] font-medium text-card-foreground">Orbit is ready</p>
                  <p className="mt-1 text-[9px] text-muted-foreground">{isTauriEnvironment() ? "Windows desktop runtime · Connected" : "Browser preview · Desktop runtime unavailable"}</p>
                </div>
                <span className="rounded-[4px] border border-border bg-secondary px-1.5 py-1 text-[8px] text-secondary-foreground">STATUS</span>
              </section>
            )}

          </div>
        )}

        {activeView === "storage" && (
          <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
            <StorageAnalyzer
              onBackToHome={() => setActiveView("home")}
              onAnalyze={onStorageScan}
              report={storageScanReport}
              isScanning={isStorageScanning}
              error={storageScanError}
            />
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            VIEW 1: AI STORY INTELLIGENCE CLUSTERS
        ══════════════════════════════════════════════════════════════ */}
        {activeView === "intelligence" && (
          <div className="flex-1 flex flex-col min-h-0 space-y-2">
            <div className="flex items-center justify-between shrink-0 pb-1 gap-2 min-w-0">
              <div role="group" aria-label="News region" className="flex items-center gap-1 shrink-0">
                {(["world", "india"] as NewsRegion[]).map((region) => (
                  <Button key={region} variant={newsRegion === region ? "secondary" : "ghost"} size="xs"
                    aria-pressed={newsRegion === region} onClick={() => {
                      if (newsRegion === region) return;
                      setNewsRegion(region);
                    }}
                    className={`h-6 px-2.5 text-[10px] rounded-lg capitalize ${newsRegion === region ? `${accent.bgSubtle} ${accent.textLight} border ${accent.borderSubtle}` : "text-neutral-400"}`}>
                    {region === "world" ? "World News" : "India News"}
                  </Button>
                ))}
              </div>
              <div className="flex min-w-0 flex-1 items-center space-x-1 overflow-x-auto no-scrollbar">
                {filterTabs.map((tab) => {
                  const isSelected = newsFilter === tab.id;
                  return (
                    <Button
                      key={tab.id}
                      variant={isSelected ? "secondary" : "ghost"}
                      size="xs"
                      onClick={() => setNewsFilter(tab.id)}
                      className={`h-5 px-2 text-[10px] rounded-lg shrink-0 transition-all ${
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

              <div className="flex items-center gap-1.5 shrink-0">
                <div role="group" aria-label="Story sorting and summary style" className="flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-black/40 p-0.5">
                  {(["latest", "importance"] as SortMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={sortMode === mode}
                      onClick={() => setSortMode(mode)}
                      className={`flex h-5 items-center gap-1 rounded-md px-1.5 text-[9px] font-medium transition-colors cursor-pointer ${
                        sortMode === mode
                          ? `${accent.bgSubtle} ${accent.textLight} border ${accent.borderSubtle}`
                          : "border border-transparent text-neutral-400 hover:text-neutral-100"
                      }`}
                    >
                      {mode === "latest" ? <ArrowDownUp className="h-2.5 w-2.5" /> : null}
                      <span>{mode === "latest" ? "Latest" : "Impact"}</span>
                    </button>
                  ))}
                  <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-white/10" />
                  {(["simple", "detailed", "decision"] as ExplanationMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={explanationMode === mode}
                      onClick={() => setExplanationMode(mode)}
                      className={`h-5 rounded-md px-1.5 text-[9px] font-medium transition-colors cursor-pointer ${
                        explanationMode === mode
                          ? `${accent.bgSubtle} ${accent.textLight} border ${accent.borderSubtle}`
                          : "border border-transparent text-neutral-400 hover:text-neutral-100"
                      }`}
                    >
                      {mode.charAt(0).toUpperCase() + mode.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {storiesError && (
              <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-300 flex items-center gap-2 shrink-0">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span className="flex-1">{storiesError}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-0">
              {isLoadingStories ? (
                <div className="space-y-2 py-2">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/[0.04] animate-pulse space-y-2">
                      <div className="flex justify-between">
                        <div className="h-3 w-28 bg-white/[0.08] rounded" />
                        <div className="h-3 w-16 bg-white/[0.06] rounded" />
                      </div>
                      <div className="h-4 w-5/6 bg-white/[0.05] rounded" />
                    </div>
                  ))}
                </div>
              ) : stories.length > 0 ? (
                stories.map(({ cluster, articles: clusterArticles }) => {
                  const activeExplanation =
                    explanationMode === "simple"
                      ? cluster.simple_summary || cluster.what_happened
                      : explanationMode === "detailed"
                      ? cluster.detailed_summary || cluster.why_it_happened
                      : cluster.decision_summary || cluster.why_it_matters;

                  return (
                    <div
                      key={cluster.id}
                      className="p-3.5 rounded-2xl bg-white/[0.025] hover:bg-white/[0.04] border border-white/[0.08] hover:border-white/[0.14] transition-all space-y-2"
                    >
                      <div className="flex items-center justify-between text-[10px]">
                        <div className="flex items-center space-x-1.5">
                          <Badge variant="outline" className="h-4 px-1.5 py-0 text-[8px] uppercase tracking-wider bg-white/[0.04] border-white/[0.08] text-neutral-300 rounded font-semibold">
                            {cluster.category}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={`h-4 px-1.5 py-0 text-[8px] font-semibold rounded gap-1 ${
                              cluster.importance_score >= 80
                                ? "bg-amber-400/15 text-amber-300 border-amber-400/30"
                                : "bg-sky-400/15 text-sky-300 border-sky-400/30"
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
                        <span className="text-neutral-500 text-[10px]">{formatTime(cluster.created_at)}</span>
                      </div>

                      <h3 className="text-sm font-semibold text-white leading-snug">{cluster.title}</h3>

                      <div className={`space-y-1 border-l-2 ${accent.borderSubtle} pl-3 py-0.5`}>
                        <p className="text-[12px] text-neutral-200 leading-relaxed">{activeExplanation}</p>
                      </div>

                      <div className="pt-2 border-t border-white/[0.05] flex items-center justify-between text-[10px]">
                        <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar">
                          {clusterArticles.slice(0, 3).map((art) => (
                            <button
                              key={art.id}
                              type="button"
                              onClick={() => handleOpenArticle(art.article_url)}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.04] hover:bg-white/[0.08] text-neutral-300 hover:text-white border border-white/[0.06] text-[9px] cursor-pointer"
                            >
                              <span>{art.publisher || "Wire"}</span>
                              <ArrowUpRight className="w-2.5 h-2.5 opacity-60" />
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveView("assistant");
                            setAssistantInput(`Can you explain more about this development: "${cluster.title}"?`);
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[9px] font-medium cursor-pointer ${accent.bgSubtle} ${accent.textLight} border ${accent.borderSubtle}`}
                        >
                          <MessageSquarePlus className="w-2.5 h-2.5" />
                          <span>Chat with Assistant</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="h-44 flex flex-col items-center justify-center text-center p-4 rounded-2xl bg-white/[0.01] border border-white/[0.04] space-y-2">
                  <Sparkles className="w-8 h-8 text-amber-400/80 stroke-[1.2]" />
                  <p className="text-xs font-medium text-white">No AI Story Clusters Available</p>
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={handleProcessAiIntelligence}
                    className={`h-7 text-xs ${accent.bgSubtle} border ${accent.borderSubtle} ${accent.textLight}`}
                  >
                    Generate AI Intelligence
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            VIEW 2: CONVERSATIONAL AI PERSONAL ASSISTANT
        ══════════════════════════════════════════════════════════════ */}
        {activeView === "assistant" && (
          <div className="flex-1 flex flex-col min-h-0 space-y-2">
            {/* Assistant Controls Bar */}
            <div className="flex items-center justify-between shrink-0 pb-1 gap-2">
              <div className="flex items-center space-x-2 truncate">
                <Button
                  variant="outline"
                  size="xs"
                  onClick={handleNewConversation}
                  className="h-6 px-2 text-[10px] rounded-lg border-white/[0.1] hover:bg-white/[0.06] text-neutral-300 gap-1"
                >
                  <Plus className="w-3 h-3 text-amber-400" />
                  <span>New Chat</span>
                </Button>

                {conversations.length > 0 && (
                  <Select
                    value={activeConversationId ? String(activeConversationId) : ""}
                    onValueChange={(value) => {
                      if (value !== null) handleSelectConversation(Number(value));
                    }}
                  >
                    <SelectTrigger className="h-6 max-w-[200px] rounded-lg border-white/[0.1] bg-black/60 px-2 text-[10px] text-neutral-300">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="start" className="border-border bg-popover text-popover-foreground">
                    {conversations.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.title}</SelectItem>
                    ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div className="flex items-center space-x-2 text-[10px] text-neutral-400">
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Multi-Provider Assistant
                </span>
                {activeConversationId && (
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={(e) => handleDeleteConversation(activeConversationId, e)}
                    className="text-neutral-500 hover:text-rose-400 h-5 w-5"
                    title="Delete Chat"
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                )}
              </div>
            </div>

            {/* Chat Messages Feed */}
            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-0">
              {messages.length === 0 ? (
                <div className="h-44 flex flex-col items-center justify-center text-center p-4 rounded-2xl bg-white/[0.01] border border-white/[0.04] space-y-2">
                  <Bot className="w-8 h-8 text-sky-400 stroke-[1.2]" />
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-white">Ask Orbit</p>
                    <p className="text-[10px] text-neutral-400 max-w-sm">
                      Ask about recent news, current events, technology & AI breakthroughs, or company stock data.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 justify-center pt-1">
                    {[
                      "What happened in AI this week?",
                      "Summarize recent tech earnings",
                      "Why are chip stocks moving?",
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => {
                          setAssistantInput(prompt);
                        }}
                        className="px-2 py-1 text-[9px] rounded-lg bg-white/[0.03] hover:bg-white/[0.08] text-neutral-300 border border-white/[0.06] cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => {
                  const isUser = m.role === "user";
                  let sources: Article[] = [];
                  if (m.sources_json) {
                    try {
                      const parsed = JSON.parse(m.sources_json);
                      if (Array.isArray(parsed)) sources = parsed;
                    } catch {
                      sources = [];
                    }
                  }

                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isUser ? "items-end" : "items-start"} space-y-1`}
                    >
                      <div
                        className={`max-w-[85%] p-3 rounded-2xl text-xs leading-relaxed ${
                          isUser
                            ? "bg-white/[0.08] border border-white/[0.12] text-white rounded-br-sm"
                            : "bg-card border border-border text-card-foreground rounded-bl-sm space-y-2"
                        }`}
                      >
                        {isUser
                          ? <div className="whitespace-pre-wrap">{m.content}</div>
                          : <AnswerContent content={m.content} />}

                        {/* Grounded News Sources Tags */}
                        {sources.length > 0 && (
                          <div className="pt-2 border-t border-white/[0.06] space-y-1">
                            <span className="text-[9px] text-neutral-400 flex items-center gap-1 font-semibold uppercase tracking-wider">
                              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                              Grounded in Verified Dispatches:
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {sources.map((s) => (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => handleOpenArticle(s.article_url)}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.04] hover:bg-white/[0.08] text-[9px] text-amber-300 border border-white/[0.06] cursor-pointer"
                                >
                                  <span>{s.publisher || "Source"}</span>
                                  <ArrowUpRight className="w-2.5 h-2.5 opacity-60" />
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {!isUser && (
                          <div className="flex items-center justify-between pt-1 text-[9px] text-neutral-500">
                            <span className="italic">Distinguishes verified news from AI reasoning</span>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => handleToggleTts(m.content, m.id)}
                              className="text-neutral-400 hover:text-amber-300 h-5 w-5"
                              title={playingMessageId === m.id ? "Stop Speech" : "Read Aloud"}
                            >
                              {playingMessageId === m.id ? (
                                <Square className="w-2.5 h-2.5 text-rose-400" />
                              ) : (
                                <Volume2 className="w-3 h-3" />
                              )}
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Assistant Input Form with Voice Dictation */}
            <form
              onSubmit={handleSendAssistant}
              className={`group flex items-center bg-white/[0.03] border border-white/[0.08] hover:border-white/[0.14] rounded-2xl px-3 py-1.5 shadow-inner shrink-0 ${accent.ring}`}
            >
              <Input
                type="text"
                value={assistantInput}
                onChange={(e) => setAssistantInput(e.target.value)}
                placeholder="Ask Orbit or click the microphone to speak..."
                className="h-7 border-0 bg-transparent px-0 py-0 text-xs font-medium text-white placeholder:text-neutral-500 focus-visible:ring-0 shadow-none flex-1"
              />

              <div className="flex items-center space-x-1 shrink-0 ml-2">
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={handleMicAssistant}
                        className={`rounded-lg transition-all ${
                          assistantMicActive
                            ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40 animate-pulse"
                            : "text-neutral-400 hover:text-white hover:bg-white/[0.06]"
                        }`}
                      />
                    }
                  >
                    <Mic className="w-3 h-3" />
                  </TooltipTrigger>
                  <TooltipContent side="top">Speak a question, open LinkedIn/YouTube, or search for a song</TooltipContent>
                </Tooltip>

                <Button
                  type="submit"
                  variant="ghost"
                  size="icon-xs"
                  disabled={!assistantInput.trim() || isSendingMessage}
                  className="text-neutral-400 hover:text-white hover:bg-white/[0.06] rounded-lg disabled:opacity-40"
                >
                  {isSendingMessage ? (
                    <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
                  ) : (
                    <CornerDownLeft className="w-3 h-3" />
                  )}
                </Button>
              </div>
            </form>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            VIEW 3: EXECUTIVE DAILY BRIEFINGS
        ══════════════════════════════════════════════════════════════ */}
        {activeView === "briefings" && (
          <div className="flex-1 flex flex-col min-h-0 space-y-2.5">
            <div className="flex items-center justify-between shrink-0 gap-2 pb-1">
              <div className="flex items-center space-x-1 overflow-x-auto no-scrollbar">
                {[
                  { id: "morning" as BriefingType, label: "Morning" },
                  { id: "latest" as BriefingType, label: "Latest" },
                  { id: "overnight" as BriefingType, label: "Overnight" },
                  { id: "technology" as BriefingType, label: "Tech & AI" },
                  { id: "finance" as BriefingType, label: "Finance" },
                  { id: "world" as BriefingType, label: "World" },
                ].map((type) => (
                  <button
                    key={type.id}
                    type="button"
                    onClick={() => setSelectedBriefingType(type.id)}
                    className={`px-2 py-1 text-[10px] rounded-lg font-medium transition-all cursor-pointer ${
                      selectedBriefingType === type.id
                        ? `${accent.bgSubtle} ${accent.textLight} border ${accent.borderSubtle}`
                        : "text-neutral-400 hover:text-white bg-white/[0.02]"
                    }`}
                  >
                    {type.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center space-x-1.5 shrink-0">
                <Select
                  value={selectedBriefingLength}
                  onValueChange={(value) => {
                    if (value !== null) setSelectedBriefingLength(value as BriefingDuration);
                  }}
                >
                  <SelectTrigger className="h-6 rounded-lg border-white/[0.1] bg-black/60 px-2 text-[10px] text-neutral-300">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-border bg-popover text-popover-foreground">
                    <SelectItem value="short">Short (2m)</SelectItem>
                    <SelectItem value="standard">Standard (5m)</SelectItem>
                    <SelectItem value="detailed">Detailed (10m)</SelectItem>
                  </SelectContent>
                </Select>

                <Button
                  size="xs"
                  disabled={isGeneratingBriefing}
                  onClick={handleGenerateBriefing}
                  className="h-6 text-[10px] px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-neutral-950 font-semibold gap-1 cursor-pointer"
                >
                  <Sparkles className={`w-3 h-3 ${isGeneratingBriefing ? "animate-spin" : ""}`} />
                  <span>{isGeneratingBriefing ? "Compiling..." : "Generate"}</span>
                </Button>
              </div>
            </div>

            {briefingsError && (
              <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-300 flex items-center gap-2 shrink-0">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span className="flex-1">{briefingsError}</span>
              </div>
            )}

            {briefings.length > 1 && (
              <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 text-[10px] shrink-0 no-scrollbar">
                <span className="text-neutral-500 text-[9px] shrink-0">Archive:</span>
                {briefings.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setActiveBriefing(b)}
                    className={`px-2 py-0.5 rounded-md text-[9px] truncate max-w-[150px] cursor-pointer transition-all flex items-center gap-1 ${
                      activeBriefing?.id === b.id
                        ? "bg-amber-400/20 text-amber-200 border border-amber-400/30"
                        : "bg-white/[0.03] text-neutral-400 hover:text-white border border-white/[0.05]"
                    }`}
                  >
                    <ChevronRight className="w-2.5 h-2.5 opacity-60 shrink-0" />
                    <span className="truncate">{b.title}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto pr-1 min-h-0 space-y-2">
              {activeBriefing ? (
                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] space-y-3">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-amber-300 text-xs">{activeBriefing.title}</span>
                    <div className="flex items-center space-x-2 text-neutral-400">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => handleToggleTts(activeBriefing.summary, 888888)}
                        className="text-neutral-400 hover:text-amber-300 h-5 w-5"
                        title="Read Briefing Aloud"
                      >
                        <Volume2 className="w-3 h-3" />
                      </Button>
                      <span>{formatTime(activeBriefing.created_at)}</span>
                    </div>
                  </div>

                  <div className="text-xs text-neutral-200 leading-relaxed space-y-2 font-sans">
                    {renderBriefing(activeBriefing.summary)}
                  </div>
                </div>
              ) : (
                <div className="h-44 flex flex-col items-center justify-center text-center p-4 rounded-2xl bg-white/[0.01] border border-white/[0.04] space-y-2">
                  <BookOpen className="w-8 h-8 text-neutral-500 stroke-[1.2]" />
                  <p className="text-xs font-medium text-white">No Briefings Generated Yet</p>
                  <Button
                    size="xs"
                    disabled={isGeneratingBriefing}
                    onClick={handleGenerateBriefing}
                    className="h-7 text-xs bg-amber-400 hover:bg-amber-300 text-neutral-950 font-semibold cursor-pointer"
                  >
                    Compile First Briefing
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            VIEW 4: MARKETS & FINANCE INTELLIGENCE
        ══════════════════════════════════════════════════════════════ */}
        {activeView === "finance" && (
          <div className="flex-1 flex flex-col min-h-0 space-y-2">
            <div className="flex items-center justify-between shrink-0 gap-3 pb-0.5">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Markets</span>
                  <span className="text-[9px] font-medium text-neutral-500">GLOBAL + INDIA</span>
                </div>
                <p className="text-[9px] text-neutral-500 mt-0.5">USD assets converted to INR · Indian benchmarks in index points</p>
              </div>

              <form onSubmit={handleAddWatchlistTicker} className="flex items-center space-x-1.5 shrink-0">
                <Input
                  type="text"
                  placeholder="Ticker (e.g. NVDA)"
                  value={quickAddSymbol}
                  onChange={(e) => setQuickAddSymbol(e.target.value)}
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
              <section className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wide text-neutral-300 flex items-center gap-1.5">
                    <Activity className="w-3 h-3 text-emerald-400" />
                    Indian indices
                  </h3>
                  <div className="shrink-0 text-right">
                    <p className={`max-w-56 text-[9px] font-medium ${isIndianMarketOpen ? "text-emerald-300" : "text-neutral-300"}`}>
                      {isUpdatingIndianIndices ? "Checking quotes…" : indianMarketStatus.message}
                    </p>
                    <p className="text-[8px] text-neutral-500">
                      {sensexQuote?.source_timestamp
                        ? `Data ${formatIndianMarketTime(sensexQuote.source_timestamp * 1000)} IST · ${sensexQuote.provider}`
                        : "Source timestamp unavailable"}
                    </p>
                  </div>
                </div>
                <p className="text-[9px] leading-relaxed text-neutral-500">
                  Scheduled session: weekdays, 9:15 AM–3:30 PM IST · Free quotes may be delayed, not exchange ticks.
                </p>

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
                        <article key={index.symbol} className="p-2.5 rounded-xl bg-white/[0.025] border border-white/[0.07] min-w-0 transition-colors duration-300">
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
                              <div className={`flex items-center gap-0.5 text-[9px] font-mono ${isPositive ? "text-emerald-400" : "text-rose-400"}`}>
                                {isPositive
                                  ? <TrendingUp className="w-2.5 h-2.5 text-emerald-400" />
                                  : <TrendingDown className="w-2.5 h-2.5 text-rose-400" />}
                                <span className="tabular-nums">
                                  {isPositive ? "+" : "−"}{formatIndexValue(Math.abs(index.change))}
                                  <span className="text-neutral-400"> ({isPositive ? "+" : "−"}{Math.abs(index.change_percent).toFixed(2)}%)</span>
                                </span>
                              </div>
                            </div>
                            <div className="hidden sm:block shrink-0">
                              {renderCandlestickChart(index.candles, null)}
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

              <section className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wide text-neutral-300 flex items-center gap-1.5">
                    <DollarSign className="w-3 h-3 text-emerald-400" />
                    Global watchlist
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
                                <Badge variant="outline" className="text-[7px] px-1 py-0 bg-white/[0.04] text-neutral-400 border-white/[0.08]">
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
                            {renderCandlestickChart(displayedQuote.candles, displayCurrency)}
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-[11px] font-mono font-bold text-white">
                              {formatCurrencyValue(displayedQuote.price, displayCurrency)}
                            </div>
                            <div className={`inline-flex items-center gap-0.5 text-[9px] font-mono font-semibold ${isPositive ? "text-emerald-400" : "text-rose-400"}`}>
                              {isPositive
                                ? <TrendingUp className="w-2.5 h-2.5 text-emerald-400" />
                                : <TrendingDown className="w-2.5 h-2.5 text-rose-400" />}
                              <span>
                                {isPositive ? "+" : "−"}{formatCurrencyValue(Math.abs(displayedQuote.change), displayCurrency)}
                                <span className="text-neutral-400"> ({isPositive ? "+" : "−"}{Math.abs(quote.change_percent).toFixed(2)}%)</span>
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
                    <p className="text-[9px] text-neutral-400">Add a ticker above or configure a provider in Settings.</p>
                  </div>
                )}
              </section>
            </div>

            <div className="text-[9px] text-neutral-500 text-center shrink-0 pt-0.5">
              Indian indices auto-check every 30 seconds in scheduled hours · Quote timing may vary · Not investment advice
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            VIEW 5: LIVE RAW DISPATCHES STREAM
        ══════════════════════════════════════════════════════════════ */}
        {activeView === "news" && (
          <div className="flex-1 flex flex-col min-h-0 space-y-2">
            <div className="flex items-center space-x-1 overflow-x-auto pb-0.5 shrink-0 no-scrollbar">
              {filterTabs.map((tab) => {
                const isSelected = newsFilter === tab.id;
                return (
                  <Button
                    key={tab.id}
                    variant={isSelected ? "secondary" : "ghost"}
                    size="xs"
                    onClick={() => setNewsFilter(tab.id)}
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
                      if (value !== null) setPublisherFilter(value);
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
                      onClick={() => setDateFilter(d)}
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
                  onClick={() => setSortMode((prev) => (prev === "latest" ? "importance" : "latest"))}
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
                    onClick={() => {
                      setPublisherFilter("all");
                      setSortMode("latest");
                      setDateFilter("all");
                    }}
                    className="flex items-center gap-1 px-1.5 py-0.5 text-[9px] rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 hover:text-rose-200 cursor-pointer"
                  >
                    <Filter className="w-2.5 h-2.5" />
                    <span>Clear ({activeFiltersCount})</span>
                  </button>
                )}
              </div>
            </div>

            {articlesError && !isLoadingArticles && (
              <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-300 flex items-center gap-2 shrink-0">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span className="flex-1">{articlesError}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-0">
              {isLoadingArticles ? (
                <div className="space-y-2 py-2">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="p-3 rounded-2xl bg-white/[0.02] border border-white/[0.04] animate-pulse space-y-1.5">
                      <div className="h-3 w-32 bg-white/[0.08] rounded" />
                      <div className="h-4 w-full bg-white/[0.05] rounded" />
                    </div>
                  ))}
                </div>
              ) : articles.length > 0 ? (
                <>
                  {articles.map((art) => {
                    const badge = getImportanceBadge(art.title, art.publisher);
                    return (
                      <div
                        key={art.id}
                        onClick={() => handleOpenArticle(art.article_url)}
                        className="group p-2.5 rounded-2xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.06] hover:border-white/[0.14] transition-all cursor-pointer space-y-1"
                      >
                        <div className="flex items-center justify-between text-[10px] text-neutral-400">
                          <div className="flex items-center space-x-1.5">
                            <span className="font-semibold text-white/90 group-hover:text-amber-300 transition-colors">
                              {art.publisher || "Trusted Publisher"}
                            </span>
                            <span>•</span>
                            <Badge variant="outline" className="h-3.5 px-1 py-0 text-[8px] uppercase tracking-wider bg-white/[0.04] border-white/[0.08] text-neutral-300 rounded">
                              {art.category}
                            </Badge>
                            <Badge variant="outline" className={`h-3.5 px-1 py-0 text-[8px] rounded ${badge.cls}`}>
                              {badge.label}
                            </Badge>
                          </div>

                          <div className="flex items-center space-x-1 text-neutral-500">
                            <span>{formatTime(art.published_at || art.fetched_at)}</span>
                            <ExternalLink className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 transition-opacity ml-1 text-neutral-300" />
                          </div>
                        </div>

                        <h3 className="text-xs font-medium text-white group-hover:text-amber-200 transition-colors leading-snug line-clamp-2">
                          {art.title}
                        </h3>

                        {art.description && (
                          <p className="text-[10px] text-neutral-400 line-clamp-2 leading-relaxed">
                            {art.description}
                          </p>
                        )}
                      </div>
                    );
                  })}

                  {hasMoreArticles && (
                    <button
                      type="button"
                      onClick={handleLoadMore}
                      disabled={isLoadingMore}
                      className="w-full py-2 text-[10px] rounded-xl border border-white/[0.06] hover:border-white/[0.12] hover:bg-white/[0.03] text-neutral-400 hover:text-white transition-all cursor-pointer"
                    >
                      {isLoadingMore ? "Loading more dispatches..." : "Load more dispatches"}
                    </button>
                  )}
                </>
              ) : (
                <div className="h-44 flex flex-col items-center justify-center text-center p-4 rounded-2xl bg-white/[0.01] border border-white/[0.04] space-y-2">
                  <Newspaper className="w-8 h-8 text-neutral-500 stroke-[1.2]" />
                  <p className="text-xs font-medium text-white">No articles found in this stream</p>
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={isSyncing}
                    onClick={handleManualSync}
                    className={`h-7 text-xs ${accent.bgSubtle} border ${accent.borderSubtle} ${accent.textLight}`}
                  >
                    Sync Feeds Now
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>

      <Separator className="bg-white/[0.06]" />

      {/* ── Footer Telemetry Bar ───────────────────────────────────────── */}
      <div className="flex items-center justify-between px-5 py-2.5 bg-black/40 text-[10px] text-neutral-400 shrink-0">
        <div className="flex items-center space-x-2">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <span>
            {stories.length} AI Stories • {conversations.length} Chats • {quotes.length} Watchlist Assets
          </span>
        </div>

        <div className="flex items-center space-x-3">
          <span className="text-neutral-500">
            Shortcut:{" "}
            <kbd className={`px-1.5 py-0.5 rounded bg-white/[0.06] ${accent.textLight} font-mono text-[9px]`}>
              {preferences.global_shortcut}
            </kbd>
          </span>
          <Button
            variant="ghost"
            size="xs"
            onClick={onCollapse}
            className={`h-5 px-2 ${accent.textLight} hover:bg-white/[0.06] gap-1`}
          >
            <span>Collapse</span>
            <ChevronUp className="w-3 h-3" />
          </Button>
        </div>
      </div>

      {storageScanNotice && (
        <div
          role={storageScanNotice.kind === "error" ? "alert" : "status"}
          aria-live={storageScanNotice.kind === "error" ? "assertive" : "polite"}
          className={`absolute bottom-12 right-3 z-50 flex max-w-[390px] items-center gap-2 rounded-xl border px-3 py-2 shadow-lg backdrop-blur ${
            storageScanNotice.kind === "error"
              ? "border-rose-500/30 bg-rose-950/95 text-rose-200"
              : "border-emerald-500/25 bg-neutral-950/95 text-neutral-100"
          }`}
        >
          {storageScanNotice.kind === "error" ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
          )}
          <span className="min-w-0 flex-1 truncate text-[10px]">{storageScanNotice.message}</span>
          {storageScanNotice.kind === "success" && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                setActiveView("storage");
                onDismissStorageNotice();
              }}
              className="h-6 shrink-0 px-1.5 text-[9px] text-emerald-200 hover:bg-white/[0.08]"
            >
              View
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Dismiss storage scan notice"
            onClick={onDismissStorageNotice}
            className="shrink-0 text-neutral-400 hover:text-white"
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      )}

      {isStorageScanning && activeView !== "storage" && !storageScanNotice && (
        <div
          role="status"
          aria-live="polite"
          className="absolute bottom-12 right-3 z-50 flex max-w-[340px] items-center gap-2 rounded-xl border border-sky-500/25 bg-neutral-950/95 px-3 py-2 text-neutral-100 shadow-lg backdrop-blur"
        >
          <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-sky-300" />
          <span className="flex-1 text-[10px]">Storage scan running in the background</span>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setActiveView("storage")}
            className="h-6 shrink-0 px-1.5 text-[9px] text-sky-200 hover:bg-white/[0.08]"
          >
            View
          </Button>
        </div>
      )}
    </Card>
  );
}
