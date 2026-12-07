/** @file Valitsin enintään kolmelle suosikkituplalle (D20–D1 ja Bull) tärkeysjärjestyksessä. */

import React from 'react';
import { BULL_DOUBLE, MAX_PREFERRED_DOUBLES, preferredDoubleLabel } from '../../engine/settings';

interface PreferredDoublesPickerProps {
  value: number[];
  onChange: (doubles: number[]) => void;
  isFi: boolean;
  // Ryhmän nimen sisältävän elementin id.
  labelledBy: string;
}

// Taulun tuplat suurimmasta pienimpään ja lopuksi Bull.
const OPTIONS = [...Array.from({ length: 20 }, (_, i) => 20 - i), BULL_DOUBLE];

/** Napautus lisää tuplan listan loppuun tai poistaa sen; merkki kertoo tärkeysjärjestyksen. */
export const PreferredDoublesPicker: React.FC<PreferredDoublesPickerProps> = ({ value, onChange, isFi, labelledBy }) => {
  const isFull = value.length >= MAX_PREFERRED_DOUBLES;

  const toggle = (double: number) => {
    if (value.includes(double)) onChange(value.filter((d) => d !== double));
    else if (!isFull) onChange([...value, double]);
  };

  return (
    <div className="w-full">
      <div role="group" aria-labelledby={labelledBy} className="grid grid-cols-7 gap-1.5">
        {OPTIONS.map((double) => {
          const rank = value.indexOf(double) + 1;
          const label = preferredDoubleLabel(double);
          return (
            <button
              key={double}
              type="button"
              onClick={() => toggle(double)}
              disabled={rank === 0 && isFull}
              aria-pressed={rank > 0}
              aria-label={rank > 0 ? `${label}, ${isFi ? 'sija' : 'priority'} ${rank}` : label}
              className={`relative rounded-lg text-xs font-semibold min-h-[40px] border transition-colors disabled:opacity-40 ${
                rank > 0
                  ? 'bg-chalk text-ink border-chalk'
                  : 'bg-raised border-line-strong text-stone-300 hover:bg-raised-2'
              }`}
            >
              {label}
              {rank > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-accent text-ink text-[9px] font-bold flex items-center justify-center"
                >
                  {rank}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="flex items-start justify-between gap-3 mt-2">
        <div className="text-[11px] text-stone-400 space-y-0.5">
          <p>
            {value.length === 0
              ? isFi
                ? `Ei suosikkia. Voit valita enintään ${MAX_PREFERRED_DOUBLES} tuplaa.`
                : `No preference. You can pick up to ${MAX_PREFERRED_DOUBLES} doubles.`
              : `${isFi ? 'Järjestys' : 'Order'}: ${value.map(preferredDoubleLabel).join(', ')}`}
          </p>
          <p>
            {isFi
              ? 'Lopetusehdotukset päättyvät suosikkituplaan, kun se on mahdollista.'
              : 'Checkout suggestions end on a preferred double when possible.'}
          </p>
        </div>
        {value.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[11px] font-medium text-stone-300 underline underline-offset-2 hover:text-chalk shrink-0 min-h-[24px]"
          >
            {isFi ? 'Tyhjennä' : 'Clear'}
          </button>
        )}
      </div>
    </div>
  );
};
