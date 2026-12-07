/** @file 121-lopetusharjoituksen pelilogiikka puhtaina funktioina. */

import { Checkout121Attempt, Checkout121State } from '../types/darts';

/** Ensimmäinen kohdeluku. */
export const CHECKOUT121_START = 121;
/** Tikkoja per yritys. */
export const CHECKOUT121_DARTS = 3;
/** Yrityksiä pelissä. */
export const CHECKOUT121_MAX_ATTEMPTS = 20;

/** Luo uuden 121-harjoituksen. */
export function createCheckout121(playerId: string, playerName: string, now: number = Date.now()): Checkout121State {
  return {
    id: `checkout121_${now}_${Math.random().toString(36).substring(2, 7)}`,
    game: 'checkout121',
    playerId,
    playerName,
    target: CHECKOUT121_START,
    attempts: [],
    isFinished: false,
    createdAt: now,
    updatedAt: now
  };
}

/** Onnistuneet yritykset. */
export function checkout121Successes(state: Checkout121State): number {
  return state.attempts.filter((a) => a.success).length;
}

/** Korkein lukema, jonka sai katkaistua, tai null jos ei yhtään. */
export function checkout121Highest(state: Checkout121State): number | null {
  const wins = state.attempts.filter((a) => a.success).map((a) => a.target);
  return wins.length > 0 ? Math.max(...wins) : null;
}

/**
 * Kirjaa yrityksen. dartsUsed 1-3 = lopetus onnistui niin monella tikalla (kohde kasvaa yhdellä),
 * null = ei onnistunut (sama luku uudelleen). Peli päättyy, kun yritykset on käytetty.
 */
export function checkout121Attempt(
  state: Checkout121State,
  dartsUsed: 1 | 2 | 3 | null,
  now: number = Date.now()
): Checkout121State {
  if (state.isFinished) return state;
  const success = dartsUsed !== null;
  const attempt: Checkout121Attempt = {
    target: state.target,
    success,
    // [AI] 121 tai enemmän vaatii aina kolme tikkaa (kahdella tikalla enintään 120), joten onnistuminen = 3 tikkaa.
    darts: CHECKOUT121_DARTS
  };
  const attempts = [...state.attempts, attempt];
  const isFinished = attempts.length >= CHECKOUT121_MAX_ATTEMPTS;
  return {
    ...state,
    attempts,
    target: success ? state.target + 1 : state.target,
    isFinished,
    finishedAt: isFinished ? now : undefined,
    updatedAt: now
  };
}

/** Lopettaa pelin etuajassa (vähintään yksi yritys vaaditaan). */
export function checkout121Finish(state: Checkout121State, now: number = Date.now()): Checkout121State {
  if (state.isFinished || state.attempts.length === 0) return state;
  return { ...state, isFinished: true, finishedAt: now, updatedAt: now };
}

/** Kumoaa viimeisimmän yrityksen, myös pelin päättäneen. */
export function checkout121Undo(state: Checkout121State, now: number = Date.now()): Checkout121State {
  // [AI] Etuajassa lopetettu peli ("Tallenna tulos") vain avataan uudelleen: viimeistä yritystä ei poisteta.
  if (state.isFinished && state.attempts.length < CHECKOUT121_MAX_ATTEMPTS) {
    return { ...state, isFinished: false, finishedAt: undefined, updatedAt: now };
  }
  const last = state.attempts[state.attempts.length - 1];
  if (!last) return state;
  return {
    ...state,
    attempts: state.attempts.slice(0, -1),
    target: last.target,
    isFinished: false,
    finishedAt: undefined,
    updatedAt: now
  };
}
