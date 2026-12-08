/** @file Catch 40 -lopetusharjoituksen pelilogiikka puhtaina funktioina. */

import { Catch40State, Checkout121Attempt } from '../types/darts';

/** Ensimmäinen kohdeluku; kohteet ovat 61–100 järjestyksessä. */
export const CATCH40_FIRST = 61;
/** Kohteiden (yritysten) määrä. */
export const CATCH40_COUNT = 40;
/** Tikkoja per kohde. */
export const CATCH40_DARTS = 3;

/** Luo uuden Catch 40 -pelin. */
export function createCatch40(playerId: string, playerName: string, now: number = Date.now()): Catch40State {
  return {
    id: `catch40_${now}_${Math.random().toString(36).substring(2, 7)}`,
    game: 'catch40',
    playerId,
    playerName,
    attempts: [],
    isFinished: false,
    createdAt: now,
    updatedAt: now
  };
}

/** Nykyinen kohdeluku, tai null jos peli on päättynyt. */
export function catch40Target(state: Catch40State): number | null {
  if (state.isFinished) return null;
  return CATCH40_FIRST + state.attempts.length;
}

/** Onnistuneet lopetukset. */
export function catch40Successes(state: Catch40State): number {
  return state.attempts.filter((a) => a.success).length;
}

/**
 * Voiko luvun lopettaa tuplaan annetulla tikkamäärällä. Kohteista 61–100 yksikään ei onnistu yhdellä
 * tikalla, ja 99 vaatii aina kolme.
 */
export function catch40CanFinish(target: number, darts: 1 | 2 | 3): boolean {
  return darts === 3 || (darts === 2 && target !== 99);
}

/**
 * Kirjaa yrityksen. dartsUsed 2 tai 3 = lopetus onnistui niin monella tikalla, null = ei onnistunut.
 * Seuraava kohde tulee aina, myös epäonnistumisen jälkeen. Peli päättyy 40 yrityksen jälkeen.
 */
export function catch40Attempt(
  state: Catch40State,
  dartsUsed: 1 | 2 | 3 | null,
  now: number = Date.now()
): Catch40State {
  const target = catch40Target(state);
  if (target === null) return state;
  if (dartsUsed !== null && !catch40CanFinish(target, dartsUsed)) return state;
  const success = dartsUsed !== null;
  const attempt: Checkout121Attempt = { target, success, darts: success ? dartsUsed : CATCH40_DARTS };
  const attempts = [...state.attempts, attempt];
  const isFinished = attempts.length >= CATCH40_COUNT;
  return {
    ...state,
    attempts,
    isFinished,
    finishedAt: isFinished ? now : undefined,
    updatedAt: now
  };
}

/** Lopettaa pelin etuajassa (vähintään yksi yritys vaaditaan). */
export function catch40Finish(state: Catch40State, now: number = Date.now()): Catch40State {
  if (state.isFinished || state.attempts.length === 0) return state;
  return { ...state, isFinished: true, finishedAt: now, updatedAt: now };
}

/** Kumoaa viimeisimmän yrityksen, myös pelin päättäneen. */
export function catch40Undo(state: Catch40State, now: number = Date.now()): Catch40State {
  if (state.attempts.length === 0) return state;
  // [AI] Etuajassa lopetettu peli ("Tallenna tulos") vain avataan uudelleen: viimeistä yritystä ei poisteta.
  if (state.isFinished && state.attempts.length < CATCH40_COUNT) {
    return { ...state, isFinished: false, finishedAt: undefined, updatedAt: now };
  }
  return {
    ...state,
    attempts: state.attempts.slice(0, -1),
    isFinished: false,
    finishedAt: undefined,
    updatedAt: now
  };
}

/** Paras tulos (eniten onnistuneita) täydestä, 40 yrityksen pelistä, tai null. */
export function catch40Best(games: Catch40State[]): number | null {
  const full = games.filter((g) => g.attempts.length >= CATCH40_COUNT);
  return full.length > 0 ? Math.max(...full.map(catch40Successes)) : null;
}
