/** @file Accepts dart input through number buttons or an interactive dartboard. Code provenance requires author verification. */

import React, { useEffect, useState } from 'react';
import { Multiplier, DartThrow } from '../../types/darts';
import { createDartThrow } from '../../engine/scoring';
import { sounds } from '../../engine/audio';
import { DartboardSVG } from '../dartboard/DartboardSVG';
import { Target, Calculator, Sigma, Delete } from 'lucide-react';

interface ScoringKeypadProps {
  onThrow: (dart: DartThrow) => void;
  disabled?: boolean;
  language?: 'fi' | 'en';
  // Vuoron summan syöttö (vain paikallisissa peleissä). Palauttaa virheilmoituksen tai null, kun summa kirjattiin.
  onTurnTotal?: (total: number) => string | null;
  // Bust-vuoron kirjaus summatilassa; null-arvo = bust ei ole mahdollinen jäljellä olevasta pistemäärästä.
  onBust?: (() => void) | null;
  /** Fyysinen näppäimistö pois käytöstä, kun syötön päällä on ikkuna. */
  keyboardBlocked?: boolean;
  // Summan voi syöttää vain vuoron alussa (ei kesken vuoron eikä Double In -odotuksessa).
  turnTotalBlockedReason?: string | null;
}

/** Accepts dart input through number buttons or an interactive dartboard.  @remarks Code provenance requires author verification. */
export const ScoringKeypad: React.FC<ScoringKeypadProps> = ({
  onThrow,
  disabled = false,
  language = 'fi',
  onTurnTotal,
  onBust,
  keyboardBlocked = false,
  turnTotalBlockedReason = null
}) => {
  const [multiplier, setMultiplier] = useState<Multiplier>(1);
  const [inputMode, setInputMode] = useState<'keypad' | 'board' | 'total'>('keypad');
  const [totalInput, setTotalInput] = useState('');
  const [totalError, setTotalError] = useState<string | null>(null);
  const totalMode = inputMode === 'total' && !!onTurnTotal;
  const totalDisabled = disabled || !!turnTotalBlockedReason;

  /** Lisää numeron summaan (enintään kolme numeroa). */
  const pressDigit = (digit: string) => {
    if (totalDisabled) return;
    setTotalError(null);
    setTotalInput((prev) => (prev === '0' ? digit : (prev + digit).slice(0, 3)));
  };

  /** Kirjaa syötetyn summan; virheellinen summa jää näkyviin korjattavaksi. */
  const submitTotal = () => {
    if (totalDisabled || !onTurnTotal || totalInput === '') return;
    const error = onTurnTotal(Number(totalInput));
    if (error) {
      setTotalError(error);
    } else {
      sounds.playDartHit(false, false, false);
      setTotalInput('');
      setTotalError(null);
    }
  };

  // Summatilassa numerot, Backspace ja Enter toimivat myös fyysiseltä näppäimistöltä.
  useEffect(() => {
    if (!totalMode || keyboardBlocked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^[0-9]$/.test(e.key)) pressDigit(e.key);
      else if (e.key === 'Backspace') setTotalInput((prev) => prev.slice(0, -1));
      else if (e.key === 'Enter') submitTotal();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /** Processes dart input and updates the game state.  @remarks Code provenance requires author verification. */
  const handleThrow = (sector: number, mult: Multiplier) => {
    if (disabled) return;
    const dart = createDartThrow(sector, mult);

    // Audio cue
    sounds.playDartHit(dart.isDouble, dart.isTriple, dart.isBullseye);

    onThrow(dart);

    // Reset multiplier to single after throw for rapid consecutive entries
    if (multiplier !== 1) {
      setMultiplier(1);
    }
  };

  /** Applies the selected multiplier to the pressed sector number.  @remarks Code provenance requires author verification. */
  const handleKeypadNumber = (number: number) => {
    handleThrow(number, multiplier);
  };

  const isFi = language === 'fi';

  return (
    <div className="w-full min-w-0 flex flex-col gap-2 select-none">
      {/* Mode Switcher & Quick Shortcuts Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1 bg-panel rounded-lg border border-line">
          <button
            type="button"
            onClick={() => setInputMode('keypad')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all min-h-[38px] ${
              inputMode === 'keypad'
                ? 'bg-chalk text-ink shadow-sm'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            {isFi ? 'Näppäimistö' : 'Keypad'}
          </button>
          <button
            type="button"
            onClick={() => setInputMode('board')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all min-h-[38px] ${
              inputMode === 'board'
                ? 'bg-chalk text-ink shadow-sm'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            {isFi ? 'Tikkataulu' : 'Dartboard'}
          </button>
          {onTurnTotal && (
            <button
              type="button"
              data-testid="turn-total-mode"
              onClick={() => setInputMode('total')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all min-h-[38px] ${
                inputMode === 'total'
                  ? 'bg-chalk text-ink shadow-sm'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <Sigma className="w-3.5 h-3.5" />
              {isFi ? 'Summa' : 'Total'}
            </button>
          )}
        </div>

        {/* Quick Common Hotkeys */}
        <div className={`hidden w-full flex-wrap items-center gap-1.5 ${totalMode ? '' : 'lg:flex'}`}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleThrow(20, 3)}
            className="min-h-[38px] px-3 text-xs font-semibold rounded-lg bg-red-950/40 text-red-300 border border-red-500/40 hover:bg-red-900/50 active:scale-95 transition-all"
            title="Triple 20 (60p)"
          >
            T20
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleThrow(19, 3)}
            className="min-h-[38px] px-3 text-xs font-semibold rounded-lg bg-red-950/40 text-red-300 border border-red-500/40 hover:bg-red-900/50 active:scale-95 transition-all"
            title="Triple 19 (57p)"
          >
            T19
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleThrow(25, 2)}
            className="min-h-[38px] px-3 text-xs font-semibold rounded-lg bg-red-500/20 text-red-200 border border-red-500/40 hover:bg-red-500/30 active:scale-95 transition-all"
            title="Bullseye (50p)"
          >
            BULL
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleThrow(20, 2)}
            className="min-h-[38px] px-3 text-xs font-semibold rounded-lg bg-accent/20 text-accent border border-accent/40 hover:bg-accent/30 active:scale-95 transition-all"
            title="Double 20 (40p)"
          >
            D20
          </button>
        </div>
      </div>

      {totalMode ? (
        <div className="bg-panel border border-line rounded-lg p-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-xs text-stone-400">
              {isFi ? 'Vuoron pisteet yhteensä' : 'Points scored this visit'}
            </span>
            <span
              data-testid="turn-total-display"
              className="min-w-[5rem] text-right text-3xl font-display font-bold text-chalk"
            >
              {totalInput || '–'}
            </span>
          </div>
          {(turnTotalBlockedReason || totalError) && (
            <p
              data-testid="turn-total-message"
              className={`px-1 text-xs font-medium ${totalError ? 'text-red-300' : 'text-amber-300'}`}
            >
              {totalError ?? turnTotalBlockedReason}
            </p>
          )}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                disabled={totalDisabled}
                onClick={() => pressDigit(digit)}
                className="min-h-[48px] rounded-lg bg-raised text-stone-100 hover:bg-raised-2 border border-line-strong text-2xl font-display font-bold active:scale-95 transition-all disabled:opacity-40"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              disabled={totalDisabled || totalInput === ''}
              onClick={() => {
                setTotalError(null);
                setTotalInput((prev) => prev.slice(0, -1));
              }}
              aria-label={isFi ? 'Poista numero' : 'Delete digit'}
              className="min-h-[48px] rounded-lg bg-raised text-stone-300 hover:bg-raised-2 border border-line-strong flex items-center justify-center active:scale-95 transition-all disabled:opacity-40"
            >
              <Delete className="w-5 h-5" />
            </button>
            <button
              type="button"
              disabled={totalDisabled}
              onClick={() => pressDigit('0')}
              className="min-h-[48px] rounded-lg bg-raised text-stone-100 hover:bg-raised-2 border border-line-strong text-2xl font-display font-bold active:scale-95 transition-all disabled:opacity-40"
            >
              0
            </button>
            <button
              type="button"
              data-testid="turn-total-submit"
              disabled={totalDisabled || totalInput === ''}
              onClick={submitTotal}
              className="min-h-[48px] rounded-lg bg-chalk text-ink font-semibold text-sm active:scale-95 transition-all disabled:opacity-40"
            >
              {isFi ? 'Kirjaa' : 'Enter'}
            </button>
          </div>
          <button
            type="button"
            data-testid="turn-total-bust"
            disabled={totalDisabled || !onBust}
            onClick={() => {
              setTotalInput('');
              setTotalError(null);
              onBust?.();
            }}
            className="min-h-[44px] rounded-lg text-xs sm:text-sm font-semibold bg-red-950/40 text-red-300 border border-red-500/40 hover:bg-red-900/50 active:scale-95 transition-all disabled:opacity-40"
          >
            BUST
          </button>
        </div>
      ) : inputMode === 'board' ? (
        <div className="bg-panel border border-line rounded-lg p-4 flex flex-col items-center justify-center">
          <p className="text-xs text-stone-400 mb-2 font-medium">
            {isFi ? 'Napauta sektoria taulusta heittääksesi:' : 'Tap sector on the board to throw:'}
          </p>
          {/* [A] Use the scoring column width so narrow double and triple beds are easier to tap. */}
          <div className="w-full max-w-[min(620px,65dvh)] aspect-square">
            <DartboardSVG
              interactive={!disabled}
              onThrow={(sector, mult) => handleThrow(sector, mult)}
              size="100%"
            />
          </div>
          <div className="mt-3 flex items-center justify-center gap-4 text-[11px] text-stone-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" /> Tripla / Bull
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Tupla / 25
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-stone-600 inline-block" /> Single
            </span>
          </div>
        </div>
      ) : (
        <div className="bg-panel border border-line rounded-lg p-2 flex flex-col gap-1.5">
          {/* Multiplier Selector (Single, Double, Triple) */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => setMultiplier(1)}
              className={`min-h-[46px] rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                multiplier === 1
                  ? 'bg-stone-200 text-ink ring-2 ring-white'
                  : 'bg-raised text-stone-300 hover:bg-line active:scale-98'
              }`}
            >
              SINGLE (1x)
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setMultiplier(2)}
              className={`min-h-[46px] rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                multiplier === 2
                  ? 'bg-chalk text-ink'
                  : 'bg-accent/15 text-accent border border-accent/30 hover:bg-accent/25 active:scale-98'
              }`}
            >
              {isFi ? 'TUPLA (2x)' : 'DOUBLE (2x)'}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setMultiplier(3)}
              className={`min-h-[46px] rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                multiplier === 3
                  ? 'bg-signal text-chalk'
                  : 'bg-red-950/40 text-red-300 border border-red-500/30 hover:bg-red-900/40 active:scale-98'
              }`}
            >
              {isFi ? 'TRIPLA (3x)' : 'TRIPLE (3x)'}
            </button>
          </div>

          {/* Special Buttons Row: Miss, 25, Bullseye */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleThrow(0, 0)}
              className="min-h-[44px] rounded-lg text-xs sm:text-sm font-semibold bg-raised text-stone-400 hover:bg-raised-2 hover:text-stone-200 border border-line-strong active:scale-95 transition-all"
            >
              {isFi ? 'HUTI (0)' : 'MISS (0)'}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleThrow(25, 1)}
              className="min-h-[44px] rounded-lg text-xs sm:text-sm font-semibold bg-accent/15 text-accent border border-accent/30 hover:bg-accent/25 active:scale-95 transition-all"
            >
              25 (Outer)
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleThrow(25, 2)}
              className="min-h-[44px] rounded-lg text-xs sm:text-sm font-semibold bg-red-950/40 text-red-200 border border-red-500/40 hover:bg-red-900/50 active:scale-95 transition-all"
            >
              BULL (50)
            </button>
          </div>

          {/* Number Pad Grid: 1 - 20 (5 columns x 4 rows) */}
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {Array.from({ length: 20 }, (_, i) => i + 1).map((num) => {
              const displayScore = num * multiplier;
              return (
                <button
                  key={num}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleKeypadNumber(num)}
                  className={`min-h-[42px] lg:min-h-[48px] relative flex flex-col items-center justify-center rounded-lg font-medium transition-all active:scale-95 ${
                    multiplier === 3
                      ? 'bg-raised text-red-300 hover:bg-red-950/50 hover:border-red-500/60 border border-red-500/30'
                      : multiplier === 2
                      ? 'bg-raised text-accent hover:bg-accent/20 hover:border-accent/60 border border-accent/30'
                      : 'bg-raised text-stone-100 hover:bg-raised-2 border border-line-strong'
                  }`}
                >
                  <span className="text-xl sm:text-2xl leading-none font-display font-bold">
                    {num}
                  </span>
                  {multiplier > 1 && (
                    <span className="text-[10px] opacity-80 font-mono font-semibold">
                      ={displayScore}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
