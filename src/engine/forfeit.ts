/** @file Verkkopelin luovutus: luovuttaneen pelaajan vuorot ohitetaan, ja viimeinen jäljelle jäänyt pelaaja voittaa. */

import type { CricketState, MatchState, Player } from '../types/darts';

/** Aika, jonka jälkeen vuorossa oleva pelaaja voidaan merkitä luovuttaneeksi (sama raja Firestore-säännöissä). */
export const FORFEIT_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Seuraava vuorossa oleva pelaaja kohdasta `from` eteenpäin: luovuttaneet ohitetaan.
 * Ilman luovutuksia tulos on (from + 1) % pelaajamäärä.
 */
export function nextActiveIndex(players: Player[], forfeited: string[] | undefined, from: number): number {
  const n = players.length;
  if (n === 0) return 0;
  for (let step = 1; step <= n; step++) {
    const index = (from + step) % n;
    if (!forfeited?.includes(players[index].id)) return index;
  }
  return from % n;
}

/** Pelaajat, jotka eivät ole luovuttaneet. */
export function remainingPlayers(players: Player[], forfeited: string[] | undefined): Player[] {
  return players.filter((p) => !forfeited?.includes(p.id));
}

/** Onko pelaaja luovuttanut. */
export function hasForfeited(state: { forfeitedPlayerIds?: string[] }, playerId: string): boolean {
  return !!state.forfeitedPlayerIds?.includes(playerId);
}

/**
 * x01: pelaaja luovuttaa. Jos jäljelle jää yksi pelaaja, hän voittaa ottelun. Muuten peli jatkuu ilman
 * luovuttajaa; jos luovuttaja oli vuorossa, hänen kesken jäänyt vuoronsa hylätään ja vuoro siirtyy seuraavalle.
 */
export function forfeitX01(state: MatchState, playerId: string, now: number = Date.now()): MatchState {
  if (state.isFinished || hasForfeited(state, playerId) || !state.players.some((p) => p.id === playerId)) return state;
  const forfeitedPlayerIds = [...(state.forfeitedPlayerIds ?? []), playerId];
  const remaining = remainingPlayers(state.players, forfeitedPlayerIds);

  if (remaining.length === 1) {
    return { ...state, forfeitedPlayerIds, isFinished: true, winnerPlayerId: remaining[0].id, updatedAt: now };
  }
  if (state.players[state.activePlayerIndex]?.id !== playerId) {
    return { ...state, forfeitedPlayerIds, updatedAt: now };
  }
  const next = nextActiveIndex(state.players, forfeitedPlayerIds, state.activePlayerIndex);
  const nextId = state.players[next].id;
  return {
    ...state,
    forfeitedPlayerIds,
    activePlayerIndex: next,
    currentTurnDarts: [],
    turnStartScore: { ...state.turnStartScore, [nextId]: state.playerScores[nextId] },
    updatedAt: now
  };
}

/**
 * Cricket: pelaaja luovuttaa. Jos jäljelle jää yksi pelaaja, hän voittaa. Muuten peli jatkuu; jos luovuttaja
 * oli vuorossa, hänen jo heittämänsä tikat kirjataan vuoroksi (merkinnät ja pisteet on jo laskettu) ja vuoro siirtyy.
 */
export function forfeitCricket(state: CricketState, playerId: string, now: number = Date.now()): CricketState {
  if (state.isFinished || hasForfeited(state, playerId) || !state.players.some((p) => p.id === playerId)) return state;
  const forfeitedPlayerIds = [...(state.forfeitedPlayerIds ?? []), playerId];
  const remaining = remainingPlayers(state.players, forfeitedPlayerIds);

  if (remaining.length === 1) {
    return { ...state, forfeitedPlayerIds, isFinished: true, winnerPlayerId: remaining[0].id, finishedAt: now, updatedAt: now };
  }
  if (state.players[state.activePlayerIndex]?.id !== playerId) {
    return { ...state, forfeitedPlayerIds, updatedAt: now };
  }
  let turns = state.turns;
  if (state.currentTurnDarts.length > 0) {
    const total = state.players.reduce((sum, p) => sum + (state.points[p.id] ?? 0), 0);
    const pointsBefore = state.turns.reduce((sum, t) => sum + t.points, 0);
    // Cricketin numerot (sama kuin cricket.ts:n CRICKET_NUMBERS; ei tuoda, jotta moduulit eivät viittaa toisiinsa ristiin).
    const marks = state.currentTurnDarts
      .filter((d) => [20, 19, 18, 17, 16, 15, 25].includes(d.sector))
      .reduce((sum, d) => sum + d.multiplier, 0);
    turns = [...state.turns, { playerId, darts: state.currentTurnDarts, marks, points: total - pointsBefore }];
  }
  return {
    ...state,
    forfeitedPlayerIds,
    turns,
    currentTurnDarts: [],
    activePlayerIndex: nextActiveIndex(state.players, forfeitedPlayerIds, state.activePlayerIndex),
    updatedAt: now
  };
}

/** Luovuttajan oma kopio ottelusta, kun peli jatkuu muilla (3+ pelaajaa): päättynyt ilman voittoa. */
export function forfeiterRecord<T extends { isFinished: boolean; winnerPlayerId?: string }>(state: T): T {
  const { winnerPlayerId: _winner, ...rest } = state;
  return { ...(rest as T), isFinished: true };
}
