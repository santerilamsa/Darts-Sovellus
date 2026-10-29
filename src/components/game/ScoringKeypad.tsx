import React, { useState } from 'react';
import { Multiplier, DartThrow } from '../../types/darts';
import { createDartThrow } from '../../engine/scoring';
import { sounds } from '../../engine/audio';
import { DartboardSVG } from '../dartboard/DartboardSVG';
import { Target, Calculator } from 'lucide-react';

interface ScoringKeypadProps {
  onThrow: (dart: DartThrow) => void;
  disabled?: boolean;
  language?: 'fi' | 'en';
}

export const ScoringKeypad: React.FC<ScoringKeypadProps> = ({
  onThrow,
  disabled = false,
  language = 'fi'
}) => {
  const [multiplier, setMultiplier] = useState<Multiplier>(1);
  const [inputMode, setInputMode] = useState<'keypad' | 'board'>('keypad');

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

  const handleKeypadNumber = (number: number) => {
    handleThrow(number, multiplier);
  };

  const isFi = language === 'fi';

  return (
    <div className="w-full flex flex-col gap-3 select-none">
      {/* Mode Switcher & Quick Shortcuts Bar */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
          <button
            type="button"
            onClick={() => setInputMode('keypad')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              inputMode === 'keypad'
                ? 'bg-emerald-500 text-zinc-950 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            {isFi ? 'Näppäimistö' : 'Keypad'}
          </button>
          <button
            type="button"
            onClick={() => setInputMode('board')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              inputMode === 'board'
                ? 'bg-emerald-500 text-zinc-950 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            {isFi ? 'Tikkataulu' : 'Dartboard'}
          </button>
        </div>

        {/* Quick Common Checkouts / Hotkeys */}
        <div className="flex items-center gap-1 overflow-x-auto py-0.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleThrow(20, 3)}
            className="px-2.5 py-1 text-xs font-bold rounded-lg bg-red-950/40 text-red-400 border border-red-500/30 hover:bg-red-900/50 active:scale-95 transition-all"
            title="Triple 20 (60p)"
          >
            T20
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleThrow(19, 3)}
            className="px-2.5 py-1 text-xs font-bold rounded-lg bg-red-950/40 text-red-400 border border-red-500/30 hover:bg-red-900/50 active:scale-95 transition-all"
            title="Triple 19 (57p)"
          >
            T19
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleThrow(25, 2)}
            className="px-2.5 py-1 text-xs font-bold rounded-lg bg-red-500/20 text-red-300 border border-red-500/40 hover:bg-red-500/30 active:scale-95 transition-all"
            title="Bullseye (50p)"
          >
            BULL
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleThrow(20, 2)}
            className="px-2.5 py-1 text-xs font-bold rounded-lg bg-emerald-950/40 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-900/50 active:scale-95 transition-all"
            title="Double 20 (40p)"
          >
            D20
          </button>
        </div>
      </div>

      {inputMode === 'board' ? (
        <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-3 flex flex-col items-center justify-center">
          <p className="text-xs text-zinc-400 mb-2 font-medium">
            {isFi ? 'Napauta sektoria taulusta heittääksesi:' : 'Tap sector on the board to throw:'}
          </p>
          <div className="max-w-[340px] w-full aspect-square">
            <DartboardSVG
              interactive={!disabled}
              onThrow={(sector, mult) => handleThrow(sector, mult)}
              size="100%"
            />
          </div>
          <div className="mt-2 flex items-center justify-center gap-4 text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" /> Tripla / Bull
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-green-600 inline-block" /> Tupla / 25
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-zinc-700 inline-block" /> Single
            </span>
          </div>
        </div>
      ) : (
        <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-3 flex flex-col gap-2.5 shadow-xl">
          {/* Multiplier Selector (Single, Double, Triple) */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => setMultiplier(1)}
              className={`py-2.5 rounded-xl text-xs md:text-sm font-bold tracking-wide transition-all ${
                multiplier === 1
                  ? 'bg-zinc-100 text-zinc-950 ring-2 ring-zinc-300 shadow-md'
                  : 'bg-zinc-800/80 text-zinc-300 hover:bg-zinc-800 active:scale-98'
              }`}
            >
              {isFi ? 'SINGLE (1x)' : 'SINGLE (1x)'}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setMultiplier(2)}
              className={`py-2.5 rounded-xl text-xs md:text-sm font-bold tracking-wide transition-all ${
                multiplier === 2
                  ? 'bg-emerald-500 text-zinc-950 ring-2 ring-emerald-300 shadow-md'
                  : 'bg-emerald-950/40 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-900/40 active:scale-98'
              }`}
            >
              {isFi ? 'TUPLA (2x)' : 'DOUBLE (2x)'}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setMultiplier(3)}
              className={`py-2.5 rounded-xl text-xs md:text-sm font-bold tracking-wide transition-all ${
                multiplier === 3
                  ? 'bg-red-500 text-white ring-2 ring-red-300 shadow-md'
                  : 'bg-red-950/40 text-red-400 border border-red-500/20 hover:bg-red-900/40 active:scale-98'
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
              className="py-2.5 rounded-xl text-xs md:text-sm font-bold tracking-wide bg-zinc-800/60 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 border border-zinc-700/50 active:scale-95 transition-all"
            >
              {isFi ? 'HUTI (0)' : 'MISS (0)'}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleThrow(25, 1)}
              className="py-2.5 rounded-xl text-xs md:text-sm font-bold tracking-wide bg-emerald-950/30 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-900/40 active:scale-95 transition-all"
            >
              25 (Outer)
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleThrow(25, 2)}
              className="py-2.5 rounded-xl text-xs md:text-sm font-bold tracking-wide bg-red-950/40 text-red-300 border border-red-500/40 hover:bg-red-900/50 active:scale-95 transition-all"
            >
              BULL (50)
            </button>
          </div>

          {/* Number Pad Grid: 1 - 20 (5 columns x 4 rows) */}
          <div className="grid grid-cols-5 gap-1.5 md:gap-2">
            {Array.from({ length: 20 }, (_, i) => i + 1).map((num) => {
              const displayScore = num * multiplier;
              return (
                <button
                  key={num}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleKeypadNumber(num)}
                  className={`relative flex flex-col items-center justify-center py-2.5 sm:py-3 rounded-xl font-bold transition-all active:scale-95 ${
                    multiplier === 3
                      ? 'bg-zinc-800/90 text-red-300 hover:bg-red-950/50 hover:border-red-500/50 border border-zinc-700/60'
                      : multiplier === 2
                      ? 'bg-zinc-800/90 text-emerald-300 hover:bg-emerald-950/50 hover:border-emerald-500/50 border border-zinc-700/60'
                      : 'bg-zinc-800/90 text-zinc-100 hover:bg-zinc-700 border border-zinc-700/40'
                  }`}
                >
                  <span className="text-base md:text-lg leading-tight font-extrabold">{num}</span>
                  {multiplier > 1 && (
                    <span className="text-[10px] opacity-75 font-mono">={displayScore}</span>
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
