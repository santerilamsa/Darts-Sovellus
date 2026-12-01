/** @file Pelimuodon valinta (501 / 301 / 101) tilasto-, lämpökartta- ja tulostaulunäkymiin. */

import React from 'react';
import { GameMode } from '../../types/darts';

const MODES: GameMode[] = [501, 301, 101];

interface ModeFilterProps {
  mode: GameMode;
  onChange: (mode: GameMode) => void;
  language?: 'fi' | 'en';
}

/** Jokaisella pelimuodolla on omat tilastonsa, jotta lyhyet pelit eivät vääristä 501-lukuja. */
export const ModeFilter: React.FC<ModeFilterProps> = ({ mode, onChange, language = 'fi' }) => (
  <div
    className="inline-flex rounded-lg bg-raised p-1"
    role="group"
    aria-label={language === 'fi' ? 'Pelimuoto' : 'Game mode'}
  >
    {MODES.map((m) => (
      <button
        key={m}
        type="button"
        onClick={() => onChange(m)}
        aria-pressed={mode === m}
        className={`px-4 py-2 rounded-md text-xs font-semibold transition-all min-h-[40px] ${
          mode === m ? 'bg-chalk text-ink' : 'text-stone-300 hover:text-chalk'
        }`}
      >
        {m}
      </button>
    ))}
  </div>
);
