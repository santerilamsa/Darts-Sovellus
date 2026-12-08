/** @file Verkkopelin luovutus: tiedot luovuttaneista, aikakatkaisun merkintä ja luovutuksen vahvistus. */

import React, { useEffect, useState } from 'react';
import { Flag, Clock } from 'lucide-react';
import { Player } from '../../types/darts';
import { FORFEIT_TIMEOUT_MS } from '../../engine/forfeit';

interface ForfeitBarProps {
  players: Player[];
  forfeitedPlayerIds?: string[];
  activePlayerId?: string;
  myId?: string;
  // Palvelimen aika viimeisimmästä pelitoiminnosta (Firestore Timestamp).
  lastActionAt?: { toMillis: () => number } | null;
  isPlaying: boolean;
  onClaimTimeout: () => Promise<void>;
  language?: 'fi' | 'en';
}

/** Näyttää luovuttaneet pelaajat ja mahdollisuuden merkitä 5 minuuttia heittämättä ollut pelaaja luovuttaneeksi. */
export const ForfeitBar: React.FC<ForfeitBarProps> = ({
  players,
  forfeitedPlayerIds,
  activePlayerId,
  myId,
  lastActionAt,
  isPlaying,
  onClaimTimeout,
  language = 'fi'
}) => {
  const isFi = language === 'fi';
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Kello päivittyy, jotta aikakatkaisun painike tulee näkyviin ilman uutta heittoa.
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [isPlaying]);

  const forfeited = players.filter((p) => forfeitedPlayerIds?.includes(p.id));
  const iForfeited = !!myId && !!forfeitedPlayerIds?.includes(myId);
  const iPlay = !!myId && players.some((p) => p.id === myId);
  const activePlayer = players.find((p) => p.id === activePlayerId);
  const lastMs = lastActionAt?.toMillis?.();
  const idleMs = lastMs ? now - lastMs : 0;
  const canClaim =
    isPlaying && iPlay && !iForfeited && !!activePlayer && activePlayer.id !== myId && !!lastMs && idleMs >= FORFEIT_TIMEOUT_MS;

  if (forfeited.length === 0 && !canClaim) return null;

  const claim = async () => {
    setBusy(true);
    setError(null);
    try {
      await onClaimTimeout();
    } catch (err) {
      console.warn('Luovutuksen merkintä epäonnistui:', err);
      setError(isFi ? 'Merkintä epäonnistui. Yritä hetken päästä uudelleen.' : 'Could not mark the forfeit. Try again shortly.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto mb-3 px-3 py-2 rounded-lg bg-panel border border-line text-xs space-y-2" data-testid="forfeit-bar">
      {forfeited.length > 0 && (
        <div className="flex items-center gap-2 text-stone-300">
          <Flag className="w-3.5 h-3.5 text-stone-500 shrink-0" />
          <span>
            {iForfeited
              ? isFi
                ? 'Sinut on merkitty luovuttaneeksi. Voit poistua huoneesta.'
                : 'You have forfeited. You can leave the room.'
              : `${forfeited.map((p) => p.name).join(', ')} ${isFi ? 'luovutti.' : 'forfeited.'}`}
          </span>
        </div>
      )}
      {canClaim && activePlayer && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-stone-300">
            <Clock className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            <span>
              {isFi
                ? `${activePlayer.name} ei ole heittänyt 5 minuuttiin.`
                : `${activePlayer.name} has not thrown for 5 minutes.`}
            </span>
          </div>
          <button
            type="button"
            onClick={claim}
            disabled={busy}
            className="px-3 py-2 rounded-lg font-medium bg-raised text-chalk hover:bg-raised-2 disabled:opacity-50 min-h-[40px]"
          >
            {isFi ? 'Merkitse luovuttaneeksi' : 'Mark as forfeited'}
          </button>
        </div>
      )}
      {error && <div className="text-red-300">{error}</div>}
    </div>
  );
};

interface ForfeitConfirmProps {
  open: boolean;
  // Jääkö peli muille (3+ pelaajaa) vai päättyykö se vastustajan voittoon.
  othersContinue: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  language?: 'fi' | 'en';
}

/** Vahvistus ennen kesken olevasta verkko-ottelusta poistumista: poistuminen on luovutus. */
export const ForfeitConfirm: React.FC<ForfeitConfirmProps> = ({ open, othersContinue, busy, onConfirm, onCancel, language = 'fi' }) => {
  if (!open) return null;
  const isFi = language === 'fi';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-sm bg-panel border border-line rounded-xl p-5 space-y-4">
        <h3 className="text-base font-semibold text-chalk">{isFi ? 'Luovutetaanko ottelu?' : 'Forfeit the match?'}</h3>
        <p className="text-sm text-stone-300">
          {othersContinue
            ? isFi
              ? 'Poistuminen kesken ottelun on luovutus. Peli jatkuu muilla pelaajilla, ja sinulle kirjataan tappio.'
              : 'Leaving during the match is a forfeit. The others continue, and you get a loss.'
            : isFi
              ? 'Poistuminen kesken ottelun on luovutus. Vastustaja voittaa ottelun, ja sinulle kirjataan tappio.'
              : 'Leaving during the match is a forfeit. Your opponent wins the match, and you get a loss.'}
        </p>
        <div className="flex gap-2 justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-lg text-sm font-medium bg-raised text-stone-300 hover:text-chalk min-h-[44px]"
          >
            {isFi ? 'Jatka peliä' : 'Keep playing'}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-red-950/60 text-red-200 border border-red-500/40 hover:bg-red-900/60 disabled:opacity-50 min-h-[44px]"
          >
            {isFi ? 'Luovuta ja poistu' : 'Forfeit and leave'}
          </button>
        </div>
      </div>
    </div>
  );
};
