/** @file Tuplatreenin näkymät: tuplien valinta, peli, tulos ja historia. */

import React, { useEffect, useState } from 'react';
import { Check, Flag, Play, RotateCcw, Trophy, X } from 'lucide-react';
import { DoublesDrillState } from '../../types/darts';
import {
  DRILL_ALL_TARGETS,
  DRILL_DARTS_PER_VISIT,
  drillBest,
  drillCurrentTarget,
  drillFinish,
  drillSummary,
  drillThrow,
  drillTotalDarts,
  drillUndo,
  drillVisits
} from '../../engine/doublesDrill';
import { bobs27TargetLabel as targetLabel } from '../../engine/bobs27';
import { useWakeLock } from '../../hooks/useWakeLock';
import { EndDialog, ResultActions, dateOf, isTypingTarget } from './AtcCatch40Views';

const TITLE = { fi: 'Tuplatreeni', en: 'Doubles drill' };
const title = (isFi: boolean) => TITLE[isFi ? 'fi' : 'en'];

interface DoublesDrillCardProps {
  isFi: boolean;
  selected: number[];
  // Analyysin heikot tuplat; tyhjä, jos niitä ei ole löytynyt.
  weak: number[];
  // Käyttäjä on muuttanut valintaa, joten sen voi palauttaa.
  customized: boolean;
  history: DoublesDrillState[];
  onToggle: (target: number) => void;
  onReset: () => void;
  onStart: () => void;
}

