/** @file Pelimuodon valinta tilasto-, lämpökartta- ja tulostaulunäkymiin. */

import React from 'react';
import { GameMode } from '../../types/darts';

export interface ModeOption<T extends string | number> {
  value: T;
  label: string;
}

const DEFAULT_OPTIONS: ModeOption<GameMode>[] = [
  { value: 501, label: '501' },
  { value: 301, label: '301' },
  { value: 701, label: '701' },
  { value: 1001, label: '1001' }
];

/** Tulostaulussa on vain 501 ja 301. */
export const LEADERBOARD_MODE_OPTIONS: ModeOption<GameMode>[] = DEFAULT_OPTIONS.slice(0, 2);

interface ModeFilterProps<T extends string | number = GameMode> {
  mode: T;
  onChange: (mode: T) => void;
  // Oletuksena 501, 301, 701 ja 1001 (muut pistemäärät ovat Harjoittelussa eivätkä kuulu tilastoihin).
  options?: ModeOption<T>[];
  language?: 'fi' | 'en';
}

/** Jokaisella pelimuodolla on omat tilastonsa, jotta lyhyet pelit eivät vääristä 501-lukuja. */
export function ModeFilter<T extends string | number = GameMode>({
  mode,
  onChange,
  options,
  language = 'fi'
}: ModeFilterProps<T>) {
  const items = (options ?? (DEFAULT_OPTIONS as unknown as ModeOption<T>[]));
  return (
    <div
      className="inline-flex flex-wrap max-w-full rounded-lg bg-raised p-1"
      role="group"
      aria-label={language === 'fi' ? 'Pelimuoto' : 'Game mode'}
    >
      {items.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={mode === o.value}
          className={`px-4 py-2 rounded-md text-xs font-semibold transition-all min-h-[40px] ${
            mode === o.value ? 'bg-chalk text-ink' : 'text-stone-300 hover:text-chalk'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
