/** @file Killer-seurapelin logiikka puhtaina funktioina. Tila lasketaan tikoista, joten kumoaminen poistaa viimeisen tikan. */

import { Player } from '../types/darts';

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

/**
 * Laskee tilanteen tikoista. Pelaaja muuttuu tappajaksi osumalla oman numeronsa tuplaan.
 * Tappajan osuma vastustajan tuplaan vie tältä elämän, ja osuma omaan tuplaan vie oman elämän.
 * Elämänsä menettänyt putoaa pelistä, ja viimeinen jäljellä oleva voittaa.
 */
export function killerView(state: KillerState): KillerView {
  const ids = state.players.map((p) => p.id);
  const lives: Record<string, number> = {};
  ids.forEach((id) => (lives[id] = state.lives));
  const killers = new Set<string>();
  const alive = () => ids.filter((id) => lives[id] > 0);
  let active = 0;
  let turn: (string | null)[] = [];

  const nextAlive = (from: number) => {
    for (let step = 1; step <= ids.length; step++) {
      const idx = (from + step) % ids.length;
      if (lives[ids[idx]] > 0) return idx;
    }
    return from;
  };

  for (const target of state.darts) {
    if (alive().length <= 1) break;
    const thrower = ids[active];
    turn.push(target);
    if (target !== null && lives[target] > 0) {
      if (!killers.has(thrower)) {
        if (target === thrower) killers.add(thrower);
      } else {
        lives[target]--;
      }
    }
    const throwerOut = lives[thrower] <= 0;
    if (alive().length <= 1) break;
    if (turn.length === KILLER_DARTS_PER_TURN || throwerOut) {
      turn = [];
      active = nextAlive(active);
    }
  }

  const remaining = alive();
  const isFinished = remaining.length <= 1 && ids.length > 1;
  return {
    lives,
    killers: [...killers],
    activePlayerIndex: active,
    currentTurnDarts: isFinished ? [] : turn,
    isFinished,
    winnerId: isFinished ? remaining[0] ?? null : null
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
