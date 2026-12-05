import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  FastForward,
  Play,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  XCircle,
} from 'lucide-react';
import type { QuizAttempt, QuizConfig } from '../types/quiz';
import {
  LANGUAGE_ENTRIES,
  LANGUAGE_ID_PRESETS,
  generateSentenceForLanguage,
  type GeneratedLanguageSentence,
} from '../data/languageIdDatasets';
import { normalizeAnswer } from '../utils/storage';

interface LanguageIdQuizPlayerProps {
  quiz: QuizConfig;
  onExit: () => void;
  onCompleteAttempt: (attempt: QuizAttempt) => void;
}

type LangMode = 'learn' | 'quiz';

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** Highlights matched diagnostic characters/digraphs inside a sentence */
function renderHighlightedSentence(
  sentence: string,
  cluePatterns: string[]
): React.ReactNode {
  if (!cluePatterns.length) return sentence;
  const hitMask = new Uint8Array(sentence.length);
  for (const pat of cluePatterns) {
    try {
      const re = new RegExp(pat, 'giu');
      let m: RegExpExecArray | null;
      while ((m = re.exec(sentence)) !== null) {
        if (m[0].length === 0) break;
        for (let i = m.index; i < m.index + m[0].length; i++) {
          hitMask[i] = 1;
        }
      }
    } catch {
      // ignore invalid regex
    }
  }

  const parts: Array<{ text: string; hit: boolean }> = [];
  let cur = '';
  let curHit = hitMask[0] === 1;
  for (let i = 0; i < sentence.length; i++) {
    const h = hitMask[i] === 1;
    if (h !== curHit && cur) {
      parts.push({ text: cur, hit: curHit });
      cur = '';
    }
    cur += sentence[i];
    curHit = h;
  }
  if (cur) parts.push({ text: cur, hit: curHit });

  return parts.map((p, idx) =>
    p.hit ? (
      <mark
        key={idx}
        className="bg-amber-400/35 text-amber-200 px-0.5 rounded font-black ring-1 ring-amber-400/60"
      >
        {p.text}
      </mark>
    ) : (
      <span key={idx}>{p.text}</span>
    )
  );
}

