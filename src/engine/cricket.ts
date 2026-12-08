/** @file Cricket-pelin logiikka puhtaina funktioina. Tila rakennetaan tapahtumista, joten kumoaminen on toisto ilman viimeistä tapahtumaa. */

import { nextActiveIndex } from './forfeit';
import { CricketDart, CricketEvent, CricketState, CricketTurnRecord, CricketVariant, Player } from '../types/darts';

/** Cricketin numerot sulkemisjärjestyksessä (näyttöjärjestys): 20 → 15 ja Bull. */
export const CRICKET_NUMBERS: number[] = [20, 19, 18, 17, 16, 15, 25];
/** Tikkoja vuorolla. */
export const CRICKET_DARTS_PER_TURN = 3;
/** Merkintöjä numeron sulkemiseen. */
export const CRICKET_MARKS_TO_CLOSE = 3;

/** Numeron pistearvo: 15-20 = numero, Bull = 25. */
export function cricketNumberValue(n: number): number {
  return n;
}

/** Näyttönimi numerolle. */
export function cricketNumberLabel(n: number): string {
  return n === 25 ? 'Bull' : String(n);
}

function emptyMarks(): Record<number, number> {
  const marks: Record<number, number> = {};
  CRICKET_NUMBERS.forEach((n) => {
    marks[n] = 0;
  });
  return marks;
}

/** Luo uuden Cricket-pelin 1-6 pelaajalle. */
export function createCricket(
  players: Player[],
  now: number = Date.now(),
  id?: string,
  variant: CricketVariant = 'standard'
): CricketState {
  const marks: Record<string, Record<number, number>> = {};
  const points: Record<string, number> = {};
  players.forEach((p) => {
    marks[p.id] = emptyMarks();
    points[p.id] = 0;
  });
  return {
    id: id ?? `cricket_${now}_${Math.random().toString(36).substring(2, 7)}`,
    game: 'cricket',
    // Kenttä tallennetaan vain Cut-Throatille, joten tavallisen Cricketin tallenteet pysyvät ennallaan.
    ...(variant === 'cut_throat' ? { variant } : {}),
    players,
    activePlayerIndex: 0,
    marks,
    points,
    currentTurnDarts: [],
    turns: [],
    events: [],
    isFinished: false,
    createdAt: now,
    updatedAt: now
  };
}

/** Pelataanko Cut-Throat-muunnelmaa. */
export function isCutThroat(state: Pick<CricketState, 'variant'>): boolean {
  return state.variant === 'cut_throat';
}

/** Onko pelaajalla kaikki numerot suljettu. */
export function cricketAllClosed(state: CricketState, playerId: string): boolean {
  return CRICKET_NUMBERS.every((n) => (state.marks[playerId]?.[n] ?? 0) >= CRICKET_MARKS_TO_CLOSE);
}

/** Pelaajan tikkojen kokonaismäärä (päättyneet vuorot + kesken oleva vuoro). */
export function cricketDartsThrown(state: CricketState, playerId: string): number {
  const finished = state.turns.filter((t) => t.playerId === playerId).reduce((sum, t) => sum + t.darts.length, 0);
  const active = state.players[state.activePlayerIndex]?.id === playerId ? state.currentTurnDarts.length : 0;
  return finished + active;
}

