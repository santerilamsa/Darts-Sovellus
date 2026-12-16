/** @file Around the Clock- ja Catch 40 -harjoitusten näkymät: peli, lopputulos ja historia. */

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Flag, Play, RotateCcw, Trophy, X } from 'lucide-react';
import { AtcState, Catch40State } from '../../types/darts';
import {
  atcBestDarts,
  atcCurrentTarget,
  atcFinish,
  atcSummary,
  atcTargetLabel,
  atcThrow,
  atcUndo,
  getAtcTargets
} from '../../engine/atc';
import {
  CATCH40_COUNT,
  catch40Attempt,
  catch40Best,
  catch40CanFinish,
  catch40Finish,
  catch40Successes,
  catch40Target,
  catch40Undo
} from '../../engine/catch40';
import { getCheckoutRoute } from '../../engine/checkouts';
import { useWakeLock } from '../../hooks/useWakeLock';

export const dateOf = (ms: number, isFi: boolean) => new Date(ms).toLocaleDateString(isFi ? 'fi-FI' : 'en-GB');

/** Näppäinoikotie ei saa laueta kirjoituskentistä. */
export const isTypingTarget = (e: KeyboardEvent): boolean => {
  const el = e.target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
};

interface EndDialogProps {
  isFi: boolean;
  canSave: boolean;
  onKeep: () => void;
  onSave: () => void;
  onDiscard: () => void;
}

