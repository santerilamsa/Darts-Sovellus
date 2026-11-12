// [AI] Numeerisen asetuksen rivi. Arvo tallennetaan vasta, kun kentästä poistutaan tai painetaan Enter,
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

export const NumberSettingRow: React.FC<NumberSettingRowProps> = ({ id, label, help, value, min, max, onCommit }) => {
  const [draft, setDraft] = useState(String(value));

  // Päivitetään luonnos, jos arvo muuttuu muualta (esim. asetukset ladataan pilvestä).
  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const next = clampInt(draft, min, max, value);
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-bold text-white block">
          {label}
        </label>
        <div className="text-xs text-zinc-400">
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
        className="w-24 shrink-0 bg-[#182030] border border-[#222E44] rounded-xl px-3 py-2.5 text-sm font-bold text-white text-center focus:outline-none focus:border-[#00C896] min-h-[44px]"
      />
    </div>
  );
};
