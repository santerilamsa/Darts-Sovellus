/** @file Shanghai-harjoituksen (1–20) ja JDC Challengen näkymät: peli, lopputulos ja historia. */

import React, { useEffect, useState } from 'react';
import { Flag, RotateCcw, Trophy } from 'lucide-react';
import {
  BULL,
  JDC_BULL_POINTS,
  JDC_DOUBLE_POINTS,
  PracticeStep,
  ScoringPracticeState,
  dartsForStep,
  practiceBest,
  practiceFinish,
  practiceMaxScore,
  practiceProgress,
  practiceSteps,
  practiceThrow,
  practiceUndo,
  stepLabel
} from '../../engine/shanghaiJdc';
import { EndDialog, ResultActions, dateOf, isTypingTarget } from './AtcCatch40Views';
import { useWakeLock } from '../../hooks/useWakeLock';

/** Pelin nimi näytölle. */
export const practiceGameName = (game: ScoringPracticeState['game']): string =>
  game === 'jdc' ? 'JDC Challenge' : 'Shanghai';

/** JDC:n osuuden nimi. */
const sectionName = (game: ScoringPracticeState['game'], section: number, isFi: boolean): string => {
  if (game !== 'jdc') return isFi ? 'Numerot 1–20' : 'Numbers 1–20';
  if (section === 1) return 'Shanghai 10–15';
  if (section === 2) return isFi ? 'Tuplat D1–D20 ja Bull' : 'Doubles D1–D20 and Bull';
  return 'Shanghai 15–20';
};

/** Tikan merkintä: Shanghai-kierroksella S/D/T, tuplassa ✓, ohi on "–". */
const dartMark = (step: PracticeStep, value: number): string => {
  if (value === 0) return '–';
  if (step.kind === 'double') return '✓';
  return ['', 'S', 'D', 'T'][value];
};

