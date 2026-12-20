import { useState, useRef, useEffect, useCallback } from "react";
import { listen } from "@tauri-apps/api/event";
import { Card, CardContent } from "@/components/ui/card";
import { dbService, type SyncReport } from "@/services/dbService";
import {
  useTtsPlayback,
  type ExpandedIslandProps,
  type IslandViewMode,
  type NewsFilterCategory,
} from "./shared";
import {
  IslandHeader,
  IslandGreetingBar,
  IslandStatusBanners,
  IslandFooter,
  StorageScanToasts,
} from "./layout";
import { SearchSection, useSearchBar } from "./search";
import { AskOrbitSection, useAskOrbit } from "./ask-orbit";
import { useNewsFilters } from "./filter-sort";
import { HomeSection } from "./home";
import { AIStorySection, useAIStories } from "./ai-story";
import { BriefingsSection, useBriefings } from "./briefings";
import { AssistantSection, useAssistant } from "./assistant";
import { FinanceSection, useFinance } from "./finance";
import { NewsSection, useNewsFeed } from "./news";
import { StorageSection } from "./storage";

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
  const [activeView, setActiveView] = useState<IslandViewMode>(
    startOnStorage ? "storage" : "home",
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const showTransientStatus = useCallback((message: string, durationMs = 4000) => {
    setSyncStatus(message);
    setTimeout(() => setSyncStatus(null), durationMs);
  }, []);

  const { playingMessageId, toggleTts } = useTtsPlayback();
  const filters = useNewsFilters();

  const {
    isAskingAi,
    aiAnswer,
    answerViewMode,
    setAnswerViewMode,
    askQuestion,
    clearAnswer,
  } = useAskOrbit({ onError: setSyncError });

  const searchRef = useRef<() => void>(() => {});
  const search = useSearchBar({
    activeView,
    onAskOrbit: askQuestion,
    onSearchNews: () => searchRef.current(),
    onClearAnswer: clearAnswer,
    onError: setSyncError,
  });

  const newsFeed = useNewsFeed({
    newsFilter: filters.newsFilter,
    publisherFilter: filters.publisherFilter,
    searchQuery: search.searchQuery,
    sortMode: filters.sortMode,
    dateFilter: filters.dateFilter,
  });
  searchRef.current = () => {
    void newsFeed.loadArticles(true);
  };

  const aiStories = useAIStories({
    newsFilter: filters.newsFilter,
    newsRegion: filters.newsRegion,
    sortMode: filters.sortMode,
    onStatus: (msg) => showTransientStatus(msg, 4000),
  });

  const briefings = useBriefings({
    onStatus: (msg) => showTransientStatus(msg, 4000),
  });

  const assistant = useAssistant({
    active: activeView === "assistant",
    onError: setSyncError,
  });

  const finance = useFinance({ active: activeView === "finance" });

  // Destructure stable loaders so effects depend only on callbacks
  const { loadStories, invalidateStoriesCache } = aiStories;
  const { loadArticles, invalidateArticlesCache } = newsFeed;
  const { loadBriefings, invalidateBriefingsCache } = briefings;
  const { loadConversations } = assistant;
  const { loadFinanceQuotes } = finance;

  const loadStoriesRef = useRef(loadStories);
  const loadArticlesRef = useRef(loadArticles);
  const loadBriefingsRef = useRef(loadBriefings);
  useEffect(() => {
    loadStoriesRef.current = loadStories;
  }, [loadStories]);
  useEffect(() => {
    loadArticlesRef.current = loadArticles;
  }, [loadArticles]);
  useEffect(() => {
    loadBriefingsRef.current = loadBriefings;
  }, [loadBriefings]);

  // Reload active section when switching views
  useEffect(() => {
    if (activeView === "home" || activeView === "intelligence") {
      void loadStories();
    } else if (activeView === "news") {
      void loadArticles(true);
    } else if (activeView === "briefings") {
      void loadBriefings();
    } else if (activeView === "assistant") {
      setSyncError(null);
      void loadConversations();
    } else if (activeView === "finance") {
      void loadFinanceQuotes();
    }
  }, [activeView, loadStories, loadArticles, loadBriefings, loadConversations, loadFinanceQuotes]);

  // Invalidate caches when App triggers an automatic news sync
  useEffect(() => {
    if (newsRefreshVersion === 0) return;
    invalidateStoriesCache();
    invalidateArticlesCache();
    invalidateBriefingsCache();
    if (activeView === "home" || activeView === "intelligence") void loadStoriesRef.current();
    else if (activeView === "news") void loadArticlesRef.current(true);
    else if (activeView === "briefings") void loadBriefingsRef.current();
  }, [
    newsRefreshVersion,
    activeView,
    invalidateStoriesCache,
    invalidateArticlesCache,
    invalidateBriefingsCache,
  ]);

  // Listen for background auto-clustering event from Rust
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("stories-refreshed", () => {
      invalidateStoriesCache();
      invalidateBriefingsCache();
      if (activeView === "home" || activeView === "intelligence") {
        void loadStoriesRef.current(false);
      } else if (activeView === "briefings") {
        void loadBriefingsRef.current();
      }
    })
      .then((unsub) => {
        unlisten = unsub;
      })
      .catch(() => {});

    return () => {
      if (unlisten) unlisten();
    };
  }, [activeView, invalidateStoriesCache, invalidateBriefingsCache]);

  const handleManualSync = useCallback(async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncError(null);
    setSyncStatus("Fetching live feeds...");
    try {
      const report: SyncReport = await dbService.syncNewsFeeds();
      const newCount = Number(report.new_articles);
      const prunedCount = Number(report.pruned_articles);
      const updateMessage =
        newCount > 0 ? `Updated • ${newCount} new dispatches` : "Feeds up-to-date";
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
  }, [isSyncing, activeView, loadArticles, loadStories, loadBriefings]);

  const handleHeaderRefresh = useCallback(() => {
    if (activeView === "intelligence" || activeView === "home") {
      void aiStories.handleProcessAiIntelligence();
    } else if (activeView === "finance") {
      void loadFinanceQuotes(true);
    } else {
      void handleManualSync();
    }
  }, [activeView, aiStories, loadFinanceQuotes, handleManualSync]);

  const handleSelectNewsCategoryFromHome = useCallback(
    (category: NewsFilterCategory) => {
      filters.setNewsFilter(category);
      setActiveView("news");
    },
    [filters],
  );

  const handleChatWithAssistant = useCallback(
    (title: string) => {
      setActiveView("assistant");
      assistant.setAssistantInput(`Can you explain more about this development: "${title}"?`);
    },
    [assistant],
  );

  const showGreeting =
    activeView !== "assistant" && activeView !== "storage" && activeView !== "finance";
  const showSearchBar =
    activeView !== "assistant" &&
    activeView !== "finance" &&
    activeView !== "storage" &&
    activeView !== "intelligence";

  return (
    <Card
      onClick={(e) => e.stopPropagation()}
      className="orbit-panel relative w-[680px] h-[520px] p-0 gap-0 bg-background border-border hover:border-foreground/30 rounded-[10px] overflow-hidden transition-colors duration-150 text-foreground select-none flex flex-col"
    >
      <IslandHeader
        activeView={activeView}
        onChangeView={setActiveView}
        accent={accent}
        isSyncing={isSyncing}
        isProcessingAi={aiStories.isProcessingAi}
        isLoadingQuotes={finance.isLoadingQuotes}
        onRefresh={handleHeaderRefresh}
        onOpenSettings={onOpenSettings}
        onCollapse={onCollapse}
        onCloseWindow={onCloseWindow}
      />

      <CardContent className="px-5 py-3 flex-1 flex flex-col space-y-2 overflow-hidden min-h-0">
        {showGreeting && (
          <IslandGreetingBar
            storiesCount={aiStories.stories.length}
            articlesCount={newsFeed.articles.length}
            totalArticleCount={newsFeed.totalArticleCount}
            quotesCount={finance.quotes.length}
          />
        )}

        {showSearchBar && (
          <SearchSection
            activeView={activeView}
            accent={accent}
            searchQuery={search.searchQuery}
            onSearchQueryChange={search.setSearchQuery}
            inputRef={search.inputRef}
            micActive={search.micActive}
            isAskingAi={isAskingAi}
            onSubmit={search.handleSubmit}
            onClear={search.handleClear}
            onMicClick={search.handleMicSearch}
          />
        )}

        <IslandStatusBanners
          automaticNewsSyncError={automaticNewsSyncError}
          showAutomaticError={activeView !== "storage"}
          syncStatus={syncStatus}
          syncError={syncError}
          onDismissStatus={() => setSyncStatus(null)}
          onDismissError={() => setSyncError(null)}
        />

        {aiAnswer && (activeView === "intelligence" || activeView === "home") && (
          <AskOrbitSection
            aiAnswer={aiAnswer}
            answerViewMode={answerViewMode}
            onChangeViewMode={setAnswerViewMode}
            onToggleTts={toggleTts}
            onClose={clearAnswer}
          />
        )}

        {activeView === "home" && (
          <HomeSection
            accent={accent}
            briefingsCount={briefings.briefings.length}
            quotesCount={finance.quotes.length}
            topStory={aiStories.stories[0]}
            isLoadingStories={aiStories.isLoadingStories}
            onNavigateView={setActiveView}
            onSelectNewsCategory={handleSelectNewsCategoryFromHome}
          />
        )}

        {activeView === "storage" && (
          <StorageSection
            onBackToHome={() => setActiveView("home")}
            onAnalyze={onStorageScan}
            report={storageScanReport}
            isScanning={isStorageScanning}
            error={storageScanError}
          />
        )}

        {activeView === "intelligence" && (
          <AIStorySection
            accent={accent}
            stories={aiStories.stories}
            isLoadingStories={aiStories.isLoadingStories}
            storiesError={aiStories.storiesError}
            newsRegion={filters.newsRegion}
            onChangeRegion={filters.setNewsRegion}
            sortMode={filters.sortMode}
            onChangeSortMode={filters.setSortMode}
            newsFilter={filters.newsFilter}
            onChangeNewsFilter={filters.setNewsFilter}
            explanationMode={filters.explanationMode}
            onChangeExplanationMode={filters.setExplanationMode}
            onProcessAiIntelligence={aiStories.handleProcessAiIntelligence}
            onChatWithAssistant={handleChatWithAssistant}
          />
        )}

        {activeView === "assistant" && (
          <AssistantSection
            accent={accent}
            conversations={assistant.conversations}
            activeConversationId={assistant.activeConversationId}
            messages={assistant.messages}
            assistantInput={assistant.assistantInput}
            onInputChange={assistant.setAssistantInput}
            isSendingMessage={assistant.isSendingMessage}
            assistantMicActive={assistant.assistantMicActive}
            playingMessageId={playingMessageId}
            chatBottomRef={assistant.chatBottomRef}
            onNewConversation={assistant.handleNewConversation}
            onSelectConversation={assistant.handleSelectConversation}
            onDeleteConversation={assistant.handleDeleteConversation}
            onSendMessage={assistant.sendAssistantMessage}
            onMicClick={assistant.handleMicAssistant}
            onToggleTts={toggleTts}
          />
        )}

        {activeView === "briefings" && (
          <BriefingsSection
            accent={accent}
            briefings={briefings.briefings}
            briefingsError={briefings.briefingsError}
            selectedBriefingType={briefings.selectedBriefingType}
            onChangeType={briefings.setSelectedBriefingType}
            selectedBriefingLength={briefings.selectedBriefingLength}
            onChangeLength={briefings.setSelectedBriefingLength}
            isGeneratingBriefing={briefings.isGeneratingBriefing}
            activeBriefing={briefings.activeBriefing}
            onSelectBriefing={briefings.setActiveBriefing}
            onGenerateBriefing={briefings.handleGenerateBriefing}
            onToggleTts={toggleTts}
          />
        )}

        {activeView === "finance" && (
          <FinanceSection
            quotes={finance.quotes}
            indianIndices={finance.indianIndices}
            usdInrQuote={finance.usdInrQuote}
            isLoadingQuotes={finance.isLoadingQuotes}
            isUpdatingIndianIndices={finance.isUpdatingIndianIndices}
            indianMarketStatus={finance.indianMarketStatus}
            indianMarketError={finance.indianMarketError}
            exchangeRateError={finance.exchangeRateError}
            financeError={finance.financeError}
            quickAddSymbol={finance.quickAddSymbol}
            onQuickAddSymbolChange={finance.setQuickAddSymbol}
            onAddWatchlistTicker={finance.handleAddWatchlistTicker}
          />
        )}

        {activeView === "news" && (
          <NewsSection
            accent={accent}
            articles={newsFeed.articles}
            isLoadingArticles={newsFeed.isLoadingArticles}
            articlesError={newsFeed.articlesError}
            hasMoreArticles={newsFeed.hasMoreArticles}
            isLoadingMore={newsFeed.isLoadingMore}
            isSyncing={isSyncing}
            newsFilter={filters.newsFilter}
            onChangeNewsFilter={filters.setNewsFilter}
            publishers={filters.publishers}
            publisherFilter={filters.publisherFilter}
            onChangePublisherFilter={filters.setPublisherFilter}
            dateFilter={filters.dateFilter}
            onChangeDateFilter={filters.setDateFilter}
            sortMode={filters.sortMode}
            onToggleSortMode={() =>
              filters.setSortMode((prev) => (prev === "latest" ? "importance" : "latest"))
            }
            activeFiltersCount={filters.activeFiltersCount}
            onClearFilters={filters.resetNewsFilters}
            onLoadMore={newsFeed.handleLoadMore}
            onManualSync={handleManualSync}
          />
        )}
      </CardContent>

      <IslandFooter
        storiesCount={aiStories.stories.length}
        conversationsCount={assistant.conversations.length}
        quotesCount={finance.quotes.length}
        globalShortcut={preferences.global_shortcut}
        accent={accent}
        onCollapse={onCollapse}
      />

      <StorageScanToasts
        notice={storageScanNotice}
        isScanning={isStorageScanning}
        onStorageView={activeView === "storage"}
        onViewStorage={() => setActiveView("storage")}
        onDismissNotice={onDismissStorageNotice}
      />
    </Card>
  );
}

