/**
 * @file Harjoittelu kaverin kanssa samalla laitteella (2–4 pelaajaa). Jokainen pelaa omaa harjoituspeliään,
 * ja vuoro vaihtuu kierroksen (tai yrityksen / kolmen tikan) jälkeen. Puhtaat funktiot, joten logiikka on testattavissa.
 */

import { SharedTrainingSession } from '../types/darts';
import { bobs27Undo, createBobs27 } from './bobs27';
import { checkout121Successes, checkout121Undo, createCheckout121 } from './checkout121';
import { atcProgress, atcUndo, createAtc, getAtcTargets } from './atc';
import { catch40Successes, catch40Undo, createCatch40 } from './catch40';
import { createHalveIt, halveItUndo } from './halveit';
import { createJdc, createShanghaiPractice, practiceProgress, practiceUndo } from './shanghaiJdc';

export const DUEL_MIN_PLAYERS = 2;
export const DUEL_MAX_PLAYERS = 4;

export type DuelTrainingGame = SharedTrainingSession['game'];

export interface DuelPlayer {
  id: string;
  name: string;
}

/** Yhteisen laitteen harjoituskaksintaistelun tila. */
export interface TrainingDuelState {
  id: string;
  game: DuelTrainingGame;
  sessions: SharedTrainingSession[]; // pelaajien omat pelit heittojärjestyksessä
  active: number; // vuorossa olevan pelaajan indeksi
  turnStartUnits: number; // vuorossa olevan pelaajan kierros-/yritysmäärä vuoron alussa
  log: number[]; // pelaajan indeksi jokaista kirjattua tikkaa kohden (kumoamista varten)
  createdAt: number;
  updatedAt: number;
}

/** Luo pelaajalle uuden pelin. */
export function createSessionFor(
  game: DuelTrainingGame,
  player: DuelPlayer,
  includeBull: boolean,
  now: number = Date.now()
): SharedTrainingSession {
  switch (game) {
    case 'bobs27':
      return createBobs27(player.id, player.name, includeBull, now);
    case 'checkout121':
      return createCheckout121(player.id, player.name, now);
    case 'atc':
      return createAtc(player.id, player.name, includeBull, now);
    case 'catch40':
      return createCatch40(player.id, player.name, now);
    case 'halveit':
      return createHalveIt(player.id, player.name, now);
    case 'shanghai_practice':
      return createShanghaiPractice(player.id, player.name, now);
    case 'jdc':
      return createJdc(player.id, player.name, now);
  }
}

/** Heitettyjen tikkojen määrä. */
export function dartCount(s: SharedTrainingSession): number {
  switch (s.game) {
    case 'bobs27':
      return s.rounds.reduce((n, r) => n + r.darts.length, 0) + s.currentDarts.length;
    case 'halveit':
      return s.rounds.reduce((n, r) => n + r.darts.length, 0) + s.currentDarts.length;
    case 'checkout121':
    case 'catch40':
      return s.attempts.reduce((n, a) => n + a.darts, 0);
    case 'atc':
    case 'shanghai_practice':
    case 'jdc':
      return s.darts.length;
  }
}

/** Valmiit vuoroyksiköt: kierrokset, yritykset tai kolmen tikan sarjat. Yksikön täyttyminen päättää vuoron. */
export function unitCount(s: SharedTrainingSession): number {
  switch (s.game) {
    case 'bobs27':
    case 'halveit':
      return s.rounds.length;
    case 'checkout121':
    case 'catch40':
      return s.attempts.length;
    case 'atc':
    case 'shanghai_practice':
    case 'jdc':
      return Math.floor(s.darts.length / 3);
  }
}

/** Kumoaa pelaajan viimeisimmän kirjauksen. */
export function undoSession(s: SharedTrainingSession, now: number = Date.now()): SharedTrainingSession {
  switch (s.game) {
    case 'bobs27':
      return bobs27Undo(s, now);
    case 'checkout121':
      return checkout121Undo(s, now);
    case 'atc':
      return atcUndo(s, now);
    case 'catch40':
      return catch40Undo(s, now);
    case 'halveit':
      return halveItUndo(s, now);
    case 'shanghai_practice':
    case 'jdc':
      return practiceUndo(s, now);
  }
}

/** Luo kaksintaistelun. Pelaajia 2–4; muuten null. */
export function createTrainingDuel(
  game: DuelTrainingGame,
  players: DuelPlayer[],
  includeBull: boolean = false,
  now: number = Date.now()
): TrainingDuelState | null {
  if (players.length < DUEL_MIN_PLAYERS || players.length > DUEL_MAX_PLAYERS) return null;
  return {
    id: `duel_${now}_${Math.random().toString(36).substring(2, 7)}`,
    game,
    sessions: players.map((p) => createSessionFor(game, p, includeBull, now)),
    active: 0,
    turnStartUnits: 0,
    log: [],
    createdAt: now,
    updatedAt: now
  };
}

/** Kaikkien pelit ovat päättyneet. */
export const duelFinished = (duel: TrainingDuelState): boolean => duel.sessions.every((s) => s.isFinished);

/** Seuraava pelaaja, jonka peli on kesken (voi olla sama pelaaja, jos muut ovat valmiita). */
function nextActive(sessions: SharedTrainingSession[], from: number): number {
  for (let step = 1; step <= sessions.length; step++) {
    const i = (from + step) % sessions.length;
    if (!sessions[i].isFinished) return i;
  }
  return from;
}

