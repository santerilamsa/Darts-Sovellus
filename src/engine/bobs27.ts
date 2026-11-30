/** @file Bob's 27 -tuplaharjoituksen pelilogiikka puhtaina funktioina. */

import { Bobs27Round, Bobs27State } from '../types/darts';

/** Aloituspisteet. */
export const BOBS27_START_SCORE = 27;
/** Tikkoja per tupla. */
export const BOBS27_DARTS_PER_ROUND = 3;
/** Bull-kierroksen kohde (tuplabull = 50 pistettä). */
export const BOBS27_BULL = 25;

/** Kohdetuplat järjestyksessä: D1–D20 ja valinnaisesti Bull lopuksi. */
export function getBobs27Targets(includeBull: boolean): number[] {
  const targets = Array.from({ length: 20 }, (_, i) => i + 1);
  return includeBull ? [...targets, BOBS27_BULL] : targets;
}

/** Tuplan arvo pisteinä: D5 = 10, Bull = 50. */
export function bobs27TargetValue(target: number): number {
  return target === BOBS27_BULL ? 50 : target * 2;
}

/** Tuplan nimi näytölle (D5 / Bull). */
export function bobs27TargetLabel(target: number): string {
  return target === BOBS27_BULL ? 'Bull' : `D${target}`;
}

/** Kierroksen pistemuutos: osumat x arvo, tai -arvo jos yksikään tikka ei osunut. */
export function bobs27RoundDelta(target: number, hits: number): number {
  const value = bobs27TargetValue(target);
  return hits > 0 ? hits * value : -value;
}

/** Suurin mahdollinen loppupistemäärä (kaikki tikat osuvat). */
export function bobs27MaxScore(includeBull: boolean): number {
  return getBobs27Targets(includeBull).reduce(
    (sum, t) => sum + BOBS27_DARTS_PER_ROUND * bobs27TargetValue(t),
    BOBS27_START_SCORE
  );
}

/** Luo uuden Bob's 27 -pelin. */
export function createBobs27(
  playerId: string,
  playerName: string,
  includeBull: boolean,
  now: number = Date.now()
): Bobs27State {
  return {
    id: `bobs27_${now}_${Math.random().toString(36).substring(2, 7)}`,
    game: 'bobs27',
    playerId,
    playerName,
    includeBull,
    score: BOBS27_START_SCORE,
    rounds: [],
    currentDarts: [],
    isFinished: false,
    createdAt: now,
    updatedAt: now
  };
}

/** Nykyinen kohdetupla, tai null jos peli on päättynyt. */
export function bobs27CurrentTarget(state: Bobs27State): number | null {
  if (state.isFinished) return null;
  return getBobs27Targets(state.includeBull)[state.rounds.length] ?? null;
}

/**
 * Kirjaa yhden tikan (osuma tai huti). Kolmannen tikan jälkeen kierros päättyy ja pisteet päivittyvät.
 * Peli päättyy, kun pisteet ovat nolla tai alle tai kun kaikki tuplat on heitetty.
 */
export function bobs27Throw(state: Bobs27State, hit: boolean, now: number = Date.now()): Bobs27State {
  const target = bobs27CurrentTarget(state);
  if (target === null) return state;

  const darts = [...state.currentDarts, hit];
  if (darts.length < BOBS27_DARTS_PER_ROUND) {
    return { ...state, currentDarts: darts, updatedAt: now };
  }

  const hits = darts.filter(Boolean).length;
  const delta = bobs27RoundDelta(target, hits);
  const score = state.score + delta;
  const round: Bobs27Round = { target, darts, hits, delta, scoreAfter: score };
  const rounds = [...state.rounds, round];
  const busted = score <= 0;
  const allThrown = rounds.length >= getBobs27Targets(state.includeBull).length;
  const isFinished = busted || allThrown;

  return {
    ...state,
    score,
    rounds,
    currentDarts: [],
    isFinished,
    completedAllDoubles: isFinished ? !busted : undefined,
    finishedAt: isFinished ? now : undefined,
    updatedAt: now
  };
}

/** Kirjaa koko kierroksen kerralla osumamäärän perusteella (osumat ensin). */
export function bobs27ThrowRound(state: Bobs27State, hits: number, now: number = Date.now()): Bobs27State {
  const clamped = Math.max(0, Math.min(BOBS27_DARTS_PER_ROUND, Math.floor(hits)));
  let next = { ...state, currentDarts: [] as boolean[] };
  for (let i = 0; i < BOBS27_DARTS_PER_ROUND; i++) {
    next = bobs27Throw(next, i < clamped, now);
  }
  return next;
}

/** Kumoaa viimeisimmän tikan, myös kierroksen tai pelin päättäneen. */
export function bobs27Undo(state: Bobs27State, now: number = Date.now()): Bobs27State {
  if (state.currentDarts.length > 0) {
    return { ...state, currentDarts: state.currentDarts.slice(0, -1), updatedAt: now };
  }
  const last = state.rounds[state.rounds.length - 1];
  if (!last) return state;
  const rounds = state.rounds.slice(0, -1);
  const prevScore = rounds.length > 0 ? rounds[rounds.length - 1].scoreAfter : BOBS27_START_SCORE;
  return {
    ...state,
    score: prevScore,
    rounds,
    currentDarts: last.darts.slice(0, -1),
    isFinished: false,
    completedAllDoubles: undefined,
    finishedAt: undefined,
    updatedAt: now
  };
}

/** Yhteenveto pelistä: tikat, osumat ja osumaprosentti (vain päättyneet kierrokset). */
export function bobs27Summary(state: Bobs27State): {
  darts: number;
  hits: number;
  hitPercentage: number;
  roundsPlayed: number;
  roundsWithHit: number;
} {
  const darts = state.rounds.length * BOBS27_DARTS_PER_ROUND;
  const hits = state.rounds.reduce((sum, r) => sum + r.hits, 0);
  return {
    darts,
    hits,
    hitPercentage: darts > 0 ? Math.round((hits / darts) * 1000) / 10 : 0,
    roundsPlayed: state.rounds.length,
    roundsWithHit: state.rounds.filter((r) => r.hits > 0).length
  };
}
