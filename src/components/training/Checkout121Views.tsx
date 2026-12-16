/** @file 121-lopetusharjoituksen näkymät: peli, lopputulos ja historia. */

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Flag, Play, RotateCcw, Trophy, X } from 'lucide-react';
import { Checkout121State } from '../../types/darts';
import {
  CHECKOUT121_MAX_ATTEMPTS,
  checkout121Attempt,
  checkout121Finish,
  checkout121Highest,
  checkout121Successes,
  checkout121Undo
} from '../../engine/checkout121';
import { useWakeLock } from '../../hooks/useWakeLock';

/** Korkein katkaistu luku annetuista peleistä, tai null. */
export function bestCheckout121(games: Checkout121State[]): number | null {
  return games.reduce<number | null>((max, g) => {
    const h = checkout121Highest(g);
    return h !== null && (max === null || h > max) ? h : max;
  }, null);
}

/** Viimeisimmät 121-tulokset. */
export const Checkout121HistoryList: React.FC<{ history: Checkout121State[]; isFi: boolean }> = ({ history, isFi }) => (
  <div className="bg-panel border border-line rounded-xl p-5">
    <h3 className="eyebrow mb-3">{isFi ? 'Viimeisimmät 121-pelit' : 'Recent 121 games'}</h3>
    <ul className="divide-y divide-line">
      {history.slice(0, 10).map((g) => (
        <li key={g.id} className="flex items-center justify-between py-2 text-sm text-stone-300">
          <span className="text-stone-400 text-xs">
            {new Date(g.finishedAt ?? g.updatedAt).toLocaleDateString(isFi ? 'fi-FI' : 'en-GB')}
          </span>
          <span className="text-xs">
            {checkout121Successes(g)} / {g.attempts.length} {isFi ? 'onnistui' : 'made'}
          </span>
          <strong className="font-mono">{checkout121Highest(g) ?? '–'}</strong>
        </li>
      ))}
    </ul>
  </div>
);

/** Yritykset uusin ensin. */
const Checkout121AttemptTable: React.FC<{ state: Checkout121State; isFi: boolean }> = ({ state, isFi }) => (
  <div className="bg-panel border border-line rounded-xl p-4">
    <h3 className="eyebrow mb-2">{isFi ? 'Yritykset' : 'Attempts'}</h3>
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-stone-500 text-left">
          <th className="font-medium py-1">#</th>
          <th className="font-medium py-1">{isFi ? 'Luku' : 'Number'}</th>
          <th className="font-medium py-1 text-right">{isFi ? 'Tulos' : 'Result'}</th>
        </tr>
      </thead>
      <tbody>
        {state.attempts
          .map((a, i) => ({ a, i }))
          .reverse()
          .map(({ a, i }) => (
            <tr key={i} className="border-t border-line">
              <td className="py-1.5 font-mono text-stone-400">{i + 1}</td>
              <td className="py-1.5 font-mono text-stone-200">{a.target}</td>
              <td className={`py-1.5 text-right ${a.success ? 'text-accent' : 'text-red-300'}`}>
                {a.success
                  ? `${a.darts} ${isFi ? 'tikkaa' : a.darts === 1 ? 'dart' : 'darts'}`
                  : isFi
                    ? 'Ohi'
                    : 'Missed'}
              </td>
            </tr>
          ))}
      </tbody>
    </table>
  </div>
);

interface Checkout121GameProps {
  state: Checkout121State;
  isFi: boolean;
  inputBlocked: boolean;
  onUpdate: (next: Checkout121State) => void;
  onAbandon: () => void;
}