/** Valintakortti: treenattavat tuplat, oletuksena analyysin heikot. */
export const DoublesDrillCard: React.FC<DoublesDrillCardProps> = ({
  isFi,
  selected,
  weak,
  customized,
  history,
  onToggle,
  onReset,
  onStart
}) => {
  const best = drillBest(history);
  const defaults = weak.length
    ? isFi
      ? 'Valittuna valmiiksi analyysin heikot tuplat.'
      : 'Your weak doubles from the analysis are preselected.'
    : isFi
      ? 'Heikkoja tuplia ei ole vielä löytynyt, joten valittuna ovat yleisimmät lopetustuplat.'
      : 'No weak doubles found yet, so the most common finishing doubles are preselected.';

  return (
    <div className="bg-panel border border-line rounded-xl p-5 space-y-4" data-testid="doubles-drill-card">
      <div>
        <h2 className="text-lg font-semibold text-chalk">{title(isFi)}</h2>
        <p className="text-sm text-stone-400 mt-1">
          {isFi
            ? 'Valitse tuplat ja heitä niihin vuorotellen kolme tikkaa kerrallaan. Jokainen tupla saa yhtä monta vuoroa, ja osumat näkyvät valmentajan analyysissä. Pelataan yksin. '
            : 'Pick your doubles and throw three darts at each in turn. Every double gets the same number of visits, and the hits feed the coach’s analysis. Solo only. '}
          {defaults}
        </p>
      </div>

      <div className="grid grid-cols-7 gap-1.5" role="group" aria-label={isFi ? 'Treenattavat tuplat' : 'Doubles to practise'}>
        {DRILL_ALL_TARGETS.map((target) => {
          const on = selected.includes(target);
          return (
            <button
              key={target}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(target)}
              className={`min-h-[44px] rounded-lg border text-sm font-mono font-semibold transition-colors ${
                on
                  ? 'bg-accent/20 border-accent text-accent'
                  : 'bg-raised border-line text-stone-400 hover:text-chalk'
              }`}
            >
              {targetLabel(target)}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-stone-400">
          <span>
            {isFi ? 'Paras' : 'Best'}: <strong className="text-chalk font-mono">{best === null ? '–' : `${best} %`}</strong>
          </span>
          <span>
            {isFi ? 'Pelejä' : 'Games'}: <strong className="text-chalk font-mono">{history.length}</strong>
          </span>
          {selected.length > 0 && (
            <span>
              {isFi ? 'Tikkoja' : 'Darts'}:{' '}
              <strong className="text-chalk font-mono">{drillVisits(selected.length) * DRILL_DARTS_PER_VISIT}</strong>
            </span>
          )}
          {customized && (
            <button type="button" onClick={onReset} className="underline hover:text-chalk min-h-[44px]">
              {isFi ? 'Palauta oletusvalinta' : 'Reset selection'}
            </button>
          )}
        </div>
        <button
          type="button"
          disabled={selected.length === 0}
          onClick={onStart}
          className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi disabled:opacity-40 text-ink transition-all min-h-[44px]"
        >
          <Play className="w-4 h-4 fill-ink" />
          {isFi ? 'Aloita tuplatreeni' : 'Start doubles drill'}
        </button>
      </div>
    </div>
  );
};

/** Osumat tuplittain (peli, tulos). */
const TargetTable: React.FC<{ state: DoublesDrillState; isFi: boolean }> = ({ state, isFi }) => (
  <div className="bg-panel border border-line rounded-xl p-4">
    <h3 className="eyebrow mb-2">{isFi ? 'Osumat tuplittain' : 'Hits by double'}</h3>
    <ul className="divide-y divide-line text-sm">
      {drillSummary(state).perTarget.map((t) => (
        <li key={t.target} className="flex justify-between py-1.5">
          <span className="font-mono text-stone-200">{targetLabel(t.target)}</span>
          <span className="font-mono text-chalk">
            {t.hits} / {t.attempts}
            <span className="text-stone-500"> · {t.attempts ? Math.round((t.hits / t.attempts) * 100) : 0} %</span>
          </span>
        </li>
      ))}
    </ul>
  </div>
);

interface DoublesDrillGameProps {
  state: DoublesDrillState;
  isFi: boolean;
  inputBlocked: boolean;
  onUpdate: (next: DoublesDrillState) => void;
  onAbandon: () => void;
}

/** Käynnissä oleva tuplatreeni: osuma tai huti per tikka. */
export const DoublesDrillGame: React.FC<DoublesDrillGameProps> = ({ state, isFi, inputBlocked, onUpdate, onAbandon }) => {
  useWakeLock(!state.isFinished);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const target = drillCurrentTarget(state);
  const canUndo = state.darts.length > 0;

  // Näppäimistö: O/1 = osuma, H/0 = huti, Backspace = kumoa.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirmEnd || inputBlocked || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e)) return;
      const key = e.key.toLowerCase();
      if (key === 'o' || key === '1') onUpdate(drillThrow(state, true));
      else if (key === 'h' || key === 'm' || key === '0') onUpdate(drillThrow(state, false));
      else if (key === 'backspace' && canUndo) onUpdate(drillUndo(state));
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, onUpdate, confirmEnd, inputBlocked, canUndo]);

  if (target === null) return null;
  const thrown = state.darts.length % DRILL_DARTS_PER_VISIT;
  const visit = state.darts.slice(state.darts.length - thrown);
  const summary = drillSummary(state);

  return (
    <div className="w-full max-w-3xl mx-auto space-y-3">
      {confirmEnd && (
        <EndDialog
          isFi={isFi}
          canSave={canUndo}
          onKeep={() => setConfirmEnd(false)}
          onSave={() => onUpdate(drillFinish(state))}
          onDiscard={onAbandon}
        />
      )}

      <div className="flex items-center justify-between bg-panel border border-line rounded-lg px-3 py-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-chalk shrink-0">{title(isFi)}</span>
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
            {isFi ? 'Tikka' : 'Dart'} {state.darts.length + 1} / {drillTotalDarts(state)}
          </span>
          <span data-testid="drill-hits">
            {isFi ? 'Osumat' : 'Hits'} {summary.hits}
          </span>
        </div>
        <div>
          <div className="eyebrow">{isFi ? 'Kohde' : 'Target'}</div>
          <div className="text-5xl sm:text-6xl font-bold text-accent font-mono" aria-live="polite" data-testid="drill-target">
            {targetLabel(target)}
          </div>
        </div>
        <div className="flex justify-center gap-3" aria-label={isFi ? 'Vuoron tikat' : 'Darts this visit'}>
          {Array.from({ length: DRILL_DARTS_PER_VISIT }, (_, i) => {
            const dart = visit[i];
            return (
              <div
                key={i}
                className={`w-12 h-12 rounded-full border flex items-center justify-center ${
                  dart === undefined
                    ? 'border-line-strong text-stone-600'
                    : dart
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-red-500/50 bg-red-500/10 text-red-300'
                }`}
              >
                {dart === undefined ? i + 1 : dart ? <Check className="w-5 h-5" /> : <X className="w-5 h-5" />}
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onUpdate(drillThrow(state, true))}
          className="py-5 rounded-xl font-semibold text-lg bg-accent/20 border border-accent/50 text-accent hover:bg-accent/30 transition-colors min-h-[64px] flex items-center justify-center gap-2"
        >
          <Check className="w-5 h-5" />
          {isFi ? 'Osuma' : 'Hit'}
        </button>
        <button
          type="button"
          onClick={() => onUpdate(drillThrow(state, false))}
          className="py-5 rounded-xl font-semibold text-lg bg-raised border border-line-strong text-stone-200 hover:bg-raised-2 transition-colors min-h-[64px] flex items-center justify-center gap-2"
        >
          <X className="w-5 h-5" />
          {isFi ? 'Huti' : 'Miss'}
        </button>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => onUpdate(drillUndo(state))}
          disabled={!canUndo}
          className="px-3 py-2 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk disabled:opacity-40 min-h-[44px] flex items-center gap-1.5"
        >
          <RotateCcw className="w-4 h-4" />
          {isFi ? 'Kumoa' : 'Undo'}
        </button>
      </div>
      <p className="hidden md:block text-[11px] text-stone-500">
        {isFi ? 'Näppäimet: O = osuma, H = huti, Backspace = kumoa.' : 'Keys: O = hit, H/M = miss, Backspace = undo.'}
      </p>

      {canUndo && <TargetTable state={state} isFi={isFi} />}
    </div>
  );
};

interface DoublesDrillResultProps {
  state: DoublesDrillState;
  history: DoublesDrillState[];
  isFi: boolean;
  onPlayAgain: () => void;
  onUndo: () => void;
  onClose: () => void;
}

/** Päättyneen treenin tulos. */
export const DoublesDrillResult: React.FC<DoublesDrillResultProps> = ({
  state,
  history,
  isFi,
  onPlayAgain,
  onUndo,
  onClose
}) => {
  const summary = drillSummary(state);
  const previousBest = drillBest(history.filter((s) => s.id !== state.id));
  const isPersonalBest = state.completed && summary.hits > 0 && (previousBest === null || summary.hitPercentage > previousBest);

  return (
    <div className="w-full max-w-3xl mx-auto space-y-4">
      <div className="bg-panel border border-line rounded-2xl p-6 text-center space-y-3">
        <div className="eyebrow">
          {title(isFi)} · {isFi ? 'Lopputulos' : 'Final result'}
        </div>
        <div className="text-6xl font-bold font-mono text-chalk" data-testid="drill-final-rate">
          {summary.hitPercentage} %
        </div>
        <p className="text-sm text-stone-300">
          {summary.hits} / {summary.darts} {isFi ? 'tikkaa tuplaan' : 'darts in the double'}
          {state.completed ? '' : isFi ? ' (lopetettu kesken)' : ' (ended early)'}
        </p>
        {isPersonalBest && (
          <p className="text-sm text-accent flex items-center justify-center gap-1.5">
            <Trophy className="w-4 h-4" />
            {isFi ? 'Uusi ennätys!' : 'New personal best!'}
          </p>
        )}
        <ResultActions
          isFi={isFi}
          undoLabel={
            state.completed ? (isFi ? 'Kumoa viimeinen tikka' : 'Undo last dart') : isFi ? 'Jatka peliä' : 'Keep playing'
          }
          onUndo={onUndo}
          onClose={onClose}
          onPlayAgain={onPlayAgain}
        />
      </div>
      <TargetTable state={state} isFi={isFi} />
    </div>
  );
};

/** Viimeisimmät treenit. */
export const DoublesDrillHistoryList: React.FC<{ history: DoublesDrillState[]; isFi: boolean }> = ({ history, isFi }) => (
  <div className="bg-panel border border-line rounded-xl p-5">
    <h3 className="eyebrow mb-3">{isFi ? 'Viimeisimmät tuplatreenit' : 'Recent doubles drills'}</h3>
    <ul className="divide-y divide-line">
      {history.slice(0, 10).map((s) => {
        const summary = drillSummary(s);
        return (
          <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm text-stone-300">
            <span className="text-stone-400 text-xs shrink-0">{dateOf(s.finishedAt ?? s.updatedAt, isFi)}</span>
            <span className="text-xs truncate">
              {s.targets.map(targetLabel).join(', ')}
              {s.completed ? '' : isFi ? ' · kesken' : ' · unfinished'}
            </span>
            <strong className="font-mono shrink-0">{summary.hitPercentage} %</strong>
          </li>
        );
      })}
    </ul>
  </div>
);
