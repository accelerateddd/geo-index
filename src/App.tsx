import { useEffect, useMemo, useState } from 'react';
import {
  Brain,
  CloudDownload,
  Compass,
  Globe,
  KeyRound,
  List,
  Lock,
  Map as MapIcon,
  Navigation,
  Play,
  Search,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  WifiOff,
} from 'lucide-react';
import { BUILT_IN_QUIZZES } from './data/quizzes';
import type {
  DeckDirection,
  DrillModeId,
  GlobalTrackedDefaults,
  InProgressDeckReview,
  MapDisplayStyle,
  QuizAttempt,
  QuizConfig,
  QuizPlaySettings,
  RevisionDeck,
} from './types/quiz';
import { buildRevisionQueue, computeQuizStats } from './utils/revisionAlgorithm';
import {
  clearAttemptsForQuizInDeck,
  fetchLiveGlobalConfig,
  loadAttempts,
  loadCachedGlobalConfig,
  loadCustomQuizzesMeta,
  loadDecks,
  loadEnrolledQuizIds,
  loadGlobalTrackedDefaults,
  loadInProgressDeckReviews,
  loadOwnerGithubToken,
  loadOwnerUnlocked,
  overwriteAttempts,
  saveAttempt,
  saveCachedGlobalConfig,
  saveDecks,
  saveGlobalTrackedDefaults,
  saveInProgressDeckReviews,
  saveOwnerCustomPassword,
  saveOwnerGithubToken,
  saveOwnerUnlocked,
  syncGlobalConfigToGitHub,
  verifyOwnerPassword,
  type GlobalSiteConfig,
} from './utils/storage';
import { getQuizFlagIconUrl } from './utils/flagIcons';
import { QuizPlayer } from './components/QuizPlayer';
import { DecksTab } from './components/DecksTab';
import { AddToDeckButton } from './components/AddToDeckButton';
import { OfflineModal } from './components/OfflineModal';
import { getOfflineStorageSummary } from './utils/offlineCache';
import { PeriodicTableQuizPlayer } from './components/PeriodicTableQuizPlayer';
import { ScriptQuizPlayer } from './components/ScriptQuizPlayer';
import { LanguageIdQuizPlayer } from './components/LanguageIdQuizPlayer';
import { SpanishRoadPrefixesPlayer } from './components/SpanishRoadPrefixesPlayer';
import { IndexMapView } from './components/IndexMapView';
import { CoverageNotesTab } from './components/CoverageNotesTab';

type ActiveTab = 'revision' | 'explore' | 'coverage';

const EMPTY_MEGA_OVERRIDES: Record<string, string> = {};

type UnifiedIndexGroup =
  | 'all'
  | 'adm1'
  | 'adm2'
  | 'mega'
  | 'flags-plates'
  | 'area-codes'
  | 'scripts-lang'
  | 'cities-rivers'
  | 'misc';

const UNIFIED_SUBFILTERS: Partial<
  Record<UnifiedIndexGroup, Array<{ id: string; label: string }>>