/** Sisäinen: laskee yksittäisen tikan vaikutuksen. */
function applyDart(state: CricketState, dart: CricketDart, now: number): CricketState {
  if (state.isFinished) return state;
  const player = state.players[state.activePlayerIndex];
  if (!player) return state;

  const darts = [...state.currentTurnDarts, dart];
  const marks = { ...state.marks, [player.id]: { ...state.marks[player.id] } };
  const points = { ...state.points };

  if (CRICKET_NUMBERS.includes(dart.sector)) {
    const current = marks[player.id][dart.sector] ?? 0;
    const total = current + dart.multiplier;
    marks[player.id][dart.sector] = Math.min(CRICKET_MARKS_TO_CLOSE, total);
    const extra = total > CRICKET_MARKS_TO_CLOSE ? total - CRICKET_MARKS_TO_CLOSE : 0;
    // Pisteitä tulee vain vastustajista, jotka eivät ole vielä sulkeneet numeroa.
    const openOpponents = state.players.filter(
      (p) => p.id !== player.id && (state.marks[p.id]?.[dart.sector] ?? 0) < CRICKET_MARKS_TO_CLOSE
    );
    const gained = extra * cricketNumberValue(dart.sector);
    if (extra > 0 && isCutThroat(state)) {
      // Cut-Throat: pisteet menevät jokaiselle vastustajalle, jolla numero on auki.
      openOpponents.forEach((p) => {
        points[p.id] = (points[p.id] ?? 0) + gained;
      });
    } else if (extra > 0 && openOpponents.length > 0) {
      points[player.id] = (points[player.id] ?? 0) + gained;
    }
  }

  let next: CricketState = { ...state, marks, points, currentTurnDarts: darts, updatedAt: now };

  // Voitto: kaikki suljettu, ja pisteet vähintään yhtä suuret kuin kaikilla vastustajilla
  // (Cut-Throat: enintään yhtä suuret). Yksin pelatessa riittää sulkeminen.
  const closed = CRICKET_NUMBERS.every((n) => (marks[player.id][n] ?? 0) >= CRICKET_MARKS_TO_CLOSE);
  const own = points[player.id] ?? 0;
  const leads = state.players.every(
    (p) => p.id === player.id || (isCutThroat(state) ? own <= (points[p.id] ?? 0) : own >= (points[p.id] ?? 0))
  );
  if (closed && leads) {
    next = recordTurn(next, now);
    return { ...next, isFinished: true, winnerPlayerId: player.id, finishedAt: now };
  }

  if (darts.length >= CRICKET_DARTS_PER_TURN) {
    next = recordTurn(next, now);
    next = { ...next, activePlayerIndex: nextActiveIndex(next.players, next.forfeitedPlayerIds, next.activePlayerIndex) };
  }
  return next;
}

/** Laskee vuoron merkinnät ja pisteet tikoista ja siirtää vuoron tilastotietoihin. */
function recordTurn(state: CricketState, now: number): CricketState {
  const player = state.players[state.activePlayerIndex];
  // Pisteet: kaikkien pelaajien pisteiden kasvu vuoron aikana. Vuorossa olevan pelaajan omat pisteet
  // (tavallinen Cricket) tai vastustajille annetut pisteet (Cut-Throat); vuorojen summa = kaikkien pisteet.
  const total = state.players.reduce((sum, p) => sum + (state.points[p.id] ?? 0), 0);
  const pointsBefore = state.turns.reduce((sum, t) => sum + t.points, 0);
  const record: CricketTurnRecord = {
    playerId: player.id,
    darts: state.currentTurnDarts,
    marks: state.currentTurnDarts.filter((d) => CRICKET_NUMBERS.includes(d.sector)).reduce((sum, d) => sum + d.multiplier, 0),
    points: total - pointsBefore
  };
  return { ...state, turns: [...state.turns, record], currentTurnDarts: [], updatedAt: now };
}

function applyEvent(state: CricketState, event: CricketEvent, now: number): CricketState {
  if (state.isFinished) return state;
  if (event.type === 'dart') return applyDart(state, event.dart, now);
  // end_turn
  const recorded = recordTurn(state, now);
  return { ...recorded, activePlayerIndex: nextActiveIndex(recorded.players, recorded.forfeitedPlayerIds, recorded.activePlayerIndex) };
}

/** Kirjaa tikan (sector 0 = huti). */
export function cricketThrow(state: CricketState, dart: CricketDart, now: number = Date.now()): CricketState {
  if (state.isFinished) return state;
  const event: CricketEvent = { type: 'dart', dart };
  const next = applyEvent(state, event, now);
  return { ...next, events: [...state.events, event] };
}

/** Päättää vuoron ennen kolmatta tikkaa. */
export function cricketEndTurn(state: CricketState, now: number = Date.now()): CricketState {
  if (state.isFinished) return state;
  const event: CricketEvent = { type: 'end_turn' };
  const next = applyEvent(state, event, now);
  return { ...next, events: [...state.events, event] };
}

/** Kumoaa viimeisimmän tapahtuman toistamalla pelin ilman sitä (myös pelin päättäneen). */
export function cricketUndo(state: CricketState, now: number = Date.now()): CricketState {
  if (state.events.length === 0) return state;
  const events = state.events.slice(0, -1);
  let next = createCricket(state.players, state.createdAt, state.id, state.variant);
  // [AI] Harjoitusmerkintä ei synny tapahtumista, joten se kopioidaan uuteen tilaan.
  if (state.practice) next = { ...next, practice: true };
  for (const event of events) {
    next = { ...applyEvent(next, event, now), events: [...next.events, event] };
  }
  return { ...next, updatedAt: now };
}

/** Pelaajan vuorojen lukumäärä (päättyneet vuorot). */
export function cricketRoundsPlayed(state: CricketState, playerId: string): number {
  return state.turns.filter((t) => t.playerId === playerId).length;
}