/** Viimeisimmät tulokset. */
export const ScoringPracticeHistoryList: React.FC<{ history: ScoringPracticeState[]; isFi: boolean }> = ({ history, isFi }) => {
  if (history.length === 0) return null;
  const game = history[0].game;
  return (
    <div className="bg-panel border border-line rounded-xl p-5">
      <h3 className="eyebrow mb-3">
        {isFi ? `Viimeisimmät ${practiceGameName(game)} -pelit` : `Recent ${practiceGameName(game)} games`}
      </h3>
      <ul className="divide-y divide-line">
        {history.slice(0, 10).map((g) => {
          const p = practiceProgress(g);
          return (
            <li key={g.id} className="flex items-center justify-between py-2 text-sm text-stone-300">
              <span className="text-stone-400 text-xs">{dateOf(g.finishedAt ?? g.updatedAt, isFi)}</span>
              <span className="text-xs">
                {g.completed ? (isFi ? 'Läpi' : 'Completed') : isFi ? 'Kesken' : 'Unfinished'}
                {' · '}
                {p.shanghais} Shanghai
                {g.game === 'jdc' && ` · ${isFi ? 'tuplat' : 'doubles'} ${p.doublesHit}/${p.doublesThrown}`}
              </span>
              <strong className="font-mono">
                {p.score} {isFi ? 'p' : 'pts'}
              </strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

interface ScoringPracticeGameProps<T extends ScoringPracticeState> {
  state: T;
  isFi: boolean;
  inputBlocked: boolean;
  onUpdate: (next: T) => void;
  onAbandon: () => void;
  // Verkkopeli: ei kumoamista eikä kesken lopettamista (säännöt sallivat vain etenevät tikat).
  online?: boolean;
  // Lisäsisältö otsikon alla (esim. vastustajien tilanne).
  extra?: React.ReactNode;
}

/** Käynnissä oleva Shanghai-harjoitus tai JDC Challenge. */
export const ScoringPracticeGame = <T extends ScoringPracticeState>({
  state,
  isFi,
  inputBlocked,
  onUpdate,
  onAbandon,
  online = false,
  extra
}: ScoringPracticeGameProps<T>) => {
  useWakeLock(!state.isFinished);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const progress = practiceProgress(state);
  const step = progress.current;
  const steps = practiceSteps(state.game);
  const canUndo = !online && state.darts.length > 0;
  const testId = state.game === 'jdc' ? 'jdc' : 'shanghai-practice';

  const add = (value: number) => {
    if (inputBlocked) return;
    onUpdate(practiceThrow(state, value));
  };

  // Näppäimistö: 0 = ohi, 1–3 = kerroin (tuplassa 1 = osuma), Backspace = kumoa.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirmEnd || inputBlocked || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e)) return;
      if (e.key === 'Backspace' && canUndo) {
        onUpdate(practiceUndo(state));
        e.preventDefault();
        return;
      }
      const max = step?.kind === 'double' ? 1 : 3;
      if (/^[0-3]$/.test(e.key) && Number(e.key) <= max) {
        onUpdate(practiceThrow(state, Number(e.key)));
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, onUpdate, confirmEnd, inputBlocked, canUndo, step]);

  const btn =
    'py-3 rounded-lg border text-sm font-semibold font-mono min-h-[48px] transition-colors bg-raised border-line-strong text-stone-200 hover:bg-raised-2';
  const missBtn =
    'py-3 rounded-lg border text-sm font-semibold min-h-[48px] transition-colors bg-red-950/40 border-red-500/30 text-red-200 hover:bg-red-900/50';

  const stepIndex = progress.played.length;
  const dartCount = step ? dartsForStep(step) : 0;

  return (
    <div className="w-full max-w-3xl mx-auto space-y-3">
      {confirmEnd && (
        <EndDialog
          isFi={isFi}
          canSave={state.darts.length > 0}
          onKeep={() => setConfirmEnd(false)}
          onSave={() => onUpdate(practiceFinish(state))}
          onDiscard={onAbandon}
        />
      )}

      <div className="flex items-center justify-between bg-panel border border-line rounded-lg px-3 py-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-chalk shrink-0">{practiceGameName(state.game)}</span>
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
          <span data-testid={`${testId}-section`}>{step ? sectionName(state.game, step.section, isFi) : ''}</span>
          <span>
            {isFi ? 'Tikka' : 'Dart'} {Math.min(progress.currentDarts.length + 1, dartCount)} / {dartCount}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 items-end">
          <div>
            <div className="eyebrow">{isFi ? 'Kohde' : 'Target'}</div>
            <div className="text-5xl font-bold text-accent font-mono" aria-live="polite" data-testid={`${testId}-target`}>
              {step ? stepLabel(step) : '–'}
            </div>
          </div>
          <div>
            <div className="eyebrow">{isFi ? 'Pisteet' : 'Score'}</div>
            <div className="text-5xl font-bold text-chalk font-mono" data-testid={`${testId}-score`}>
              {progress.score}
            </div>
          </div>
        </div>
        {step?.kind === 'shanghai' && (
          <div className="flex justify-center gap-2 text-sm font-mono text-stone-300 min-h-[1.5rem]">
            {Array.from({ length: dartCount }, (_, i) => (
              <span key={i} className="w-12 py-0.5 rounded border border-line-strong">
                {progress.currentDarts[i] !== undefined ? dartMark(step, progress.currentDarts[i]) : '·'}
              </span>
            ))}
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-1" aria-hidden="true">
          {steps.map((s, i) => {
            const played = progress.played[i];
            const cls = played
              ? played.points > 0
                ? played.shanghai
                  ? 'border-accent bg-accent text-ink'
                  : 'border-accent bg-accent/15 text-accent'
                : 'border-red-500/50 bg-red-500/10 text-red-300'
              : i === stepIndex
                ? 'border-chalk text-chalk'
                : 'border-line-strong text-stone-600';
            return (
              <span
                key={`${s.kind}${s.target}${s.section}`}
                className={`min-w-[1.75rem] h-6 px-1 rounded-full border text-[10px] flex items-center justify-center font-mono ${cls}`}
              >
                {s.kind === 'double' && s.target !== BULL ? s.target : stepLabel(s)}
              </span>
            );
          })}
        </div>
        {state.game === 'jdc' && (
          <div className="grid grid-cols-3 gap-2 text-xs">
            {progress.sectionScores.map((score, i) => (
              <div key={i} className="bg-raised rounded-lg py-1.5">
                <div className="text-stone-400">{sectionName('jdc', i + 1, isFi).replace(' ja Bull', '').replace(' and Bull', '')}</div>
                <div className="font-mono text-chalk" data-testid={`jdc-section-${i + 1}`}>
                  {score}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {step?.kind === 'shanghai' && (
        <div className="grid grid-cols-4 gap-2">
          <button type="button" onClick={() => add(1)} className={btn} data-testid={`${testId}-single`}>
            Single +{step.target}
          </button>
          <button type="button" onClick={() => add(2)} className={btn} data-testid={`${testId}-double`}>
            Double +{step.target * 2}
          </button>
          <button type="button" onClick={() => add(3)} className={btn} data-testid={`${testId}-triple`}>
            Triple +{step.target * 3}
          </button>
          <button type="button" onClick={() => add(0)} className={missBtn} data-testid={`${testId}-miss`}>
            {isFi ? 'Ohi' : 'Miss'}
          </button>
        </div>
      )}
      {step?.kind === 'double' && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => add(1)} className={btn} data-testid={`${testId}-hit`}>
            {isFi ? 'Osuma' : 'Hit'} {stepLabel(step)} +{step.target === BULL ? JDC_BULL_POINTS : JDC_DOUBLE_POINTS}
          </button>
          <button type="button" onClick={() => add(0)} className={missBtn} data-testid={`${testId}-miss`}>
            {isFi ? 'Ohi' : 'Miss'}
          </button>
        </div>
      )}

      {!online && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdate(practiceUndo(state))}
            disabled={!canUndo}
            className="ml-auto px-3 py-2 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk disabled:opacity-40 min-h-[44px] flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            {isFi ? 'Kumoa' : 'Undo'}
          </button>
        </div>
      )}
      <p className="text-[11px] text-stone-500">
        {step?.kind === 'double'
          ? isFi
            ? `Yksi tikka jokaiseen tuplaan. Osuma tuplaan on ${JDC_DOUBLE_POINTS} pistettä ja Bull ${JDC_BULL_POINTS}. Näppäimet: 1 = osuma, 0 = ohi.`
            : `One dart at each double. A double hit is worth ${JDC_DOUBLE_POINTS} and Bull ${JDC_BULL_POINTS}. Keys: 1 = hit, 0 = miss.`
          : isFi
            ? 'Kolme tikkaa numeroon. Single, Double ja Triple samalla kierroksella on Shanghai (+100). Näppäimet: 1–3 = kerroin, 0 = ohi.'
            : 'Three darts at the number. Single, Double and Triple in one round is a Shanghai (+100). Keys: 1–3 = multiplier, 0 = miss.'}
        {online && (isFi ? ' Verkkopelissä tikkaa ei voi kumota.' : ' Darts cannot be undone in online games.')}
      </p>
    </div>
  );
};

interface ScoringPracticeResultProps {
  state: ScoringPracticeState;
  history: ScoringPracticeState[];
  isFi: boolean;
  onPlayAgain: () => void;
  onUndo: () => void;
  onClose: () => void;
}

/** Päättyneen pelin lopputulos. */
export const ScoringPracticeResult: React.FC<ScoringPracticeResultProps> = ({ state, history, isFi, onPlayAgain, onUndo, onClose }) => {
  const p = practiceProgress(state);
  const previousBest = practiceBest(history.filter((g) => g.id !== state.id));
  const isPersonalBest = state.completed === true && (previousBest === null || p.score > previousBest);
  const testId = state.game === 'jdc' ? 'jdc' : 'shanghai-practice';
  const total = practiceSteps(state.game).length;

  return (
    <div className="w-full max-w-3xl mx-auto space-y-4">
      <div className="bg-panel border border-line rounded-2xl p-6 text-center space-y-3">
        <div className="eyebrow">
          {practiceGameName(state.game)} · {isFi ? 'Lopputulos' : 'Final result'}
        </div>
        <div className="text-6xl font-bold font-mono text-chalk" data-testid={`${testId}-final`}>
          {p.score}
        </div>
        <p className="text-sm text-stone-300">
          {state.completed
            ? isFi
              ? `pistettä (maksimi ${practiceMaxScore(state.game)})`
              : `points (maximum ${practiceMaxScore(state.game)})`
            : isFi
              ? `pistettä, pelattu ${p.played.length} / ${total} kohdetta`
              : `points, played ${p.played.length} / ${total} targets`}
        </p>
        {isPersonalBest && (
          <p className="text-sm text-accent flex items-center justify-center gap-1.5">
            <Trophy className="w-4 h-4" />
            {isFi ? 'Uusi ennätys!' : 'New personal best!'}
          </p>
        )}
        <div className={`grid gap-2 pt-2 text-sm ${state.game === 'jdc' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2'}`}>
          <div className="bg-raised rounded-lg p-2">
            <div className="text-xs text-stone-400">Shanghai</div>
            <div className="font-mono text-chalk">{p.shanghais}</div>
          </div>
          {state.game === 'jdc' ? (
            <>
              <div className="bg-raised rounded-lg p-2">
                <div className="text-xs text-stone-400">Shanghai 10–15</div>
                <div className="font-mono text-chalk">{p.sectionScores[0]}</div>
              </div>
              <div className="bg-raised rounded-lg p-2">
                <div className="text-xs text-stone-400">
                  {isFi ? 'Tuplat' : 'Doubles'} ({p.doublesHit}/{p.doublesThrown})
                </div>
                <div className="font-mono text-chalk">{p.sectionScores[1]}</div>
              </div>
              <div className="bg-raised rounded-lg p-2">
                <div className="text-xs text-stone-400">Shanghai 15–20</div>
                <div className="font-mono text-chalk">{p.sectionScores[2]}</div>
              </div>
            </>
          ) : (
            <div className="bg-raised rounded-lg p-2">
              <div className="text-xs text-stone-400">{isFi ? 'Paras kierros' : 'Best round'}</div>
              <div className="font-mono text-chalk">{p.played.reduce((max, r) => Math.max(max, r.points), 0)}</div>
            </div>
          )}
        </div>

        <ul className="divide-y divide-line text-sm text-left max-h-80 overflow-y-auto">
          {p.played.map((r, i) => (
            <li key={i} className="flex items-center justify-between py-1.5 text-stone-300">
              <span className="w-12 font-mono text-xs text-stone-400">{stepLabel(r.step)}</span>
              <span className="font-mono text-xs">{r.darts.map((d) => dartMark(r.step, d)).join(' · ')}</span>
              <span className={`font-mono text-xs w-20 text-right ${r.shanghai ? 'text-accent' : 'text-stone-400'}`}>
                {r.shanghai ? 'Shanghai' : ''}
              </span>
              <strong className="font-mono w-12 text-right">{r.points}</strong>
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
