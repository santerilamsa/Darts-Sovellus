/** @file Halve-It-harjoituksen näkymät: peli, lopputulos ja historia. */

import React, { useEffect, useState } from 'react';
import { Flag, RotateCcw, Trophy } from 'lucide-react';
import { HalveItState } from '../../types/darts';
import {
  HALVEIT_DARTS,
  HALVEIT_TARGETS,
  halveItBest,
  halveItDart,
  halveItFinish,
  halveItSummary,
  halveItTarget,
  halveItTargetLabel,
  halveItUndo
} from '../../engine/halveit';
import { EndDialog, ResultActions, dateOf, isTypingTarget } from './AtcCatch40Views';
import { useWakeLock } from '../../hooks/useWakeLock';

const SECTORS = Array.from({ length: 20 }, (_, i) => i + 1);

/** Viimeisimmät Halve-It-tulokset. */
export const HalveItHistoryList: React.FC<{ history: HalveItState[]; isFi: boolean }> = ({ history, isFi }) => (
  <div className="bg-panel border border-line rounded-xl p-5">
    <h3 className="eyebrow mb-3">{isFi ? 'Viimeisimmät Halve-It-pelit' : 'Recent Halve-It games'}</h3>
    <ul className="divide-y divide-line">
      {history.slice(0, 10).map((g) => {
        const sum = halveItSummary(g);
        return (
          <li key={g.id} className="flex items-center justify-between py-2 text-sm text-stone-300">
            <span className="text-stone-400 text-xs">{dateOf(g.finishedAt ?? g.updatedAt, isFi)}</span>
            <span className="text-xs">
              {g.completed ? (isFi ? 'Läpi' : 'Completed') : `${sum.rounds} / ${sum.total}`}
              {' · '}
              {sum.halvings} {isFi ? 'puolitusta' : 'halvings'}
            </span>
            <strong className="font-mono">
              {sum.score} {isFi ? 'p' : 'pts'}
            </strong>
          </li>
        );
      })}
    </ul>
  </div>
);

interface HalveItGameProps {
  state: HalveItState;
  isFi: boolean;
  inputBlocked: boolean;
  onUpdate: (next: HalveItState) => void;
  onAbandon: () => void;
  // Verkkopeli: ei kumoamista eikä kesken lopettamista (säännöt sallivat vain etenevät tikat).
  online?: boolean;
  // Lisäsisältö otsikon alla (esim. vastustajien tilanne).
  extra?: React.ReactNode;
}

