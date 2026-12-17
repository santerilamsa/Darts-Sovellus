/**
 * Legin heittohistoria pelihistorian ottelunäkymää varten: vuorot kierroksittain, pelaajakohtaiset
 * yhteenvedot ja kaavioiden sarjat. Laskee vain x01-ottelut ja lukee vuorot samalla tavalla kuin muu tilastokoodi,
 * joten myös tiiviinä tallennetut ja vanhat ottelut (legillä edellisten legien vuoroja mukana) näkyvät oikein.
 */
import { DartThrow, MatchState, TurnRecord } from '../types/darts';
import { hydrateMatch } from './matchCompact';
import { getLegOwnTurns } from './scoring';

/** Yksi pelaajan vuoro legissä. */
export interface LegTurnRow {
  turnIndex: number;
  playerId: string;
  /** Pelaajan oma vuoronumero legissä (1 alkaen). */
  turnNo: number;
  darts: DartThrow[];
  /** Vuoron pisteet: bustissa 0, Double/Master Inin laskemattomat tikat nollana. */
  points: number;
  startScore: number;
  /** Jäljellä vuoron jälkeen (bustissa sama kuin ennen vuoroa). */
  remaining: number;
  isBust: boolean;
  isCheckout: boolean;
  /** Vuoro kirjattiin summana, joten tikat ovat arvioita eikä niitä näytetä yksitellen. */
  estimated: boolean;
  /** Vuorossa oli tikka, jota ei lasketa (Double/Master In ei vielä auki). */
  hasUncounted: boolean;
}

/** Pelaajan yhteenveto legistä. */
export interface LegPlayerSummary {
  playerId: string;
  turns: number;
  darts: number;
  points: number;
  /** 3 tikan keskiarvo legissä, null jos pelaaja ei heittänyt. */
  average: number | null;
  highestTurn: number;
  /** Jäljellä legin lopussa. */
  remaining: number;
  won: boolean;
}

export interface LegHistory {
  /** Järjestysnumero ottelussa (1 alkaen). */
  number: number;
  setIndex: number;
  startingScore: number;
  winnerPlayerId?: string;
  /** Epätosi keskeytyneelle legille (luovutus tai ottelu jäi kesken). */
  finished: boolean;
  turns: LegTurnRow[];
  players: LegPlayerSummary[];
  /** Kierrokset: jokaisella pelaajalla oma n:s vuoro (undefined, kun pelaaja ei heittänyt kierrosta). */
  rounds: (LegTurnRow | undefined)[][];
  /** Jäljellä olevat pisteet pelaajittain: alkupisteet ja sen jälkeen jäljellä kunkin oman vuoron jälkeen. */
  remainingSeries: Record<string, number[]>;
  /** Vuorojen summat pelaajittain oman vuoron järjestyksessä. */
  turnPointsSeries: Record<string, number[]>;
}

const round1 = (n: number) => Number(n.toFixed(1));

function toRow(turn: TurnRecord, turnNo: number): LegTurnRow {
  // Pisteet tikoista eikä turnScore-kentästä: voittavan vuoron turnScore voi soolopelissä poiketa todellisista.
  const points = turn.isBust ? 0 : turn.darts.reduce((sum, d) => sum + d.score, 0);
  return {
    turnIndex: turn.turnIndex,
    playerId: turn.playerId,
    turnNo,
    darts: turn.darts,
    points,
    startScore: turn.startScore,
    remaining: turn.isBust ? turn.startScore : turn.endScore,
    isBust: turn.isBust,
    isCheckout: turn.checkoutHit,
    estimated: turn.darts.some((d) => d.estimated),
    hasUncounted: turn.darts.some((d) => d.notCounted)
  };
}

function buildLeg(
  match: MatchState,
  turns: TurnRecord[],
  meta: { number: number; setIndex: number; startingScore: number; winnerPlayerId?: string; finished: boolean }
): LegHistory {
  const counters: Record<string, number> = {};
  const rows = turns.map((t) => toRow(t, (counters[t.playerId] = (counters[t.playerId] ?? 0) + 1)));

  const players: LegPlayerSummary[] = match.players.map((p) => {
    const own = rows.filter((r) => r.playerId === p.id);
    const darts = own.reduce((sum, r) => sum + r.darts.length, 0);
    const points = own.reduce((sum, r) => sum + r.points, 0);
    return {
      playerId: p.id,
      turns: own.length,
      darts,
      points,
      average: darts > 0 ? round1((points / darts) * 3) : null,
      highestTurn: own.reduce((max, r) => Math.max(max, r.points), 0),
      remaining: own.at(-1)?.remaining ?? meta.startingScore,
      won: meta.winnerPlayerId === p.id
    };
  });

  const roundCount = Math.max(0, ...players.map((p) => p.turns));
  const rounds = Array.from({ length: roundCount }, (_, i) =>
    match.players.map((p) => rows.find((r) => r.playerId === p.id && r.turnNo === i + 1))
  );

  const remainingSeries: Record<string, number[]> = {};
  const turnPointsSeries: Record<string, number[]> = {};
  for (const p of match.players) {
    const own = rows.filter((r) => r.playerId === p.id);
    remainingSeries[p.id] = [meta.startingScore, ...own.map((r) => r.remaining)];
    turnPointsSeries[p.id] = own.map((r) => r.points);
  }

  return { ...meta, turns: rows, players, rounds, remainingSeries, turnPointsSeries };
}

/**
 * Ottelun legit heittohistorioina. Päättyneiden legien perään tulee keskeneräinen legi, jos ottelussa
 * on sen jälkeen vielä vuoroja (luovutus tai kesken jäänyt ottelu).
 */
export function buildLegHistories(source: MatchState): LegHistory[] {
  const match = hydrateMatch(source);
  const legs = match.completedLegs ?? [];
  const histories = legs.map((leg, idx) =>
    buildLeg(match, getLegOwnTurns(legs, idx), {
      number: idx + 1,
      setIndex: leg.setIndex,
      startingScore: leg.startingScore || match.mode,
      winnerPlayerId: leg.winnerPlayerId,
      finished: true
    })
  );

  const lastEnd = legs.at(-1)?.turns.at(-1)?.turnIndex ?? 0;
  const trailing = (match.allTurns ?? []).filter((t) => t.turnIndex > lastEnd);
  if (trailing.length > 0) {
    histories.push(
      buildLeg(match, trailing, {
        number: legs.length + 1,
        setIndex: (match.completedSets?.length ?? 0) + 1,
        startingScore: match.mode,
        finished: false
      })
    );
  }
  return histories;
}

/** Yhden pelaajan sarja ottelutason kaavioon: legin 3 tikan keskiarvo kustakin legistä, jossa hän heitti. */
export interface LegAveragePoint {
  label: string;
  value: number;
}

/** Pelaajittain legien keskiarvot ottelutason graafiin (vain legit, joissa pelaaja heitti vähintään yhden tikan). */
export function legAverageByPlayer(legs: LegHistory[]): Record<string, LegAveragePoint[]> {
  const result: Record<string, LegAveragePoint[]> = {};
  for (const leg of legs) {
    for (const p of leg.players) {
      if (p.average === null) continue;
      (result[p.playerId] ??= []).push({ label: String(leg.number), value: p.average });
    }
  }
  return result;
}