/** Käynnissä oleva 121-harjoitus: yritys onnistui (1-3 tikalla) tai ei. */
export const Checkout121Game: React.FC<Checkout121GameProps> = ({ state, isFi, inputBlocked, onUpdate, onAbandon }) => {
  useWakeLock(!state.isFinished);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const canUndo = state.attempts.length > 0;

  // Näppäimistö: 1/2/3/Enter = onnistui (aina kolmella tikalla), 0/H = ei onnistunut, Backspace = kumoa.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirmAbandon || inputBlocked || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      const key = e.key.toLowerCase();
      if (key === '1' || key === '2' || key === '3' || key === 'enter') onUpdate(checkout121Attempt(state, 3));
      else if (key === '0' || key === 'h' || key === 'm') onUpdate(checkout121Attempt(state, null));
      else if (key === 'backspace' && canUndo) onUpdate(checkout121Undo(state));
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, onUpdate, confirmAbandon, inputBlocked, canUndo]);

  const successes = checkout121Successes(state);

  return (
    <div className="w-full max-w-3xl mx-auto space-y-3">
      {confirmAbandon && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-panel border border-line rounded-xl max-w-sm w-full p-5 space-y-4">
            <h2 className="text-lg font-semibold text-chalk">{isFi ? 'Lopetetaanko harjoitus?' : 'End this practice?'}</h2>
            <p className="text-sm text-stone-400">
              {state.attempts.length > 0
                ? isFi
                  ? 'Voit tallentaa tähänastisen tuloksen tai hylätä pelin.'
                  : 'You can save the result so far or discard the game.'
                : isFi
                  ? 'Keskeneräistä peliä ei tallenneta.'
                  : 'The unfinished game will not be saved.'}
            </p>
            <div className="flex flex-wrap gap-2 justify-end">
              <button
                type="button"
                onClick={() => setConfirmAbandon(false)}
                className="px-4 py-2.5 rounded-lg text-sm font-medium bg-raised text-stone-300 hover:text-chalk min-h-[44px]"
              >
                {isFi ? 'Jatka peliä' : 'Keep playing'}
              </button>
              {state.attempts.length > 0 && (
                <button
                  type="button"
                  onClick={() => onUpdate(checkout121Finish(state))}
                  className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-chalk text-ink min-h-[44px]"
                >
                  {isFi ? 'Tallenna tulos' : 'Save result'}
                </button>
              )}
              <button
                type="button"
                onClick={onAbandon}
                className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-red-950/60 text-red-200 border border-red-500/40 hover:bg-red-900/60 min-h-[44px]"
              >
                {isFi ? 'Hylkää' : 'Discard'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between bg-panel border border-line rounded-lg px-3 py-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-chalk shrink-0">121</span>
          <span className="text-xs text-stone-400 truncate">{state.playerName}</span>
        </div>
        <button
          type="button"
          onClick={() => setConfirmAbandon(true)}
          className="px-3 py-2.5 rounded-lg border border-line bg-raised text-stone-300 hover:text-red-300 hover:border-red-500/40 transition-colors min-h-[44px] flex items-center gap-1.5 text-xs font-medium"
        >
          <Flag className="w-4 h-4" />
          {isFi ? 'Lopeta' : 'End'}
        </button>
      </div>

      <div className="relative overflow-hidden rounded-2xl bg-panel border border-line p-5 text-center space-y-3">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent opacity-60" aria-hidden="true" />
        <div className="flex justify-between text-xs text-stone-400">
          <span>
            {isFi ? 'Yritys' : 'Attempt'} {state.attempts.length + 1} / {CHECKOUT121_MAX_ATTEMPTS}
          </span>
          <span>
            {isFi ? 'Onnistuneet' : 'Made'} {successes}
          </span>
        </div>
        <div>
          <div className="eyebrow">{isFi ? 'Katkaise kolmella tikalla' : 'Check out in three darts'}</div>
          <div
            className="text-6xl sm:text-7xl font-bold text-accent font-mono"
            aria-live="polite"
            data-testid="checkout121-target"
          >
            {state.target}
          </div>
        </div>
      </div>

      {/* [AI] 121 tai enemmän vaatii aina kolme tikkaa, joten valittavana on vain onnistui / ei onnistunut. */}
      <button
        type="button"
        onClick={() => onUpdate(checkout121Attempt(state, 3))}
        data-testid="checkout121-success"
        className="w-full py-4 rounded-xl font-semibold bg-accent/20 border border-accent/50 text-accent hover:bg-accent/30 transition-colors min-h-[64px] flex items-center justify-center gap-1.5"
      >
        <Check className="w-5 h-5" />
        {isFi ? 'Onnistui' : 'Checked out'}
      </button>
      <button
        type="button"
        onClick={() => onUpdate(checkout121Attempt(state, null))}
        className="w-full py-4 rounded-xl font-semibold bg-raised border border-line-strong text-stone-200 hover:bg-raised-2 transition-colors min-h-[56px] flex items-center justify-center gap-2"
      >
        <X className="w-5 h-5" />
        {isFi ? 'Ei onnistunut' : 'Missed'}
      </button>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onUpdate(checkout121Undo(state))}
          disabled={!canUndo}
          className="ml-auto px-3 py-2 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk disabled:opacity-40 min-h-[44px] flex items-center gap-1.5"
        >
          <RotateCcw className="w-4 h-4" />
          {isFi ? 'Kumoa' : 'Undo'}
        </button>
      </div>
      <p className="hidden md:block text-[11px] text-stone-500">
        {isFi
          ? 'Näppäimet: Enter tai 1–3 = onnistui, 0 tai H = ei onnistunut, Backspace = kumoa.'
          : 'Keys: Enter or 1–3 = checked out, 0 or H = missed, Backspace = undo.'}
      </p>

      {state.attempts.length > 0 && <Checkout121AttemptTable state={state} isFi={isFi} />}
    </div>
  );
};