/** Käynnissä oleva Halve-It: kolme tikkaa per kierros, valitaan kunkin tikan pisteet. */
export const HalveItGame: React.FC<HalveItGameProps> = ({ state, isFi, inputBlocked, onUpdate, onAbandon, online = false, extra }) => {
  useWakeLock(!state.isFinished);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const target = halveItTarget(state);
  const sum = halveItSummary(state);
  const canUndo = !online && (state.currentDarts.length > 0 || state.rounds.length > 0);
  const dartNo = state.currentDarts.length + 1;

  const add = (points: number) => {
    if (inputBlocked) return;
    onUpdate(halveItDart(state, points));
  };

  // Näppäimistö: Backspace = kumoa.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirmEnd || inputBlocked || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e)) return;
      if (e.key === 'Backspace' && canUndo) {
        onUpdate(halveItUndo(state));
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, onUpdate, confirmEnd, inputBlocked, canUndo]);

  const btn =
    'py-3 rounded-lg border text-sm font-semibold font-mono min-h-[48px] transition-colors bg-raised border-line-strong text-stone-200 hover:bg-raised-2';
  const missBtn =
    'py-3 rounded-lg border text-sm font-semibold min-h-[48px] transition-colors bg-red-950/40 border-red-500/30 text-red-200 hover:bg-red-900/50';

  const renderInput = () => {
    if (target === null) return null;
    if (target === 'D' || target === 'T') {
      const mult = target === 'D' ? 2 : 3;
      return (
        <div className="space-y-2">
          <div className="grid grid-cols-5 gap-2">
            {SECTORS.map((n) => (
              <button key={n} type="button" onClick={() => add(n * mult)} className={btn} data-testid={`halveit-${target}${n}`}>
                {target}
                {n}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {target === 'D' && (
              <button type="button" onClick={() => add(50)} className={btn} data-testid="halveit-D25">
                D25 (Bull)
              </button>
            )}
            <button
              type="button"
              onClick={() => add(0)}
              className={`${missBtn} ${target === 'D' ? '' : 'col-span-2'}`}
              data-testid="halveit-miss"
            >
              {isFi ? 'Ohi' : 'Miss'}
            </button>
          </div>
        </div>
      );
    }
    if (target === 'B') {
      return (
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={() => add(25)} className={btn} data-testid="halveit-outer">
            {isFi ? 'Ulompi 25' : 'Outer 25'}
          </button>
          <button type="button" onClick={() => add(50)} className={btn} data-testid="halveit-bull">
            Bull 50
          </button>
          <button type="button" onClick={() => add(0)} className={missBtn} data-testid="halveit-miss">
            {isFi ? 'Ohi' : 'Miss'}
          </button>
        </div>
      );
    }
    const n = Number(target);
    return (
      <div className="grid grid-cols-4 gap-2">
        <button type="button" onClick={() => add(n)} className={btn} data-testid="halveit-single">
          {isFi ? 'Single' : 'Single'} +{n}
        </button>
        <button type="button" onClick={() => add(n * 2)} className={btn} data-testid="halveit-double">
          Double +{n * 2}
        </button>
        <button type="button" onClick={() => add(n * 3)} className={btn} data-testid="halveit-triple">
          Triple +{n * 3}
        </button>
        <button type="button" onClick={() => add(0)} className={missBtn} data-testid="halveit-miss">
          {isFi ? 'Ohi' : 'Miss'}
        </button>
      </div>
    );
  };

  return (
    <div className="w-full max-w-3xl mx-auto space-y-3">
      {confirmEnd && (
        <EndDialog
          isFi={isFi}
          canSave={state.rounds.length > 0}
          onKeep={() => setConfirmEnd(false)}
          onSave={() => onUpdate(halveItFinish(state))}
          onDiscard={onAbandon}
        />
      )}

      <div className="flex items-center justify-between bg-panel border border-line rounded-lg px-3 py-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-chalk shrink-0">Halve-It</span>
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
            {isFi ? 'Kierros' : 'Round'} {Math.min(sum.rounds + 1, sum.total)} / {sum.total}
          </span>
          <span>
            {isFi ? 'Tikka' : 'Dart'} {Math.min(dartNo, HALVEIT_DARTS)} / {HALVEIT_DARTS}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 items-end">
          <div>
            <div className="eyebrow">{isFi ? 'Kohde' : 'Target'}</div>
            <div className="text-5xl font-bold text-accent font-mono" aria-live="polite" data-testid="halveit-target">
              {target === null ? '–' : halveItTargetLabel(target, isFi)}
            </div>
          </div>
          <div>
            <div className="eyebrow">{isFi ? 'Pisteet' : 'Score'}</div>
            <div className="text-5xl font-bold text-chalk font-mono" data-testid="halveit-score">
              {state.score}
            </div>
          </div>
        </div>
        <div className="flex justify-center gap-2 text-sm font-mono text-stone-300 min-h-[1.5rem]">
          {Array.from({ length: HALVEIT_DARTS }, (_, i) => (
            <span key={i} className="w-12 py-0.5 rounded border border-line-strong">
              {state.currentDarts[i] !== undefined ? state.currentDarts[i] : '·'}
            </span>
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-1.5 pt-1">
          {HALVEIT_TARGETS.map((t, i) => (
            <span
              key={t}
              className={`min-w-[2rem] h-7 px-1.5 rounded-full border text-[11px] flex items-center justify-center font-mono ${
                i < sum.rounds
                  ? state.rounds[i].halved
                    ? 'border-red-500/50 bg-red-500/10 text-red-300'
                    : 'border-accent bg-accent/15 text-accent'
                  : i === sum.rounds
                    ? 'border-chalk text-chalk'
                    : 'border-line-strong text-stone-600'
              }`}
            >
              {t === 'B' ? 'Bull' : t}
            </span>
          ))}
        </div>
      </div>

      {renderInput()}

      {!online && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdate(halveItUndo(state))}
            disabled={!canUndo}
            className="ml-auto px-3 py-2 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk disabled:opacity-40 min-h-[44px] flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            {isFi ? 'Kumoa' : 'Undo'}
          </button>
        </div>
      )}
      <p className="text-[11px] text-stone-500">
        {isFi
          ? 'Valitse jokaisen tikan pisteet. Jos kaikki kolme tikkaa menevät ohi, pisteet puolitetaan.'
          : 'Pick the points of each dart. If all three darts miss, your score is halved.'}
      </p>
    </div>
  );
};

interface HalveItResultProps {
  state: HalveItState;
  history: HalveItState[];
  isFi: boolean;
  onPlayAgain: () => void;
  onUndo: () => void;
  onClose: () => void;
}

/** Päättyneen Halve-It-pelin lopputulos. */
export const HalveItResult: React.FC<HalveItResultProps> = ({ state, history, isFi, onPlayAgain, onUndo, onClose }) => {
  const sum = halveItSummary(state);
  const previousBest = halveItBest(history.filter((g) => g.id !== state.id));
  const isPersonalBest = state.completed === true && (previousBest === null || sum.score > previousBest);

  return (
    <div className="w-full max-w-3xl mx-auto space-y-4">
      <div className="bg-panel border border-line rounded-2xl p-6 text-center space-y-3">
        <div className="eyebrow">Halve-It · {isFi ? 'Lopputulos' : 'Final result'}</div>
        <div className="text-6xl font-bold font-mono text-chalk" data-testid="halveit-final">
          {sum.score}
        </div>
        <p className="text-sm text-stone-300">
          {state.completed
            ? isFi
              ? 'pistettä'
              : 'points'
            : isFi
              ? `pistettä, pelattu ${sum.rounds} / ${sum.total} kierrosta`
              : `points, played ${sum.rounds} / ${sum.total} rounds`}
        </p>
        {isPersonalBest && (
          <p className="text-sm text-accent flex items-center justify-center gap-1.5">
            <Trophy className="w-4 h-4" />
            {isFi ? 'Uusi ennätys!' : 'New personal best!'}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 pt-2 text-sm">
          <div className="bg-raised rounded-lg p-2">
            <div className="text-xs text-stone-400">{isFi ? 'Puolitukset' : 'Halvings'}</div>
            <div className="font-mono text-chalk">{sum.halvings}</div>
          </div>
          <div className="bg-raised rounded-lg p-2">
            <div className="text-xs text-stone-400">{isFi ? 'Paras kierros' : 'Best round'}</div>
            <div className="font-mono text-chalk">{sum.bestRound}</div>
          </div>
        </div>

        <ul className="divide-y divide-line text-sm text-left">
          {state.rounds.map((r, i) => (
            <li key={i} className="flex items-center justify-between py-1.5 text-stone-300">
              <span className="w-16 font-mono text-xs text-stone-400">{halveItTargetLabel(r.target, isFi)}</span>
              <span className="font-mono text-xs">{r.darts.join(' · ')}</span>
              <span className={`font-mono text-xs ${r.halved ? 'text-red-300' : 'text-accent'}`}>
                {r.halved ? '½' : `+${r.gained}`}
              </span>
              <strong className="font-mono w-12 text-right">{r.scoreAfter}</strong>
            </li>
          ))}
        </ul>

        {previousBest !== null && (
          <p className="text-[11px] text-stone-500">
            {isFi ? 'Aiempi paras' : 'Previous best'} {previousBest}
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
