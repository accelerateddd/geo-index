import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, GeoJSON, useMap } from 'react-leaflet';
import L from 'leaflet';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  FastForward,
  MapPin,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Type,
  Undo2,
  XCircle,
} from 'lucide-react';
import type { QuizAttempt, QuizConfig } from '../types/quiz';
import {
  SPANISH_ROAD_PREFIXES,
  type SpanishRoadPrefixEntry,
} from '../data/spanishRoadPrefixes';
import { resolveAssetUrl } from '../utils/assetUrl';

interface SpanishRoadPrefixesPlayerProps {
  quiz: QuizConfig;
  onExit: () => void;
  onCompleteAttempt: (attempt: QuizAttempt) => void;
}

type PrefixQuizDirection =
  | 'province-to-code'
  | 'code-to-province'
  | 'map-to-code'
  | 'code-to-map'
  | 'learn';

const MODE_OPTIONS: Array<{
  id: PrefixQuizDirection;
  label: string;
  shortDesc: string;
}> = [
  {
    id: 'province-to-code',
    label: 'Province → Code',
    shortDesc: 'Given a Spanish province name, type its road prefix (e.g. Madrid → M).',
  },
  {
    id: 'code-to-province',
    label: 'Code → Province',
    shortDesc: 'Given a provincial road prefix shield, type the province name (e.g. ZA → Zamora).',
  },
  {
    id: 'map-to-code',
    label: 'Map → Code',
    shortDesc: 'Highlighted province on the Spain map → type its road prefix.',
  },
  {
    id: 'code-to-map',
    label: 'Code → Map',
    shortDesc: 'Given a road prefix shield → click the matching province on the Spain map.',
  },
  {
    id: 'learn',
    label: 'Learn Map',
    shortDesc: 'Click any province to flash its road prefix & name.',
  },
];

