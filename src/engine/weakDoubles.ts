/**
 * @file Tuplakohtaiset heikkoudet: mitkä tuplat menevät ohi useammin kuin pelaajan oma tuplataso ennustaa.
 * Aineistona ottelujen lopetusyritykset sekä Bob's 27:n, JDC Challengen ja tuplatreenin tuplat.
 */

import { MatchState, TrainingSession } from '../types/darts';
import { computeDoubleStats } from './doubleStats';
import { drillSummary } from './doublesDrill';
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

/** Yhden harjoituspelin tuplayritykset (muista peleistä kuin tuplia sisältävistä tyhjä lista). */
export function practiceDoubles(game: TrainingSession): { double: number; attempts: number; hits: number }[] {
  switch (game.game) {
    case 'bobs27':
      return game.rounds.map((r) => ({ double: r.target, attempts: r.darts.length, hits: r.hits }));
    case 'jdc':
      return practiceProgress(game)
        .played.filter(({ step }) => step.kind === 'double')
        .map(({ step, darts }) => ({ double: step.target, attempts: 1, hits: darts[0] === 1 ? 1 : 0 }));
    case 'doubles':
      return drillSummary(game).perTarget.map((t) => ({ double: t.target, attempts: t.attempts, hits: t.hits }));
    default:
      return [];
  }
}

interface Source {
  tally: Tally;
  /** Vertailutason ehdokkaat järjestyksessä: ensimmäinen, jossa on tarpeeksi yrityksiä muihin tupliin. */
  baselines: Tally[];
}

/**
 * Yritykset lähteittäin. Lähteet pidetään erillään, koska osumataso on eri ottelun paineessa ja harjoituksessa:
 * muuten lähinnä otteluissa heitetty tupla näyttäisi heikolta vain siksi.
 */
function collectSources(matches: MatchState[], sessions: TrainingSession[], playerId: string): Source[] {
  const fromMatches: Tally = new Map();
  for (const d of computeDoubleStats(matches, playerId)) add(fromMatches, d.double, d.attempts, d.hits);

  const own = sessions.filter((s) => s.playerId === playerId);
  const fromPractice = (game: TrainingSession['game']): Tally => {
    const tally: Tally = new Map();
    for (const session of latest(own.filter((s) => s.game === game))) {
      for (const d of practiceDoubles(session)) add(tally, d.double, d.attempts, d.hits);
    }
    return tally;
  };
  const fromBobs = fromPractice('bobs27');
  const fromJdc = fromPractice('jdc');
  const fromDrill = fromPractice('doubles');

  return [
    { tally: fromMatches, baselines: [fromMatches] },
    { tally: fromBobs, baselines: [fromBobs] },
    { tally: fromJdc, baselines: [fromJdc] },
    // Treeniin valitaan juuri heikot tuplat, joten niitä ei verrata toisiinsa, jos muutakin vertailua on.
    { tally: fromDrill, baselines: [fromBobs, fromJdc, fromMatches, fromDrill] }
  ];
}

export function computeWeakDoubles(matches: MatchState[], sessions: TrainingSession[], playerId: string): DoubleAnalysis {
  const sources = collectSources(matches, sessions, playerId);
  const totals = (tally: Tally, without: number) => {
    let attempts = 0;
    let hits = 0;
    for (const [double, entry] of tally) {
      if (double === without) continue;
      attempts += entry.attempts;
      hits += entry.hits;
    }
    return { attempts, hits };
  };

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
      const rest = source.baselines
        .map((baseline) => totals(baseline, double))
        .find((t) => t.attempts >= WEAK_DOUBLE_MIN_ATTEMPTS);
      if (!rest) continue;
      const p = rest.hits / rest.attempts;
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
