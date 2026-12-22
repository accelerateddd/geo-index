import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  FastForward,
  Play,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  XCircle,
} from 'lucide-react';
import type { QuizAttempt, QuizConfig } from '../types/quiz';
import {
  SCRIPT_DATASETS,
  isTransliterationMatch,
  type ScriptCharItem,
  type ScriptWordItem,
} from '../data/scriptDatasets';

interface ScriptQuizPlayerProps {
  quiz: QuizConfig;
  onExit: () => void;
  onCompleteAttempt: (attempt: QuizAttempt) => void;
}

type ScriptMode = 'learn' | 'char-drill' | 'word-translit';
type WordSourceMode = 'pseudo' | 'real' | 'mix';
type CharGroupFilter = 'all' | 'lookalike' | 'vowel' | 'consonant' | 'regional' | 'digraph';
type PromptSizeMode = 'normal' | 'large' | 'xl';

const SCRIPT_FONT_POOLS: Record<string, Array<{ name: string; family: string; italic?: boolean }>> = {
  thai: [
    { name: 'Sarabun (Looped)', family: '"Sarabun", sans-serif' },
    { name: 'Prompt (Loopless Modern)', family: '"Prompt", sans-serif' },
    { name: 'Kanit (Bold Sign)', family: '"Kanit", sans-serif' },
    { name: 'Noto Serif Thai', family: '"Noto Serif Thai", serif' },
    { name: 'Itim (Handwritten)', family: '"Itim", cursive' },
  ],
  georgian: [
    { name: 'Noto Sans Georgian', family: '"Noto Sans Georgian", sans-serif' },
    { name: 'Noto Serif Georgian', family: '"Noto Serif Georgian", serif' },
    { name: 'System Sans', family: 'ui-sans-serif, system-ui, sans-serif' },
    { name: 'System Serif', family: 'Georgia, "Times New Roman", serif' },
  ],
  default: [
    { name: 'Clean Sans', family: 'ui-sans-serif, system-ui, sans-serif' },
    { name: 'Oswald (Road Sign)', family: '"Oswald", sans-serif' },
    { name: 'Rubik (Rounded)', family: '"Rubik", sans-serif' },
    { name: 'Merriweather (Serif)', family: '"Merriweather", serif' },
    { name: 'Merriweather Italic', family: '"Merriweather", serif', italic: true },
    { name: 'Playfair Display', family: '"Playfair Display", serif' },
    { name: 'Playfair Italic', family: '"Playfair Display", serif', italic: true },
    { name: 'Cormorant Garamond', family: '"Cormorant Garamond", serif' },
    { name: 'Caveat (Handwritten)', family: '"Caveat", cursive' },
  ],
};

function pickRandomFontForScript(
  scriptId: string,
  seed: number
): { name: string; family: string; italic?: boolean } {
  const pool = SCRIPT_FONT_POOLS[scriptId] || SCRIPT_FONT_POOLS.default;
  const idx = Math.abs(seed * 2654435761) % pool.length;
  return pool[idx];
}

