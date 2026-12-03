/** @file Valitsin enintään kolmelle suosikkituplalle tärkeysjärjestyksessä. */

import React from 'react';
import { MAX_PREFERRED_DOUBLES } from '../../engine/settings';

interface PreferredDoublesPickerProps {
  value: number[];
  onChange: (doubles: number[]) => void;
  isFi: boolean;
  // Ryhmän nimen sisältävän elementin id.
  labelledBy: string;
}

/** Napautus lisää tuplan listan loppuun tai poistaa sen; numero kertoo tärkeysjärjestyksen. */
export const PreferredDoublesPicker: React.FC<PreferredDoublesPickerProps> = ({ value, onChange, isFi, labelledBy }) => {
  const isFull = value.length >= MAX_PREFERRED_DOUBLES;

  const toggle = (double: number) => {
    if (value.includes(double)) onChange(value.filter((d) => d !== double));
    else if (!isFull) onChange([...value, double]);
  };

  return (
    <div className="w-full">
      <div role="group" aria-labelledby={labelledBy} className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
        {Array.from({ length: 20 }, (_, i) => i + 1).map((double) => {
          const rank = value.indexOf(double) + 1;
          return (
            <button
              key={double}
              type="button"
              onClick={() => toggle(double)}
              disabled={rank === 0 && isFull}
              aria-pressed={rank > 0}
              aria-label={rank > 0 ? `D${double}, ${isFi ? 'sija' : 'priority'} ${rank}` : `D${double}`}
              className={`relative rounded-lg text-sm font-medium font-mono min-h-[44px] transition-colors disabled:opacity-40 ${
                rank > 0 ? 'bg-chalk text-ink' : 'bg-raised text-stone-300 hover:bg-raised-2'
              }`}
            >
              D{double}
              {rank > 0 && value.length > 1 && (
                <span aria-hidden="true" className="absolute top-0.5 right-1 text-[9px] font-bold">
                  {rank}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-stone-400 mt-1.5">
        {value.length === 0
          ? isFi
            ? `Ei suosikkia. Voit valita enintään ${MAX_PREFERRED_DOUBLES} tuplaa.`
            : `No preference. You can pick up to ${MAX_PREFERRED_DOUBLES} doubles.`
          : `${isFi ? 'Tärkeysjärjestys' : 'Priority'}: ${value.map((d) => `D${d}`).join(', ')}`}
      </p>
    </div>
  );
};
