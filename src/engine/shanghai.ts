/** @file Shanghai-seurapelin logiikka puhtaina funktioina. Tila lasketaan tikoista, joten kumoaminen poistaa viimeisen tikan. */

import { Player } from '../types/darts';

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

/** Laskee pisteet, vuoron ja voittajan tikoista. */
export function shanghaiView(state: ShanghaiState): ShanghaiView {
  const n = state.players.length;
  const scores: Record<string, number> = {};
  state.players.forEach((p) => (scores[p.id] = 0));
  let turn: ShanghaiHit[] = [];
  let turnNo = 0;
  let shanghaiBy: string | null = null;

  for (const hit of state.darts) {
    const player = state.players[turnNo % n];
    const target = Math.floor(turnNo / n) + 1;
    scores[player.id] += hit * target;
    turn.push(hit);
    if (turn.includes(1) && turn.includes(2) && turn.includes(3)) {
      shanghaiBy = player.id;
      break;
    }
    if (turn.length === SHANGHAI_DARTS_PER_TURN) {
      turn = [];
      turnNo++;
    }
  }

  const allRoundsPlayed = turnNo >= state.rounds * n;
  const isFinished = shanghaiBy !== null || allRoundsPlayed;
  const best = Math.max(...state.players.map((p) => scores[p.id]));
  const winnerIds = shanghaiBy
    ? [shanghaiBy]
    : isFinished
      ? state.players.filter((p) => scores[p.id] === best).map((p) => p.id)
      : [];
  const round = Math.min(state.rounds, Math.floor(turnNo / n) + 1);
  return {
    scores,
    activePlayerIndex: turnNo % n,
    round,
    target: round,
    currentTurnDarts: isFinished ? [] : turn,
    isFinished,
    winnerIds,
    shanghaiBy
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
