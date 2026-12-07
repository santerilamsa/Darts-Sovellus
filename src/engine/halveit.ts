/** @file Halve-It-harjoituksen pelilogiikka puhtaina funktioina. */

import { HalveItRound, HalveItState } from '../types/darts';

/** Kohteet järjestyksessä: 15–20, mikä tahansa tupla, mikä tahansa tripla ja Bull. */
export const HALVEIT_TARGETS: string[] = ['15', '16', '17', '18', '19', '20', 'D', 'T', 'B'];

/** Aloituspisteet. */
export const HALVEIT_START = 40;

/** Tikkoja kierrosta kohti. */
export const HALVEIT_DARTS = 3;

/** Kohteen nimi näytölle. */
export function halveItTargetLabel(target: string, isFi: boolean): string {
  if (target === 'D') return isFi ? 'Tupla' : 'Double';
  if (target === 'T') return isFi ? 'Tripla' : 'Triple';
  if (target === 'B') return 'Bull';
  return target;
}

/** Luo uuden Halve-It-pelin. */
export function createHalveIt(playerId: string, playerName: string, now: number = Date.now()): HalveItState {
  return {
    id: `halveit_${now}_${Math.random().toString(36).substring(2, 7)}`,
    game: 'halveit',
    playerId,
    playerName,
    score: HALVEIT_START,
    rounds: [],
    currentDarts: [],
    isFinished: false,
    createdAt: now,
    updatedAt: now
  };
}

/** Nykyinen kohde, tai null jos peli on päättynyt. */
export function halveItTarget(state: HalveItState): string | null {
  if (state.isFinished) return null;
  return HALVEIT_TARGETS[state.rounds.length] ?? null;
}

/** Kirjaa yhden tikan (pisteet, 0 = ohi). Kolmas tikka päättää kierroksen: osuma lisää pisteet, pelkät huti-tikat puolittavat. */
export function halveItDart(state: HalveItState, points: number, now: number = Date.now()): HalveItState {
  const target = halveItTarget(state);
  if (target === null || !Number.isInteger(points) || points < 0 || points > 60) return state;
  const currentDarts = [...state.currentDarts, points];
  if (currentDarts.length < HALVEIT_DARTS) {
    return { ...state, currentDarts, updatedAt: now };
  }
  const gained = currentDarts.reduce((sum, p) => sum + p, 0);
  const halved = gained === 0;
  const scoreAfter = halved ? Math.floor(state.score / 2) : state.score + gained;
  const round: HalveItRound = { target, darts: currentDarts, gained, halved, scoreAfter };
  const rounds = [...state.rounds, round];
  const done = rounds.length >= HALVEIT_TARGETS.length;
  return {
    ...state,
    score: scoreAfter,
    rounds,
    currentDarts: [],
    isFinished: done,
    completed: done ? true : undefined,
    finishedAt: done ? now : undefined,
    updatedAt: now
  };
}

/** Kumoaa viimeisimmän tikan, myös kierroksen päättäneen tai pelin päättäneen. */
export function halveItUndo(state: HalveItState, now: number = Date.now()): HalveItState {
  // [AI] Etuajassa lopetettu peli ("Tallenna tulos") vain avataan uudelleen: viimeistä tikkaa ei poisteta.
  if (state.isFinished && state.completed === false) {
    return { ...state, isFinished: false, completed: undefined, finishedAt: undefined, updatedAt: now };
  }
  if (state.currentDarts.length > 0) {
    return { ...state, currentDarts: state.currentDarts.slice(0, -1), updatedAt: now };
  }
  const last = state.rounds[state.rounds.length - 1];
  if (!last) return state;
  const rounds = state.rounds.slice(0, -1);
  return {
    ...state,
    rounds,
    score: rounds.length > 0 ? rounds[rounds.length - 1].scoreAfter : HALVEIT_START,
    currentDarts: last.darts.slice(0, -1),
    isFinished: false,
    completed: undefined,
    finishedAt: undefined,
    updatedAt: now
  };
}

/** Lopettaa pelin kesken (vähintään yksi kierros vaaditaan). Keskeneräinen kierros ei lasketa. */
export function halveItFinish(state: HalveItState, now: number = Date.now()): HalveItState {
  if (state.isFinished || state.rounds.length === 0) return state;
  return { ...state, currentDarts: [], isFinished: true, completed: false, finishedAt: now, updatedAt: now };
}

/** Yhteenveto: pisteet, puolitukset ja paras kierros. */
export function halveItSummary(state: HalveItState): {
  score: number;
  rounds: number;
  total: number;
  halvings: number;
  bestRound: number;
} {
  return {
    score: state.score,
    rounds: state.rounds.length,
    total: HALVEIT_TARGETS.length,
    halvings: state.rounds.filter((r) => r.halved).length,
    bestRound: state.rounds.reduce((max, r) => Math.max(max, r.gained), 0)
  };
}

/** Paras loppuun asti pelattu tulos, tai null jos ei yhtään. */
export function halveItBest(games: HalveItState[]): number | null {
  const done = games.filter((g) => g.completed === true);
  return done.length > 0 ? Math.max(...done.map((g) => g.score)) : null;
}