export const LanguageIdQuizPlayer: React.FC<LanguageIdQuizPlayerProps> = ({
  quiz,
  onExit,
  onCompleteAttempt,
}) => {
  const preset =
    LANGUAGE_ID_PRESETS[quiz.languagePresetId || 'east-europe-latin'] ||
    LANGUAGE_ID_PRESETS['east-europe-latin'];

  const presetLanguages = useMemo(
    () => preset.languageIds.map((id) => LANGUAGE_ENTRIES[id]).filter(Boolean),
    [preset]
  );

  const [mode, setMode] = useState<LangMode>('quiz');
  const [roundLength, setRoundLength] = useState<number>(20); // 0 = endless
  const [guaranteeClue, setGuaranteeClue] = useState<boolean>(true);
  const [signStyle, setSignStyle] = useState<boolean>(false);

  const [hasStarted, setHasStarted] = useState<boolean>(false);
  const [isFinished, setIsFinished] = useState<boolean>(false);
  const [showOptions, setShowOptions] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  const [learnExampleSeed, setLearnExampleSeed] = useState<number>(0);

  const seenSentencesRef = useRef<Set<string>>(new Set());
  const [currentPrompt, setCurrentPrompt] = useState<GeneratedLanguageSentence | null>(null);
  const [promptIndex, setPromptIndex] = useState<number>(0);
  const [inputValue, setInputValue] = useState<string>('');
  const [correctCount, setCorrectCount] = useState<number>(0);
  const [wrongCount, setWrongCount] = useState<number>(0);
  const [missedList, setMissedList] = useState<
    Array<{
      languageName: string;
      languageId: string;
      sentence: string;
      typed: string;
      matchedClues: Array<{ match: string; explanation: string }>;
    }>
  >([]);
  const [lastFeedback, setLastFeedback] = useState<{
    type: 'correct' | 'missed';
    item: GeneratedLanguageSentence;
    typed?: string;
    canOverride?: boolean;
  } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  const learnExamples = useMemo(() => {
    const out: Record<string, GeneratedLanguageSentence> = {};
    for (const lang of presetLanguages) {
      out[lang.id] = generateSentenceForLanguage(lang.id, true);
    }
    return out;
  }, [presetLanguages, learnExampleSeed]);

  useEffect(() => {
    if (!hasStarted || isFinished || mode === 'learn') return;
    const id = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [hasStarted, isFinished, mode]);

  useEffect(() => {
    if (hasStarted && !isFinished && mode === 'quiz') {
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [hasStarted, isFinished, mode, promptIndex]);

  function pickNextSentence(avoidLangId?: string): GeneratedLanguageSentence {
    const pool =
      presetLanguages.length > 1 && avoidLangId
        ? presetLanguages.filter((l) => l.id !== avoidLangId)
        : presetLanguages;
    const chosen = pool[Math.floor(Math.random() * pool.length)] || presetLanguages[0];
    return generateSentenceForLanguage(chosen.id, guaranteeClue, seenSentencesRef.current);
  }

  function startSession(nextMode: LangMode = mode) {
    setMode(nextMode);
    setHasStarted(true);
    setIsFinished(false);
    setShowOptions(false);
    setElapsedSeconds(0);
    setPromptIndex(0);
    setInputValue('');
    setCorrectCount(0);
    setWrongCount(0);
    setMissedList([]);
    setLastFeedback(null);
    seenSentencesRef.current = new Set();
    if (nextMode === 'quiz') {
      setCurrentPrompt(pickNextSentence());
    }
  }

  function finishSession(
    finalCorrect: number,
    finalWrong: number,
    finalMissed: typeof missedList
  ) {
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
      missedRegions: finalMissed.map((m) => m.languageName),
      mode: 'type-highlighted',
      mapDisplayStyle: 'all-outlines',
    });
  }

  function advanceOrFinish(
    nextCorrect: number,
    nextWrong: number,
    nextMissed: typeof missedList,
    prevLangId?: string
  ) {
    setInputValue('');
    const nextIdx = promptIndex + 1;
    if (roundLength > 0 && nextIdx >= roundLength) {
      finishSession(nextCorrect, nextWrong, nextMissed);
    } else {
      setPromptIndex(nextIdx);
      setCurrentPrompt(pickNextSentence(prevLangId));
    }
  }

  function isLanguageMatch(rawInput: string, languageId: string): boolean {
    const entry = LANGUAGE_ENTRIES[languageId];
    if (!entry) return false;
    const norm = normalizeAnswer(rawInput);
    if (!norm) return false;
    if (normalizeAnswer(entry.name) === norm) return true;
    return entry.accepted.some((a) => normalizeAnswer(a) === norm);
  }

  function handleSubmit() {
    if (!hasStarted || isFinished || mode !== 'quiz' || !currentPrompt) return;
    const trimmed = inputValue.trim();
    if (!trimmed) return;

    if (isLanguageMatch(trimmed, currentPrompt.languageId)) {
      const nc = correctCount + 1;
      setCorrectCount(nc);
      setLastFeedback({ type: 'correct', item: currentPrompt });
      advanceOrFinish(nc, wrongCount, missedList, currentPrompt.languageId);
    } else {
      const nw = wrongCount + 1;
      const nm = [
        ...missedList,
        {
          languageName: currentPrompt.languageName,
          languageId: currentPrompt.languageId,
          sentence: currentPrompt.sentence,
          typed: trimmed,
          matchedClues: currentPrompt.matchedClues,
        },
      ];
      setWrongCount(nw);
      setMissedList(nm);
      setLastFeedback({
        type: 'missed',
        item: currentPrompt,
        typed: trimmed,
        canOverride: true,
      });
      advanceOrFinish(correctCount, nw, nm, currentPrompt.languageId);
    }
  }

  function handleReveal() {
    if (!currentPrompt) return;
    const nw = wrongCount + 1;
    const nm = [
      ...missedList,
      {
        languageName: currentPrompt.languageName,
        languageId: currentPrompt.languageId,
        sentence: currentPrompt.sentence,
        typed: 'REVEALED',
        matchedClues: currentPrompt.matchedClues,
      },
    ];
    setWrongCount(nw);
    setMissedList(nm);
    setLastFeedback({ type: 'missed', item: currentPrompt, typed: 'REVEALED' });
    advanceOrFinish(correctCount, nw, nm, currentPrompt.languageId);
  }

  function handleSkip() {
    if (!currentPrompt) return;
    setInputValue('');
    setCurrentPrompt(pickNextSentence(currentPrompt.languageId));
    inputRef.current?.focus();
  }

  function handleOverrideTypo() {
    if (!lastFeedback?.canOverride) return;
    setCorrectCount((c) => c + 1);
    setWrongCount((w) => Math.max(0, w - 1));
    setMissedList((prev) => prev.slice(0, -1));
    setLastFeedback({ ...lastFeedback, type: 'correct', canOverride: false });
    inputRef.current?.focus();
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

          {hasStarted && !isFinished && mode === 'quiz' && roundLength === 0 && (
            <button
              onClick={() => finishSession(correctCount, wrongCount, missedList)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              Finish Run
            </button>
          )}

          {hasStarted && mode === 'quiz' && (
            <div className="flex items-center gap-1.5 text-xs ml-1">
              <div className="px-2 py-1 rounded bg-slate-950 border border-slate-800">
                <span className="text-emerald-400 font-bold">{correctCount}</span>
                <span className="text-slate-600">/</span>
                <span className="text-slate-300">
                  {roundLength > 0 ? roundLength : answeredSoFar}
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

      {/* Mode Switcher */}
      <div className="bg-slate-900/70 border-b border-slate-800 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              setMode('learn');
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-bold border cursor-pointer ${
              mode === 'learn'
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Learn Cheat Sheet ({presetLanguages.length})
          </button>
          <button
            onClick={() => {
              setMode('quiz');
              if (hasStarted) startSession('quiz');
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-bold border cursor-pointer ${
              mode === 'quiz'
                ? 'bg-indigo-600 border-indigo-400 text-white'
                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Sentence Quiz
          </button>
        </div>

        {mode === 'learn' && (
          <button
            onClick={() => setLearnExampleSeed((s) => s + 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-400/50 text-indigo-200 text-[11px] font-bold cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            New Example Sentences
          </button>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col items-center p-4 sm:p-6 overflow-y-auto">
        {/* Pre-Start / Options */}
        {(!hasStarted || showOptions) && mode === 'quiz' && !isFinished && (
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 shadow-2xl mb-6">
            <div>
              <h3 className="text-sm font-bold text-white">{preset.title}</h3>
              <p className="text-xs text-slate-400 mt-1">{preset.shortDesc}</p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {presetLanguages.map((l) => (
                <span
                  key={l.id}
                  className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[11px] text-slate-300"
                >
                  {l.name}
                </span>
              ))}
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-300 font-bold">
                  Guarantee Distinguishing Character
                </span>
                <div className="inline-flex rounded bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setGuaranteeClue(true)}
                    className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                      guaranteeClue ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    On
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuaranteeClue(false)}
                    className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                      !guaranteeClue ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Natural (Harder)
                  </button>
                </div>
              </div>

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
                    Street Sign
                  </button>
                </div>
              </div>
            </div>

            <button
              onClick={() => startSession('quiz')}
              className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              {hasStarted ? 'APPLY & RESTART' : 'START QUIZ'}
            </button>
          </div>
        )}

        {/* LEARN MODE CHEAT SHEET */}
        {mode === 'learn' && (
          <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-2 gap-3">
            {presetLanguages.map((lang) => {
              const ex = learnExamples[lang.id];
              return (
                <div
                  key={lang.id}
                  className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">{lang.name}</span>
                    <span className="text-xs font-sans font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded">
                      {lang.signatureChars}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">{lang.geoTip}</p>
                  {ex && (
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 font-sans text-sm text-slate-200 leading-relaxed">
                      {renderHighlightedSentence(
                        ex.sentence,
                        lang.clueRules.map((r) => r.pattern)
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ACTIVE QUIZ VIEW */}
        {hasStarted && !isFinished && mode === 'quiz' && currentPrompt && (
          <div className="w-full max-w-2xl space-y-4">
            {/* Mistake / Feedback Breakdown Card */}
            {lastFeedback && (
              <div
                className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                  lastFeedback.type === 'correct'
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                    : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {lastFeedback.type === 'correct' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                    <span>
                      {lastFeedback.type === 'correct' ? 'Correct: ' : 'Answer: '}
                      <strong className="text-white">{lastFeedback.item.languageName}</strong>
                      {lastFeedback.typed && lastFeedback.type === 'missed' && (
                        <span className="text-rose-300 ml-1.5">
                          (typed: "{lastFeedback.typed}")
                        </span>
                      )}
                    </span>
                  </div>
                  {lastFeedback.canOverride && (
                    <button
                      type="button"
                      onClick={handleOverrideTypo}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/50 text-amber-200 text-[11px] font-bold cursor-pointer"
                    >
                      <Undo2 className="w-3 h-3" />
                      MARK CORRECT
                    </button>
                  )}
                </div>

                {lastFeedback.type === 'missed' && (
                  <div className="space-y-1.5 pt-1 border-t border-rose-500/20">
                    <div className="font-sans text-sm text-slate-100 bg-slate-950/80 px-3 py-2 rounded border border-slate-800">
                      {renderHighlightedSentence(
                        lastFeedback.item.sentence,
                        (LANGUAGE_ENTRIES[lastFeedback.item.languageId]?.clueRules || []).map(
                          (r) => r.pattern
                        )
                      )}
                    </div>
                    {lastFeedback.item.matchedClues.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {lastFeedback.item.matchedClues.slice(0, 4).map((c, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[11px] text-amber-200"
                          >
                            <strong className="font-sans">{c.match}</strong>: {c.explanation}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Sentence Prompt Card */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-9 flex flex-col items-center justify-center shadow-2xl gap-4">
              <div className="text-[11px] text-slate-500 uppercase tracking-wider">
                {roundLength === 0
                  ? `Sentence #${promptIndex + 1} (Endless)`
                  : `Sentence ${promptIndex + 1} / ${roundLength}`}
              </div>

              <div
                className={`font-sans text-center leading-relaxed select-none ${
                  signStyle
                    ? 'px-6 py-4 rounded-xl bg-slate-100 text-slate-950 border-4 border-slate-800 shadow-xl font-bold text-xl sm:text-2xl'
                    : 'text-2xl sm:text-3xl font-semibold text-white'
                }`}
              >
                {currentPrompt.sentence}
              </div>

              <div className="text-[11px] text-slate-500">
                Type language or country name (e.g. Polish / Poland)
              </div>
            </div>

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
                  placeholder="Type language or country & press ENTER..."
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
                <h3 className="text-lg font-bold text-white">{preset.title}</h3>
              </div>
              <div className="text-right">
                <div className="text-2xl font-black text-emerald-400">{accuracyPct}%</div>
                <div className="text-xs text-slate-400">
                  {correctCount}/{answeredSoFar} • {formatClock(elapsedSeconds)}
                </div>
              </div>
            </div>

            {missedList.length > 0 && (
              <div className="bg-slate-950 border border-rose-500/30 rounded-lg p-3.5 space-y-2.5 max-h-72 overflow-y-auto">
                <div className="text-xs font-bold text-rose-300">
                  MISSED ({missedList.length})
                </div>
                {missedList.map((m, i) => (
                  <div
                    key={i}
                    className="space-y-1 border-b border-slate-800/80 pb-2 last:border-0 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-emerald-300">{m.languageName}</strong>
                      <span className="text-rose-400 text-[11px]">typed: "{m.typed}"</span>
                    </div>
                    <div className="font-sans text-slate-200">
                      {renderHighlightedSentence(
                        m.sentence,
                        (LANGUAGE_ENTRIES[m.languageId]?.clueRules || []).map((r) => r.pattern)
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                onClick={() => startSession('quiz')}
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