> = {
  adm2: [
    { id: 'all', label: 'All' },
    { id: 'usa-counties', label: 'US Counties' },
    { id: 'usa-county-seats', label: 'US Counties & Seats' },
    { id: 'bra-municipalities', label: 'Brazil Munis' },
    { id: 'mex-municipalities', label: 'Mexico Munis' },
    { id: 'arg-localidades', label: 'Argentina Localidades' },
    { id: 'aus-lga', label: 'Australia LGAs' },
    { id: 'sydney-suburbs', label: 'Sydney Suburbs' },
    { id: 'other-adm2', label: 'Other' },
  ],
  'flags-plates': [
    { id: 'all', label: 'All' },
    { id: 'country-flags', label: 'Country Flags' },
    { id: '1st-level-flags', label: 'Subdivision Flags' },
    { id: 'license-plates', label: 'License Plates' },
  ],
  'scripts-lang': [
    { id: 'all', label: 'All' },
    { id: 'script-reading', label: 'Script Reading' },
    { id: 'language-id', label: 'Language ID' },
  ],
};

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('explore');
  const [indexViewFormat, setIndexViewFormat] = useState<'list' | 'map'>('list');

  const [attempts, setAttempts] = useState<QuizAttempt[]>(() => loadAttempts());
  const [customQuizzes] = useState<QuizConfig[]>(() => loadCustomQuizzesMeta());
  const [decks, setDecks] = useState<RevisionDeck[]>(() =>
    loadDecks(loadEnrolledQuizIds([]))
  );
  const [activeDeckId, setActiveDeckId] = useState<string>(() => {
    const initial = loadDecks(loadEnrolledQuizIds([]));
    return initial[0]?.id || 'deck-general';
  });
  const [activeDeckDirection, setActiveDeckDirection] =
    useState<DeckDirection>('type');
  const [globalTrackedDefaults, setGlobalTrackedDefaults] =
    useState<GlobalTrackedDefaults>(() => loadGlobalTrackedDefaults());
  const [inProgressReviews, setInProgressReviews] = useState<
    Record<string, InProgressDeckReview>
  >(() => loadInProgressDeckReviews());

  const activeDeck = useMemo(
    () => decks.find((d) => d.id === activeDeckId) || decks[0],
    [decks, activeDeckId]
  );
  const enrolledIds = activeDeck?.quizIds || [];

  // Global Verified Data & Mega Quiz Default Overrides (visible to everyone, editable by Owner)
  const [globalConfig, setGlobalConfig] = useState<GlobalSiteConfig>(() =>
    loadCachedGlobalConfig()
  );
  const [isOwnerMode, setIsOwnerMode] = useState<boolean>(() => loadOwnerUnlocked());
  const [showOwnerModal, setShowOwnerModal] = useState<boolean>(false);
  const [showOfflineModal, setShowOfflineModal] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineFilesCount, setOfflineFilesCount] = useState<number>(0);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    getOfflineStorageSummary().then((s) => setOfflineFilesCount(s.dataFilesCount));
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);
  const [ownerPasswordInput, setOwnerPasswordInput] = useState<string>('');
  const [ownerPasswordError, setOwnerPasswordError] = useState<string | null>(null);
  const [customPasswordInput, setCustomPasswordInput] = useState<string>('');
  const [pendingCoverageUnlock, setPendingCoverageUnlock] = useState<boolean>(false);
  const [ownerTokenInput, setOwnerTokenInput] = useState<string>(() =>
    loadOwnerGithubToken()
  );
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null);

  function hydrateFromOwnerRevisionData(
    remote: NonNullable<GlobalSiteConfig['ownerRevisionData']>
  ) {
    if (Array.isArray(remote.decks) && remote.decks.length > 0) {
      setDecks(remote.decks);
      saveDecks(remote.decks);
    }
    if (Array.isArray(remote.attempts) && remote.attempts.length > 0) {
      setAttempts(remote.attempts);
      overwriteAttempts(remote.attempts);
    }
    if (remote.globalTrackedDefaults) {
      setGlobalTrackedDefaults(remote.globalTrackedDefaults);
      saveGlobalTrackedDefaults(remote.globalTrackedDefaults);
    }
    if (remote.inProgressReviews) {
      setInProgressReviews(remote.inProgressReviews);
      saveInProgressDeckReviews(remote.inProgressReviews);
    }
    if (remote.phoneticConfig) {
      try {
        localStorage.setItem(
          'geo_index_phonetic_number_config_v1',
          JSON.stringify(remote.phoneticConfig)
        );
      } catch {
        // ignore
      }
    }
    if (remote.parentAbbrevs) {
      try {
        localStorage.setItem(
          'geo_index_parent_abbrevs_v1',
          JSON.stringify(remote.parentAbbrevs)
        );
      } catch {
        // ignore
      }
    }
    if (typeof remote.coverageNotesRaw === 'string') {
      try {
        localStorage.setItem('geo_index_coverage_notes_v1', remote.coverageNotesRaw);
      } catch {
        // ignore
      }
    }
  }

  useEffect(() => {
    fetchLiveGlobalConfig().then((cfg) => {
      setGlobalConfig(cfg);
      if (loadOwnerUnlocked() && cfg.ownerRevisionData) {
        hydrateFromOwnerRevisionData(cfg.ownerRevisionData);
      }
    });
  }, []);

  const [activeQuizSession, setActiveQuizSession] = useState<{
    quiz: QuizConfig;
    subset?: string[] | null;
    fromQueue?: boolean;
    deckId?: string;
    direction?: DeckDirection;
    varietyMode?: boolean;
    drillMode?: DrillModeId;
    isRandomDrill?: boolean;
    isMistakeReview?: boolean;
    chunkSession?: {
      key: string;
      splitMode: 'random' | 'regional' | 'natural';
      orderedItemNames: string[];
      chunkItemNames: string[];
      selectedSegmentsCount: number;
      currentPartitionsN: number;
    };
    sessionNonce?: number;
    initialSettingsOverride?: Partial<QuizPlaySettings>;
  } | null>(null);

  const [selectedGroup, setSelectedGroup] = useState<UnifiedIndexGroup>('all');
  const [selectedSubFilter, setSelectedSubFilter] = useState<string>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | 'verified' | 'unverified'>('all');
  const [deckFilter, setDeckFilter] = useState<'all' | 'in-decks' | 'not-in-decks'>('all');
  const [indexSearch, setIndexSearch] = useState('');

  const allDeckQuizIds = useMemo(() => {
    const set = new Set<string>();
    for (const d of decks) {
      for (const id of d.quizIds) set.add(id);
    }
    return set;
  }, [decks]);

  const verifiedIds = globalConfig.verifiedQuizIds;

  const allQuizzes = useMemo(() => {
    const verSet = new Set(verifiedIds);
    return [...BUILT_IN_QUIZZES, ...customQuizzes].map((q) => ({
      ...q,
      verified: Boolean(q.verified || verSet.has(q.id)),
    }));
  }, [customQuizzes, verifiedIds]);

  const simulatedNow = useMemo(() => Date.now(), [attempts]);

  const revisionQueue = useMemo(() => {
    const base = buildRevisionQueue(
      allQuizzes,
      enrolledIds,
      attempts,
      simulatedNow,
      activeDeck?.id,
      activeDeckDirection
    );
    if (!activeDeck) return base;
    // Pin any in-progress chunked quiz for this deck + direction to the top of the queue until fully completed
    const inProgList: typeof base = [];
    const restList: typeof base = [];
    for (const item of base) {
      const k = `${activeDeck.id}::${activeDeckDirection}::${item.quiz.id}`;
      const prog = inProgressReviews[k];
      if (prog && prog.completedItemNames.length > 0) {
        inProgList.push(item);
      } else {
        restList.push(item);
      }
    }
    return [...inProgList, ...restList];
  }, [
    allQuizzes,
    enrolledIds,
    attempts,
    simulatedNow,
    activeDeck?.id,
    activeDeckDirection,
    inProgressReviews,
  ]);

  function buildSessionSettingsOverride(opts: {
    direction: DeckDirection;
    drillMode?: DrillModeId;
    neighborScope?: 'minimal' | 'all';
    minefieldDistanceScoring?: boolean;
  }): Partial<QuizPlaySettings> {
    if (opts.drillMode) {
      switch (opts.drillMode) {
        case 'unit-vectors':
          return { mode: 'type-highlighted', mapDisplayStyle: 'unit-vectors' };
        case 'neighbor-deduction':
          return {
            mode: 'type-highlighted',
            mapDisplayStyle: 'neighbor-deduction',
            neighborDeductionScope: opts.neighborScope || 'minimal',
          };
        case 'gmaps-pinpoint':
          return { mode: 'click-named', mapDisplayStyle: 'gmaps-pinpoint' };
        case 'minefield-no-outlines':
          return {
            mode: 'click-named',
            mapDisplayStyle: 'minefield-no-outlines',
            minefieldDistanceScoring: Boolean(opts.minefieldDistanceScoring),
          };
        case 'centroid-dot-name':
          return {
            mode: 'type-highlighted',
            mapDisplayStyle: 'centroid-dot',
            isolateTargetInCountry: false,
          };
      }
    }
    return opts.direction === 'click'
      ? {
          mode: 'click-named',
          mapDisplayStyle: globalTrackedDefaults.clickMapStyle,
        }
      : {
          mode: 'type-highlighted',
          mapDisplayStyle: globalTrackedDefaults.typeMapStyle,
        };
  }

  function handleStartQuiz(
    quiz: QuizConfig,
    subset: string[] | null = null,
    fromQueue: boolean = false
  ) {
    setActiveQuizSession({ quiz, subset, fromQueue });
  }

  function handleStartDeckQuiz(
    quiz: QuizConfig,
    opts: {
      deckId: string;
      direction: DeckDirection;
      varietyMode?: boolean;
      drillMode?: DrillModeId;
      isRandomDrill?: boolean;
      randomDrillOverride?: Partial<QuizPlaySettings>;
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
  ) {
    setActiveQuizSession({
      quiz,
      subset: opts.subset ?? null,
      fromQueue: true,
      deckId: opts.deckId,
      direction: opts.direction,
      varietyMode: opts.varietyMode,
      drillMode: opts.drillMode,
      isRandomDrill: opts.isRandomDrill,
      isMistakeReview: opts.isMistakeReview,
      chunkSession: opts.chunkSession,
      sessionNonce: Date.now(),
      initialSettingsOverride:
        opts.randomDrillOverride || buildSessionSettingsOverride(opts),
    });
  }

  function syncOwnerRevisionSnapshot(
    nextDecks: RevisionDeck[],
    nextAttempts: QuizAttempt[],
    nextDefaults: GlobalTrackedDefaults,
    nextInProgress: Record<string, InProgressDeckReview> = inProgressReviews
  ) {
    if (!isOwnerMode) return;
    let phoneticConfig: unknown = undefined;
    let parentAbbrevs: Record<string, string> | undefined = undefined;
    let coverageNotesRaw: string | null = null;
    try {
      const pRaw = localStorage.getItem('geo_index_phonetic_number_config_v1');
      if (pRaw) phoneticConfig = JSON.parse(pRaw);
      const aRaw = localStorage.getItem('geo_index_parent_abbrevs_v1');
      if (aRaw) parentAbbrevs = JSON.parse(aRaw);
      coverageNotesRaw = localStorage.getItem('geo_index_coverage_notes_v1');
    } catch {
      // ignore
    }
    const nextConfig: GlobalSiteConfig = {
      ...globalConfig,
      ownerRevisionData: {
        updatedAt: Date.now(),
        decks: nextDecks,
        attempts: nextAttempts,
        globalTrackedDefaults: nextDefaults,
        inProgressReviews: nextInProgress,
        phoneticConfig,
        parentAbbrevs,
        coverageNotesRaw,
      },
    };
    void publishOrSaveGlobalConfig(nextConfig);
  }

  function handleClearInProgressReview(key: string) {
    setInProgressReviews((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      saveInProgressDeckReviews(next);
      syncOwnerRevisionSnapshot(decks, attempts, globalTrackedDefaults, next);
      return next;
    });
  }

  function handleQuizComplete(attempt: QuizAttempt) {
    const isDrill = Boolean(activeQuizSession?.drillMode || activeQuizSession?.isRandomDrill);
    // Untracked drill attempts never modify deck priority scores
    if (isDrill) return;

    // Handle chunked / partitioned intra-quiz progress
    const chunk = activeQuizSession?.chunkSession;
    if (chunk && activeQuizSession?.deckId) {
      const existing = inProgressReviews[chunk.key];
      const ordered = existing?.orderedItemNames || chunk.orderedItemNames;
      const completedSet = new Set<string>([
        ...(existing?.completedItemNames || []),
        ...chunk.chunkItemNames,
      ]);
      const missedSet = new Set<string>([
        ...(existing?.missedItemNames || []),
        ...attempt.missedRegions,
      ]);
      const totalDuration = (existing?.accumulatedSeconds || 0) + attempt.durationSeconds;
      const remaining = ordered.filter((n) => !completedSet.has(n));

      if (remaining.length > 0) {
        const nextN = Math.max(1, chunk.currentPartitionsN - chunk.selectedSegmentsCount);
        const updatedEntry: InProgressDeckReview = {
          key: chunk.key,
          deckId: activeQuizSession.deckId,
          direction:
            activeQuizSession.direction ||
            (attempt.mode === 'click-named' ? 'click' : 'type'),
          quizId: attempt.quizId,
          splitMode: chunk.splitMode,
          orderedItemNames: ordered,
          completedItemNames: Array.from(completedSet),
          missedItemNames: Array.from(missedSet),
          accumulatedSeconds: totalDuration,
          remainingPartitionsN: nextN,
          isMistakeReview: Boolean(activeQuizSession.isMistakeReview),
          updatedAt: Date.now(),
        };
        const nextMap = { ...inProgressReviews, [chunk.key]: updatedEntry };
        setInProgressReviews(nextMap);
        saveInProgressDeckReviews(nextMap);
        syncOwnerRevisionSnapshot(decks, attempts, globalTrackedDefaults, nextMap);
        return;
      }

      // Final chunk finished! Record ONE unified attempt and clear in-progress state
      const totalCount = Math.max(1, ordered.length);
      const missedRegions = Array.from(missedSet);
      const correctCount = Math.max(0, totalCount - missedRegions.length);
      const unifiedAttempt: QuizAttempt = {
        ...attempt,
        deckId: activeQuizSession.deckId,
        direction:
          activeQuizSession.direction ||
          (attempt.mode === 'click-named' ? 'click' : 'type'),
        isDrill: false,
        isMistakeReview: Boolean(activeQuizSession.isMistakeReview),
        correctCount,
        totalCount,
        scorePercent: Math.round((correctCount / totalCount) * 100),
        missedRegions,
        durationSeconds: Math.max(1, totalDuration),
      };
      const updatedAttempts = saveAttempt(unifiedAttempt);
      setAttempts(updatedAttempts);
      const nextMap = { ...inProgressReviews };
      delete nextMap[chunk.key];
      setInProgressReviews(nextMap);
      saveInProgressDeckReviews(nextMap);
      syncOwnerRevisionSnapshot(decks, updatedAttempts, globalTrackedDefaults, nextMap);
      return;
    }

    const taggedAttempt: QuizAttempt = {
      ...attempt,
      deckId: activeQuizSession?.deckId,
      direction:
        activeQuizSession?.direction ||
        (attempt.mode === 'click-named' ? 'click' : 'type'),
      isDrill: false,
      isMistakeReview: Boolean(activeQuizSession?.isMistakeReview),
    };
    const updated = saveAttempt(taggedAttempt);
    setAttempts(updated);
    syncOwnerRevisionSnapshot(decks, updated, globalTrackedDefaults);
  }

  function handleToggleQuizInDeck(deckId: string, quizId: string) {
    setDecks((prev) => {
      const next = prev.map((d) => {
        if (d.id !== deckId) return d;
        const exists = d.quizIds.includes(quizId);
        return {
          ...d,
          quizIds: exists
            ? d.quizIds.filter((id) => id !== quizId)
            : [...d.quizIds, quizId],
        };
      });
      saveDecks(next);
      syncOwnerRevisionSnapshot(next, attempts, globalTrackedDefaults);
      return next;
    });
  }

  function handleCreateDeck(name: string) {
    const newDeck: RevisionDeck = {
      id: `deck-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      quizIds: [],
      createdAt: Date.now(),
    };
    setDecks((prev) => {
      const next = [...prev, newDeck];
      saveDecks(next);
      syncOwnerRevisionSnapshot(next, attempts, globalTrackedDefaults);
      return next;
    });
    setActiveDeckId(newDeck.id);
  }

  function handleRenameDeck(deckId: string, name: string) {
    setDecks((prev) => {
      const next = prev.map((d) => (d.id === deckId ? { ...d, name } : d));
      saveDecks(next);
      syncOwnerRevisionSnapshot(next, attempts, globalTrackedDefaults);
      return next;
    });
  }

  function handleDeleteDeck(deckId: string) {
    setDecks((prev) => {
      const next = prev.filter((d) => d.id !== deckId);
      if (next.length === 0) return prev;
      saveDecks(next);
      if (activeDeckId === deckId) {
        setActiveDeckId(next[0].id);
      }
      syncOwnerRevisionSnapshot(next, attempts, globalTrackedDefaults);
      return next;
    });
  }

  function handleChangeGlobalTrackedDefaults(next: GlobalTrackedDefaults) {
    setGlobalTrackedDefaults(next);
    saveGlobalTrackedDefaults(next);
    syncOwnerRevisionSnapshot(decks, attempts, next);
  }

  function handleResetQuizStatsInDeck(quizId: string) {
    const updated = clearAttemptsForQuizInDeck(
      quizId,
      activeDeck?.id,
      activeDeckDirection
    );
    setAttempts(updated);
    syncOwnerRevisionSnapshot(decks, updated, globalTrackedDefaults);
  }

  async function publishOrSaveGlobalConfig(nextConfig: GlobalSiteConfig) {
    setGlobalConfig(nextConfig);
    saveCachedGlobalConfig(nextConfig);
    const res = await syncGlobalConfigToGitHub(nextConfig);
    if (res.ok) {
      setSyncStatusMsg(res.message);
    } else {
      setSyncStatusMsg(`Saved locally (${res.message})`);
    }
    setTimeout(() => setSyncStatusMsg(null), 3500);
  }

  function handleToggleVerified(quizId: string) {
    if (!isOwnerMode) return;
    const exists = globalConfig.verifiedQuizIds.includes(quizId);
    const nextVerified = exists
      ? globalConfig.verifiedQuizIds.filter((id) => id !== quizId)
      : [...globalConfig.verifiedQuizIds, quizId];
    const nextConfig: GlobalSiteConfig = {
      ...globalConfig,
      verifiedQuizIds: nextVerified,
    };
    publishOrSaveGlobalConfig(nextConfig);
  }

  function handleSaveGlobalMegaDefaultOverrides(
    megaQuizId: string,
    overrides: Record<string, string>
  ) {
    if (!isOwnerMode) return;
    const nextConfig: GlobalSiteConfig = {
      ...globalConfig,
      megaQuizDefaultOverrides: {
        ...globalConfig.megaQuizDefaultOverrides,
        [megaQuizId]: overrides,
      },
    };
    publishOrSaveGlobalConfig(nextConfig);
  }

  function handleOwnerPasswordSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (verifyOwnerPassword(ownerPasswordInput)) {
      setIsOwnerMode(true);
      saveOwnerUnlocked(true);
      setOwnerPasswordInput('');
      setOwnerPasswordError(null);
      if (globalConfig.ownerRevisionData) {
        hydrateFromOwnerRevisionData(globalConfig.ownerRevisionData);
      }
      // Also pull freshest cloud snapshot immediately on unlock
      fetchLiveGlobalConfig(Boolean(loadOwnerGithubToken())).then((cfg) => {
        setGlobalConfig(cfg);
        if (cfg.ownerRevisionData) {
          hydrateFromOwnerRevisionData(cfg.ownerRevisionData);
        }
      });
      if (pendingCoverageUnlock) {
        setPendingCoverageUnlock(false);
        setActiveQuizSession(null);
        setActiveTab('coverage');
        setShowOwnerModal(false);
      }
    } else {
      setOwnerPasswordError('Incorrect owner password.');
    }
  }

  const filteredExploreQuizzes = useMemo(() => {
    const q = indexSearch.trim().toLowerCase();
    return allQuizzes.filter((quiz) => {
      // Unified structured group filter
      if (selectedGroup !== 'all') {
        const isAreaCode = quiz.tags.includes('area-codes');
        const isScriptOrLang =
          quiz.format === 'script-reading' || quiz.format === 'language-id';
        const isFlagOrPlate =
          quiz.category === 'flags' ||
          quiz.format === 'flag' ||
          quiz.tags.includes('license-plates');
        const isCityOrRiver =
          quiz.category === 'cities' ||
          quiz.category === 'landscapes' ||
          quiz.format === 'special-country-cities';

        if (selectedGroup === 'mega' && !quiz.isMegaQuiz && quiz.category !== 'mega') return false;
        if (selectedGroup === 'adm1' && (quiz.category !== 'subdivisions' || isAreaCode)) return false;
        if (selectedGroup === 'adm2' && (quiz.category !== 'niche-subdivisions' || isAreaCode)) return false;
        if (selectedGroup === 'flags-plates' && !isFlagOrPlate) return false;
        if (selectedGroup === 'area-codes' && !isAreaCode) return false;
        if (selectedGroup === 'scripts-lang' && !isScriptOrLang) return false;
        if (selectedGroup === 'cities-rivers' && !isCityOrRiver) return false;
        if (
          selectedGroup === 'misc' &&
          quiz.category !== 'leisure' &&
          !(quiz.category === 'special' && !isScriptOrLang && !isCityOrRiver && !isFlagOrPlate)
        ) {
          return false;
        }

        if (selectedSubFilter !== 'all') {
          if (selectedSubFilter === 'other-adm2') {
            if (
              quiz.tags.includes('usa-counties') ||
              quiz.tags.includes('usa-county-seats') ||
              quiz.tags.includes('bra-municipalities') ||
              quiz.tags.includes('mex-municipalities') ||
              quiz.tags.includes('arg-localidades') ||
              quiz.tags.includes('aus-lga') ||
              quiz.tags.includes('sydney-suburbs')
            ) {
              return false;
            }
          } else if (selectedSubFilter === 'script-reading') {
            if (quiz.format !== 'script-reading') return false;
          } else if (selectedSubFilter === 'language-id') {
            if (quiz.format !== 'language-id') return false;
          } else if (selectedSubFilter === 'license-plates') {
            if (!quiz.tags.includes('license-plates') && !quiz.id.includes('plates')) return false;
          } else if (!quiz.tags.includes(selectedSubFilter)) {
            return false;
          }
        }
      }
      if (selectedTag && !quiz.tags.includes(selectedTag)) return false;
      if (verifiedFilter === 'verified' && !quiz.verified) return false;
      if (verifiedFilter === 'unverified' && quiz.verified) return false;
      if (deckFilter === 'in-decks' && !allDeckQuizIds.has(quiz.id)) return false;
      if (deckFilter === 'not-in-decks' && allDeckQuizIds.has(quiz.id)) return false;
      if (q) {
        const matchesTitle = quiz.title.toLowerCase().includes(q);
        const matchesCountry = quiz.countryOrRegion.toLowerCase().includes(q);
        const matchesTag = quiz.tags.some((t) => t.toLowerCase().includes(q));
        if (!matchesTitle && !matchesCountry && !matchesTag) return false;
      }
      return true;
    });
  }, [
    allQuizzes,
    selectedGroup,
    selectedSubFilter,
    selectedTag,
    verifiedFilter,
    deckFilter,
    allDeckQuizIds,
    indexSearch,
  ]);

  return (
    <div className="min-h-dvh flex flex-col bg-slate-950 text-slate-100 font-mono">
      {/* Compact Header */}
      <header
        className={`h-14 border-b border-slate-800 bg-slate-900 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 z-40 ${
          activeQuizSession ? 'sm:sticky sm:top-0' : 'sticky top-0'
        }`}
      >
        <div
          onClick={() => setActiveQuizSession(null)}
          className="flex items-center gap-2 cursor-pointer shrink-0"
        >
          <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center">
            <Globe className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-xs sm:text-base tracking-tight text-white">
            GEO_INDEX
          </span>
          {syncStatusMsg && (
            <span className="hidden md:inline-block px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[10px] text-emerald-300">
              {syncStatusMsg}
            </span>
          )}
        </div>

        <nav className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto">
          <button
            onClick={() => {
              setActiveQuizSession(null);
              setActiveTab('explore');
            }}
            className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition cursor-pointer shrink-0 ${
              !activeQuizSession && activeTab === 'explore'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span>INDEX [{allQuizzes.length}]</span>
          </button>

          <button
            onClick={() => {
              setActiveQuizSession(null);
              setActiveTab('revision');
            }}
            className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition cursor-pointer shrink-0 ${
              !activeQuizSession && activeTab === 'revision'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Brain className="w-3.5 h-3.5 shrink-0" />
            <span>
              DECKS [{decks.length}]
            </span>
          </button>

          <button
            onClick={() => {
              if (!isOwnerMode) {
                setPendingCoverageUnlock(true);
                setOwnerPasswordError(null);
                setShowOwnerModal(true);
                return;
              }
              setActiveQuizSession(null);
              setActiveTab('coverage');
            }}
            className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition cursor-pointer shrink-0 ${
              !activeQuizSession && activeTab === 'coverage'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            {!isOwnerMode ? (
              <Lock className="w-3.5 h-3.5 shrink-0 text-amber-400" />
            ) : (
              <Navigation className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              <span className="hidden sm:inline">COVERAGE NOTES</span>
              <span className="sm:hidden">COVERAGE</span>
            </span>
          </button>

          <button
            onClick={() => setShowOfflineModal(true)}
            title="Download quizzes (US Counties, Decks) for Airplane Mode / Offline play"
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer shrink-0 ${
              !isOnline
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : offlineFilesCount > 0
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {!isOnline ? (
              <WifiOff className="w-3.5 h-3.5" />
            ) : (
              <CloudDownload className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{!isOnline ? 'OFFLINE' : 'OFFLINE'}</span>
          </button>

          <button
            onClick={() => {
              setPendingCoverageUnlock(false);
              setOwnerPasswordError(null);
              setShowOwnerModal((v) => !v);
            }}
            title="Owner Password Lock (Coverage Notes & Data Verification)"
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer shrink-0 ${
              isOwnerMode
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
            }`}
          >
            {isOwnerMode ? (
              <>
                <Unlock className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">OWNER</span>
              </>
            ) : (
              <Lock className="w-3.5 h-3.5" />
            )}
          </button>
        </nav>
      </header>

      {/* Offline Packs Modal (Airplane Mode / Travel Support) */}
      {showOfflineModal && (
        <OfflineModal
          allQuizzes={allQuizzes}
          decks={decks}
          isOnline={isOnline}
          onClose={() => setShowOfflineModal(false)}
          onStatusChange={() => {
            getOfflineStorageSummary().then((s) => setOfflineFilesCount(s.dataFilesCount));
          }}
        />
      )}

      {/* Owner Password Lock & Global Sync Modal */}
      {showOwnerModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2 font-bold text-white text-sm">
                <KeyRound className="w-4 h-4 text-emerald-400" />
                {isOwnerMode ? 'OWNER CONTROLS (UNLOCKED)' : 'OWNER PASSWORD REQUIRED'}
              </div>
              <button
                onClick={() => {
                  setShowOwnerModal(false);
                  setPendingCoverageUnlock(false);
                  setOwnerPasswordError(null);
                }}
                className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                CLOSE
              </button>
            </div>

            {!isOwnerMode ? (
              <form onSubmit={handleOwnerPasswordSubmit} className="space-y-3">
                <p className="text-slate-400 leading-relaxed">
                  {pendingCoverageUnlock
                    ? 'Coverage Notes is locked to the owner. Enter the owner password to unlock Coverage Notes and global data verification controls.'
                    : 'Enter the owner password to unlock Coverage Notes, toggle Verified Data badges, and save global Mega Quiz defaults.'}
                </p>
                <div>
                  <label className="block font-bold text-slate-300 mb-1">
                    Owner Password
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      autoFocus
                      value={ownerPasswordInput}
                      onChange={(e) => {
                        setOwnerPasswordInput(e.target.value);
                        setOwnerPasswordError(null);
                      }}
                      placeholder="Enter password..."
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white outline-none focus:border-indigo-500"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer"
                    >
                      UNLOCK
                    </button>
                  </div>
                  {ownerPasswordError && (
                    <p className="text-rose-400 text-[11px] font-bold mt-1.5">
                      {ownerPasswordError}
                    </p>
                  )}
                </div>
              </form>
            ) : (
              <>
                <p className="text-slate-400 leading-relaxed">
                  <strong>Owner Mode</strong> is active. You can access{' '}
                  <strong className="text-indigo-300">Coverage Notes</strong>, click any{' '}
                  <span className="text-amber-300 font-bold">UNVERIFIED DATA</span> badge to mark
                  a quiz as <span className="text-emerald-300 font-bold">VERIFIED DATA</span>, or
                  set global default sub-quizzes on Mega Quizzes.
                </p>

                <div className="flex flex-wrap items-center justify-between bg-slate-950 p-3 rounded-lg border border-slate-800 gap-2">
                  <div>
                    <div className="font-bold text-emerald-300">OWNER SESSION UNLOCKED</div>
                    <div className="text-[11px] text-slate-400">
                      {ownerTokenInput.trim()
                        ? 'Cloud sync active (GitHub PAT set) — syncs decks, attempts, chunks, phonetic & notes'
                        : 'Local only — paste a GitHub PAT below on both laptop & phone to sync across devices'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        setSyncStatusMsg('Pulling latest owner data from cloud...');
                        const cfg = await fetchLiveGlobalConfig(Boolean(ownerTokenInput.trim()));
                        setGlobalConfig(cfg);
                        if (cfg.ownerRevisionData) {
                          hydrateFromOwnerRevisionData(cfg.ownerRevisionData);
                          setSyncStatusMsg('Pulled latest decks & revision history from cloud!');
                        } else {
                          setSyncStatusMsg('No cloud revision data found yet — click PUSH first.');
                        }
                        setTimeout(() => setSyncStatusMsg(null), 3500);
                      }}
                      className="px-2.5 py-1.5 rounded bg-emerald-600/20 border border-emerald-400/50 text-emerald-200 hover:bg-emerald-600/35 font-bold cursor-pointer"
                    >
                      PULL
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        syncOwnerRevisionSnapshot(decks, attempts, globalTrackedDefaults)
                      }
                      className="px-2.5 py-1.5 rounded bg-indigo-600/25 border border-indigo-400/50 text-indigo-200 hover:bg-indigo-600/40 font-bold cursor-pointer"
                    >
                      PUSH
                    </button>
                    <button
                      onClick={() => {
                        setIsOwnerMode(false);
                        saveOwnerUnlocked(false);
                        if (activeTab === 'coverage') {
                          setActiveTab('explore');
                        }
                      }}
                      className="px-3 py-1.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 hover:bg-rose-500/30 font-bold cursor-pointer"
                    >
                      LOCK
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1 border-t border-slate-800">
                  <label className="block font-bold text-slate-300">
                    Set Custom Owner Password (Optional)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={customPasswordInput}
                      onChange={(e) => setCustomPasswordInput(e.target.value)}
                      placeholder="New custom password (default: geoindex)"
                      className="flex-1 px-3 py-1.5 rounded bg-slate-950 border border-slate-800 text-white outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        saveOwnerCustomPassword(customPasswordInput);
                        setCustomPasswordInput('');
                        setSyncStatusMsg('Updated custom owner password');
                        setTimeout(() => setSyncStatusMsg(null), 2500);
                      }}
                      className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold cursor-pointer"
                    >
                      SAVE
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1 border-t border-slate-800">
                  <label className="block font-bold text-slate-300">
                    GitHub Personal Access Token (Optional — for direct live commits)
                  </label>
                  <input
                    type="password"
                    value={ownerTokenInput}
                    onChange={(e) => {
                      setOwnerTokenInput(e.target.value);
                      saveOwnerGithubToken(e.target.value);
                    }}
                    placeholder="ghp_... or github_pat_..."
                    className="w-full px-3 py-1.5 rounded bg-slate-950 border border-slate-800 text-white outline-none focus:border-indigo-500"
                  />
                  <p className="text-[10px] text-slate-500">
                    Global changes are automatically written to{' '}
                    <code>public/data/global-config.json</code> locally and committed to GitHub
                    when a token is provided.
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <main className="flex-1">
        {activeQuizSession ? (
          activeQuizSession.quiz.format === 'periodic-table' ? (
            <PeriodicTableQuizPlayer
              key={activeQuizSession.quiz.id}
              quiz={activeQuizSession.quiz}
              onComplete={handleQuizComplete}
              onExit={() => setActiveQuizSession(null)}
            />
          ) : activeQuizSession.quiz.format === 'script-reading' ? (
            <ScriptQuizPlayer
              key={activeQuizSession.quiz.id}
              quiz={activeQuizSession.quiz}
              onCompleteAttempt={handleQuizComplete}
              onExit={() => setActiveQuizSession(null)}
            />
          ) : activeQuizSession.quiz.format === 'language-id' ? (
            <LanguageIdQuizPlayer
              key={activeQuizSession.quiz.id}
              quiz={activeQuizSession.quiz}
              onCompleteAttempt={handleQuizComplete}
              onExit={() => setActiveQuizSession(null)}
            />
          ) : activeQuizSession.quiz.format === 'spanish-road-prefixes' ? (
            <SpanishRoadPrefixesPlayer
              key={activeQuizSession.quiz.id}
              quiz={activeQuizSession.quiz}
              onCompleteAttempt={handleQuizComplete}
              onExit={() => setActiveQuizSession(null)}
            />
          ) : (
            <QuizPlayer
              key={`${activeQuizSession.quiz.id}-${activeQuizSession.deckId || 'free'}-${activeQuizSession.drillMode || activeQuizSession.direction || 'default'}-${activeQuizSession.sessionNonce || 0}-${
                activeQuizSession.subset ? activeQuizSession.subset.join(',') : 'all'
              }`}
              quiz={
                allQuizzes.find((q) => q.id === activeQuizSession.quiz.id) ||
                activeQuizSession.quiz
              }
              allQuizzes={allQuizzes}
              practiceSubset={activeQuizSession.subset}
              initialSettingsOverride={activeQuizSession.initialSettingsOverride}
              isUntrackedDrill={Boolean(
                activeQuizSession.drillMode || activeQuizSession.isRandomDrill
              )}
              isMistakeReview={Boolean(activeQuizSession.isMistakeReview)}
              isChunkedSession={Boolean(activeQuizSession.chunkSession)}
              nextQueueButtonLabel={
                activeQuizSession.chunkSession &&
                inProgressReviews[activeQuizSession.chunkSession.key]
                  ? 'BACK TO DECK (NEXT CHUNK READY) →'
                  : 'NEXT IN DECK →'
              }
              verifiedIds={verifiedIds}
              isOwnerMode={isOwnerMode}
              onToggleVerified={handleToggleVerified}
              globalMegaDefaultOverrides={
                globalConfig.megaQuizDefaultOverrides[activeQuizSession.quiz.id] ||
                EMPTY_MEGA_OVERRIDES
              }
              onSaveGlobalMegaDefaultOverrides={handleSaveGlobalMegaDefaultOverrides}
              onComplete={handleQuizComplete}
              onExit={() => setActiveQuizSession(null)}
              onNextInRevisionQueue={
                activeQuizSession.fromQueue && revisionQueue.length > 0
                  ? () => {
                      // If mid-way through a chunked quiz, return to Deck Hero card so user can adjust N or tap next purple segments
                      if (
                        activeQuizSession.chunkSession &&
                        inProgressReviews[activeQuizSession.chunkSession.key]
                      ) {
                        setActiveQuizSession(null);
                        return;
                      }
                      if (
                        activeQuizSession.varietyMode ||
                        activeQuizSession.drillMode ||
                        activeQuizSession.isRandomDrill
                      ) {
                        const pool = revisionQueue.filter(
                          (item) =>
                            !activeQuizSession.drillMode ||
                            (item.quiz.format || 'map-polygon') === 'map-polygon'
                        );
                        const pick =
                          pool[Math.floor(Math.random() * Math.max(1, pool.length))] ||
                          revisionQueue[0];
                        if (pick) {
                          const modes = ['type-highlighted', 'click-named', 'list-all'] as const;
                          const pickedMode = modes[Math.floor(Math.random() * modes.length)];
                          const typeStyles: MapDisplayStyle[] = [
                            'all-outlines',
                            'centroid-dot',
                            'isolated-shape',
                            'unit-vectors',
                            'neighbor-deduction',
                          ];
                          const clickStyles: MapDisplayStyle[] = [
                            'all-outlines',
                            'minefield-no-outlines',
                            'gmaps-pinpoint',
                            'centroid-dot',
                          ];
                          const nextOverride: Partial<QuizPlaySettings> =
                            activeQuizSession.isRandomDrill
                              ? pickedMode === 'click-named'
                                ? {
                                    mode: 'click-named',
                                    mapDisplayStyle:
                                      clickStyles[Math.floor(Math.random() * clickStyles.length)],
                                  }
                                : pickedMode === 'list-all'
                                ? { mode: 'list-all', listAllDisplayStyle: 'map-outlines' }
                                : {
                                    mode: 'type-highlighted',
                                    mapDisplayStyle:
                                      typeStyles[Math.floor(Math.random() * typeStyles.length)],
                                  }
                              : activeQuizSession.initialSettingsOverride || {};
                          setActiveQuizSession({
                            ...activeQuizSession,
                            quiz: pick.quiz,
                            subset: null,
                            chunkSession: undefined,
                            isMistakeReview: false,
                            initialSettingsOverride: nextOverride,
                            sessionNonce: Date.now(),
                          });
                        }
                      } else {
                        const nextTop =
                          revisionQueue.find(
                            (item) => item.quiz.id !== activeQuizSession.quiz.id
                          ) || revisionQueue[0];
                        if (nextTop) {
                          const hasMistakes = Boolean(
                            nextTop.pendingMistakeReviewItems &&
                              nextTop.pendingMistakeReviewItems.length > 0
                          );
                          setActiveQuizSession({
                            ...activeQuizSession,
                            quiz: nextTop.quiz,
                            subset: hasMistakes ? nextTop.pendingMistakeReviewItems : null,
                            isMistakeReview: hasMistakes,
                            chunkSession: undefined,
                            sessionNonce: Date.now(),
                          });
                        }
                      }
                    }
                  : undefined
              }
            />
          )
        ) : activeTab === 'revision' ? (
          <DecksTab
            decks={decks}
            activeDeckId={activeDeck?.id || ''}
            onSelectDeck={setActiveDeckId}
            onCreateDeck={handleCreateDeck}
            onRenameDeck={handleRenameDeck}
            onDeleteDeck={handleDeleteDeck}
            onToggleQuizInDeck={handleToggleQuizInDeck}
            activeDirection={activeDeckDirection}
            onChangeDirection={setActiveDeckDirection}
            globalTrackedDefaults={globalTrackedDefaults}
            onChangeGlobalTrackedDefaults={handleChangeGlobalTrackedDefaults}
            queue={revisionQueue}
            allQuizzes={allQuizzes}
            verifiedIds={verifiedIds}
            isOwnerMode={isOwnerMode}
            onToggleVerified={handleToggleVerified}
            onStartDeckQuiz={handleStartDeckQuiz}
            inProgressReviews={inProgressReviews}
            onClearInProgressReview={handleClearInProgressReview}
            onResetQuizStatsInDeck={handleResetQuizStatsInDeck}
            nowTimestamp={simulatedNow}
          />
        ) : activeTab === 'coverage' ? (
          isOwnerMode ? (
            <CoverageNotesTab />
          ) : (
            <div className="max-w-md mx-auto mt-16 bg-slate-900 border border-slate-800 rounded-xl p-6 text-center space-y-4">
              <Lock className="w-8 h-8 text-amber-400 mx-auto" />
              <div className="text-sm font-bold text-white">COVERAGE NOTES LOCKED</div>
              <p className="text-xs text-slate-400">
                Enter the owner password in the lock menu to access Coverage Notes.
              </p>
              <button
                onClick={() => {
                  setPendingCoverageUnlock(true);
                  setShowOwnerModal(true);
                }}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
              >
                UNLOCK WITH PASSWORD
              </button>
            </div>
          )
        ) : (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-4">
            {/* Technical Category, LIST/MAP Toggle, Search, Verification Filter & Tag Filter Bar */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      { id: 'all', label: `All (${allQuizzes.length})` },
                      { id: 'adm1', label: '1st-Level' },
                      { id: 'adm2', label: '2nd & 3rd Level' },
                      { id: 'mega', label: 'Mega Quizzes' },
                      { id: 'flags-plates', label: 'Flags & Plates' },
                      { id: 'area-codes', label: 'Area Codes' },
                      { id: 'scripts-lang', label: 'Scripts & Languages' },
                      { id: 'cities-rivers', label: 'Cities & Rivers' },
                      { id: 'misc', label: 'Misc' },
                    ] as const
                  ).map((grp) => (
                    <button
                      key={grp.id}
                      onClick={() => {
                        setSelectedGroup(grp.id);
                        setSelectedSubFilter('all');
                        setSelectedTag(null);
                      }}
                      className={`px-2.5 py-1 rounded text-xs font-bold transition cursor-pointer ${
                        selectedGroup === grp.id
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {grp.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Verified / Unverified Filter */}
                  <div className="inline-flex rounded bg-slate-950 p-0.5 border border-slate-800 text-[11px] shrink-0">
                    {(
                      [
                        { id: 'all', label: 'All Data' },
                        { id: 'verified', label: 'Verified' },
                        { id: 'unverified', label: 'Unverified' },
                      ] as const
                    ).map((vf) => (
                      <button
                        key={vf.id}
                        onClick={() => setVerifiedFilter(vf.id)}
                        className={`px-2 py-1 rounded font-bold transition cursor-pointer ${
                          verifiedFilter === vf.id
                            ? vf.id === 'verified'
                              ? 'bg-emerald-600 text-white'
                              : vf.id === 'unverified'
                              ? 'bg-amber-600 text-white'
                              : 'bg-slate-800 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {vf.label}
                      </button>
                    ))}
                  </div>

                  {/* In Decks / Not in Decks Filter */}
                  <div className="inline-flex rounded bg-slate-950 p-0.5 border border-slate-800 text-[11px] shrink-0">
                    {(
                      [
                        { id: 'all', label: 'All Decks' },
                        { id: 'in-decks', label: 'In Decks' },
                        { id: 'not-in-decks', label: 'Not in Decks' },
                      ] as const
                    ).map((df) => (
                      <button
                        key={df.id}
                        onClick={() => setDeckFilter(df.id)}
                        className={`px-2 py-1 rounded font-bold transition cursor-pointer ${
                          deckFilter === df.id
                            ? df.id === 'in-decks'
                              ? 'bg-indigo-600 text-white'
                              : df.id === 'not-in-decks'
                              ? 'bg-slate-700 text-white'
                              : 'bg-slate-800 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {df.label}
                      </button>
                    ))}
                  </div>

                  {/* List vs Map View Toggle */}
                  <div className="inline-flex rounded bg-slate-950 p-0.5 border border-slate-800 text-xs shrink-0">
                    <button
                      onClick={() => setIndexViewFormat('list')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-bold transition cursor-pointer ${
                        indexViewFormat === 'list'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <List className="w-3.5 h-3.5" />
                      List
                    </button>
                    <button
                      onClick={() => setIndexViewFormat('map')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-bold transition cursor-pointer ${
                        indexViewFormat === 'map'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <MapIcon className="w-3.5 h-3.5" />
                      Map
                    </button>
                  </div>

                  <div className="relative w-full md:w-60">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={indexSearch}
                      onChange={(e) => setIndexSearch(e.target.value)}
                      placeholder="Filter country, state, LGA, tag..."
                      className="w-full pl-8 pr-3 py-1.5 rounded bg-slate-950 border border-slate-800 text-base sm:text-xs text-white outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>

              {/* Contextual Sub-Collection Filter (only shown when a parent group has sub-collections, or when a specific tag is clicked) */}
              {(UNIFIED_SUBFILTERS[selectedGroup] || selectedTag) && (
                <div className="flex items-center gap-1.5 flex-wrap pt-1.5 border-t border-slate-800/80">
                  {UNIFIED_SUBFILTERS[selectedGroup]?.map((sub) => (
                    <button
                      key={sub.id}
                      onClick={() => setSelectedSubFilter(sub.id)}
                      className={`px-2.5 py-0.5 rounded text-[11px] font-bold transition cursor-pointer ${
                        selectedSubFilter === sub.id
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                  {selectedTag && (
                    <button
                      onClick={() => setSelectedTag(null)}
                      className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-indigo-600 text-white cursor-pointer"
                    >
                      Tag: {selectedTag} ×
                    </button>
                  )}
                </div>
              )}
            </div>

            {indexViewFormat === 'map' ? (
              <IndexMapView
                quizzes={filteredExploreQuizzes}
                attempts={attempts}
                decks={decks}
                verifiedIds={verifiedIds}
                isOwnerMode={isOwnerMode}
                onToggleVerified={handleToggleVerified}
                onStartQuiz={(q) => handleStartQuiz(q, null, false)}
                onToggleQuizInDeck={handleToggleQuizInDeck}
              />
            ) : (
              /* Compact Technical Index Table */
              <div className="bg-slate-900 border border-slate-800 rounded-xl divide-y divide-slate-800">
                <div className="px-4 py-2 bg-slate-950/60 rounded-t-xl text-[11px] text-slate-500 flex items-center justify-between">
                  <span>MATCHING QUIZZES: {filteredExploreQuizzes.length}</span>
                  <span>CLICK TAG TO FILTER</span>
                </div>

                {filteredExploreQuizzes.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    0 quizzes match current filter.
                  </div>
                ) : (
                  filteredExploreQuizzes.map((quiz) => {
                    const stats = computeQuizStats(quiz.id, attempts);
                    const flagIconUrl = getQuizFlagIconUrl(quiz);
                    const isVerified = Boolean(quiz.verified);

                    return (
                      <div
                        key={quiz.id}
                        className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-800/30 transition"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            {flagIconUrl && (
                              <img
                                src={flagIconUrl}
                                alt=""
                                className="w-5 h-3.5 object-cover rounded-[2px] border border-slate-700 shrink-0"
                                loading="lazy"
                              />
                            )}
                            <span className="text-sm font-bold text-white">{quiz.title}</span>
                            <span className="text-xs text-slate-400">[{quiz.totalItems}]</span>
                            <span
                              onClick={
                                isOwnerMode ? () => handleToggleVerified(quiz.id) : undefined
                              }
                              title={
                                isOwnerMode
                                  ? 'Click to toggle Verified Data status'
                                  : isVerified
                                  ? 'Human-verified dataset'
                                  : 'Unverified automated dataset'
                              }
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] ${
                                isOwnerMode ? 'cursor-pointer hover:opacity-80' : ''
                              } ${
                                isVerified
                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold'
                                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                              }`}
                            >
                              {isVerified ? (
                                <>
                                  <ShieldCheck className="w-3 h-3" />
                                  Verified Data
                                </>
                              ) : (
                                <>
                                  <ShieldAlert className="w-3 h-3" />
                                  Unverified Data
                                </>
                              )}
                            </span>
                            {quiz.tags.map((t) => (
                              <button
                                key={t}
                                onClick={() => setSelectedTag(selectedTag === t ? null : t)}
                                className={`px-1.5 py-0.5 rounded border text-[10px] cursor-pointer ${
                                  selectedTag === t
                                    ? 'bg-indigo-600 border-indigo-400 text-white'
                                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {t}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-4 text-xs text-slate-500">
                            <span>
                              100%×:{' '}
                              <strong className="text-emerald-400">{stats.perfectCount}</strong>
                            </span>
                            <span>
                              BEST:{' '}
                              <strong className="text-indigo-300">
                                {stats.bestScorePercent !== null
                                  ? `${stats.bestScorePercent}%`
                                  : '—'}
                              </strong>
                            </span>
                            <span>
                              LAST:{' '}
                              <strong className="text-slate-300">
                                {stats.lastScorePercent !== null
                                  ? `${stats.lastScorePercent}%`
                                  : '—'}
                              </strong>
                            </span>
                            <span>
                              RUNS: <strong className="text-slate-300">{stats.attemptsCount}</strong>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <AddToDeckButton
                            quizId={quiz.id}
                            decks={decks}
                            onToggleQuizInDeck={handleToggleQuizInDeck}
                          />

                          <button
                            onClick={() => handleStartQuiz(quiz, null, false)}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition cursor-pointer"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            PLAY
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