/** "Lopetetaanko harjoitus?" -ikkuna: jatka, tallenna tähänastinen tulos tai hylkää. */
export const EndDialog: React.FC<EndDialogProps> = ({ isFi, canSave, onKeep, onSave, onDiscard }) => (
  <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" role="dialog" aria-modal="true">
    <div className="bg-panel border border-line rounded-xl max-w-sm w-full p-5 space-y-4">
      <h2 className="text-lg font-semibold text-chalk">{isFi ? 'Lopetetaanko harjoitus?' : 'End this practice?'}</h2>
      <p className="text-sm text-stone-400">
        {canSave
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
          onClick={onKeep}
          className="px-4 py-2.5 rounded-lg text-sm font-medium bg-raised text-stone-300 hover:text-chalk min-h-[44px]"
        >
          {isFi ? 'Jatka peliä' : 'Keep playing'}
        </button>
        {canSave && (
          <button
            type="button"
            onClick={onSave}
            className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-chalk text-ink min-h-[44px]"
          >
            {isFi ? 'Tallenna tulos' : 'Save result'}
          </button>
        )}
        <button
          type="button"
          onClick={onDiscard}
          className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-red-950/60 text-red-200 border border-red-500/40 hover:bg-red-900/60 min-h-[44px]"
        >
          {isFi ? 'Hylkää' : 'Discard'}
        </button>
      </div>
    </div>
  </div>
);

interface ResultActionsProps {
  isFi: boolean;
  undoLabel: string;
  onUndo: () => void;
  onClose: () => void;
  onPlayAgain: () => void;
}

/** Lopputuloksen kolme painiketta: kumoa, takaisin, pelaa uudelleen. */
export const ResultActions: React.FC<ResultActionsProps> = ({ isFi, undoLabel, onUndo, onClose, onPlayAgain }) => (
  <div className="flex flex-wrap justify-center gap-2 pt-2">
    <button
      type="button"
      onClick={onUndo}
      className="px-4 py-2.5 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk min-h-[44px] flex items-center gap-1.5"
    >
      <RotateCcw className="w-4 h-4" />
      {undoLabel}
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
);

// ---------------------------------------------------------------------------
// Around the Clock
// ---------------------------------------------------------------------------

/** Viimeisimmät Around the Clock -tulokset. */
export const AtcHistoryList: React.FC<{ history: AtcState[]; isFi: boolean }> = ({ history, isFi }) => (
  <div className="bg-panel border border-line rounded-xl p-5">
    <h3 className="eyebrow mb-3">{isFi ? 'Viimeisimmät Around the Clock -pelit' : 'Recent Around the Clock games'}</h3>
    <ul className="divide-y divide-line">
      {history.slice(0, 10).map((g) => {
        const sum = atcSummary(g);
        return (
          <li key={g.id} className="flex items-center justify-between py-2 text-sm text-stone-300">
            <span className="text-stone-400 text-xs">{dateOf(g.finishedAt ?? g.updatedAt, isFi)}</span>
            <span className="text-xs">
              {g.completed ? (isFi ? 'Läpi' : 'Completed') : `${sum.reached} / ${sum.total}`}
              {g.includeBull ? ' · Bull' : ''}
            </span>
            <strong className="font-mono">
              {sum.darts} {isFi ? 'tikkaa' : 'darts'}
            </strong>
          </li>
        );
      })}
    </ul>
  </div>
);

interface AtcGameProps {
  state: AtcState;
  isFi: boolean;
  inputBlocked: boolean;
  onUpdate: (next: AtcState) => void;
  onAbandon: () => void;
  // Verkkopeli: ei kumoamista eikä kesken lopettamista (säännöt sallivat vain etenevät tikat).
  online?: boolean;
  // Lisäsisältö otsikon alla (esim. vastustajien tilanne).
  extra?: React.ReactNode;
}

/** Käynnissä oleva Around the Clock: osuma tai huti nykyiseen kohteeseen. */
export const AtcGame: React.FC<AtcGameProps> = ({ state, isFi, inputBlocked, onUpdate, onAbandon, online = false, extra }) => {
  useWakeLock(!state.isFinished);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const target = atcCurrentTarget(state);
  const targets = getAtcTargets(state.includeBull);
  const sum = atcSummary(state);
  const canUndo = !online && state.darts.length > 0;

  // Näppäimistö: H/1 = osuma, M/0 = huti, Backspace = kumoa.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirmEnd || inputBlocked || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e)) return;
      const key = e.key.toLowerCase();
      if (key === 'h' || key === '1') onUpdate(atcThrow(state, true));
      else if (key === 'm' || key === '0') onUpdate(atcThrow(state, false));
      else if (key === 'backspace' && canUndo) onUpdate(atcUndo(state));
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, onUpdate, confirmEnd, inputBlocked, canUndo]);

  return (
    <div className="w-full max-w-3xl mx-auto space-y-3">
      {confirmEnd && (
        <EndDialog
          isFi={isFi}
          canSave={state.darts.length > 0}
          onKeep={() => setConfirmEnd(false)}
          onSave={() => onUpdate(atcFinish(state))}
          onDiscard={onAbandon}
        />
      )}

      <div className="flex items-center justify-between bg-panel border border-line rounded-lg px-3 py-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-chalk shrink-0">Around the Clock</span>
          <span className="text-xs text-stone-400 truncate">{state.playerName}</span>
        </div>
        {!online && (
          <button
            type="button"
            onClick={() => setConfirmEnd(true)}
            className="px-3 py-2.5 rounded-lg border border-line bg-raised text-stone-300 hover:text-red-300 hover:border-red-500/40 transition-colors min-h-[44px] flex items-center gap-1.5 text-xs font-medium"
          >
            <Flag className="w-4 h-4" />
            {isFi ? 'Lopeta' : 'End'}
          </button>
        )}
      </div>

      {extra}

      <div className="relative overflow-hidden rounded-2xl bg-panel border border-line p-5 text-center space-y-3">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent opacity-60" aria-hidden="true" />
        <div className="flex justify-between text-xs text-stone-400">
          <span>
            {isFi ? 'Tikkoja' : 'Darts'} {sum.darts}
          </span>
          <span>
            {sum.reached} / {sum.total}
          </span>
        </div>
        <div>
          <div className="eyebrow">{isFi ? 'Osu kohteeseen' : 'Hit the target'}</div>
          <div className="text-7xl font-bold text-accent font-mono" aria-live="polite" data-testid="atc-target">
            {target === null ? '–' : atcTargetLabel(target)}
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-1.5 pt-1">
          {targets.map((t, i) => (
            <span
              key={t}
              className={`w-7 h-7 rounded-full border text-[11px] flex items-center justify-center font-mono ${
                i < sum.reached
                  ? 'border-accent bg-accent/15 text-accent'
                  : i === sum.reached
                    ? 'border-chalk text-chalk'
                    : 'border-line-strong text-stone-600'
              }`}
            >
              {atcTargetLabel(t)}
            </span>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onUpdate(atcThrow(state, true))}
          className="py-5 rounded-xl font-semibold text-lg bg-accent/20 border border-accent/50 text-accent hover:bg-accent/30 transition-colors min-h-[64px] flex items-center justify-center gap-2"
        >
          <Check className="w-5 h-5" />
          {isFi ? 'Osuma' : 'Hit'}
        </button>
        <button
          type="button"
          onClick={() => onUpdate(atcThrow(state, false))}
          className="py-5 rounded-xl font-semibold text-lg bg-raised border border-line-strong text-stone-200 hover:bg-raised-2 transition-colors min-h-[64px] flex items-center justify-center gap-2"
        >
          <X className="w-5 h-5" />
          {isFi ? 'Huti' : 'Miss'}
        </button>
      </div>

      {!online && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdate(atcUndo(state))}
            disabled={!canUndo}
            className="ml-auto px-3 py-2 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk disabled:opacity-40 min-h-[44px] flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            {isFi ? 'Kumoa' : 'Undo'}
          </button>
        </div>
      )}
      <p className="hidden md:block text-[11px] text-stone-500">
        {online
          ? isFi
            ? 'Näppäimet: H tai 1 = osuma, M tai 0 = huti. Verkkopelissä tikkaa ei voi kumota.'
            : 'Keys: H or 1 = hit, M or 0 = miss. Darts cannot be undone in online games.'
          : isFi
            ? 'Näppäimet: H tai 1 = osuma, M tai 0 = huti, Backspace = kumoa.'
            : 'Keys: H or 1 = hit, M or 0 = miss, Backspace = undo.'}
      </p>
    </div>
  );
};

