import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Play,
  RotateCcw,
  SkipForward,
  XCircle,
} from 'lucide-react';
import type { QuizAttempt, QuizConfig } from '../types/quiz';
import {
  CATEGORY_COLORS,
  ELEMENT_NAME_ALIASES,
  PERIODIC_ELEMENTS,
  type PeriodicElement,
} from '../data/periodicTable';

export type PeriodicField = 'number' | 'location' | 'symbol' | 'name' | 'mp-bp';

const FIELD_OPTIONS: Array<{ id: PeriodicField; label: string; short: string }> = [
  { id: 'number', label: 'Atomic Number', short: 'Number' },
  { id: 'location', label: 'Location on Table (Visual)', short: 'Location' },
  { id: 'symbol', label: 'Element Symbol', short: 'Symbol' },
  { id: 'name', label: 'Element Name', short: 'Name' },
  { id: 'mp-bp', label: 'Melting + Boiling Point', short: 'MP + BP' },
];

type ElementSubset = 'all' | 'first-20' | 'first-36' | 'first-54' | 'main-group' | 'transition' | 'f-block';

interface PeriodicTableQuizPlayerProps {
  quiz: QuizConfig;
  onComplete: (attempt: QuizAttempt) => void;
  onExit: () => void;
}

function formatTemp(kelvin: number | null, unit: 'C' | 'K'): string {
  if (kelvin === null) return 'N/A';
  if (unit === 'K') return `${Math.round(kelvin)} K`;
  return `${Math.round(kelvin - 273.15)} °C`;
}

function toUnitVal(kelvin: number, unit: 'C' | 'K'): number {
  return unit === 'K' ? kelvin : kelvin - 273.15;
}