const GROUP_LABELS: Record<CharGroupFilter, string> = {
  all: 'All Characters',
  lookalike: 'Lookalikes / Traps',
  vowel: 'Vowels & Signs',
  consonant: 'Consonants',
  regional: 'Regional Variants',
  digraph: 'Digraphs',
};

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const ScriptQuizPlayer: React.FC<ScriptQuizPlayerProps> = ({
  quiz,
  onExit,
  onCompleteAttempt,
}) => {
  const dataset = SCRIPT_DATASETS[quiz.scriptDatasetId || 'cyrillic'] || SCRIPT_DATASETS.cyrillic;

  const [mode, setMode] = useState<ScriptMode>('char-drill');
  const [charGroupFilter, setCharGroupFilter] = useState<CharGroupFilter>('all');
  const [wordSource, setWordSource] = useState<WordSourceMode>('pseudo');
  const [syllableSetting, setSyllableSetting] = useState<'mix' | 2 | 3 | 4>('mix');
  const [roundLength, setRoundLength] = useState<number>(20); // 0 = endless
  const [signStyle, setSignStyle] = useState<boolean>(false);
  const [promptSize, setPromptSize] = useState<PromptSizeMode>('large');
  const [randomFontMode, setRandomFontMode] = useState<boolean>(false);
  const [fontCycleSeed, setFontCycleSeed] = useState<number>(() => Math.floor(Math.random() * 1000));

  const [hasStarted, setHasStarted] = useState<boolean>(false);
  const [isFinished, setIsFinished] = useState<boolean>(false);
  const [showOptions, setShowOptions] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  // Learn Mode state
  const [learnRevealAll, setLearnRevealAll] = useState<boolean>(false);
  const [learnShuffleSeed, setLearnShuffleSeed] = useState<number>(0);
  const [learnFlashedIds, setLearnFlashedIds] = useState<Record<string, number>>({});

  // Active drill state
  const [charQueue, setCharQueue] = useState<ScriptCharItem[]>([]);
  const [wordQueue, setWordQueue] = useState<ScriptWordItem[]>([]);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [inputValue, setInputValue] = useState<string>('');
  const [correctCount, setCorrectCount] = useState<number>(0);
  const [wrongCount, setWrongCount] = useState<number>(0);
  const [missedItems, setMissedItems] = useState<
    Array<{ prompt: string; expected: string; typed: string; note?: string }>
  >([]);
  const [feedback, setFeedback] = useState<{
    type: 'correct' | 'missed';
    prompt: string;
    expected: string;
    typed?: string;
    note?: string;
    canOverride?: boolean;
  } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  const availableGroups = useMemo<CharGroupFilter[]>(() => {
    const present = new Set(dataset.chars.map((c) => c.group));
    const list: CharGroupFilter[] = ['all'];
    for (const g of ['lookalike', 'vowel', 'consonant', 'digraph', 'regional'] as const) {
      if (present.has(g)) list.push(g);
    }
    return list;
  }, [dataset.chars]);

  const filteredChars = useMemo(() => {
    const base =
      charGroupFilter === 'all'
        ? dataset.chars
        : dataset.chars.filter((c) => c.group === charGroupFilter);
    if (learnShuffleSeed <= 0) return base;
    const hashStr = (s: string) => {
      let h = 2166136261;
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return h >>> 0;
    };
    return [...base].sort(
      (a, b) =>
        hashStr(`${a.id}-${learnShuffleSeed}`) - hashStr(`${b.id}-${learnShuffleSeed}`)
    );
  }, [dataset.chars, charGroupFilter, learnShuffleSeed]);

  useEffect(() => {
    if (!hasStarted || isFinished || mode === 'learn') return;
    const id = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [hasStarted, isFinished, mode]);

  useEffect(() => {
    if (hasStarted && !isFinished && mode !== 'learn') {
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [hasStarted, isFinished, mode, currentIdx]);

  function generateNextPseudo(): ScriptWordItem {
    const syl =
      syllableSetting === 'mix'
        ? ([2, 3, 3, 4] as const)[Math.floor(Math.random() * 4)]
        : syllableSetting;
    return dataset.generatePseudoWord(syl);
  }

  function buildWordBatch(count: number): ScriptWordItem[] {
    const n = count > 0 ? count : 30;
    const realPool = shuffleArray(dataset.realWords);
    const out: ScriptWordItem[] = [];
    let realIdx = 0;
    const seen = new Set<string>();
    for (let i = 0; i < n; i++) {
      let item: ScriptWordItem;
      const pickReal =
        wordSource === 'real' ||
        (wordSource === 'mix' && i % 2 === 1 && realIdx < realPool.length);
      if (pickReal && realIdx < realPool.length) {
        item = realPool[realIdx++];
      } else {
        item = generateNextPseudo();
        let tries = 0;
        while (seen.has(item.script) && tries < 8) {
          item = generateNextPseudo();
          tries++;
        }
      }
      seen.add(item.script);
      out.push(item);
    }
    return out;
  }

  function startSession(nextMode: ScriptMode = mode) {
    setMode(nextMode);
    setHasStarted(true);
    setIsFinished(false);
    setShowOptions(false);
    setElapsedSeconds(0);
    setCurrentIdx(0);
    setInputValue('');
    setCorrectCount(0);
    setWrongCount(0);
    setMissedItems([]);
    setFeedback(null);
    setFontCycleSeed((s) => s + 1);

    if (nextMode === 'char-drill') {
      const pool =
        charGroupFilter === 'all'
          ? dataset.chars
          : dataset.chars.filter((c) => c.group === charGroupFilter);
      setCharQueue(shuffleArray(pool));
    } else if (nextMode === 'word-translit') {
      setWordQueue(buildWordBatch(roundLength));
    }
  }

  function finishSession(finalCorrect: number, finalWrong: number, finalMissed: typeof missedItems) {
    setIsFinished(true);
    const total = finalCorrect + finalWrong;
    const accuracy = total > 0 ? Math.round((finalCorrect / total) * 100) : 100;
    onCompleteAttempt({
      id: `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      quizId: quiz.id,
      timestamp: Date.now(),
      scorePercent: accuracy,
      correctCount: finalCorrect,
      totalCount: Math.max(1, total),
      durationSeconds: elapsedSeconds,
      missedRegions: finalMissed.map((m) => `${m.prompt} (${m.expected})`),
      mode: 'type-highlighted',
      mapDisplayStyle: 'all-outlines',
    });
  }

  const currentChar = mode === 'char-drill' ? charQueue[currentIdx] || null : null;
  const currentWord = mode === 'word-translit' ? wordQueue[currentIdx] || null : null;
  const totalInRun =
    mode === 'char-drill'
      ? charQueue.length
      : roundLength === 0
      ? 0
      : wordQueue.length;

  function advancePrompt(
    nextCorrect: number,
    nextWrong: number,
    nextMissed: typeof missedItems
  ) {
    setInputValue('');
    if (mode === 'word-translit' && roundLength === 0) {
      // Endless mode: append fresh word when nearing end of buffer
      if (currentIdx + 3 >= wordQueue.length) {
        setWordQueue((prev) => [...prev, ...buildWordBatch(15)]);
      }
      setCurrentIdx((i) => i + 1);
      return;
    }

    const len = mode === 'char-drill' ? charQueue.length : wordQueue.length;
    if (currentIdx + 1 >= len) {
      finishSession(nextCorrect, nextWrong, nextMissed);
    } else {
      setCurrentIdx((i) => i + 1);
    }
  }

  function handleSubmit() {
    if (!hasStarted || isFinished || mode === 'learn') return;
    const trimmed = inputValue.trim();
    if (!trimmed) return;

    if (mode === 'char-drill' && currentChar) {
      const ok = isTransliterationMatch(trimmed, currentChar);
      if (ok) {
        const nc = correctCount + 1;
        setCorrectCount(nc);
        setFeedback({
          type: 'correct',
          prompt: currentChar.glyph,
          expected: currentChar.roman,
          note: currentChar.tip,
        });
        advancePrompt(nc, wrongCount, missedItems);
      } else {
        const nw = wrongCount + 1;
        const nm = [
          ...missedItems,
          {
            prompt: currentChar.glyph,
            expected: currentChar.roman,
            typed: trimmed,
            note: currentChar.tip,
          },
        ];
        setWrongCount(nw);
        setMissedItems(nm);
        setFeedback({
          type: 'missed',
          prompt: currentChar.glyph,
          expected: `${currentChar.roman} (${currentChar.accepted.slice(0, 4).join(' / ')})`,
          typed: trimmed,
          note: currentChar.tip,
          canOverride: true,
        });
        advancePrompt(correctCount, nw, nm);
      }
      return;
    }

    if (mode === 'word-translit' && currentWord) {
      const ok = isTransliterationMatch(trimmed, currentWord);
      if (ok) {
        const nc = correctCount + 1;
        setCorrectCount(nc);
        setFeedback({
          type: 'correct',
          prompt: currentWord.script,
          expected: currentWord.roman,
          note: currentWord.gloss ? `Meaning: ${currentWord.gloss}` : undefined,
        });
        advancePrompt(nc, wrongCount, missedItems);
      } else {
        const nw = wrongCount + 1;
        const nm = [
          ...missedItems,
          {
            prompt: currentWord.script,
            expected: currentWord.roman,
            typed: trimmed,
            note: currentWord.gloss,
          },
        ];
        setWrongCount(nw);
        setMissedItems(nm);
        setFeedback({
          type: 'missed',
          prompt: currentWord.script,
          expected: currentWord.roman,
          typed: trimmed,
          note: currentWord.gloss ? `Meaning: ${currentWord.gloss}` : undefined,
          canOverride: true,
        });
        advancePrompt(correctCount, nw, nm);
      }
    }
  }

  function handleReveal() {
    if (!hasStarted || isFinished || mode === 'learn') return;
    if (mode === 'char-drill' && currentChar) {
      const nw = wrongCount + 1;
      const nm = [
        ...missedItems,
        {
          prompt: currentChar.glyph,
          expected: currentChar.roman,
          typed: 'REVEALED',
          note: currentChar.tip,
        },
      ];
      setWrongCount(nw);
      setMissedItems(nm);
      setFeedback({
        type: 'missed',
        prompt: currentChar.glyph,
        expected: currentChar.roman,
        typed: 'REVEALED',
        note: currentChar.tip,
      });
      advancePrompt(correctCount, nw, nm);
    } else if (mode === 'word-translit' && currentWord) {
      const nw = wrongCount + 1;
      const nm = [
        ...missedItems,
        {
          prompt: currentWord.script,
          expected: currentWord.roman,
          typed: 'REVEALED',
          note: currentWord.gloss,
        },
      ];
      setWrongCount(nw);
      setMissedItems(nm);
      setFeedback({
        type: 'missed',
        prompt: currentWord.script,
        expected: currentWord.roman,
        typed: 'REVEALED',
        note: currentWord.gloss ? `Meaning: ${currentWord.gloss}` : undefined,
      });
      advancePrompt(correctCount, nw, nm);
    }
  }

  function handleSkip() {
    if (mode === 'char-drill' && charQueue.length > 1) {
      const item = charQueue[currentIdx];
      const next = [...charQueue.slice(0, currentIdx), ...charQueue.slice(currentIdx + 1), item];
      setCharQueue(next);
      setInputValue('');
    } else if (mode === 'word-translit' && wordQueue.length > 1) {
      const item = wordQueue[currentIdx];
      const next = [...wordQueue.slice(0, currentIdx), ...wordQueue.slice(currentIdx + 1), item];
      setWordQueue(next);
      setInputValue('');
    }
    inputRef.current?.focus();
  }

  function handleOverrideTypo() {
    if (!feedback?.canOverride) return;
    setCorrectCount((c) => c + 1);
    setWrongCount((w) => Math.max(0, w - 1));
    setMissedItems((prev) => prev.slice(0, -1));
    setFeedback({
      ...feedback,
      type: 'correct',
      canOverride: false,
    });
    inputRef.current?.focus();
  }

  function triggerLearnFlash(charId: string) {
    const now = Date.now();
    setLearnFlashedIds((prev) => ({ ...prev, [charId]: now }));
    window.setTimeout(() => {
      setLearnFlashedIds((prev) => {
        if (prev[charId] !== now) return prev;
        const copy = { ...prev };
        delete copy[charId];
        return copy;
      });
    }, 2200);
  }

  const answeredSoFar = correctCount + wrongCount;
  const accuracyPct =
    answeredSoFar > 0 ? Math.round((correctCount / answeredSoFar) * 100) : 100;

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
            <span className="hidden sm:inline">Options</span>
          </button>

          {hasStarted && !isFinished && mode === 'word-translit' && roundLength === 0 && (
            <button
              onClick={() => finishSession(correctCount, wrongCount, missedItems)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              Finish Run
            </button>
          )}

          {hasStarted && mode !== 'learn' && (
            <div className="flex items-center gap-1.5 text-xs ml-1">
              <div className="px-2 py-1 rounded bg-slate-950 border border-slate-800">
                <span className="text-emerald-400 font-bold">{correctCount}</span>
                <span className="text-slate-600">/</span>
                <span className="text-slate-300">
                  {totalInRun > 0 ? totalInRun : answeredSoFar}
                </span>
                <span className="text-slate-400 ml-1 hidden sm:inline">({accuracyPct}%)</span>
              </div>
              <div className="px-2 py-1 rounded bg-slate-950 border border-slate-800 flex items-center gap-1 text-slate-300">
                <Clock className="w-3.5 h-3.5 text-indigo-400" />
                {formatClock(elapsedSeconds)}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mode Switcher Bar (Always accessible) */}
      <div className="bg-slate-900/70 border-b border-slate-800 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'learn', label: 'Learn Chart', icon: BookOpen },
              { id: 'char-drill', label: 'Character Drill', icon: Sparkles },
              { id: 'word-translit', label: 'Transliterate Words', icon: Play },
            ] as const
          ).map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                onClick={() => {
                  setMode(m.id);
                  if (hasStarted) startSession(m.id);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-bold border transition cursor-pointer ${
                  mode === m.id
                    ? 'bg-indigo-600 border-indigo-400 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {m.label}
              </button>
            );
          })}
        </div>

        {mode === 'learn' && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => setLearnRevealAll((v) => !v)}
              className={`px-2.5 py-1 rounded border text-[11px] font-bold cursor-pointer ${
                learnRevealAll
                  ? 'bg-emerald-600/20 border-emerald-400 text-emerald-300'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {learnRevealAll ? 'Hide Sounds (Flash Mode)' : 'Show All Sounds'}
            </button>
            <button
              onClick={() => setLearnShuffleSeed((s) => s + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-400/50 text-indigo-200 text-[11px] font-bold cursor-pointer"
            >
              <Shuffle className="w-3 h-3" />
              Shuffle
            </button>
          </div>
        )}
      </div>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col items-center p-4 sm:p-6 overflow-y-auto">
        {/* Pre-Start / Options Card */}
        {(!hasStarted || showOptions) && mode !== 'learn' && !isFinished && (
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 shadow-2xl mb-6">
            <div>
              <h3 className="text-sm font-bold text-white">{dataset.title}</h3>
              <p className="text-xs text-slate-400 mt-1">{dataset.description}</p>
            </div>

            {mode === 'char-drill' && (
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-3">
                <div className="text-[11px] text-slate-400 font-bold">CHARACTER GROUP</div>
                <div className="flex flex-wrap gap-1.5">
                  {availableGroups.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setCharGroupFilter(g)}
                      className={`px-2.5 py-1 rounded text-xs font-bold border cursor-pointer ${
                        charGroupFilter === g
                          ? 'bg-indigo-600 border-indigo-400 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {GROUP_LABELS[g]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Shared Display Options: Prompt Size & Random Font Cycler */}
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-300 font-bold">Prompt Size</span>
                <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                  {(
                    [
                      { id: 'normal', label: 'Normal' },
                      { id: 'large', label: 'Large' },
                      { id: 'xl', label: 'XL' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPromptSize(opt.id)}
                      className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                        promptSize === opt.id
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                <span className="text-xs text-slate-300 font-bold">Font Mode</span>
                <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setRandomFontMode(false)}
                    className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                      !randomFontMode ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Standard
                  </button>
                  <button
                    type="button"
                    onClick={() => setRandomFontMode(true)}
                    className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                      randomFontMode ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Random Fonts
                  </button>
                </div>
              </div>
            </div>

            {mode === 'word-translit' && (
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-300 font-bold">Word Source</span>
                  <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                    {(
                      [
                        { id: 'pseudo', label: 'Random Pseudo-Words' },
                        { id: 'real', label: 'Real Words' },
                        { id: 'mix', label: 'Mix' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setWordSource(opt.id)}
                        className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                          wordSource === opt.id
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {wordSource !== 'real' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                    <span className="text-xs text-slate-300 font-bold">Syllables</span>
                    <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                      {(['mix', 2, 3, 4] as const).map((s) => (
                        <button
                          key={String(s)}
                          type="button"
                          onClick={() => setSyllableSetting(s)}
                          className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                            syllableSetting === s
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {s === 'mix' ? '2–4 Mix' : `${s} Syl`}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                  <span className="text-xs text-slate-300 font-bold">Round Length</span>
                  <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                    {[15, 20, 35, 0].map((len) => (
                      <button
                        key={len}
                        type="button"
                        onClick={() => setRoundLength(len)}
                        className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                          roundLength === len
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {len === 0 ? '∞ Endless' : `${len}`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                  <span className="text-xs text-slate-300 font-bold">Display Style</span>
                  <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSignStyle(false)}
                      className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                        !signStyle ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Clean Text
                    </button>
                    <button
                      type="button"
                      onClick={() => setSignStyle(true)}
                      className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                        signStyle ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Road Sign
                    </button>
                  </div>
                </div>
              </div>
            )}

            <button
              onClick={() => startSession(mode)}
              className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              {hasStarted ? 'APPLY & RESTART' : 'START DRILL'}
            </button>
          </div>
        )}

        {/* LEARN MODE: Interactive Grouped Character Chart */}
        {mode === 'learn' && (
          <div className="w-full max-w-5xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {availableGroups.map((g) => (
                  <button
                    key={g}
                    onClick={() => setCharGroupFilter(g)}
                    className={`px-2.5 py-1 rounded text-xs font-bold border cursor-pointer ${
                      charGroupFilter === g
                        ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {GROUP_LABELS[g]}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-slate-400">
                Click any character to flash its phonetic sound & tip
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {filteredChars.map((ch) => {
                const isFlashed = Boolean(learnFlashedIds[ch.id]);
                const showSound = learnRevealAll || isFlashed;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => triggerLearnFlash(ch.id)}
                    className={`p-3 rounded-xl border text-left transition flex flex-col justify-between min-h-[112px] cursor-pointer ${
                      isFlashed
                        ? 'bg-amber-500/20 border-amber-400 ring-2 ring-amber-400/40'
                        : ch.group === 'lookalike'
                        ? 'bg-slate-900 border-rose-500/35 hover:border-rose-400'
                        : 'bg-slate-900 border-slate-800 hover:border-indigo-400'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <span className="text-2xl sm:text-3xl font-sans font-bold text-white leading-none">
                        {ch.glyph}
                      </span>
                      <div className="flex flex-col items-end gap-0.5">
                        {ch.group === 'lookalike' && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold">
                            TRAP
                          </span>
                        )}
                        {ch.subGroup && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-bold">
                            {ch.subGroup}
                          </span>
                        )}
                      </div>
                    </div>
                    {showSound ? (
                      <div className="mt-2 space-y-0.5">
                        <div className="text-sm font-bold text-emerald-300">{ch.roman}</div>
                        <div className="text-[10px] text-slate-400 leading-snug line-clamp-2">
                          {ch.tip}
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 text-[10px] text-slate-600">Tap to reveal</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ACTIVE DRILL VIEW (Character Drill or Word Transliteration) */}
        {hasStarted && !isFinished && mode !== 'learn' && (currentChar || currentWord) && (
          <div className="w-full max-w-2xl space-y-4">
            {/* Feedback Banner */}
            {feedback && (
              <div
                className={`px-3.5 py-2 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  feedback.type === 'correct'
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {feedback.type === 'correct' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  )}
                  <div className="space-y-0.5">
                    <div>
                      <span className="font-sans text-sm font-bold text-white mr-1.5">
                        {feedback.prompt}
                      </span>
                      → <strong className="text-white">{feedback.expected}</strong>
                      {feedback.typed && feedback.type === 'missed' && (
                        <span className="text-rose-300 ml-1.5">(typed: "{feedback.typed}")</span>
                      )}
                    </div>
                    {feedback.note && (
                      <div className="text-[11px] text-slate-300">{feedback.note}</div>
                    )}
                  </div>
                </div>
                {feedback.canOverride && (
                  <button
                    type="button"
                    onClick={handleOverrideTypo}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 text-amber-200 text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    <Undo2 className="w-3 h-3" />
                    MARK CORRECT
                  </button>
                )}
              </div>
            )}

            {/* Prompt Card */}
            {(() => {
              const activeFont = randomFontMode
                ? pickRandomFontForScript(
                    quiz.scriptDatasetId || 'default',
                    fontCycleSeed + currentIdx * 31
                  )
                : null;
              const charSizeClass =
                promptSize === 'xl'
                  ? 'text-8xl sm:text-9xl'
                  : promptSize === 'large'
                  ? 'text-7xl sm:text-8xl'
                  : 'text-5xl sm:text-6xl';
              const wordSizeClass =
                promptSize === 'xl'
                  ? 'text-6xl sm:text-7xl'
                  : promptSize === 'large'
                  ? 'text-5xl sm:text-6xl'
                  : 'text-4xl sm:text-5xl';
              return (
                <div
                  className={`bg-slate-900 border border-slate-800 rounded-2xl flex flex-col items-center justify-center shadow-2xl gap-4 ${
                    promptSize === 'xl'
                      ? 'p-10 sm:p-14 min-h-[240px]'
                      : promptSize === 'large'
                      ? 'p-8 sm:p-12 min-h-[200px]'
                      : 'p-6 sm:p-8'
                  }`}
                >
                  <div className="w-full flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="uppercase tracking-wider">
                      {mode === 'char-drill'
                        ? `Character ${currentIdx + 1} / ${charQueue.length}`
                        : roundLength === 0
                        ? `Word #${currentIdx + 1} (Endless)`
                        : `Word ${currentIdx + 1} / ${wordQueue.length}`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {activeFont && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px]">
                          {activeFont.name}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setPromptSize((s) =>
                            s === 'normal' ? 'large' : s === 'large' ? 'xl' : 'normal'
                          )
                        }
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer"
                        title="Cycle prompt size"
                      >
                        Size: {promptSize.toUpperCase()}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRandomFontMode((v) => !v)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                          randomFontMode
                            ? 'bg-emerald-600/25 border border-emerald-400/50 text-emerald-200'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                        }`}
                        title="Toggle random font cycling"
                      >
                        {randomFontMode ? 'Fonts: Random' : 'Fonts: Std'}
                      </button>
                    </div>
                  </div>

                  <div
                    style={
                      activeFont
                        ? {
                            fontFamily: activeFont.family,
                            fontStyle: activeFont.italic ? 'italic' : 'normal',
                          }
                        : undefined
                    }
                    className={`font-sans font-bold tracking-wide text-center select-none leading-tight ${
                      signStyle && mode === 'word-translit'
                        ? `px-8 py-4 rounded-xl bg-blue-800 border-4 border-white text-white shadow-xl ${wordSizeClass}`
                        : mode === 'char-drill'
                        ? `${charSizeClass} text-white`
                        : `${wordSizeClass} text-white`
                    }`}
                  >
                    {mode === 'char-drill' ? currentChar?.glyph : currentWord?.script}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {mode === 'char-drill' && currentChar?.group === 'lookalike' && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 font-bold">
                        LOOKALIKE
                      </span>
                    )}
                    {mode === 'char-drill' && currentChar?.subGroup && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 font-bold">
                        {currentChar.subGroup}
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Typing Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1 flex items-center gap-1.5">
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
                  placeholder="Type Latin transliteration & press ENTER..."
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-indigo-500/50 focus:border-indigo-400 text-white placeholder-slate-500 text-base sm:text-sm outline-none"
                />
                <button
                  type="button"
                  onClick={handleSubmit}
                  className="px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  ENTER ↵
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSkip}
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
          </div>
        )}

        {/* RUN SUMMARY */}
        {isFinished && (
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-emerald-400 font-bold">RUN COMPLETE</div>
                <h3 className="text-lg font-bold text-white">{dataset.title}</h3>
              </div>
              <div className="text-right">
                <div className="text-2xl font-black text-emerald-400">{accuracyPct}%</div>
                <div className="text-xs text-slate-400">
                  {correctCount}/{answeredSoFar} • {formatClock(elapsedSeconds)}
                </div>
              </div>
            </div>

            {missedItems.length > 0 && (
              <div className="bg-slate-950 border border-rose-500/30 rounded-lg p-3.5 space-y-2 max-h-64 overflow-y-auto">
                <div className="text-xs font-bold text-rose-300">
                  MISSED ITEMS ({missedItems.length})
                </div>
                {missedItems.map((m, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-2 text-xs border-b border-slate-800/80 pb-1.5 last:border-0"
                  >
                    <div>
                      <span className="font-sans text-base font-bold text-white mr-2">
                        {m.prompt}
                      </span>
                      <span className="text-emerald-300 font-bold">{m.expected}</span>
                      {m.note && <span className="text-slate-500 ml-2">({m.note})</span>}
                    </div>
                    <span className="text-rose-400 text-[11px] shrink-0">"{m.typed}"</span>
                  </div>
                ))}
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
