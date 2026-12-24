import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  FolderPlus,
  Layers,
  MinusCircle,
  Play,
  PlusCircle,
  RotateCcw,
  Search,
  Settings2,
  ShieldAlert,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  DeckDirection,
  DrillModeId,
  GlobalTrackedDefaults,
  InProgressDeckReview,
  MapDisplayStyle,
  QuizConfig,
  RevisionDeck,
  RevisionQueueItem,
} from '../types/quiz';
import { formatTimeAgo } from '../utils/revisionAlgorithm';
import { getQuizFlagIconUrl } from '../utils/flagIcons';
import {
  computeRemainingPartitions,
  loadQuizChunkMeta,
  shuffleStrings,
  type QuizChunkMeta,
} from '../utils/quizChunking';

interface DecksTabProps {
  decks: RevisionDeck[];
  activeDeckId: string;
  onSelectDeck: (deckId: string) => void;
  onCreateDeck: (name: string) => void;
  onRenameDeck: (deckId: string, name: string) => void;
  onDeleteDeck: (deckId: string) => void;
  onToggleQuizInDeck: (deckId: string, quizId: string) => void;
  activeDirection: DeckDirection;
  onChangeDirection: (dir: DeckDirection) => void;
  globalTrackedDefaults: GlobalTrackedDefaults;
  onChangeGlobalTrackedDefaults: (next: GlobalTrackedDefaults) => void;
  queue: RevisionQueueItem[];
  allQuizzes: QuizConfig[];
  verifiedIds: string[];
  isOwnerMode: boolean;
  onToggleVerified: (quizId: string) => void;
  onStartDeckQuiz: (
    quiz: QuizConfig,
    opts: {
      deckId: string;
      direction: DeckDirection;
      varietyMode?: boolean;
      drillMode?: DrillModeId;
      isRandomDrill?: boolean;
      randomDrillOverride?: Partial<import('../types/quiz').QuizPlaySettings>;
      subset?: string[] | null;
      isMistakeReview?: boolean;
      chunkSession?: {
        key: string;
        splitMode: 'random' | 'regional' | 'natural';
        orderedItemNames: string[];
        chunkItemNames: string[];
        selectedSegmentsCount: number;
        currentPartitionsN: number;
      };
      neighborScope?: 'minimal' | 'all';
      minefieldDistanceScoring?: boolean;
    }
  ) => void;
  inProgressReviews: Record<string, InProgressDeckReview>;
  onClearInProgressReview: (key: string) => void;
  onResetQuizStatsInDeck: (quizId: string) => void;
  nowTimestamp: number;
}

