/** @file Edits and validates a bounded numeric setting before committing it. Code provenance requires author verification. */

// [A] Numeerisen asetuksen rivi. Arvo tallennetaan vasta, kun kentästä poistutaan tai painetaan Enter,
// jotta esim. luvun "20" kirjoittaminen ei rajaudu kesken kirjoituksen minimiarvoon.
import React, { useEffect, useState } from 'react';
import { clampInt } from '../../engine/settings';

interface NumberSettingRowProps {
  id: string;
  label: string;
  help: string;
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
}

/** Edits and validates a bounded numeric setting before committing it.  @remarks Code provenance requires author verification. */
export const NumberSettingRow: React.FC<NumberSettingRowProps> = ({ id, label, help, value, min, max, onCommit }) => {
  const [draft, setDraft] = useState(String(value));

  // Päivitetään luonnos, jos arvo muuttuu muualta (esim. asetukset ladataan pilvestä).
  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  /** Validates the edited number before sending it to the parent setting.  @remarks Code provenance requires author verification. */
  const commit = () => {
    const next = clampInt(draft, min, max, value);
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium text-chalk block">
          {label}
        </label>
        <div className="text-xs text-stone-400">
          {help} ({min}–{max})
        </div>
      </div>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
        }}
        className="w-24 shrink-0 bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-sm font-medium text-chalk text-center focus:outline-none focus:border-stone-400 min-h-[44px]"
      />
    </div>
  );
};