interface Checkout121ResultProps {
  state: Checkout121State;
  history: Checkout121State[];
  isFi: boolean;
  onPlayAgain: () => void;
  onUndo: () => void;
  onClose: () => void;
}

/** Päättyneen 121-pelin lopputulos. */
export const Checkout121Result: React.FC<Checkout121ResultProps> = ({
  state,
  history,
  isFi,
  onPlayAgain,
  onUndo,
  onClose
}) => {
  const highest = checkout121Highest(state);
  const successes = checkout121Successes(state);
  const previousBest = bestCheckout121(history.filter((g) => g.id !== state.id));
  const isPersonalBest = highest !== null && (previousBest === null || highest > previousBest);

  return (
    <div className="w-full max-w-3xl mx-auto space-y-4">
      <div className="bg-panel border border-line rounded-2xl p-6 text-center space-y-3">
        <div className="eyebrow">121 · {isFi ? 'Lopputulos' : 'Final result'}</div>
        <div className="text-6xl font-bold font-mono text-chalk" data-testid="checkout121-final">
          {highest ?? '–'}
        </div>
        <p className="text-sm text-stone-300">{isFi ? 'Korkein katkaistu luku' : 'Highest checkout reached'}</p>
        {isPersonalBest && (
          <p className="text-sm text-accent flex items-center justify-center gap-1.5">
            <Trophy className="w-4 h-4" />
            {isFi ? 'Uusi ennätys!' : 'New personal best!'}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 pt-2 text-sm">
          <div className="bg-raised rounded-lg p-2">
            <div className="text-xs text-stone-400">{isFi ? 'Onnistuneet' : 'Made'}</div>
            <div className="font-mono text-chalk">
              {successes} / {state.attempts.length}
            </div>
          </div>
          <div className="bg-raised rounded-lg p-2">
            <div className="text-xs text-stone-400">{isFi ? 'Onnistumis-%' : 'Success %'}</div>
            <div className="font-mono text-chalk">
              {state.attempts.length > 0 ? Math.round((successes / state.attempts.length) * 100) : 0} %
            </div>
          </div>
        </div>
        {previousBest !== null && (
          <p className="text-[11px] text-stone-500">
            {isFi ? 'Aiempi paras' : 'Previous best'} {previousBest}
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={onUndo}
            className="px-4 py-2.5 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk min-h-[44px] flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            {isFi ? 'Kumoa viimeinen yritys' : 'Undo last attempt'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk min-h-[44px] flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            {isFi ? 'Harjoituksiin' : 'Back to training'}
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="px-5 py-2.5 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink min-h-[44px] flex items-center gap-1.5"
          >
            <Play className="w-4 h-4 fill-ink" />
            {isFi ? 'Pelaa uudelleen' : 'Play again'}
          </button>
        </div>
      </div>
      <Checkout121AttemptTable state={state} isFi={isFi} />
    </div>
  );
};