interface AtcResultProps {
  state: AtcState;
  history: AtcState[];
  isFi: boolean;
  onPlayAgain: () => void;
  onUndo: () => void;
  onClose: () => void;
}

/** Päättyneen Around the Clock -pelin lopputulos. */
export const AtcResult: React.FC<AtcResultProps> = ({ state, history, isFi, onPlayAgain, onUndo, onClose }) => {
  const sum = atcSummary(state);
  const previousBest = atcBestDarts(history.filter((g) => g.id !== state.id), state.includeBull);
  const isPersonalBest = state.completed === true && (previousBest === null || sum.darts < previousBest);

  return (
    <div className="w-full max-w-3xl mx-auto space-y-4">
      <div className="bg-panel border border-line rounded-2xl p-6 text-center space-y-3">
        <div className="eyebrow">Around the Clock · {isFi ? 'Lopputulos' : 'Final result'}</div>
        <div className="text-6xl font-bold font-mono text-chalk" data-testid="atc-final">
          {sum.darts}
        </div>
        <p className="text-sm text-stone-300">
          {state.completed
            ? isFi
              ? 'tikkaa kierrokseen'
              : 'darts to go around'
            : isFi
              ? `tikkaa, päästiin kohteeseen ${sum.reached} / ${sum.total}`
              : `darts, reached ${sum.reached} / ${sum.total}`}
        </p>
        {isPersonalBest && (
          <p className="text-sm text-accent flex items-center justify-center gap-1.5">
            <Trophy className="w-4 h-4" />
            {isFi ? 'Uusi ennätys!' : 'New personal best!'}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 pt-2 text-sm">
          <div className="bg-raised rounded-lg p-2">
            <div className="text-xs text-stone-400">{isFi ? 'Osumat' : 'Hits'}</div>
            <div className="font-mono text-chalk">{sum.hits}</div>
          </div>
          <div className="bg-raised rounded-lg p-2">
            <div className="text-xs text-stone-400">{isFi ? 'Osumaprosentti' : 'Hit rate'}</div>
            <div className="font-mono text-chalk">{sum.hitPercentage} %</div>
          </div>
        </div>
        {previousBest !== null && (
          <p className="text-[11px] text-stone-500">
            {isFi ? 'Aiempi paras' : 'Previous best'} {previousBest} {isFi ? 'tikkaa' : 'darts'}
          </p>
        )}
        <ResultActions
          isFi={isFi}
          undoLabel={isFi ? 'Kumoa viimeinen tikka' : 'Undo last dart'}
          onUndo={onUndo}
          onClose={onClose}
          onPlayAgain={onPlayAgain}
        />
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Catch 40
// ---------------------------------------------------------------------------

/** Viimeisimmät Catch 40 -tulokset. */
export const Catch40HistoryList: React.FC<{ history: Catch40State[]; isFi: boolean }> = ({ history, isFi }) => (
  <div className="bg-panel border border-line rounded-xl p-5">
    <h3 className="eyebrow mb-3">{isFi ? 'Viimeisimmät Catch 40 -pelit' : 'Recent Catch 40 games'}</h3>
    <ul className="divide-y divide-line">
      {history.slice(0, 10).map((g) => (
        <li key={g.id} className="flex items-center justify-between py-2 text-sm text-stone-300">
          <span className="text-stone-400 text-xs">{dateOf(g.finishedAt ?? g.updatedAt, isFi)}</span>
          <span className="text-xs">
            {g.attempts.length} / {CATCH40_COUNT} {isFi ? 'yritystä' : 'attempts'}
          </span>
          <strong className="font-mono">{catch40Successes(g)}</strong>
        </li>
      ))}
    </ul>
  </div>
);

/** Yritykset uusin ensin. */
const Catch40AttemptTable: React.FC<{ state: Catch40State; isFi: boolean }> = ({ state, isFi }) => (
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

interface Catch40GameProps {
  state: Catch40State;
  isFi: boolean;
  inputBlocked: boolean;
  onUpdate: (next: Catch40State) => void;
  onAbandon: () => void;
}

/** Käynnissä oleva Catch 40: yritys onnistui (2 tai 3 tikalla) tai ei. */
export const Catch40Game: React.FC<Catch40GameProps> = ({ state, isFi, inputBlocked, onUpdate, onAbandon }) => {
  useWakeLock(!state.isFinished);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const target = catch40Target(state);
  const canUndo = state.attempts.length > 0;
  const hint = target !== null ? getCheckoutRoute(target, 3, 'double_out') : null;

  // Näppäimistö: 2/3 = onnistui niin monella tikalla, 0/H = ei onnistunut, Backspace = kumoa.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirmEnd || inputBlocked || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e)) return;
      const key = e.key.toLowerCase();
      if ((key === '2' || key === '3') && target !== null && catch40CanFinish(target, Number(key) as 2 | 3))
        onUpdate(catch40Attempt(state, Number(key) as 2 | 3));
      else if (key === '0' || key === 'h' || key === 'm') onUpdate(catch40Attempt(state, null));
      else if (key === 'backspace' && canUndo) onUpdate(catch40Undo(state));
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, target, onUpdate, confirmEnd, inputBlocked, canUndo]);

  return (
    <div className="w-full max-w-3xl mx-auto space-y-3">
      {confirmEnd && (
        <EndDialog
          isFi={isFi}
          canSave={state.attempts.length > 0}
          onKeep={() => setConfirmEnd(false)}
          onSave={() => onUpdate(catch40Finish(state))}
          onDiscard={onAbandon}
        />
      )}

      <div className="flex items-center justify-between bg-panel border border-line rounded-lg px-3 py-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-chalk shrink-0">Catch 40</span>
          <span className="text-xs text-stone-400 truncate">{state.playerName}</span>
        </div>
        <button
          type="button"
          onClick={() => setConfirmEnd(true)}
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
            {isFi ? 'Yritys' : 'Attempt'} {state.attempts.length + 1} / {CATCH40_COUNT}
          </span>
          <span>
            {isFi ? 'Onnistuneet' : 'Made'} {catch40Successes(state)}
          </span>
        </div>
        <div>
          <div className="eyebrow">{isFi ? 'Katkaise kolmella tikalla' : 'Check out in three darts'}</div>
          <div className="text-6xl sm:text-7xl font-bold text-accent font-mono" aria-live="polite" data-testid="catch40-target">
            {target ?? '–'}
          </div>
          {hint && <div className="text-xs text-stone-500 mt-1 font-mono">{hint.darts.join(' · ')}</div>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {([2, 3] as const).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onUpdate(catch40Attempt(state, n))}
            disabled={target !== null && !catch40CanFinish(target, n)}
            className="py-4 rounded-xl font-semibold bg-accent/20 border border-accent/50 text-accent hover:bg-accent/30 disabled:opacity-40 disabled:hover:bg-accent/20 transition-colors min-h-[64px] flex items-center justify-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            {n} {isFi ? 'tikkaa' : 'darts'}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => onUpdate(catch40Attempt(state, null))}
        className="w-full py-4 rounded-xl font-semibold bg-raised border border-line-strong text-stone-200 hover:bg-raised-2 transition-colors min-h-[56px] flex items-center justify-center gap-2"
      >
        <X className="w-5 h-5" />
        {isFi ? 'Ei onnistunut' : 'Missed'}
      </button>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onUpdate(catch40Undo(state))}
          disabled={!canUndo}
          className="ml-auto px-3 py-2 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk disabled:opacity-40 min-h-[44px] flex items-center gap-1.5"
        >
          <RotateCcw className="w-4 h-4" />
          {isFi ? 'Kumoa' : 'Undo'}
        </button>
      </div>
      <p className="hidden md:block text-[11px] text-stone-500">
        {isFi
          ? 'Näppäimet: 2/3 = onnistui tikoilla, 0 tai H = ei onnistunut, Backspace = kumoa.'
          : 'Keys: 2/3 = made with that many darts, 0 or H = missed, Backspace = undo.'}
      </p>

      {state.attempts.length > 0 && <Catch40AttemptTable state={state} isFi={isFi} />}
    </div>
  );
};

interface Catch40ResultProps {
  state: Catch40State;
  history: Catch40State[];
  isFi: boolean;
  onPlayAgain: () => void;
  onUndo: () => void;
  onClose: () => void;
}

/** Päättyneen Catch 40 -pelin lopputulos. */
export const Catch40Result: React.FC<Catch40ResultProps> = ({ state, history, isFi, onPlayAgain, onUndo, onClose }) => {
  const successes = catch40Successes(state);
  const previousBest = catch40Best(history.filter((g) => g.id !== state.id));
  const isFull = state.attempts.length >= CATCH40_COUNT;
  const isPersonalBest = isFull && (previousBest === null || successes > previousBest);

  return (
    <div className="w-full max-w-3xl mx-auto space-y-4">
      <div className="bg-panel border border-line rounded-2xl p-6 text-center space-y-3">
        <div className="eyebrow">Catch 40 · {isFi ? 'Lopputulos' : 'Final result'}</div>
        <div className="text-6xl font-bold font-mono text-chalk" data-testid="catch40-final">
          {successes} / {state.attempts.length}
        </div>
        <p className="text-sm text-stone-300">{isFi ? 'Onnistunutta lopetusta' : 'Successful checkouts'}</p>
        {isPersonalBest && (
          <p className="text-sm text-accent flex items-center justify-center gap-1.5">
            <Trophy className="w-4 h-4" />
            {isFi ? 'Uusi ennätys!' : 'New personal best!'}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 pt-2 text-sm">
          <div className="bg-raised rounded-lg p-2">
            <div className="text-xs text-stone-400">{isFi ? 'Onnistumis-%' : 'Success %'}</div>
            <div className="font-mono text-chalk">
              {state.attempts.length > 0 ? Math.round((successes / state.attempts.length) * 100) : 0} %
            </div>
          </div>
          <div className="bg-raised rounded-lg p-2">
            <div className="text-xs text-stone-400">{isFi ? 'Kohteet' : 'Targets'}</div>
            <div className="font-mono text-chalk">
              {state.attempts[0]?.target ?? '–'}–{state.attempts[state.attempts.length - 1]?.target ?? '–'}
            </div>
          </div>
        </div>
        {previousBest !== null && (
          <p className="text-[11px] text-stone-500">
            {isFi ? 'Aiempi paras' : 'Previous best'} {previousBest} / {CATCH40_COUNT}
          </p>
        )}
        <ResultActions
          isFi={isFi}
          undoLabel={isFi ? 'Kumoa viimeinen yritys' : 'Undo last attempt'}
          onUndo={onUndo}
          onClose={onClose}
          onPlayAgain={onPlayAgain}
        />
      </div>
      <Catch40AttemptTable state={state} isFi={isFi} />
    </div>
  );
};