/** Kumoaa viimeisimmän tikan, vaikka sen olisi heittänyt edellinen pelaaja. */
export function duelUndo(duel: TrainingDuelState, now: number = Date.now()): TrainingDuelState {
  const last = duel.log[duel.log.length - 1];
  if (last === undefined) return duel;
  const before = duel.sessions[last];
  const after = undoSession(before, now);
  // [AI] Etuajassa lopetettu peli vain avautuu (tikka ei poistu), joten lokista ei poisteta mitään.
  const reopenedOnly = before.isFinished && !after.isFinished && dartCount(before) === dartCount(after);
  const removed = reopenedOnly ? 0 : Math.max(1, dartCount(before) - dartCount(after));
  const sessions = duel.sessions.map((s, i) => (i === last ? after : s));
  return {
    ...duel,
    sessions,
    active: last,
    turnStartUnits: unitCount(after),
    log: duel.log.slice(0, Math.max(0, duel.log.length - removed)),
    updatedAt: now
  };
}

/**
 * Ottaa vastaan vuorossa olevan pelaajan uuden tilan pelikomponentilta.
 * Eteenpäin menevä kirjaus lisätään lokiin ja vaihtaa vuoron, kun kierros täyttyy tai peli päättyy.
 * Kumoaminen kesken omaa vuoroa kumoaa oman tikan; vuoron alussa se palaa edelliseen tikkaan (myös toisen pelaajan).
 */
export function duelApply(duel: TrainingDuelState, next: SharedTrainingSession, now: number = Date.now()): TrainingDuelState {
  const prev = duel.sessions[duel.active];
  if (next === prev || next.id !== prev.id) return duel;
  const diff = dartCount(next) - dartCount(prev);

  // [AI] Päättynyt tila ei ole koskaan kumoaminen: Halve-Itin tallennus kesken kierroksen vain hylkää keskeneräiset tikat.
  if (!next.isFinished && (diff < 0 || (diff === 0 && prev.isFinished))) {
    if (duel.log[duel.log.length - 1] !== duel.active) return duelUndo(duel, now);
    const removed = Math.max(1, -diff);
    return {
      ...duel,
      sessions: duel.sessions.map((s, i) => (i === duel.active ? next : s)),
      turnStartUnits: Math.min(duel.turnStartUnits, unitCount(next)),
      log: duel.log.slice(0, Math.max(0, duel.log.length - removed)),
      updatedAt: now
    };
  }

  const sessions = duel.sessions.map((s, i) => (i === duel.active ? next : s));
  const log = diff < 0 ? duel.log.slice(0, duel.log.length + diff) : [...duel.log, ...Array(diff).fill(duel.active)];
  const turnOver = next.isFinished || unitCount(next) > duel.turnStartUnits;
  if (!turnOver) return { ...duel, sessions, log, updatedAt: now };
  const active = nextActive(sessions, duel.active);
  return { ...duel, sessions, log, active, turnStartUnits: unitCount(sessions[active]), updatedAt: now };
}

/** Pelaajan tulos vertailua varten: suurempi key on parempi. */
export interface DuelScore {
  key: number;
  value: number;
  unit: 'points' | 'checkouts' | 'darts' | 'targets';
}

export function duelScore(s: SharedTrainingSession): DuelScore {
  switch (s.game) {
    case 'bobs27':
    case 'halveit':
      return { key: s.score, value: s.score, unit: 'points' };
    case 'checkout121': {
      const n = checkout121Successes(s);
      return { key: n, value: n, unit: 'checkouts' };
    }
    case 'catch40': {
      const n = catch40Successes(s);
      return { key: n, value: n, unit: 'checkouts' };
    }
    case 'atc': {
      if (s.completed) return { key: 1_000_000 - s.darts.length, value: s.darts.length, unit: 'darts' };
      const reached = atcProgress(s);
      return { key: reached, value: reached, unit: 'targets' };
    }
    case 'shanghai_practice':
    case 'jdc': {
      const score = practiceProgress(s).score;
      return { key: score, value: score, unit: 'points' };
    }
  }
}

/** Kohteiden kokonaismäärä Around the Clockissa (tuloksen näyttämiseen). */
export const atcTargetCount = (s: SharedTrainingSession): number => (s.game === 'atc' ? getAtcTargets(s.includeBull).length : 0);

export interface DuelStanding {
  index: number;
  playerId: string;
  name: string;
  score: DuelScore;
  rank: number; // 1 = paras; tasatuloksella sama sija
}

/** Tulosjärjestys parhaasta heikoimpaan. */
export function duelStandings(duel: TrainingDuelState): DuelStanding[] {
  const rows = duel.sessions.map((s, index) => ({ index, playerId: s.playerId, name: s.playerName, score: duelScore(s) }));
  const sorted = [...rows].sort((a, b) => b.score.key - a.score.key || a.index - b.index);
  return sorted.map((r) => ({ ...r, rank: sorted.findIndex((o) => o.score.key === r.score.key) + 1 }));
}

/** Uusi peli samoilla pelaajilla ja asetuksilla. */
export function duelRematch(duel: TrainingDuelState, now: number = Date.now()): TrainingDuelState {
  const players = duel.sessions.map((s) => ({ id: s.playerId, name: s.playerName }));
  const first = duel.sessions[0];
  const includeBull = 'includeBull' in first ? first.includeBull : false;
  return createTrainingDuel(duel.game, players, includeBull, now) as TrainingDuelState;
}
