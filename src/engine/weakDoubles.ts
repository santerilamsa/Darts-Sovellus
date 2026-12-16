/**
 * @file Tuplakohtaiset heikkoudet: mitkä tuplat menevät ohi useammin kuin pelaajan oma tuplataso ennustaa.
 * Aineistona ottelujen lopetusyritykset sekä Bob's 27:n ja JDC Challengen tuplat.
 */

import { Bobs27State, JdcState, MatchState, TrainingSession } from '../types/darts';
import { computeDoubleStats } from './doubleStats';
import { practiceProgress } from './shanghaiJdc';

/** Vain viimeisimmät harjoituspelit (per peli), jotta vanha taso ei paina. */
export const PRACTICE_GAME_WINDOW = 10;
/** Tuplaan tarvittavat yritykset sekä muihin tupliin samasta lähteestä, ennen kuin vertailusta päätellään mitään. */
export const WEAK_DOUBLE_MIN_ATTEMPTS = 20;
/** Heikon tuplan osumia saa olla enintään tämä osuus omalla tasolla odotetuista. */
export const WEAK_DOUBLE_RATIO = 0.7;
/** Lisäksi eron pitää olla näin monta keskihajontaa, ettei pelkkä sattuma riitä (tuplia vertaillaan 20 kpl). */
export const WEAK_DOUBLE_Z = 1.5;
/** Kerralla nostetaan esiin enintään näin monta tuplaa, jotta harjoittelulla on kohde. */
export const WEAK_DOUBLE_MAX = 3;

/** Bull on lähtökohtaisesti muita tuplia vaikeampi, joten sitä ei verrata niihin. */
const BULL = 25;

export interface DoubleResult {
  /** Tuplan numero 1-20. */
  double: number;
  /** Vertailuun kelpaavat yritykset ja osumat. */
  attempts: number;
  hits: number;
  /** Osumaprosentti. */
  rate: number;
  /** Prosentti, jonka pelaajan oma taso muissa tuplissa ennustaa samoille yrityksille. */
  expectedRate: number;
  weak: boolean;
}

export interface DoubleAnalysis {
  /** Kaikki verratut tuplat numerojärjestyksessä. */
  doubles: DoubleResult[];
  /** Heikot tuplat, selvin ensin. */
  weak: DoubleResult[];
  /** Eniten yrityksiä yhdessä tuplassa; kertoo, kuinka kaukana vähimmäisaineisto on. */
  maxAttempts: number;
  enough: boolean;
}

type Tally = Map<number, { attempts: number; hits: number }>;

function add(tally: Tally, double: number, attempts: number, hits: number): void {
  if (double === BULL || attempts === 0) return;
  const entry = tally.get(double) ?? { attempts: 0, hits: 0 };
  tally.set(double, { attempts: entry.attempts + attempts, hits: entry.hits + hits });
}

const latest = <T extends TrainingSession>(games: T[]): T[] =>
  [...games].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, PRACTICE_GAME_WINDOW);

/**
 * Yritykset lähteittäin. Lähteet pidetään erillään, koska osumataso on eri ottelun paineessa ja harjoituksessa:
 * muuten lähinnä otteluissa heitetty tupla näyttäisi heikolta vain siksi.
 */
function collectSources(matches: MatchState[], sessions: TrainingSession[], playerId: string): Tally[] {
  const fromMatches: Tally = new Map();
  for (const d of computeDoubleStats(matches, playerId)) add(fromMatches, d.double, d.attempts, d.hits);

  const own = sessions.filter((s) => s.playerId === playerId);

  const fromBobs: Tally = new Map();
  for (const game of latest(own.filter((s): s is Bobs27State => s.game === 'bobs27'))) {
    for (const round of game.rounds) add(fromBobs, round.target, round.darts.length, round.hits);
  }

  const fromJdc: Tally = new Map();
  for (const game of latest(own.filter((s): s is JdcState => s.game === 'jdc'))) {
    for (const { step, darts } of practiceProgress(game).played) {
      if (step.kind === 'double') add(fromJdc, step.target, 1, darts[0] === 1 ? 1 : 0);
    }
  }

  return [fromMatches, fromBobs, fromJdc];
}

export function computeWeakDoubles(matches: MatchState[], sessions: TrainingSession[], playerId: string): DoubleAnalysis {
  const sources = collectSources(matches, sessions, playerId).map((tally) => {
    const entries = [...tally.values()];
    return {
      tally,
      attempts: entries.reduce((sum, e) => sum + e.attempts, 0),
      hits: entries.reduce((sum, e) => sum + e.hits, 0)
    };
  });

  const compared: (DoubleResult & { z: number })[] = [];
  for (let double = 1; double <= 20; double++) {
    let attempts = 0;
    let hits = 0;
    let expected = 0;
    let variance = 0;
    for (const source of sources) {
      const own = source.tally.get(double);
      if (!own) continue;
      // Vertailutaso lasketaan muista tuplista, ettei tupla vertaudu itseensä.
      const rest = source.attempts - own.attempts;
      if (rest < WEAK_DOUBLE_MIN_ATTEMPTS) continue;
      const p = (source.hits - own.hits) / rest;
      attempts += own.attempts;
      hits += own.hits;
      expected += own.attempts * p;
      variance += own.attempts * p * (1 - p);
    }
    if (attempts === 0) continue;

    const z = variance > 0 ? (expected - hits) / Math.sqrt(variance) : 0;
    compared.push({
      double,
      attempts,
      hits,
      rate: Number(((hits / attempts) * 100).toFixed(1)),
      expectedRate: Number(((expected / attempts) * 100).toFixed(1)),
      weak: attempts >= WEAK_DOUBLE_MIN_ATTEMPTS && z >= WEAK_DOUBLE_Z && hits <= expected * WEAK_DOUBLE_RATIO,
      z
    });
  }

  const maxAttempts = compared.reduce((max, d) => Math.max(max, d.attempts), 0);
  const strip = ({ z, ...result }: DoubleResult & { z: number }): DoubleResult => result;

  return {
    doubles: compared.map(strip),
    weak: compared
      .filter((d) => d.weak)
      .sort((a, b) => b.z - a.z)
      .slice(0, WEAK_DOUBLE_MAX)
      .map(strip),
    maxAttempts,
    enough: maxAttempts >= WEAK_DOUBLE_MIN_ATTEMPTS
  };
}
