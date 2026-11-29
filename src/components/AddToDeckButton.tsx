import React, { useEffect, useRef, useState } from 'react';
import { Check, Layers, PlusCircle } from 'lucide-react';
import type { RevisionDeck } from '../types/quiz';

interface AddToDeckButtonProps {
  quizId: string;
  decks: RevisionDeck[];
  onToggleQuizInDeck: (deckId: string, quizId: string) => void;
  compact?: boolean;
}

export const AddToDeckButton: React.FC<AddToDeckButtonProps> = ({
  quizId,
  decks,
  onToggleQuizInDeck,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const memberDecks = decks.filter((d) => d.quizIds.includes(quizId));
  const isInAnyDeck = memberDecks.length > 0;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const handlePrimaryClick = () => {
    if (decks.length <= 1) {
      if (decks[0]) {
        onToggleQuizInDeck(decks[0].id, quizId);
      }
      return;
    }
    setOpen((prev) => !prev);
  };

  const label = isInAnyDeck
    ? decks.length > 1
      ? `IN DECK (${memberDecks.length})`
      : 'IN DECK'
    : compact
    ? '+DECK'
    : '+ DECK';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handlePrimaryClick}
        title={
          decks.length > 1
            ? 'Add or remove quiz from decks'
            : isInAnyDeck
            ? `Remove from ${decks[0]?.name || 'Deck'}`
            : `Add to ${decks[0]?.name || 'Deck'}`
        }
        className={`inline-flex items-center gap-1 rounded font-semibold border transition cursor-pointer ${
          compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
        } ${
          isInAnyDeck
            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
        }`}
      >
        {isInAnyDeck ? (
          <Layers className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        ) : (
          <PlusCircle className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        )}
        {label}
      </button>

      {open && decks.length > 1 && (
        <div className="absolute right-0 mt-1 w-56 rounded-lg bg-slate-950 border border-slate-700 shadow-2xl p-1.5 z-50 space-y-1">
          <div className="px-2 py-1 text-[10px] font-bold text-slate-400 border-b border-slate-800">
            ADD TO DECK
          </div>
          <div className="max-h-52 overflow-y-auto space-y-0.5">
            {decks.map((deck) => {
              const checked = deck.quizIds.includes(quizId);
              return (
                <button
                  key={deck.id}
                  type="button"
                  onClick={() => onToggleQuizInDeck(deck.id, quizId)}
                  className={`w-full px-2 py-1.5 rounded text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                    checked
                      ? 'bg-emerald-500/15 text-emerald-200 font-semibold'
                      : 'text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <span className="truncate">{deck.name}</span>
                  <span
                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                      checked
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                        : 'border-slate-600'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3 stroke-[3]" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
