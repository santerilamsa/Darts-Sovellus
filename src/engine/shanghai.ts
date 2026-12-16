/** @file Shanghai-seurapelin logiikka puhtaina funktioina. Tila lasketaan tikoista, joten kumoaminen poistaa viimeisen tikan.
 * Yhden tikan vaikutus (shanghaiStep) on yhteinen paikalliselle ja verkkopelille. */

import { Player } from '../types/darts';
import { nextActiveIndex } from './forfeit';

/** Kierroksia: kierroksen numero on samalla kohdenumero (1-7). */
export const SHANGHAI_ROUNDS = 7;
export const SHANGHAI_DARTS_PER_TURN = 3;

/** Tikan osuma kohdenumeroon: 0 = ohi, 1 = yksi, 2 = tupla, 3 = kolmoinen. */
export type ShanghaiHit = 0 | 1 | 2 | 3;

export interface ShanghaiState {
  id: string;
  game: 'shanghai';
  players: Player[];
  rounds: number;
  darts: ShanghaiHit[];
  createdAt: number;
  updatedAt: number;
}

/** Pelitilanne tikan jälkeen. Verkkopeli tallentaa tämän huoneeseen sellaisenaan. */
export interface ShanghaiTable {
  scores: Record<string, number>;
  // Luovuttaneet: heidän vuoronsa ohitetaan, eivätkä he voi voittaa.
  out: string[];
  activePlayerIndex: number;
  round: number;
  turnDarts: ShanghaiHit[];
  // Tyhjä, kun peli on kesken.
  winnerIds: string[];
  // Pelaaja, joka voitti Shanghailla, muuten ''.
  shanghaiBy: string;
}

/** Tikoista laskettu pelitilanne. */
export interface ShanghaiView {
  scores: Record<string, number>;
  activePlayerIndex: number;
  round: number;
  target: number;
  currentTurnDarts: ShanghaiHit[];
  isFinished: boolean;
  winnerIds: string[];
  // Voitto Shanghailla: yksi, tupla ja kolmoinen samalla vuorolla.
  shanghaiBy: string | null;
}

/** Luo uuden Shanghai-pelin. */
export function createShanghai(players: Player[], now: number = Date.now(), rounds: number = SHANGHAI_ROUNDS): ShanghaiState {
  return {
    id: `shanghai_${now}_${Math.random().toString(36).substring(2, 7)}`,
    game: 'shanghai',
    players,
    rounds,
    darts: [],
    createdAt: now,
    updatedAt: now
  };
}

/** Alkutilanne: nollapisteet, ensimmäinen kierros. */
export function shanghaiStart(ids: string[]): ShanghaiTable {
  return {
    scores: Object.fromEntries(ids.map((id) => [id, 0])),
    out: [],
    activePlayerIndex: 0,
    round: 1,
    turnDarts: [],
    winnerIds: [],
    shanghaiBy: ''
  };
}

/** Eniten pisteitä saaneet niistä, jotka eivät ole luovuttaneet. */
function leaders(table: ShanghaiTable, ids: string[]): string[] {
  const remaining = ids.filter((id) => !table.out.includes(id));
  const best = Math.max(...remaining.map((id) => table.scores[id]));
  return remaining.filter((id) => table.scores[id] === best);
}

/**
 * Siirtää vuoron seuraavalle. Kierros vaihtuu, kun vuorojärjestys palaa alkuun; viimeisen kierroksen jälkeen
 * eniten pisteitä saaneet voittavat.
 */
export function shanghaiNextTurn(table: ShanghaiTable, ids: string[], rounds: number): ShanghaiTable {
  const players = ids.map((id) => ({ id }) as Player);
  const active = nextActiveIndex(players, table.out, table.activePlayerIndex);
  const next = { ...table, turnDarts: [], activePlayerIndex: active };
  if (active > table.activePlayerIndex) return next;
  return table.round >= rounds ? { ...next, winnerIds: leaders(next, ids) } : { ...next, round: table.round + 1 };
}

/** Yhden tikan vaikutus: osuma tuo kierroksen numeron kerrottuna. Yksi, tupla ja kolmoinen samalla vuorolla voittaa heti. */
export function shanghaiStep(table: ShanghaiTable, ids: string[], rounds: number, hit: ShanghaiHit): ShanghaiTable {
  const thrower = ids[table.activePlayerIndex];
  const scores = { ...table.scores, [thrower]: table.scores[thrower] + hit * table.round };
  const turnDarts = [...table.turnDarts, hit];
  const next = { ...table, scores, turnDarts };
  if (turnDarts.includes(1) && turnDarts.includes(2) && turnDarts.includes(3)) {
    return { ...next, turnDarts: [], shanghaiBy: thrower, winnerIds: [thrower] };
  }
  return turnDarts.length < SHANGHAI_DARTS_PER_TURN ? next : shanghaiNextTurn(next, ids, rounds);
}

/** Laskee pisteet, vuoron ja voittajan tikoista. */
export function shanghaiView(state: ShanghaiState): ShanghaiView {
  const ids = state.players.map((p) => p.id);
  let table = shanghaiStart(ids);
  for (const hit of state.darts) {
    if (table.winnerIds.length > 0) break;
    table = shanghaiStep(table, ids, state.rounds, hit);
  }
  return shanghaiTableView(table);
}

/** Pelitilanne näkymän muodossa (paikallinen ja verkkopeli). */
export function shanghaiTableView(table: ShanghaiTable): ShanghaiView {
  return {
    scores: table.scores,
    activePlayerIndex: table.activePlayerIndex,
    round: table.round,
    target: table.round,
    currentTurnDarts: table.turnDarts,
    isFinished: table.winnerIds.length > 0,
    winnerIds: table.winnerIds,
    shanghaiBy: table.shanghaiBy || null
  };
}

/** Kirjaa tikan. Päättyneeseen peliin ei voi heittää. */
export function shanghaiThrow(state: ShanghaiState, hit: ShanghaiHit, now: number = Date.now()): ShanghaiState {
  if (shanghaiView(state).isFinished) return state;
  return { ...state, darts: [...state.darts, hit], updatedAt: now };
}

/** Kumoaa viimeisen tikan (myös pelin päättäneen). */
export function shanghaiUndo(state: ShanghaiState, now: number = Date.now()): ShanghaiState {
  if (state.darts.length === 0) return state;
  return { ...state, darts: state.darts.slice(0, -1), updatedAt: now };
}
