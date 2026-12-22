import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, RotateCcw, Shuffle, X, XCircle } from 'lucide-react';
import {
  applyPhoneticNumberMapping,
  type PhoneticNumberConfig,
} from '../utils/phoneticNumbers';

interface PhoneticPracticeModalProps {
  config: PhoneticNumberConfig;
  onClose: () => void;
}

type PracticeDirection = 'num-to-sound' | 'sound-to-num' | 'both';

interface PracticePrompt {
  numberStr: string;
  soundStr: string;
  direction: 'num-to-sound' | 'sound-to-num';
}

function generateRandomDigits(digits: number): string {
  let out = '';
  for (let i = 0; i < digits; i++) {
    out += String(Math.floor(Math.random() * 10));
  }
  return out;
}

function makePrompt(
  digits: number,
  direction: PracticeDirection,
  config: PhoneticNumberConfig
): PracticePrompt {
  const num = generateRandomDigits(digits);
  const activeCfg: PhoneticNumberConfig =
    config.mode === 'off' ? { ...config, mode: 'consonant-first' } : config;
  const sound = applyPhoneticNumberMapping(num, activeCfg);
  const actualDir: 'num-to-sound' | 'sound-to-num' =
    direction === 'both'
      ? Math.random() < 0.5
        ? 'num-to-sound'
        : 'sound-to-num'
      : direction;
  return { numberStr: num, soundStr: sound, direction: actualDir };
}

