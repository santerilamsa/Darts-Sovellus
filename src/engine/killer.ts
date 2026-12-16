/** @file Killer-seurapelin logiikka puhtaina funktioina. Tila lasketaan tikoista, joten kumoaminen poistaa viimeisen tikan.
 * Yhden tikan vaikutus (killerStep) on yhteinen paikalliselle ja verkkopelille. */

import { Player } from '../types/darts';
import { nextActiveIndex } from './forfeit';

export const KILLER_LIVES = 3;
export const KILLER_DARTS_PER_TURN = 3;

export interface KillerState {
  id: string;
  game: 'killer';
  players: Player[];
  // Pelaajan oma numero 1-20 (jokaisella eri).
  numbers: Record<string, number>;
  lives: number;
  // Tikka: sen pelaajan tunnus, jonka tuplaan osui, tai null = ohi.
  darts: (string | null)[];
  createdAt: number;
  updatedAt: number;
}

/** Pelitilanne tikan jälkeen. Verkkopeli tallentaa tämän huoneeseen sellaisenaan. */
export interface KillerTable {
  livesLeft: Record<string, number>;
  killers: string[];
  // Pelistä pudonneet (elämät loppu tai luovutus): heidän vuoronsa ohitetaan.
  out: string[];
  activePlayerIndex: number;
  // Vuoron tikat; '' = ohi.
  turnDarts: string[];
  // Tyhjä, kun peli on kesken.
  winnerIds: string[];
}

export interface KillerView {
  lives: Record<string, number>;
  killers: string[];
  activePlayerIndex: number;
  currentTurnDarts: (string | null)[];
  isFinished: boolean;
  winnerId: string | null;
}

/** Arpoo jokaiselle pelaajalle eri numeron 1-20. */
export function drawKillerNumbers(players: Player[], random: () => number = Math.random): Record<string, number> {
  const pool = Array.from({ length: 20 }, (_, i) => i + 1);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const numbers: Record<string, number> = {};
  players.forEach((p, i) => (numbers[p.id] = pool[i]));
  return numbers;
}

/** Luo uuden Killer-pelin 2-6 pelaajalle. */
export function createKiller(
  players: Player[],
  now: number = Date.now(),
  numbers: Record<string, number> = drawKillerNumbers(players),
  lives: number = KILLER_LIVES
): KillerState {
  return {
    id: `killer_${now}_${Math.random().toString(36).substring(2, 7)}`,
    game: 'killer',
    players,
    numbers,
    lives,
    darts: [],
    createdAt: now,
    updatedAt: now
  };
}

/** Alkutilanne: kaikilla täydet elämät, ensimmäinen pelaaja aloittaa. */
export function killerStart(ids: string[], lives: number = KILLER_LIVES): KillerTable {
  return {
    livesLeft: Object.fromEntries(ids.map((id) => [id, lives])),
    killers: [],
    out: [],
    activePlayerIndex: 0,
    turnDarts: [],
    winnerIds: []
  };
}

/**
 * Yhden tikan vaikutus. Pelaaja muuttuu tappajaksi osumalla oman numeronsa tuplaan.
 * Tappajan osuma vastustajan tuplaan vie tältä elämän, ja osuma omaan tuplaan vie oman elämän.
 * Elämänsä menettänyt putoaa pelistä, ja viimeinen jäljellä oleva voittaa.
 * `target` on sen pelaajan tunnus, jonka tuplaan osui, tai '' = ohi.
 */
export function killerStep(table: KillerTable, ids: string[], target: string): KillerTable {
  const thrower = ids[table.activePlayerIndex];
  let { livesLeft, killers, out } = table;
  const turnDarts = [...table.turnDarts, target];
  if (target !== '' && livesLeft[target] > 0) {
    if (!killers.includes(thrower)) {
      if (target === thrower) killers = [...killers, thrower];
    } else {
      livesLeft = { ...livesLeft, [target]: livesLeft[target] - 1 };
      if (livesLeft[target] === 0) out = [...out, target];
    }
  }
  const next = { ...table, livesLeft, killers, out, turnDarts };

  const remaining = ids.filter((id) => !out.includes(id));
  if (remaining.length === 1) return { ...next, turnDarts: [], winnerIds: remaining };
  if (turnDarts.length < KILLER_DARTS_PER_TURN && !out.includes(thrower)) return next;
  const players = ids.map((id) => ({ id }) as Player);
  return { ...next, turnDarts: [], activePlayerIndex: nextActiveIndex(players, out, table.activePlayerIndex) };
}

/** Laskee tilanteen tikoista. */
export function killerView(state: KillerState): KillerView {
  const ids = state.players.map((p) => p.id);
  let table = killerStart(ids, state.lives);
  for (const target of state.darts) {
    if (table.winnerIds.length > 0) break;
    table = killerStep(table, ids, target ?? '');
  }
  return killerTableView(table);
}

/** Pelitilanne näkymän muodossa (paikallinen ja verkkopeli). */
export function killerTableView(table: KillerTable): KillerView {
  return {
    lives: table.livesLeft,
    killers: table.killers,
    activePlayerIndex: table.activePlayerIndex,
    currentTurnDarts: table.turnDarts.map((t) => t || null),
    isFinished: table.winnerIds.length > 0,
    winnerId: table.winnerIds[0] ?? null
  };
}

/** Kirjaa tikan (pelaajan tunnus, jonka tuplaan osui, tai null = ohi). */
export function killerThrow(state: KillerState, target: string | null, now: number = Date.now()): KillerState {
  if (killerView(state).isFinished) return state;
  if (target !== null && !(target in state.numbers)) return state;
  return { ...state, darts: [...state.darts, target], updatedAt: now };
}

/** Kumoaa viimeisen tikan (myös pelin päättäneen). */
export function killerUndo(state: KillerState, now: number = Date.now()): KillerState {
  if (state.darts.length === 0) return state;
  return { ...state, darts: state.darts.slice(0, -1), updatedAt: now };
}