function normalizeAnswer(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function SpainFitBounds({ data }: { data: GeoJSON.FeatureCollection | null }) {
  const map = useMap();
  useEffect(() => {
    if (!data || data.features.length === 0) return;
    try {
      const layer = L.geoJSON(data);
      const b = layer.getBounds();
      if (b.isValid()) {
        map.fitBounds(b, { padding: [18, 18], maxZoom: 7 });
      }
    } catch {
      // ignore
    }
  }, [data, map]);
  return null;
}

export const SpanishRoadPrefixesPlayer: React.FC<SpanishRoadPrefixesPlayerProps> = ({
  quiz,
  onExit,
  onCompleteAttempt,
}) => {
  const [mode, setMode] = useState<PrefixQuizDirection>('map-to-code');
  const [geoData, setGeoData] = useState<GeoJSON.FeatureCollection | null>(null);
  const [hasStarted, setHasStarted] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [queue, setQueue] = useState<SpanishRoadPrefixEntry[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [statuses, setStatuses] = useState<Record<string, 'pending' | 'correct' | 'missed'>>({});
  const [inputValue, setInputValue] = useState('');
  const [flashedProvince, setFlashedProvince] = useState<string | null>(null);
  const [lastClickedProvince, setLastClickedProvince] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'correct' | 'missed';
    text: string;
    canOverride?: boolean;
    provinceKey?: string;
  } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const flashTimerRef = useRef<number | null>(null);

  const entryByProvince = useMemo(() => {
    const map = new Map<string, SpanishRoadPrefixEntry>();
    for (const e of SPANISH_ROAD_PREFIXES) {
      map.set(e.province, e);
    }
    return map;
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(resolveAssetUrl('/data/adm1/esp.geojson'))
      .then((r) => r.json())
      .then((fc: GeoJSON.FeatureCollection) => {
        if (cancelled) return;
        const filtered: GeoJSON.FeatureCollection = {
          type: 'FeatureCollection',
          features: (fc.features || []).filter((f) =>
            entryByProvince.has(String(f.properties?.name || ''))
          ),
        };
        setGeoData(filtered);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [entryByProvince]);

  useEffect(() => {
    if (!hasStarted || isFinished || mode === 'learn') return;
    const id = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [hasStarted, isFinished, mode]);

  useEffect(() => {
    if (
      hasStarted &&
      !isFinished &&
      (mode === 'province-to-code' || mode === 'code-to-province' || mode === 'map-to-code')
    ) {
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [hasStarted, isFinished, mode, currentIdx]);

  function startSession(nextMode: PrefixQuizDirection = mode) {
    setMode(nextMode);
    setHasStarted(true);
    setIsFinished(false);
    setShowOptions(false);
    setElapsedSeconds(0);
    setCurrentIdx(0);
    setInputValue('');
    setFeedback(null);
    setLastClickedProvince(null);

    const shuffled = shuffleArray(SPANISH_ROAD_PREFIXES);
    setQueue(shuffled);
    const initStatuses: Record<string, 'pending' | 'correct' | 'missed'> = {};
    for (const e of SPANISH_ROAD_PREFIXES) {
      initStatuses[e.province] = 'pending';
    }
    setStatuses(initStatuses);
  }

  function finishSession(finalStatuses: Record<string, 'pending' | 'correct' | 'missed'>) {
    setIsFinished(true);
    const total = SPANISH_ROAD_PREFIXES.length;
    const correct = Object.values(finalStatuses).filter((s) => s === 'correct').length;
    const missed = Object.entries(finalStatuses)
      .filter(([, s]) => s === 'missed')
      .map(([prov]) => {
        const entry = entryByProvince.get(prov);
        return entry ? `${entry.code} (${entry.province})` : prov;
      });
    const pct = Math.round((correct / total) * 100);
    if (pct === 100) {
      confetti({ particleCount: 70, spread: 65, origin: { y: 0.6 } });
    }
    onCompleteAttempt({
      id: `es-road-${Date.now()}`,
      quizId: quiz.id,
      timestamp: Date.now(),
      scorePercent: pct,
      correctCount: correct,
      totalCount: total,
      durationSeconds: Math.max(1, elapsedSeconds),
      missedRegions: missed,
      mode: mode === 'code-to-map' ? 'click-named' : 'type-highlighted',
      mapDisplayStyle: 'all-outlines',
    });
  }

  const currentItem = queue[currentIdx] || null;
  const correctCount = Object.values(statuses).filter((s) => s === 'correct').length;
  const wrongCount = Object.values(statuses).filter((s) => s === 'missed').length;
  const remainingCount = Math.max(0, queue.length - currentIdx);

  function advanceOrFinish(nextStatuses: Record<string, 'pending' | 'correct' | 'missed'>) {
    setInputValue('');
    if (currentIdx + 1 >= queue.length) {
      finishSession(nextStatuses);
    } else {
      setCurrentIdx((i) => i + 1);
    }
  }

  function isCodeMatch(typed: string, item: SpanishRoadPrefixEntry): boolean {
    const nt = normalizeAnswer(typed);
    if (!nt) return false;
    if (nt === normalizeAnswer(item.code)) return true;
    return Boolean(item.aliases?.some((a) => normalizeAnswer(a) === nt));
  }

  function isProvinceMatch(typed: string, item: SpanishRoadPrefixEntry): boolean {
    const nt = normalizeAnswer(typed);
    if (!nt) return false;
    const normProv = normalizeAnswer(item.province);
    if (nt === normProv) return true;
    // Allow dropping Spanish/Catalan articles like "La ", "Las ", "A ", "O ", "Illes "
    const stripped = normProv.replace(/^(la|las|el|los|illes|islas)/, '');
    if (stripped.length >= 4 && nt === stripped) return true;
    // Accept common English/Spanish variants
    const extras: Record<string, string[]> = {
      'A Coruña': ['la coruna', 'coruna'],
      'Álava': ['araba', 'alava'],
      'Alicante': ['alacant'],
      'Baleares': ['illes balears', 'islas baleares', 'balearic islands', 'mallorca'],
      'Castellón': ['castello', 'castellon de la plana'],
      'Girona': ['gerona'],
      'Gipuzkoa': ['guipuzcoa'],
      'Lleida': ['lerida'],
      'Navarra': ['navarre', 'nafarroa'],
      'Ourense': ['orense'],
      'Santa Cruz de Tenerife': ['tenerife', 'sc tenerife'],
      'Sevilla': ['seville'],
      'Valencia': ['valencia'],
      'Bizkaia': ['vizcaya', 'biscay'],
    };
    const extraList = extras[item.province] || [];
    return extraList.some((x) => normalizeAnswer(x) === nt);
  }

  function handleSubmit() {
    if (!hasStarted || isFinished || !currentItem) return;
    const trimmed = inputValue.trim();
    if (!trimmed) return;

    const ok =
      mode === 'code-to-province'
        ? isProvinceMatch(trimmed, currentItem)
        : isCodeMatch(trimmed, currentItem);

    const nextStatuses: Record<string, 'pending' | 'correct' | 'missed'> = {
      ...statuses,
      [currentItem.province]: ok ? 'correct' : 'missed',
    };
    setStatuses(nextStatuses);

    if (ok) {
      setFeedback({
        type: 'correct',
        text: `${currentItem.code} — ${currentItem.province}`,
      });
    } else {
      setFeedback({
        type: 'missed',
        text: `Incorrect ("${trimmed}") → ${currentItem.code} (${currentItem.province})`,
        canOverride: true,
        provinceKey: currentItem.province,
      });
    }
    advanceOrFinish(nextStatuses);
  }

  function handleReveal() {
    if (!hasStarted || isFinished || !currentItem) return;
    const nextStatuses: Record<string, 'pending' | 'correct' | 'missed'> = {
      ...statuses,
      [currentItem.province]: 'missed',
    };
    setStatuses(nextStatuses);
    setFeedback({
      type: 'missed',
      text: `Answer: ${currentItem.code} — ${currentItem.province}`,
    });
    advanceOrFinish(nextStatuses);
  }

  function handleSkip() {
    if (!hasStarted || isFinished || queue.length - currentIdx <= 1) return;
    const item = queue[currentIdx];
    const nextQ = [...queue.slice(0, currentIdx), ...queue.slice(currentIdx + 1), item];
    setQueue(nextQ);
    setInputValue('');
    inputRef.current?.focus();
  }

  function handleOverrideCorrect() {
    if (!feedback?.canOverride || !feedback.provinceKey) return;
    setStatuses((prev) => ({ ...prev, [feedback.provinceKey!]: 'correct' }));
    setFeedback({
      ...feedback,
      type: 'correct',
      canOverride: false,
    });
  }

  function triggerFlash(provinceName: string) {
    setFlashedProvince(provinceName);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      setFlashedProvince(null);
      flashTimerRef.current = null;
    }, 2000);
  }

  function handleProvinceMapClick(provinceName: string) {
    if (mode === 'learn' || !hasStarted || isFinished) {
      triggerFlash(provinceName);
      return;
    }
    if (mode !== 'code-to-map' || !currentItem) {
      if (statuses[provinceName] === 'correct' || statuses[provinceName] === 'missed') {
        triggerFlash(provinceName);
      }
      return;
    }

    setLastClickedProvince(provinceName);
    const ok = provinceName === currentItem.province;
    const nextStatuses: Record<string, 'pending' | 'correct' | 'missed'> = {
      ...statuses,
      [currentItem.province]: ok ? 'correct' : 'missed',
    };
    setStatuses(nextStatuses);

    if (ok) {
      setFeedback({
        type: 'correct',
        text: `${currentItem.code} — ${currentItem.province}`,
      });
    } else {
      const clickedEntry = entryByProvince.get(provinceName);
      setFeedback({
        type: 'missed',
        text: `Clicked ${provinceName}${clickedEntry ? ` (${clickedEntry.code})` : ''} — target was ${currentItem.code} (${currentItem.province})`,
      });
    }
    advanceOrFinish(nextStatuses);
  }

  const isMapMode = mode === 'map-to-code' || mode === 'code-to-map' || mode === 'learn';

  return (
    <div className="flex flex-col min-h-[calc(100dvh-56px)] bg-slate-950 text-slate-100 font-mono">
      {/* Top HUD */}
      <div className="bg-slate-900 border-b border-slate-800 px-3 py-2 sm:px-5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={onExit}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ESC</span>
          </button>
          <h2 className="text-xs sm:text-sm font-bold text-white truncate">
            {quiz.title}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => startSession(mode)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>{hasStarted ? 'RESTART' : 'PLAY'}</span>
          </button>

          <button
            onClick={() => setShowOptions((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-bold border cursor-pointer ${
              showOptions
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Mode</span>
          </button>

          {hasStarted && mode !== 'learn' && (
            <div className="flex items-center gap-1.5 text-xs ml-1">
              <div className="px-2 py-1 rounded bg-slate-950 border border-slate-800">
                <span className="text-emerald-400 font-bold">{correctCount}</span>
                <span className="text-slate-600">/</span>
                <span className="text-slate-300">{SPANISH_ROAD_PREFIXES.length}</span>
              </div>
              <div className="px-2 py-1 rounded bg-slate-950 border border-slate-800 flex items-center gap-1 text-slate-300">
                <Clock className="w-3.5 h-3.5 text-indigo-400" />
                {formatClock(elapsedSeconds)}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mode Switcher Bar */}
      <div className="bg-slate-900/70 border-b border-slate-800 px-3 py-1.5 flex flex-wrap items-center gap-1.5 text-xs">
        {MODE_OPTIONS.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              setMode(m.id);
              if (hasStarted) startSession(m.id);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-bold border transition cursor-pointer ${
              mode === m.id
                ? 'bg-indigo-600 border-indigo-400 text-white'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {m.id === 'learn' ? (
              <BookOpen className="w-3 h-3" />
            ) : m.id.includes('map') ? (
              <MapPin className="w-3 h-3" />
            ) : (
              <Type className="w-3 h-3" />
            )}
            {m.label}
          </button>
        ))}
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col items-center p-3 sm:p-5 gap-3 overflow-y-auto">
        {(!hasStarted || showOptions) && mode !== 'learn' && !isFinished && (
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 shadow-2xl">
            <div>
              <h3 className="text-sm font-bold text-white">
                Spain Provincial Road Prefixes (50 Provinces)
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {MODE_OPTIONS.find((m) => m.id === mode)?.shortDesc}
              </p>
            </div>
            <button
              onClick={() => startSession(mode)}
              className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              {hasStarted ? 'RESTART' : 'START QUIZ'}
            </button>
          </div>
        )}

        {/* Active Feedback Banner */}
        {feedback && !isFinished && mode !== 'learn' && (
          <div
            className={`w-full max-w-3xl px-3.5 py-2 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
              feedback.type === 'correct'
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'correct' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 text-rose-400" />
              )}
              <span>{feedback.text}</span>
            </div>
            {feedback.canOverride && (
              <button
                type="button"
                onClick={handleOverrideCorrect}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 text-amber-200 text-[11px] font-bold cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
                MARK CORRECT
              </button>
            )}
          </div>
        )}

        {/* Active Prompt / Input Bar */}
        {hasStarted && !isFinished && mode !== 'learn' && currentItem && (
          <div className="w-full max-w-3xl space-y-3">
            {mode === 'code-to-map' ? (
              <div className="w-full flex items-center justify-between gap-3 bg-slate-900 border border-indigo-500/40 rounded-lg px-4 py-2.5">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-400">CLICK PROVINCE:</span>
                  <span className="px-3 py-1 rounded-md bg-amber-400 text-slate-950 font-black text-base tracking-wider border-2 border-slate-950 shadow">
                    {currentItem.code}
                  </span>
                  <span className="text-xs text-slate-500">rem: {remainingCount}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSkip}
                    disabled={remainingCount <= 1}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                  >
                    <FastForward className="w-3.5 h-3.5 text-amber-400" />
                    SKIP
                  </button>
                  <button
                    type="button"
                    onClick={handleReveal}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    REVEAL
                  </button>
                </div>
              </div>
            ) : (
              <>
                {!isMapMode && (
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 flex flex-col items-center justify-center gap-3 shadow-2xl">
                    <div className="text-[11px] text-slate-500 uppercase tracking-wider">
                      {mode === 'province-to-code'
                        ? `Province ${currentIdx + 1} / ${queue.length}`
                        : `Road Prefix ${currentIdx + 1} / ${queue.length}`}
                    </div>
                    {mode === 'code-to-province' ? (
                      <div className="px-6 py-3 rounded-xl bg-amber-400 text-slate-950 font-black text-5xl tracking-wider border-4 border-slate-800 shadow-xl">
                        {currentItem.code}
                      </div>
                    ) : (
                      <div className="text-3xl sm:text-5xl font-black text-white text-center">
                        {currentItem.province}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative flex-1 flex items-center">
                    <input
                      ref={inputRef}
                      type="text"
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSubmit();
                        } else if (e.key === 'Tab') {
                          e.preventDefault();
                          handleSkip();
                        }
                      }}
                      placeholder={
                        mode === 'code-to-province'
                          ? 'Type province name...'
                          : 'Type road prefix (e.g. M, ZA, AB)...'
                      }
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      className="w-full px-3.5 py-2.5 pr-20 rounded-lg bg-slate-900 border border-indigo-500/50 focus:border-indigo-400 text-white placeholder-slate-500 text-base sm:text-sm outline-none"
                    />
                    <span className="absolute right-3 text-xs text-slate-500 pointer-events-none">
                      rem: {remainingCount}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleSkip}
                      disabled={remainingCount <= 1}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs cursor-pointer"
                    >
                      <FastForward className="w-3.5 h-3.5 text-amber-400" />
                      SKIP
                    </button>
                    <button
                      type="button"
                      onClick={handleReveal}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      REVEAL
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Flash banner in Learn mode */}
        {flashedProvince && (
          <div className="px-4 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400 text-amber-200 text-xs font-bold">
            {entryByProvince.get(flashedProvince)?.code} — {flashedProvince}
          </div>
        )}

        {/* Spain Interactive Map (for Map->Code, Code->Map, and Learn) */}
        {isMapMode && !isFinished && (
          <div className="w-full max-w-4xl h-[55vh] min-h-[360px] rounded-xl overflow-hidden border border-slate-800 bg-slate-950 relative">
            <MapContainer
              center={[40.1, -3.7]}
              zoom={6}
              zoomSnap={0.25}
              zoomDelta={0.5}
              style={{ width: '100%', height: '100%', background: '#090e1a' }}
              attributionControl={false}
            >
              <SpainFitBounds data={geoData} />
              {geoData && (
                <GeoJSON
                  key={`esp-prefixes-${mode}-${currentIdx}-${correctCount}-${wrongCount}-${flashedProvince || 'none'}-${lastClickedProvince || 'none'}`}
                  data={geoData}
                  style={(feature) => {
                    const prov = String(feature?.properties?.name || '');
                    const st = statuses[prov];
                    const isFlashed = flashedProvince === prov;
                    const isTarget =
                      hasStarted &&
                      mode === 'map-to-code' &&
                      currentItem?.province === prov;
                    const isLastClick =
                      mode === 'code-to-map' && lastClickedProvince === prov;

                    if (isFlashed) {
                      return {
                        fillColor: '#f59e0b',
                        fillOpacity: 0.85,
                        color: '#fde68a',
                        weight: 2,
                      };
                    }
                    if (isTarget) {
                      return {
                        fillColor: '#facc15',
                        fillOpacity: 0.85,
                        color: '#fef08a',
                        weight: 2.2,
                      };
                    }
                    if (st === 'correct' && (mode !== 'code-to-map' || isLastClick)) {
                      return {
                        fillColor: '#10b981',
                        fillOpacity: 0.65,
                        color: '#6ee7b7',
                        weight: 1.2,
                      };
                    }
                    if (st === 'missed' && (mode !== 'code-to-map' || isLastClick)) {
                      return {
                        fillColor: '#f43f5e',
                        fillOpacity: 0.65,
                        color: '#fda4af',
                        weight: 1.2,
                      };
                    }
                    return {
                      fillColor: '#1e293b',
                      fillOpacity: 0.88,
                      color: '#475569',
                      weight: 1,
                    };
                  }}
                  onEachFeature={(feature, layer) => {
                    const prov = String(feature.properties?.name || '');
                    layer.on('click', () => handleProvinceMapClick(prov));
                  }}
                />
              )}
            </MapContainer>
          </div>
        )}

        {/* Learn Mode Reference Grid */}
        {mode === 'learn' && (
          <div className="w-full max-w-4xl grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-1.5 text-xs">
            {SPANISH_ROAD_PREFIXES.map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => triggerFlash(item.province)}
                className={`px-2.5 py-1.5 rounded-lg border text-left flex items-center gap-2 cursor-pointer transition ${
                  flashedProvince === item.province
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-slate-900 border-slate-800 hover:border-indigo-400 text-slate-200'
                }`}
              >
                <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[11px] shrink-0">
                  {item.code}
                </span>
                <span className="truncate">{item.province}</span>
              </button>
            ))}
          </div>
        )}

        {/* Run Summary */}
        {isFinished && (
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-emerald-400 font-bold">RUN COMPLETE</div>
                <h3 className="text-lg font-bold text-white">{quiz.title}</h3>
              </div>
              <div className="text-right">
                <div className="text-2xl font-black text-emerald-400">
                  {Math.round((correctCount / SPANISH_ROAD_PREFIXES.length) * 100)}%
                </div>
                <div className="text-xs text-slate-400">
                  {correctCount}/{SPANISH_ROAD_PREFIXES.length} • {formatClock(elapsedSeconds)}
                </div>
              </div>
            </div>

            {wrongCount > 0 && (
              <div className="bg-slate-950 border border-rose-500/30 rounded-lg p-3.5 space-y-1.5 max-h-60 overflow-y-auto text-xs">
                <div className="font-bold text-rose-300">MISSED ({wrongCount})</div>
                {SPANISH_ROAD_PREFIXES.filter((e) => statuses[e.province] === 'missed').map(
                  (e) => (
                    <div key={e.code} className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[10px]">
                        {e.code}
                      </span>
                      <span className="text-white">{e.province}</span>
                    </div>
                  )
                )}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                onClick={() => startSession(mode)}
                className="flex-1 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                PLAY AGAIN
              </button>
              <button
                onClick={onExit}
                className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
              >
                BACK TO INDEX
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