export const DecksTab: React.FC<DecksTabProps> = ({
  decks,
  activeDeckId,
  onSelectDeck,
  onCreateDeck,
  onRenameDeck,
  onDeleteDeck,
  onToggleQuizInDeck,
  activeDirection,
  onChangeDirection,
  globalTrackedDefaults,
  onChangeGlobalTrackedDefaults,
  queue,
  allQuizzes,
  verifiedIds,
  isOwnerMode,
  onToggleVerified,
  onStartDeckQuiz,
  inProgressReviews,
  onClearInProgressReview,
  onResetQuizStatsInDeck,
  nowTimestamp,
}) => {
  const [newDeckName, setNewDeckName] = useState('');
  const [showNewDeckForm, setShowNewDeckForm] = useState(false);
  const [poolSearch, setPoolSearch] = useState('');
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | 'verified' | 'unverified'>('all');
  const [activeSubView, setActiveSubView] = useState<'tracked' | 'drill'>('tracked');
  const [drillIncludeModes, setDrillIncludeModes] = useState<
    Array<'type-highlighted' | 'click-named' | 'list-all'>
  >(['type-highlighted', 'click-named', 'list-all']);
  const [showGlobalSettings, setShowGlobalSettings] = useState(false);

  const activeDeck = useMemo(
    () => decks.find((d) => d.id === activeDeckId) || decks[0],
    [decks, activeDeckId]
  );

  const deckQuizIdSet = useMemo(
    () => new Set(activeDeck?.quizIds || []),
    [activeDeck]
  );

  const activeFilteredQueue = useMemo(() => {
    return queue.filter((item) => {
      if (verifiedFilter === 'verified' && !verifiedIds.includes(item.quiz.id)) return false;
      if (verifiedFilter === 'unverified' && verifiedIds.includes(item.quiz.id)) return false;
      return true;
    });
  }, [queue, verifiedFilter, verifiedIds]);

  const topQuiz = activeFilteredQueue[0] || null;
  const topQuizFlagUrl = topQuiz ? getQuizFlagIconUrl(topQuiz.quiz) : null;

  // Intra-Quiz Chunking State for the Hero ("Next Priority") Quiz
  const topInProgressKey =
    topQuiz && activeDeck
      ? `${activeDeck.id}::${activeDirection}::${topQuiz.quiz.id}`
      : null;
  const topInProgress = topInProgressKey
    ? inProgressReviews[topInProgressKey] || null
    : null;

  const [topChunkMeta, setTopChunkMeta] = useState<QuizChunkMeta | null>(null);
  const [chunkSplitMode, setChunkSplitMode] = useState<'random' | 'regional' | 'natural'>(
    'random'
  );
  const [chunkPartitionsN, setChunkPartitionsN] = useState<number>(1);
  const [chunkSelectedSegments, setChunkSelectedSegments] = useState<number>(1);
  const [freshOrderedPool, setFreshOrderedPool] = useState<{
    quizId: string;
    items: string[];
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!topQuiz) {
      setTopChunkMeta(null);
      return;
    }
    loadQuizChunkMeta(topQuiz.quiz).then((meta) => {
      if (!cancelled) setTopChunkMeta(meta);
    });
    return () => {
      cancelled = true;
    };
  }, [topQuiz?.quiz.id]);

  // Sync slider N & splitMode whenever topQuiz or its saved inProgress state changes
  useEffect(() => {
    if (!topQuiz) return;
    if (topInProgress) {
      setChunkSplitMode(topInProgress.splitMode);
      setChunkPartitionsN(Math.max(1, topInProgress.remainingPartitionsN));
      setChunkSelectedSegments(1);
    } else {
      setChunkSplitMode('random');
      setChunkPartitionsN(1);
      setChunkSelectedSegments(1);
    }
  }, [topInProgressKey, topInProgress?.completedItemNames.length, topInProgress?.remainingPartitionsN]);

  // Build frozen ordered item pool for topQuiz
  const topFullOrderedItems = useMemo(() => {
    if (!topQuiz) return [];
    if (topInProgress && topInProgress.orderedItemNames.length > 0) {
      return topInProgress.orderedItemNames;
    }
    const pendingMistakes = topQuiz.pendingMistakeReviewItems;
    if (pendingMistakes && pendingMistakes.length > 0) {
      return pendingMistakes;
    }
    if (topChunkMeta && topChunkMeta.quizId === topQuiz.quiz.id) {
      if (freshOrderedPool && freshOrderedPool.quizId === topQuiz.quiz.id) {
        return freshOrderedPool.items;
      }
      return topChunkMeta.itemNames;
    }
    return [];
  }, [topQuiz, topInProgress, topChunkMeta, freshOrderedPool]);

  // Lazily freeze a shuffled order once topChunkMeta loads for a fresh quiz
  useEffect(() => {
    if (
      topQuiz &&
      !topInProgress &&
      topChunkMeta &&
      topChunkMeta.quizId === topQuiz.quiz.id &&
      freshOrderedPool?.quizId !== topQuiz.quiz.id
    ) {
      setFreshOrderedPool({
        quizId: topQuiz.quiz.id,
        items: shuffleStrings(topChunkMeta.itemNames),
      });
    }
  }, [topQuiz?.quiz.id, topInProgress, topChunkMeta, freshOrderedPool?.quizId]);

  const topCompletedSet = useMemo(
    () => new Set(topInProgress?.completedItemNames || []),
    [topInProgress]
  );

  const topRemainingItems = useMemo(
    () => topFullOrderedItems.filter((n) => !topCompletedSet.has(n)),
    [topFullOrderedItems, topCompletedSet]
  );

  const maxChunkN = useMemo(() => {
    const rem = topRemainingItems.length;
    if (rem < 4) return 1;
    const targetCap = Math.max(10, Math.ceil(rem / 40));
    return Math.min(targetCap, Math.floor(rem / 2));
  }, [topRemainingItems.length]);

  const effectiveChunkN = Math.max(1, Math.min(chunkPartitionsN, maxChunkN));

  const remainingPartitions = useMemo(
    () =>
      computeRemainingPartitions(
        topRemainingItems,
        effectiveChunkN,
        chunkSplitMode,
        topChunkMeta
      ),
    [topRemainingItems, effectiveChunkN, chunkSplitMode, topChunkMeta]
  );

  const safeSelectedSegments = Math.max(
    1,
    Math.min(chunkSelectedSegments, Math.max(1, remainingPartitions.length))
  );

  const selectedChunkItems = useMemo(() => {
    const out: string[] = [];
    for (let i = 0; i < safeSelectedSegments && i < remainingPartitions.length; i++) {
      out.push(...remainingPartitions[i].items);
    }
    return out;
  }, [remainingPartitions, safeSelectedSegments]);

  const naturalPartitionCount =
    topChunkMeta?.naturalClusters && topChunkMeta.naturalClusters.length >= 2
      ? topChunkMeta.naturalClusters.length
      : null;
  const showNaturalSuggestion =
    Boolean(naturalPartitionCount) &&
    topCompletedSet.size === 0 &&
    !(topQuiz?.pendingMistakeReviewItems && topQuiz.pendingMistakeReviewItems.length > 0) &&
    chunkSplitMode !== 'natural' &&
    effectiveChunkN > 1 &&
    naturalPartitionCount !== null &&
    naturalPartitionCount <= 25 &&
    Math.abs(effectiveChunkN - naturalPartitionCount) <= 2;

  const unenrolledPool = useMemo(() => {
    const q = poolSearch.trim().toLowerCase();
    return allQuizzes
      .filter((quiz) => {
        if (deckQuizIdSet.has(quiz.id)) return false;
        if (verifiedFilter === 'verified' && !verifiedIds.includes(quiz.id)) return false;
        if (verifiedFilter === 'unverified' && verifiedIds.includes(quiz.id)) return false;
        if (!q) return true;
        return (
          quiz.title.toLowerCase().includes(q) ||
          quiz.countryOrRegion.toLowerCase().includes(q) ||
          quiz.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .slice(0, q ? 45 : 30);
  }, [allQuizzes, deckQuizIdSet, poolSearch, verifiedFilter, verifiedIds]);

  const handleStartRandomDrill = (specificQuiz?: QuizConfig) => {
    if (!activeDeck) return;
    const pool = activeFilteredQueue.map((i) => i.quiz);
    const chosen = specificQuiz || pool[Math.floor(Math.random() * pool.length)];
    if (!chosen) return;

    const activeModes =
      drillIncludeModes.length > 0
        ? drillIncludeModes
        : (['type-highlighted', 'click-named', 'list-all'] as const);
    const pickedMode = activeModes[Math.floor(Math.random() * activeModes.length)];

    let override: Partial<import('../types/quiz').QuizPlaySettings>;
    let dir: DeckDirection = 'type';

    if (pickedMode === 'click-named') {
      dir = 'click';
      const clickStyles: MapDisplayStyle[] = [
        'all-outlines',
        'minefield-no-outlines',
        'gmaps-pinpoint',
        'centroid-dot',
      ];
      override = {
        mode: 'click-named',
        mapDisplayStyle: clickStyles[Math.floor(Math.random() * clickStyles.length)],
      };
    } else if (pickedMode === 'list-all') {
      dir = 'type';
      const listStyles = ['map-outlines', 'map-reveal-borders', 'no-map-list'] as const;
      override = {
        mode: 'list-all',
        listAllDisplayStyle: listStyles[Math.floor(Math.random() * listStyles.length)],
      };
    } else {
      dir = 'type';
      const typeStyles: MapDisplayStyle[] = [
        'all-outlines',
        'centroid-dot',
        'isolated-shape',
        'unit-vectors',
        'neighbor-deduction',
      ];
      override = {
        mode: 'type-highlighted',
        mapDisplayStyle: typeStyles[Math.floor(Math.random() * typeStyles.length)],
      };
    }

    onStartDeckQuiz(chosen, {
      deckId: activeDeck.id,
      direction: dir,
      isRandomDrill: true,
      randomDrillOverride: override,
    });
  };

  const handleCreateDeckSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newDeckName.trim();
    if (!trimmed) return;
    onCreateDeck(trimmed);
    setNewDeckName('');
    setShowNewDeckForm(false);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-5 font-mono">
      {/* Top Deck Selector Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-300 mr-1">
              <Layers className="w-3.5 h-3.5" />
              DECKS:
            </span>
            {decks.map((deck) => {
              const isActive = deck.id === activeDeck?.id;
              return (
                <button
                  key={deck.id}
                  type="button"
                  onClick={() => onSelectDeck(deck.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-indigo-600 border-indigo-400 text-white shadow'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  <span>{deck.name}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded ${
                      isActive ? 'bg-indigo-800 text-indigo-100' : 'bg-slate-900 text-slate-500'
                    }`}
                  >
                    {deck.quizIds.length}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowNewDeckForm((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-xs font-bold cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>New Deck</span>
            </button>
          </div>

          {/* Active Deck Actions + Global Tracked Standard Toggle */}
          <div className="flex items-center gap-1.5">
            {activeDeck && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const next = window.prompt('Rename deck:', activeDeck.name);
                    if (next && next.trim()) onRenameDeck(activeDeck.id, next.trim());
                  }}
                  title="Rename Active Deck"
                  className="p-1.5 rounded bg-slate-950 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                {decks.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Delete deck "${activeDeck.name}"?`)) {
                        onDeleteDeck(activeDeck.id);
                      }
                    }}
                    title="Delete Active Deck"
                    className="p-1.5 rounded bg-slate-950 border border-slate-800 text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => setShowGlobalSettings((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                showGlobalSettings
                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Global Tracked Style</span>
            </button>
          </div>
        </div>

        {/* Create New Deck Inline Form */}
        {showNewDeckForm && (
          <form
            onSubmit={handleCreateDeckSubmit}
            className="flex items-center gap-2 pt-2 border-t border-slate-800"
          >
            <input
              type="text"
              value={newDeckName}
              onChange={(e) => setNewDeckName(e.target.value)}
              placeholder="New deck name (e.g. Flags, 1st-Level Divisions, US Counties, Everything)..."
              className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white outline-none focus:border-emerald-500"
              autoFocus
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setShowNewDeckForm(false)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white text-xs cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Global Tracked Style Settings */}
        {showGlobalSettings && (
          <div className="p-3 rounded-lg bg-slate-950 border border-amber-500/30 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-amber-300">
                Global Standard: Map → Name (Type)
              </label>
              <select
                value={globalTrackedDefaults.typeMapStyle}
                onChange={(e) =>
                  onChangeGlobalTrackedDefaults({
                    ...globalTrackedDefaults,
                    typeMapStyle: e.target.value as MapDisplayStyle,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white text-xs"
              >
                <option value="all-outlines">Standard Outlines</option>
                <option value="centroid-dot">Centre Dots Only (No Borders)</option>
                <option value="isolated-shape">Isolated Shape</option>
                <option value="unit-vectors">Unit Vectors</option>
                <option value="neighbor-deduction">Bordering Divisions</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-amber-300">
                Global Standard: Name → Map (Click)
              </label>
              <select
                value={globalTrackedDefaults.clickMapStyle}
                onChange={(e) =>
                  onChangeGlobalTrackedDefaults({
                    ...globalTrackedDefaults,
                    clickMapStyle: e.target.value as MapDisplayStyle,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white text-xs"
              >
                <option value="all-outlines">Standard Outlines</option>
                <option value="minefield-no-outlines">No-Outlines Minefield</option>
                <option value="gmaps-pinpoint">Google Map Pinpoint</option>
                <option value="centroid-dot">Centre Dots Only</option>
              </select>
            </div>
          </div>
        )}

        {/* Sub-Mode Switcher: Tracked Revision (Type vs Click) vs Untracked Drill Mode */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setActiveSubView('tracked')}
                className={`px-3 py-1 rounded-md font-bold cursor-pointer transition ${
                  activeSubView === 'tracked'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Tracked Review
              </button>
              <button
                type="button"
                onClick={() => setActiveSubView('drill')}
                className={`px-3 py-1 rounded-md font-bold cursor-pointer transition flex items-center gap-1.5 ${
                  activeSubView === 'drill'
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Untracked Drill Mode</span>
              </button>
            </div>

            {activeSubView === 'tracked' && (
              <div className="inline-flex rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => onChangeDirection('type')}
                  className={`px-3 py-1 rounded-md font-bold cursor-pointer transition ${
                    activeDirection === 'type'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Map → Name (Type)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeDirection('click')}
                  className={`px-3 py-1 rounded-md font-bold cursor-pointer transition ${
                    activeDirection === 'click'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Name → Map (Click)
                </button>
              </div>
            )}
          </div>

          {/* Verified Filter */}
          <div className="flex items-center gap-2">
            <select
              value={verifiedFilter}
              onChange={(e) => setVerifiedFilter(e.target.value as any)}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-800 text-[11px] text-slate-300"
            >
              <option value="all">All Quizzes</option>
              <option value="verified">Verified Only</option>
              <option value="unverified">Unverified Only</option>
            </select>
          </div>
        </div>
      </div>

      {/* VIEW A: TRACKED DECK REVISION */}
      {activeSubView === 'tracked' ? (
        <>
          {/* Next Priority Hero Card */}
          {topQuiz && activeDeck ? (
            <div className="bg-gradient-to-br from-slate-900 to-indigo-950/40 border border-indigo-500/40 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[11px] text-indigo-300 font-bold flex-wrap">
                  <span>NEXT PRIORITY IN "{activeDeck.name.toUpperCase()}"</span>
                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/40">
                    {activeDirection === 'type' ? 'MAP → NAME (TYPE)' : 'NAME → MAP (CLICK)'}
                  </span>
                  {topInProgress && topCompletedSet.size > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 font-extrabold">
                      IN PROGRESS ({topCompletedSet.size}/{topFullOrderedItems.length})
                    </span>
                  )}
                  {topQuiz.pendingMistakeReviewItems &&
                    topQuiz.pendingMistakeReviewItems.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/25 border border-amber-400 text-amber-200 font-extrabold">
                        MISTAKE REVIEW ({topQuiz.pendingMistakeReviewItems.length})
                      </span>
                    )}
                </div>
                <div className="flex items-center gap-2.5">
                  {topQuizFlagUrl && (
                    <img
                      src={topQuizFlagUrl}
                      alt=""
                      className="w-7 h-5 object-cover rounded border border-slate-700"
                    />
                  )}
                  <h2 className="text-lg font-black text-white truncate">
                    {topQuiz.quiz.title}
                  </h2>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-400 flex-wrap">
                  <span>
                    Priority:{' '}
                    <strong className="text-amber-300">
                      {topQuiz.priorityScore.toFixed(1)}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    Attempts in Deck:{' '}
                    <strong className="text-white">{topQuiz.stats.attemptsCount}</strong>
                  </span>
                  {topQuiz.stats.lastScorePercent !== null && (
                    <>
                      <span>•</span>
                      <span>
                        Last Score:{' '}
                        <strong className="text-emerald-300">
                          {topQuiz.stats.lastScorePercent}%
                        </strong>
                      </span>
                    </>
                  )}
                  {topQuiz.stats.lastPlayedAt && (
                    <>
                      <span>•</span>
                      <span>
                        Last Reviewed:{' '}
                        {formatTimeAgo(nowTimestamp - topQuiz.stats.lastPlayedAt)}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Intra-Quiz Partition / Chunking Controls (Fixed-width layout so slider never shifts while dragging) */}
              {topFullOrderedItems.length >= 4 && (
                <div className="w-full lg:w-72 xl:w-80 bg-slate-950/75 border border-slate-800 rounded-lg p-2.5 space-y-2 shrink-0">
                  {/* Dedicated fixed slider row at the top so its X/Y coordinates never shift */}
                  <div className="flex items-center gap-2 text-[10px]">
                    <span className="text-purple-300 font-bold w-9 shrink-0 tabular-nums">
                      N={chunkSplitMode === 'natural' ? remainingPartitions.length : effectiveChunkN}
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={maxChunkN}
                      value={effectiveChunkN}
                      onChange={(e) => {
                        const nextN = Number(e.target.value);
                        if (chunkSplitMode === 'natural') {
                          setChunkSplitMode('regional');
                        }
                        setChunkPartitionsN(nextN);
                        setChunkSelectedSegments((prev) => Math.max(1, Math.min(prev, nextN)));
                      }}
                      className="flex-1 min-w-0 accent-purple-500 cursor-pointer"
                      title="Split remaining items into N chunks"
                    />
                    <div className="w-4 shrink-0 flex justify-end">
                      {topInProgress && topInProgressKey && (
                        <button
                          type="button"
                          onClick={() => onClearInProgressReview(topInProgressKey)}
                          className="text-slate-500 hover:text-rose-400 font-bold cursor-pointer"
                          title="Reset in-progress chunks"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Mode row below slider */}
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <div className="flex items-center gap-1">
                      <span className="text-slate-400 font-bold">Split:</span>
                      <button
                        type="button"
                        onClick={() => {
                          setChunkSplitMode('random');
                          setChunkSelectedSegments(1);
                        }}
                        className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                          chunkSplitMode === 'random'
                            ? 'bg-purple-600 text-white'
                            : 'bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        Random
                      </button>
                      {topChunkMeta?.isMapPolygon && (
                        <button
                          type="button"
                          onClick={() => {
                            setChunkSplitMode('regional');
                            setChunkSelectedSegments(1);
                          }}
                          className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                            chunkSplitMode === 'regional'
                              ? 'bg-purple-600 text-white'
                              : 'bg-slate-900 text-slate-400 hover:text-white'
                          }`}
                        >
                          Regional
                        </button>
                      )}
                      {chunkSplitMode === 'natural' && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold">
                          Natural
                        </span>
                      )}
                    </div>
                    {topCompletedSet.size > 0 && (
                      <span className="text-emerald-400 font-bold tabular-nums">
                        {topCompletedSet.size}/{topFullOrderedItems.length} done
                      </span>
                    )}
                  </div>

                  {showNaturalSuggestion && naturalPartitionCount && (
                    <button
                      type="button"
                      onClick={() => {
                        setChunkSplitMode('natural');
                        setChunkSelectedSegments(1);
                      }}
                      className="w-full py-0.5 px-2 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold cursor-pointer text-left"
                    >
                      Tip: Use Natural Regions ({naturalPartitionCount}) instead?
                    </button>
                  )}

                  {(effectiveChunkN > 1 || topCompletedSet.size > 0 || chunkSplitMode === 'natural') && (
                    <div className="space-y-1">
                      <div className="w-full h-4 rounded bg-slate-900 border border-slate-800 overflow-hidden flex gap-px p-px">
                        {topCompletedSet.size > 0 && (
                          <div
                            style={{
                              width: `${(topCompletedSet.size / Math.max(1, topFullOrderedItems.length)) * 100}%`,
                            }}
                            className="h-full bg-emerald-500 rounded-l-sm"
                            title={`${topCompletedSet.size} completed`}
                          />
                        )}
                        {remainingPartitions.map((part, idx) => {
                          const isPurple = idx < safeSelectedSegments;
                          return (
                            <button
                              key={`${part.label}-${idx}`}
                              type="button"
                              onClick={() => setChunkSelectedSegments(idx + 1)}
                              style={{
                                width: `${(part.items.length / Math.max(1, topFullOrderedItems.length)) * 100}%`,
                              }}
                              title={`${part.label} — click to take first ${idx + 1} of ${remainingPartitions.length} remaining chunks`}
                              className={`h-full transition cursor-pointer ${
                                isPurple
                                  ? 'bg-purple-500 hover:bg-purple-400'
                                  : 'bg-slate-800 hover:bg-slate-700'
                              }`}
                            />
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
                        <span>
                          Next:{' '}
                          <strong className="text-purple-300">
                            {selectedChunkItems.length} items
                          </strong>{' '}
                          ({safeSelectedSegments}/{remainingPartitions.length})
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const hasPendingMistakes = Boolean(
                      topQuiz.pendingMistakeReviewItems &&
                        topQuiz.pendingMistakeReviewItems.length > 0
                    );
                    const isChunked =
                      topFullOrderedItems.length >= 4 &&
                      (effectiveChunkN > 1 ||
                        topCompletedSet.size > 0 ||
                        chunkSplitMode === 'natural');
                    if (isChunked && topInProgressKey && selectedChunkItems.length > 0) {
                      onStartDeckQuiz(topQuiz.quiz, {
                        deckId: activeDeck.id,
                        direction: activeDirection,
                        subset: selectedChunkItems,
                        isMistakeReview: hasPendingMistakes,
                        chunkSession: {
                          key: topInProgressKey,
                          splitMode: chunkSplitMode,
                          orderedItemNames: topFullOrderedItems,
                          chunkItemNames: selectedChunkItems,
                          selectedSegmentsCount: safeSelectedSegments,
                          currentPartitionsN:
                            chunkSplitMode === 'natural'
                              ? remainingPartitions.length
                              : effectiveChunkN,
                        },
                      });
                    } else {
                      onStartDeckQuiz(topQuiz.quiz, {
                        deckId: activeDeck.id,
                        direction: activeDirection,
                        subset: hasPendingMistakes ? topQuiz.pendingMistakeReviewItems : null,
                        isMistakeReview: hasPendingMistakes,
                      });
                    }
                  }}
                  className={`w-36 py-2.5 rounded-xl text-white font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer shadow-lg tabular-nums ${
                    effectiveChunkN > 1 || topCompletedSet.size > 0 || chunkSplitMode === 'natural'
                      ? 'bg-purple-600 hover:bg-purple-500'
                      : topQuiz.pendingMistakeReviewItems &&
                        topQuiz.pendingMistakeReviewItems.length > 0
                      ? 'bg-amber-600 hover:bg-amber-500'
                      : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>
                    {effectiveChunkN > 1 || topCompletedSet.size > 0 || chunkSplitMode === 'natural'
                      ? `Start (${selectedChunkItems.length})`
                      : topQuiz.pendingMistakeReviewItems &&
                        topQuiz.pendingMistakeReviewItems.length > 0
                      ? `Mistakes (${topQuiz.pendingMistakeReviewItems.length})`
                      : 'Start Review'}
                  </span>
                </button>
                {topQuiz.pendingMistakeReviewItems &&
                  topQuiz.pendingMistakeReviewItems.length > 0 &&
                  !topInProgress && (
                    <button
                      type="button"
                      onClick={() =>
                        onStartDeckQuiz(topQuiz.quiz, {
                          deckId: activeDeck.id,
                          direction: activeDirection,
                          subset: null,
                          isMistakeReview: false,
                        })
                      }
                      className="px-2.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                      title="Run full quiz instead of mistakes only"
                    >
                      Full
                    </button>
                  )}
              </div>
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
              No quizzes in "{activeDeck?.name}" yet. Add quizzes from the pool below!
            </div>
          )}

          {/* Deck Priority Queue List */}
          {activeFilteredQueue.length > 0 && activeDeck && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs font-bold text-slate-300">
                <span>
                  DECK PRIORITY QUEUE ({activeFilteredQueue.length}) —{' '}
                  {activeDirection === 'type' ? 'Map → Name (Type)' : 'Name → Map (Click)'}
                </span>
                <span className="text-[10px] text-slate-500">
                  Deck-specific priority scores only update when reviewed from this deck
                </span>
              </div>
              <div className="divide-y divide-slate-800/70 max-h-[420px] overflow-y-auto">
                {activeFilteredQueue.map((item, idx) => {
                  const flagUrl = getQuizFlagIconUrl(item.quiz);
                  const isVerified = verifiedIds.includes(item.quiz.id);
                  return (
                    <div
                      key={item.quiz.id}
                      className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-800/40 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-[11px] font-bold text-slate-500 w-6">
                          #{idx + 1}
                        </span>
                        {flagUrl && (
                          <img
                            src={flagUrl}
                            alt=""
                            className="w-5 h-3.5 object-cover rounded border border-slate-700 shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-white truncate">
                              {item.quiz.title}
                            </span>
                            {isVerified && (
                              <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                            )}
                            {item.pendingMistakeReviewItems &&
                              item.pendingMistakeReviewItems.length > 0 && (
                                <span className="px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[9px] font-bold shrink-0">
                                  MISTAKES ({item.pendingMistakeReviewItems.length})
                                </span>
                              )}
                          </div>
                          <div className="text-[10px] text-slate-400 flex items-center gap-2">
                            <span>Priority: {item.priorityScore.toFixed(1)}</span>
                            <span>•</span>
                            <span>
                              {item.stats.attemptsCount === 0
                                ? 'New in deck'
                                : `Last: ${item.stats.lastScorePercent}% (${formatTimeAgo(
                                    nowTimestamp - (item.stats.lastPlayedAt || nowTimestamp)
                                  )})`}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const hasPendingMistakes = Boolean(
                              item.pendingMistakeReviewItems &&
                                item.pendingMistakeReviewItems.length > 0
                            );
                            onStartDeckQuiz(item.quiz, {
                              deckId: activeDeck.id,
                              direction: activeDirection,
                              subset: hasPendingMistakes ? item.pendingMistakeReviewItems : null,
                              isMistakeReview: hasPendingMistakes,
                            });
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-white text-[11px] font-bold cursor-pointer ${
                            item.pendingMistakeReviewItems &&
                            item.pendingMistakeReviewItems.length > 0
                              ? 'bg-amber-600 hover:bg-amber-500'
                              : 'bg-indigo-600 hover:bg-indigo-500'
                          }`}
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>
                            {item.pendingMistakeReviewItems &&
                            item.pendingMistakeReviewItems.length > 0
                              ? `Mistakes (${item.pendingMistakeReviewItems.length})`
                              : 'Review'}
                          </span>
                        </button>
                        {item.stats.attemptsCount > 0 && (
                          <button
                            type="button"
                            onClick={() => onResetQuizStatsInDeck(item.quiz.id)}
                            title="Reset priority stats for this quiz in this deck"
                            className="p-1 rounded bg-slate-950 border border-slate-800 text-slate-400 hover:text-amber-300 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleQuizInDeck(activeDeck.id, item.quiz.id)}
                          title="Remove from this deck"
                          className="p-1 rounded bg-slate-950 border border-slate-800 text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <MinusCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      ) : (
        /* VIEW B: UNTRACKED RANDOM DRILL MODE */
        <div className="bg-slate-900 border border-amber-500/35 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                UNTRACKED RANDOM DRILL — "{activeDeck?.name}"
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Launches a random quiz from this deck with a random Type, Click, or List All setting without affecting priority scores.
              </p>
            </div>
            <button
              type="button"
              disabled={activeFilteredQueue.length === 0}
              onClick={() => handleStartRandomDrill()}
              className="px-4 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer shadow"
            >
              <Shuffle className="w-4 h-4" />
              <span>Start Random Drill</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs bg-slate-950 border border-slate-800 rounded-lg p-3">
            <span className="text-slate-400 font-bold">Include Modes:</span>
            {(
              [
                { id: 'type-highlighted', label: 'Type (All Styles)' },
                { id: 'click-named', label: 'Click (All Styles)' },
                { id: 'list-all', label: 'List All' },
              ] as const
            ).map((m) => {
              const active = drillIncludeModes.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setDrillIncludeModes((prev) => {
                      if (prev.includes(m.id)) {
                        return prev.length > 1 ? prev.filter((x) => x !== m.id) : prev;
                      }
                      return [...prev, m.id];
                    });
                  }}
                  className={`px-2.5 py-1 rounded font-bold border cursor-pointer ${
                    active
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Optional Direct Quiz Launch with Random Setting */}
          {activeFilteredQueue.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-800">
              <div className="text-[11px] text-slate-400 font-bold">
                Or pick a quiz from this deck with a random setting:
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                {activeFilteredQueue.map((item) => (
                  <button
                    key={item.quiz.id}
                    type="button"
                    onClick={() => handleStartRandomDrill(item.quiz)}
                    className="px-2.5 py-1 rounded bg-slate-950 hover:bg-amber-600/25 border border-slate-800 hover:border-amber-400 text-[11px] text-slate-200 font-bold cursor-pointer"
                  >
                    {item.quiz.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add Quizzes to Active Deck Pool */}
      {activeDeck && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <PlusCircle className="w-4 h-4 text-emerald-400" />
              <span>ADD QUIZZES TO "{activeDeck.name.toUpperCase()}"</span>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={poolSearch}
                onChange={(e) => setPoolSearch(e.target.value)}
                placeholder="Search quizzes to add to deck..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {unenrolledPool.map((quiz) => {
              const flagUrl = getQuizFlagIconUrl(quiz);
              const isVerified = verifiedIds.includes(quiz.id);
              return (
                <div
                  key={quiz.id}
                  className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {flagUrl && (
                      <img
                        src={flagUrl}
                        alt=""
                        className="w-5 h-3.5 object-cover rounded border border-slate-700 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-200 truncate flex items-center gap-1">
                        <span className="truncate">{quiz.title}</span>
                        {isOwnerMode && (
                          <button
                            type="button"
                            onClick={() => onToggleVerified(quiz.id)}
                            className="shrink-0 cursor-pointer"
                            title="Toggle Verified"
                          >
                            {isVerified ? (
                              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <ShieldAlert className="w-3 h-3 text-slate-600" />
                            )}
                          </button>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {quiz.countryOrRegion} • {quiz.totalItems} items
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleQuizInDeck(activeDeck.id, quiz.id)}
                    className="px-2 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 text-[10px] font-bold cursor-pointer shrink-0"
                  >
                    + Add
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