function normalizeStr(s: string): string {
  return s.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

export const PeriodicTableQuizPlayer: React.FC<PeriodicTableQuizPlayerProps> = ({
  quiz,
  onComplete,
  onExit,
}) => {
  const [sourceField, setSourceField] = useState<PeriodicField>('location');
  const [targetField, setTargetField] = useState<PeriodicField>('name');
  const [tempUnit, setTempUnit] = useState<'C' | 'K'>('C');
  const [tempTolerancePct, setTempTolerancePct] = useState<number>(10);
  const [subset, setSubset] = useState<ElementSubset>('all');

  const [hasStarted, setHasStarted] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [queue, setQueue] = useState<PeriodicElement[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [correctNumbers, setCorrectNumbers] = useState<Set<number>>(new Set());
  const [missedNumbers, setMissedNumbers] = useState<Set<number>>(new Set());
  const [inputValue, setInputValue] = useState('');
  const [mpInput, setMpInput] = useState('');
  const [bpInput, setBpInput] = useState('');
  const [feedback, setFeedback] = useState<{
    type: 'correct' | 'wrong' | 'info';
    text: string;
  } | null>(null);
  const [startedAt, setStartedAt] = useState<number>(Date.now());
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);

  const eligibleElements = useMemo(() => {
    return PERIODIC_ELEMENTS.filter((el) => {
      if (
        (sourceField === 'mp-bp' || targetField === 'mp-bp') &&
        (el.meltingPointK === null || el.boilingPointK === null)
      ) {
        return false;
      }
      if (subset === 'first-20') return el.number <= 20;
      if (subset === 'first-36') return el.number <= 36;
      if (subset === 'first-54') return el.number <= 54;
      if (subset === 'main-group') return el.col <= 2 || el.col >= 13;
      if (subset === 'transition') return el.category === 'transition-metal';
      if (subset === 'f-block')
        return el.category === 'lanthanide' || el.category === 'actinide';
      return true;
    });
  }, [sourceField, targetField, subset]);

  useEffect(() => {
    if (!hasStarted || isFinished) return;
    const id = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasStarted, isFinished, startedAt]);

  const currentElement = queue[currentIndex] || null;

  const startQuiz = () => {
    const shuffled = [...eligibleElements];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    setQueue(shuffled);
    setCurrentIndex(0);
    setCorrectNumbers(new Set());
    setMissedNumbers(new Set());
    setInputValue('');
    setMpInput('');
    setBpInput('');
    setFeedback(null);
    setStartedAt(Date.now());
    setElapsedSeconds(0);
    setIsFinished(false);
    setHasStarted(true);
    window.setTimeout(() => inputRef.current?.focus(), 40);
  };

  const advance = (
    nextCorrect: Set<number>,
    nextMissed: Set<number>
  ) => {
    setInputValue('');
    setMpInput('');
    setBpInput('');
    if (currentIndex + 1 >= queue.length) {
      setIsFinished(true);
      const duration = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      const scorePercent =
        queue.length > 0 ? Math.round((nextCorrect.size / queue.length) * 100) : 100;
      const missedNames = queue
        .filter((e) => nextMissed.has(e.number))
        .map((e) => `${e.number} ${e.symbol} (${e.name})`);
      onComplete({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        quizId: quiz.id,
        timestamp: Date.now(),
        scorePercent,
        correctCount: nextCorrect.size,
        totalCount: queue.length,
        durationSeconds: duration,
        missedRegions: missedNames,
        mode: targetField === 'location' ? 'click-named' : 'type-highlighted',
      });
    } else {
      setCurrentIndex((i) => i + 1);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  };

  const handleSkipOrReveal = () => {
    if (!currentElement) return;
    const nextMissed = new Set(missedNumbers);
    nextMissed.add(currentElement.number);
    setMissedNumbers(nextMissed);
    setFeedback({
      type: 'info',
      text: `Answer: #${currentElement.number} ${currentElement.symbol} — ${currentElement.name} (MP: ${formatTemp(
        currentElement.meltingPointK,
        tempUnit
      )}, BP: ${formatTemp(currentElement.boilingPointK, tempUnit)})`,
    });
    advance(correctNumbers, nextMissed);
  };

  const handleSubmitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentElement) return;

    let isRight = false;
    if (targetField === 'number') {
      isRight = Number(inputValue.trim()) === currentElement.number;
    } else if (targetField === 'symbol') {
      isRight = normalizeStr(inputValue) === normalizeStr(currentElement.symbol);
    } else if (targetField === 'name') {
      const norm = normalizeStr(inputValue);
      const aliases = ELEMENT_NAME_ALIASES[currentElement.name] || [];
      isRight =
        norm === normalizeStr(currentElement.name) ||
        aliases.some((a) => normalizeStr(a) === norm);
    } else if (targetField === 'mp-bp') {
      const mpNum = Number(mpInput.trim());
      const bpNum = Number(bpInput.trim());
      if (
        !Number.isNaN(mpNum) &&
        !Number.isNaN(bpNum) &&
        currentElement.meltingPointK !== null &&
        currentElement.boilingPointK !== null
      ) {
        const trueMp = toUnitVal(currentElement.meltingPointK, tempUnit);
        const trueBp = toUnitVal(currentElement.boilingPointK, tempUnit);
        const tolMp = Math.max(15, Math.abs(currentElement.meltingPointK) * (tempTolerancePct / 100));
        const tolBp = Math.max(15, Math.abs(currentElement.boilingPointK) * (tempTolerancePct / 100));
        isRight =
          Math.abs(mpNum - trueMp) <= tolMp && Math.abs(bpNum - trueBp) <= tolBp;
      }
    }

    if (isRight) {
      const nextCorrect = new Set(correctNumbers);
      nextCorrect.add(currentElement.number);
      setCorrectNumbers(nextCorrect);
      setFeedback({
        type: 'correct',
        text: `Correct! #${currentElement.number} ${currentElement.symbol} (${currentElement.name})`,
      });
      advance(nextCorrect, missedNumbers);
    } else {
      const nextMissed = new Set(missedNumbers);
      nextMissed.add(currentElement.number);
      setMissedNumbers(nextMissed);
      setFeedback({
        type: 'wrong',
        text: `Not quite — try again or press Skip. (Hint: Category is ${currentElement.category.replace('-', ' ')})`,
      });
    }
  };

  const handleClickTableCell = (clicked: PeriodicElement) => {
    if (!hasStarted || isFinished || targetField !== 'location' || !currentElement) return;
    if (clicked.number === currentElement.number) {
      const nextCorrect = new Set(correctNumbers);
      nextCorrect.add(currentElement.number);
      setCorrectNumbers(nextCorrect);
      setFeedback({
        type: 'correct',
        text: `Correct! #${clicked.number} ${clicked.symbol} (${clicked.name})`,
      });
      advance(nextCorrect, missedNumbers);
    } else {
      const nextMissed = new Set(missedNumbers);
      nextMissed.add(currentElement.number);
      setMissedNumbers(nextMissed);
      setFeedback({
        type: 'wrong',
        text: `You clicked #${clicked.number} ${clicked.symbol} (${clicked.name}). Try again!`,
      });
    }
  };

  // Build lookup by (row, col)
  const cellMap = useMemo(() => {
    const m = new Map<string, PeriodicElement>();
    for (const el of PERIODIC_ELEMENTS) {
      m.set(`${el.row}-${el.col}`, el);
    }
    return m;
  }, []);

  const showTableVisual = sourceField === 'location' || targetField === 'location';

  const renderPromptCard = () => {
    if (!currentElement) return null;
    if (sourceField === 'location') {
      return (
        <div className="text-sm text-amber-300 font-bold">
          Identify the highlighted element on the Periodic Table below
        </div>
      );
    }
    if (sourceField === 'number') {
      return (
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400">ATOMIC NUMBER:</span>
          <span className="text-3xl font-black text-amber-300">
            #{currentElement.number}
          </span>
        </div>
      );
    }
    if (sourceField === 'symbol') {
      return (
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400">SYMBOL:</span>
          <span className="text-3xl font-black text-amber-300">
            {currentElement.symbol}
          </span>
        </div>
      );
    }
    if (sourceField === 'name') {
      return (
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400">ELEMENT:</span>
          <span className="text-2xl sm:text-3xl font-black text-amber-300">
            {currentElement.name}
          </span>
        </div>
      );
    }
    return (
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <span className="text-xs text-slate-400 mr-1.5">MELTING POINT:</span>
          <span className="text-xl font-black text-sky-300">
            {formatTemp(currentElement.meltingPointK, tempUnit)}
          </span>
        </div>
        <div>
          <span className="text-xs text-slate-400 mr-1.5">BOILING POINT:</span>
          <span className="text-xl font-black text-rose-300">
            {formatTemp(currentElement.boilingPointK, tempUnit)}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-[calc(100dvh-3.5rem)] bg-slate-950 text-slate-100 font-mono flex flex-col">
      {/* Top HUD */}
      <div className="bg-slate-900 border-b border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <FlaskConical className="w-4 h-4 text-emerald-400" />
          <span className="text-sm font-bold text-white">
            Periodic Table ({FIELD_OPTIONS.find((f) => f.id === sourceField)?.short} →{' '}
            {FIELD_OPTIONS.find((f) => f.id === targetField)?.short})
          </span>
        </div>

        {hasStarted && (
          <div className="flex items-center gap-3 text-xs">
            <span className="text-emerald-400 font-bold">
              {correctNumbers.size}/{queue.length}
            </span>
            <span className="text-slate-400">
              {Math.floor(elapsedSeconds / 60)}:
              {String(elapsedSeconds % 60).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={() => setHasStarted(false)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Setup</span>
            </button>
          </div>
        )}
      </div>

      {/* Setup Screen */}
      {!hasStarted ? (
        <div className="max-w-3xl mx-auto w-full p-5 space-y-5">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-base font-bold text-white">
              <FlaskConical className="w-5 h-5 text-emerald-400" />
              <span>Periodic Table X → Y Quiz Configuration</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-center">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-indigo-300 uppercase">
                  Prompt (Given X)
                </label>
                <div className="space-y-1">
                  {FIELD_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSourceField(opt.id);
                        if (opt.id === targetField) {
                          setTargetField(opt.id === 'name' ? 'symbol' : 'name');
                        }
                      }}
                      className={`w-full text-left px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer transition ${
                        sourceField === opt.id
                          ? 'bg-indigo-600 border-indigo-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-center">
                <ArrowRight className="w-6 h-6 text-emerald-400 rotate-90 sm:rotate-0" />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-emerald-300 uppercase">
                  Answer (Find Y)
                </label>
                <div className="space-y-1">
                  {FIELD_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={opt.id === sourceField}
                      onClick={() => setTargetField(opt.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer transition disabled:opacity-35 disabled:cursor-not-allowed ${
                        targetField === opt.id
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Scope & Thermal Settings */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400 font-bold">
                  Element Subset ({eligibleElements.length} elements)
                </label>
                <select
                  value={subset}
                  onChange={(e) => setSubset(e.target.value as ElementSubset)}
                  className="w-full px-2.5 py-2 rounded bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  <option value="all">All 118 Elements</option>
                  <option value="first-20">First 20 (H – Ca)</option>
                  <option value="first-36">First 36 (H – Kr)</option>
                  <option value="first-54">First 54 (H – Xe)</option>
                  <option value="main-group">Main Group Elements (s & p blocks)</option>
                  <option value="transition">Transition Metals (d block)</option>
                  <option value="f-block">Lanthanides & Actinides (f block)</option>
                </select>
              </div>

              {(sourceField === 'mp-bp' || targetField === 'mp-bp') && (
                <div className="space-y-1">
                  <label className="block text-[11px] text-slate-400 font-bold">
                    Temperature Unit & Grading Tolerance
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="inline-flex rounded bg-slate-950 border border-slate-800 p-0.5 text-xs">
                      {(['C', 'K'] as const).map((u) => (
                        <button
                          key={u}
                          type="button"
                          onClick={() => setTempUnit(u)}
                          className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                            tempUnit === u
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          °{u === 'C' ? 'C' : 'K'}
                        </button>
                      ))}
                    </div>
                    {targetField === 'mp-bp' && (
                      <select
                        value={tempTolerancePct}
                        onChange={(e) => setTempTolerancePct(Number(e.target.value))}
                        className="flex-1 px-2 py-1.5 rounded bg-slate-950 border border-slate-700 text-xs text-white"
                      >
                        <option value={5}>±5% (Strict)</option>
                        <option value={10}>±10% (Standard)</option>
                        <option value={20}>±20% (Lenient)</option>
                      </select>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={startQuiz}
              className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                Start Periodic Table Quiz ({eligibleElements.length} Elements)
              </span>
            </button>
          </div>
        </div>
      ) : isFinished ? (
        <div className="max-w-xl mx-auto w-full p-6">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
            <div className="text-xl font-black text-white">Quiz Complete!</div>
            <div className="text-3xl font-black text-emerald-400">
              {correctNumbers.size} / {queue.length} (
              {queue.length > 0
                ? Math.round((correctNumbers.size / queue.length) * 100)
                : 100}
              %)
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={startQuiz}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs cursor-pointer"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={() => setHasStarted(false)}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
              >
                Change X → Y Format
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col p-3 sm:p-5 gap-4 max-w-6xl mx-auto w-full">
          {/* Prompt + Answer Bar */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {renderPromptCard()}
              <span className="text-xs text-slate-400">
                Item {currentIndex + 1} / {queue.length}
              </span>
            </div>

            {targetField !== 'location' ? (
              <form
                onSubmit={handleSubmitTyped}
                className="flex flex-wrap items-center gap-2"
              >
                {targetField === 'mp-bp' ? (
                  <>
                    <input
                      ref={inputRef}
                      type="number"
                      step="any"
                      value={mpInput}
                      onChange={(e) => setMpInput(e.target.value)}
                      placeholder={`Melting point (${tempUnit === 'C' ? '°C' : 'K'})...`}
                      className="flex-1 min-w-[150px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm outline-none focus:border-indigo-500"
                    />
                    <input
                      type="number"
                      step="any"
                      value={bpInput}
                      onChange={(e) => setBpInput(e.target.value)}
                      placeholder={`Boiling point (${tempUnit === 'C' ? '°C' : 'K'})...`}
                      className="flex-1 min-w-[150px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm outline-none focus:border-indigo-500"
                    />
                  </>
                ) : (
                  <input
                    ref={inputRef}
                    type={targetField === 'number' ? 'number' : 'text'}
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder={
                      targetField === 'number'
                        ? 'Type atomic number (1–118)...'
                        : targetField === 'symbol'
                        ? 'Type chemical symbol (e.g. Fe, Au)...'
                        : 'Type element name...'
                    }
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm outline-none focus:border-indigo-500"
                  />
                )}
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs cursor-pointer"
                >
                  Submit
                </button>
                <button
                  type="button"
                  onClick={handleSkipOrReveal}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Skip / Reveal</span>
                </button>
              </form>
            ) : (
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Click the matching cell on the Periodic Table below.</span>
                <button
                  type="button"
                  onClick={handleSkipOrReveal}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Skip / Reveal</span>
                </button>
              </div>
            )}

            {feedback && (
              <div
                className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-2 ${
                  feedback.type === 'correct'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : feedback.type === 'wrong'
                    ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                }`}
              >
                {feedback.type === 'correct' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}
          </div>

          {/* Interactive 18-Column Periodic Table Grid */}
          {showTableVisual && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 overflow-x-auto">
              <div
                className="grid gap-1 min-w-[780px]"
                style={{ gridTemplateColumns: 'repeat(18, minmax(0, 1fr))' }}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((row) =>
                  Array.from({ length: 18 }, (_, i) => i + 1).map((col) => {
                    if (row === 8) {
                      return <div key={`gap-${col}`} className="h-3" />;
                    }
                    const el = cellMap.get(`${row}-${col}`);
                    if (!el) {
                      if (row === 6 && col === 3) {
                        return (
                          <div
                            key={`${row}-${col}`}
                            className="aspect-square rounded border border-dashed border-pink-500/40 flex items-center justify-center text-[9px] text-pink-300"
                          >
                            57–71
                          </div>
                        );
                      }
                      if (row === 7 && col === 3) {
                        return (
                          <div
                            key={`${row}-${col}`}
                            className="aspect-square rounded border border-dashed border-rose-500/40 flex items-center justify-center text-[9px] text-rose-300"
                          >
                            89–103
                          </div>
                        );
                      }
                      return <div key={`${row}-${col}`} />;
                    }

                    const isTarget =
                      sourceField === 'location' &&
                      currentElement?.number === el.number;
                    const isSolved = correctNumbers.has(el.number);
                    const isMissed = missedNumbers.has(el.number) && !isSolved;
                    const catColor = CATEGORY_COLORS[el.category];

                    return (
                      <button
                        key={el.number}
                        type="button"
                        onClick={() => handleClickTableCell(el)}
                        style={{
                          borderColor: isTarget
                            ? '#facc15'
                            : isSolved
                            ? '#22c55e'
                            : isMissed
                            ? '#f43f5e'
                            : `${catColor}66`,
                          backgroundColor: isTarget
                            ? '#eab308'
                            : isSolved
                            ? 'rgba(34,197,94,0.28)'
                            : isMissed
                            ? 'rgba(244,63,94,0.22)'
                            : `${catColor}18`,
                        }}
                        className={`aspect-square rounded border flex flex-col items-center justify-center p-0.5 transition ${
                          targetField === 'location'
                            ? 'cursor-pointer hover:scale-105 hover:brightness-125'
                            : 'cursor-default'
                        } ${isTarget ? 'ring-2 ring-amber-300 text-slate-950 font-black' : 'text-slate-200'}`}
                      >
                        {isSolved || isMissed ? (
                          <>
                            <span className="text-[8px] leading-none opacity-80">
                              {el.number}
                            </span>
                            <span className="text-[11px] font-black leading-tight">
                              {el.symbol}
                            </span>
                          </>
                        ) : isTarget ? (
                          <span className="text-sm font-black">?</span>
                        ) : (
                          <span className="text-[9px] opacity-30">•</span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
