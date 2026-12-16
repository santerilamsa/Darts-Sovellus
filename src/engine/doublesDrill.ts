/** @file Tuplatreeni: valittuja tuplia heitetään vuorotellen kolme tikkaa kerrallaan. Puhtaat funktiot. */

import { DoublesDrillState } from '../types/darts';

export const DRILL_DARTS_PER_VISIT = 3;
/** Vähintään näin monta vuoroa, jotta yhdenkin tuplan treenistä kertyy analyysiin riittävästi yrityksiä. */
export const DRILL_MIN_VISITS = 10;
export const DRILL_BULL = 25;
/** Valittavat tuplat: D1–D20 ja Bull. */
export const DRILL_ALL_TARGETS: readonly number[] = [...Array.from({ length: 20 }, (_, i) => i + 1), DRILL_BULL];
/** Valinta silloin, kun omasta datasta ei vielä löydy heikkoja tuplia. */
export const DRILL_DEFAULT_TARGETS: readonly number[] = [20, 16, 8];

/** Vuorot yhteensä: jokainen tupla saa yhtä monta vuoroa. */
export function drillVisits(targetCount: number): number {
  return targetCount * Math.ceil(DRILL_MIN_VISITS / targetCount);
}

export function drillTotalDarts(state: DoublesDrillState): number {
  return drillVisits(state.targets.length) * DRILL_DARTS_PER_VISIT;
}

/** Tikan numero 0.. -> tupla, johon se heitetään. */
export function drillTargetAt(state: DoublesDrillState, dartIndex: number): number {
  return state.targets[Math.floor(dartIndex / DRILL_DARTS_PER_VISIT) % state.targets.length];
}

/** Uusi treeni valituille tuplille (tuplat pois ja tuntemattomat hylätään). Ilman yhtään kelvollista: null. */
export function createDoublesDrill(
  playerId: string,
  playerName: string,
  targets: readonly number[],
  now: number = Date.now()
): DoublesDrillState | null {
  const valid = [...new Set(targets)].filter((t) => DRILL_ALL_TARGETS.includes(t));
  if (valid.length === 0) return null;
  return {
    id: `doubles_${now}_${Math.random().toString(36).substring(2, 7)}`,
    game: 'doubles',
    playerId,
    playerName,
    targets: valid,
    darts: [],
    isFinished: false,
    createdAt: now,
    updatedAt: now
  };
}

/** Nykyinen kohdetupla, tai null jos peli on päättynyt. */
export function drillCurrentTarget(state: DoublesDrillState): number | null {
  return state.isFinished ? null : drillTargetAt(state, state.darts.length);
}

export function drillThrow(state: DoublesDrillState, hit: boolean, now: number = Date.now()): DoublesDrillState {
  if (state.isFinished) return state;
  const darts = [...state.darts, hit];
  const done = darts.length >= drillTotalDarts(state);
  return {
    ...state,
    darts,
    isFinished: done,
    completed: done ? true : undefined,
    finishedAt: done ? now : undefined,
    updatedAt: now
  };
}

/** Kumoaa viimeisimmän tikan. Kesken lopetettu peli vain avautuu uudelleen, tikkoja ei poisteta. */
export function drillUndo(state: DoublesDrillState, now: number = Date.now()): DoublesDrillState {
  if (state.darts.length === 0) return state;
  const stopped = state.isFinished && !state.completed;
  return {
    ...state,
    darts: stopped ? state.darts : state.darts.slice(0, -1),
    isFinished: false,
    completed: undefined,
    finishedAt: undefined,
    updatedAt: now
  };
}

/** Lopettaa kesken ja tallentaa tähänastiset tikat. */
export function drillFinish(state: DoublesDrillState, now: number = Date.now()): DoublesDrillState {
  if (state.isFinished || state.darts.length === 0) return state;
  return { ...state, isFinished: true, completed: false, finishedAt: now, updatedAt: now };
}

export interface DrillTargetResult {
  target: number;
  attempts: number;
  hits: number;
}

const percentage = (hits: number, darts: number) => (darts ? Math.round((hits / darts) * 1000) / 10 : 0);

export function drillSummary(state: DoublesDrillState): {
  darts: number;
  hits: number;
  hitPercentage: number;
  perTarget: DrillTargetResult[];
} {
  const perTarget = state.targets.map((target) => ({ target, attempts: 0, hits: 0 }));
  state.darts.forEach((hit, i) => {
    const entry = perTarget[Math.floor(i / DRILL_DARTS_PER_VISIT) % state.targets.length];
    entry.attempts++;
    if (hit) entry.hits++;
  });
  const hits = state.darts.filter(Boolean).length;
  return { darts: state.darts.length, hits, hitPercentage: percentage(hits, state.darts.length), perTarget };
}

/** Paras osumaprosentti loppuun pelatuista treeneistä, tai null. */
export function drillBest(history: DoublesDrillState[]): number | null {
  const complete = history.filter((s) => s.completed);
  return complete.length ? Math.max(...complete.map((s) => drillSummary(s).hitPercentage)) : null;
}
