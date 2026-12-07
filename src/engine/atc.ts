/** @file Around the Clock -harjoituksen pelilogiikka puhtaina funktioina. */

import { AtcState } from '../types/darts';

/** Bull-kohde (25 = ulompi ja sisempi Bull kelpaavat). */
export const ATC_BULL = 25;

/** Kohteet järjestyksessä: 1–20 ja valinnaisesti Bull lopuksi. */
export function getAtcTargets(includeBull: boolean): number[] {
  const targets = Array.from({ length: 20 }, (_, i) => i + 1);
  return includeBull ? [...targets, ATC_BULL] : targets;
}

/** Kohteen nimi näytölle. */
export function atcTargetLabel(target: number): string {
  return target === ATC_BULL ? 'Bull' : String(target);
}

/** Luo uuden Around the Clock -pelin. */
export function createAtc(
  playerId: string,
  playerName: string,
  includeBull: boolean,
  now: number = Date.now()
): AtcState {
  return {
    id: `atc_${now}_${Math.random().toString(36).substring(2, 7)}`,
    game: 'atc',
    playerId,
    playerName,
    includeBull,
    darts: [],
    isFinished: false,
    createdAt: now,
    updatedAt: now
  };
}

/** Osuttujen kohteiden määrä (osumat = kuinka pitkälle kellotaulussa on päästy). */
export function atcProgress(state: AtcState): number {
  return state.darts.filter(Boolean).length;
}

/** Nykyinen kohde, tai null jos peli on päättynyt. */
export function atcCurrentTarget(state: AtcState): number | null {
  if (state.isFinished) return null;
  return getAtcTargets(state.includeBull)[atcProgress(state)] ?? null;
}

/** Kirjaa yhden tikan. Osuma siirtää seuraavaan kohteeseen; peli päättyy viimeisen kohteen osumaan. */
export function atcThrow(state: AtcState, hit: boolean, now: number = Date.now()): AtcState {
  if (state.isFinished) return state;
  const darts = [...state.darts, hit];
  const next = { ...state, darts, updatedAt: now };
  const completed = atcProgress(next) >= getAtcTargets(state.includeBull).length;
  if (!completed) return next;
  return { ...next, isFinished: true, completed: true, finishedAt: now };
}

/** Kumoaa viimeisimmän tikan, myös pelin päättäneen. */
export function atcUndo(state: AtcState, now: number = Date.now()): AtcState {
  if (state.darts.length === 0) return state;
  // [AI] Etuajassa lopetettu peli ("Tallenna tulos") vain avataan uudelleen: viimeistä tikkaa ei poisteta.
  if (state.isFinished && state.completed === false) {
    return { ...state, isFinished: false, completed: undefined, finishedAt: undefined, updatedAt: now };
  }
  return {
    ...state,
    darts: state.darts.slice(0, -1),
    isFinished: false,
    completed: undefined,
    finishedAt: undefined,
    updatedAt: now
  };
}

/** Lopettaa pelin kesken (vähintään yksi tikka vaaditaan). Peli ei ole silloin suoritettu loppuun. */
export function atcFinish(state: AtcState, now: number = Date.now()): AtcState {
  if (state.isFinished || state.darts.length === 0) return state;
  return { ...state, isFinished: true, completed: false, finishedAt: now, updatedAt: now };
}

/** Yhteenveto: tikat, osumat, osumaprosentti ja etenemä. */
export function atcSummary(state: AtcState): {
  darts: number;
  hits: number;
  hitPercentage: number;
  reached: number;
  total: number;
} {
  const darts = state.darts.length;
  const hits = atcProgress(state);
  return {
    darts,
    hits,
    hitPercentage: darts > 0 ? Math.round((hits / darts) * 1000) / 10 : 0,
    reached: hits,
    total: getAtcTargets(state.includeBull).length
  };
}

/** Vähiten tikkoja käyttänyt loppuun asti pelattu peli, tai null jos ei yhtään. Bull-peli ja ilman Bullia vertaillaan erikseen. */
export function atcBestDarts(games: AtcState[], includeBull: boolean): number | null {
  const done = games.filter((g) => g.completed === true && g.includeBull === includeBull);
  return done.length > 0 ? Math.min(...done.map((g) => g.darts.length)) : null;
}
