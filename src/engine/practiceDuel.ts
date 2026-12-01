/** @file Verkkoharjoituskaksintaistelun (Halve-It, Around the Clock) pelilogiikka: kaikki pelaavat samaa peliä omassa tahdissaan ja tulokset vertaillaan. */

import { AtcState, HalveItState } from '../types/darts';
import { atcProgress, atcThrow, createAtc, getAtcTargets } from './atc';
import { createHalveIt, halveItDart } from './halveit';

/** Verkossa pelattavat harjoituspelit. */
export type DuelGame = 'halveit' | 'atc';

/** Yhden pelaajan tila kaksintaistelussa. */
export type DuelPlayerState = HalveItState | AtcState;

/** Pelaajan tilan luonti pelin mukaan. Around the Clock verkossa ilman Bullia (20 osumaa). */
export function createDuelState(game: DuelGame, playerId: string, playerName: string, now: number = Date.now()): DuelPlayerState {
  if (game === 'halveit') return createHalveIt(playerId, playerName, now);
  return { ...createAtc(playerId, playerName, false, now), hits: 0 };
}

/** Kirjaa tikan Halve-It-tilaan (pisteet, 0 = ohi). */
export function duelThrowHalveIt(state: HalveItState, points: number, now: number = Date.now()): HalveItState {
  return halveItDart(state, points, now);
}

/** Kirjaa tikan Around the Clock -tilaan ja pitää osumalaskurin (hits) mukana. */
export function duelThrowAtc(state: AtcState, hit: boolean, now: number = Date.now()): AtcState {
  const next = atcThrow(state, hit, now);
  return { ...next, hits: atcProgress(next) };
}

/** Pelaajan etenemä yhtenä rivinä tulostaululle: Halve-It kierrokset ja pisteet, Around the Clock osumat ja tikat. */
export function duelProgress(state: DuelPlayerState): { done: number; total: number; score: number; darts: number } {
  if (state.game === 'halveit') {
    return { done: state.rounds.length, total: 9, score: state.score, darts: state.rounds.length * 3 + state.currentDarts.length };
  }
  const total = getAtcTargets(state.includeBull).length;
  return { done: atcProgress(state), total, score: atcProgress(state), darts: state.darts.length };
}

export interface DuelStanding {
  playerId: string;
  playerName: string;
  finished: boolean;
  done: number;
  total: number;
  score: number;
  darts: number;
}

/**
 * Tulosjärjestys: Halve-It pisteiden mukaan (suurin ensin), Around the Clock valmiina olleet vähiten tikkoja käyttäneet ensin,
 * sen jälkeen kesken olevat edenneimmät ensin. Tasatilanteessa järjestys säilyy (vakaa lajittelu).
 */
export function duelStandings(game: DuelGame, states: DuelPlayerState[]): DuelStanding[] {
  const rows: DuelStanding[] = states.map((s) => {
    const p = duelProgress(s);
    return { playerId: s.playerId, playerName: s.playerName, finished: s.isFinished, done: p.done, total: p.total, score: p.score, darts: p.darts };
  });
  return [...rows].sort((a, b) => {
    if (game === 'halveit') return b.score - a.score;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.darts - b.darts;
    return b.done - a.done || a.darts - b.darts;
  });
}

/** Onko kaikilla peli valmis, ja ketkä voittivat (useampi, jos tasatulos). Ennen valmistumista voittajia ei ole. */
export function duelResult(game: DuelGame, states: DuelPlayerState[]): { done: boolean; winnerIds: string[] } {
  if (states.length === 0 || !states.every((s) => s.isFinished)) return { done: false, winnerIds: [] };
  const rows = duelStandings(game, states);
  const best = rows[0];
  const isTie = (r: DuelStanding) => (game === 'halveit' ? r.score === best.score : r.darts === best.darts);
  return { done: true, winnerIds: rows.filter(isTie).map((r) => r.playerId) };
}
