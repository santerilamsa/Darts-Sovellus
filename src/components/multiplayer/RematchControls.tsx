/** @file Verkkopelin uusintaottelu: isännälle nappi, muille ohje pysyä näkymässä. Yhteinen x01-, Cricket- ja harjoitushuoneille. */

import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';

interface RematchControlsProps {
  // Vain isäntä voi aloittaa uusinnan (huone palaa odotustilaan, ks. FirestoreService.rematch*).
  isHost: boolean;
  onRematch: () => Promise<void>;
  language?: 'fi' | 'en';
}

/** Isännän uusintanappi tai muiden pelaajien ohje. */
export const RematchControls: React.FC<RematchControlsProps> = ({ isHost, onRematch, language = 'fi' }) => {
  const isFi = language === 'fi';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isHost) {
    return (
      <p className="text-xs text-stone-400 text-center" data-testid="rematch-hint">
        {isFi
          ? 'Isäntä voi aloittaa uusintaottelun. Pysy tässä näkymässä, niin pääset mukaan.'
          : 'The host can start a rematch. Stay on this screen to join it.'}
      </p>
    );
  }

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      await onRematch();
    } catch (err) {
      console.error(err);
      setError(isFi ? 'Uusinnan aloitus epäonnistui. Yritä uudelleen.' : 'Could not start the rematch. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={start}
        disabled={busy}
        data-testid="rematch-button"
        className="w-full py-3.5 px-4 rounded-lg font-semibold bg-accent text-ink hover:opacity-90 disabled:opacity-50 min-h-[48px] flex items-center justify-center gap-2"
      >
        <RotateCcw className="w-4 h-4" />
        {isFi ? 'Uusintaottelu' : 'Rematch'}
      </button>
      <p className="text-[11px] text-stone-500 text-center">
        {isFi
          ? 'Huone palaa odotustilaan samoilla asetuksilla. Huoneessa olevat pelaajat liittyvät mukaan.'
          : 'The room returns to the lobby with the same settings. Players still in the room rejoin.'}
      </p>
      {error && <p className="text-xs text-red-300 text-center">{error}</p>}
    </div>
  );
};