export const PhoneticPracticeModal: React.FC<PhoneticPracticeModalProps> = ({
  config,
  onClose,
}) => {
  const [digits, setDigits] = useState<number>(3);
  const [direction, setDirection] = useState<PracticeDirection>('both');
  const [prompt, setPrompt] = useState<PracticePrompt>(() =>
    makePrompt(3, 'both', config)
  );
  const [inputValue, setInputValue] = useState('');
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    promptText: string;
    expected: string;
    typed: string;
    breakdown: string;
  } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    window.setTimeout(() => inputRef.current?.focus(), 30);
  }, [prompt]);

  function nextQuestion(nextDigits = digits, nextDir = direction) {
    setPrompt(makePrompt(nextDigits, nextDir, config));
    setInputValue('');
  }

  function buildBreakdown(numStr: string): string {
    const startWithConsonant = config.mode !== 'vowel-first';
    return numStr
      .split('')
      .map((d, idx) => {
        const useC = startWithConsonant ? idx % 2 === 0 : idx % 2 === 1;
        const mapped = useC ? config.consonants[d] ?? '' : config.vowels[d] ?? '';
        return `${d}→${mapped}`;
      })
      .join(' · ');
  }

  function handleSubmit() {
    const trimmed = inputValue.trim();
    if (!trimmed) return;

    const expected =
      prompt.direction === 'num-to-sound' ? prompt.soundStr : prompt.numberStr;
    const promptText =
      prompt.direction === 'num-to-sound' ? prompt.numberStr : prompt.soundStr;

    const normalizedTyped = trimmed.toLowerCase().replace(/\s+/g, '');
    const normalizedExpected = expected.toLowerCase().replace(/\s+/g, '');

    // For sound -> number, also accept any digit string that produces the same phonetic sound
    const activeCfg: PhoneticNumberConfig =
      config.mode === 'off' ? { ...config, mode: 'consonant-first' } : config;
    const equivalentSoundMatch =
      prompt.direction === 'sound-to-num' &&
      /^\d+$/.test(normalizedTyped) &&
      normalizedTyped.length === prompt.numberStr.length &&
      applyPhoneticNumberMapping(normalizedTyped, activeCfg).toLowerCase() ===
        prompt.soundStr.toLowerCase();

    const ok = normalizedTyped === normalizedExpected || equivalentSoundMatch;
    if (ok) {
      setCorrectCount((c) => c + 1);
      setStreak((s) => s + 1);
    } else {
      setWrongCount((w) => w + 1);
      setStreak(0);
    }

    setFeedback({
      ok,
      promptText,
      expected,
      typed: trimmed,
      breakdown: buildBreakdown(prompt.numberStr),
    });
    nextQuestion();
  }

  function handleReveal() {
    const expected =
      prompt.direction === 'num-to-sound' ? prompt.soundStr : prompt.numberStr;
    const promptText =
      prompt.direction === 'num-to-sound' ? prompt.numberStr : prompt.soundStr;
    setWrongCount((w) => w + 1);
    setStreak(0);
    setFeedback({
      ok: false,
      promptText,
      expected,
      typed: 'REVEALED',
      breakdown: buildBreakdown(prompt.numberStr),
    });
    nextQuestion();
  }

  const total = correctCount + wrongCount;
  const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 100;

  return (
    <div
      className="fixed inset-0 z-[2000] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 font-mono"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">
              Number ↔ Phonetic Practice
            </h3>
            <p className="text-[11px] text-slate-400">
              {config.mode === 'vowel-first' ? 'Vowel First' : 'Consonant First'} mapping
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[11px]">
              <span className="text-emerald-400 font-bold">{correctCount}</span>
              <span className="text-slate-600">/</span>
              <span className="text-slate-300">{total}</span>
              <span className="text-slate-500 ml-1">({accuracy}%)</span>
            </div>
            {streak >= 2 && (
              <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-bold">
                🔥 {streak}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Settings Bar */}
        <div className="px-4 py-2.5 bg-slate-900/70 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1">
            <span className="text-slate-400 font-bold mr-1">Digits:</span>
            {[2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => {
                  setDigits(n);
                  nextQuestion(n, direction);
                }}
                className={`px-2 py-0.5 rounded font-bold border cursor-pointer ${
                  digits === n
                    ? 'bg-indigo-600 border-indigo-400 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {n}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded bg-slate-950 border border-slate-800 p-0.5">
            {(
              [
                { id: 'num-to-sound', label: '123 → Sound' },
                { id: 'sound-to-num', label: 'Sound → 123' },
                { id: 'both', label: 'Both' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setDirection(opt.id);
                  nextQuestion(digits, opt.id);
                }}
                className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                  direction === opt.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {feedback && (
            <div
              className={`px-3 py-2 rounded-lg border text-xs flex items-start gap-2 ${
                feedback.ok
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <div>
                  <strong className="text-white">{feedback.promptText}</strong> →{' '}
                  <strong className="text-white">{feedback.expected}</strong>
                  {!feedback.ok && feedback.typed !== 'REVEALED' && (
                    <span className="text-rose-300 ml-1.5">
                      (typed: "{feedback.typed}")
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-400">{feedback.breakdown}</div>
              </div>
            </div>
          )}

          {/* Prompt Display */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-6 text-center space-y-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
              {prompt.direction === 'num-to-sound'
                ? 'Convert Number → Phonetic Sound'
                : 'Convert Phonetic Sound → Number'}
            </div>
            <div className="text-4xl sm:text-5xl font-black tracking-wider text-amber-300 select-none">
              {prompt.direction === 'num-to-sound' ? prompt.numberStr : prompt.soundStr}
            </div>
          </div>

          {/* Input */}
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={
                prompt.direction === 'num-to-sound'
                  ? 'Type phonetic sound...'
                  : `Type ${digits}-digit number...`
              }
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              className="flex-1 px-3.5 py-2.5 rounded-lg bg-slate-950 border border-indigo-500/50 focus:border-indigo-400 text-white placeholder-slate-500 text-base sm:text-sm outline-none"
            />
            <button
              type="button"
              onClick={handleReveal}
              className="px-3 py-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold cursor-pointer"
            >
              Reveal
            </button>
            <button
              type="button"
              onClick={() => nextQuestion()}
              className="p-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              title="New random prompt"
            >
              <Shuffle className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
            <button
              type="button"
              onClick={() => {
                setCorrectCount(0);
                setWrongCount(0);
                setStreak(0);
                setFeedback(null);
                nextQuestion();
              }}
              className="inline-flex items-center gap-1 hover:text-slate-300 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Score
            </button>
            <span>Press Enter to submit</span>
          </div>
        </div>
      </div>
    </div>
  );
};
