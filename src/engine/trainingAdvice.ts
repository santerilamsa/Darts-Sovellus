/** @file Harjoitussuositukset pelaajan omista otteluista: mikä osa-alue on heikko ja mitä kannattaa harjoitella. */

import { MatchState, TrainingSession } from '../types/darts';
import { computeDoubleStats } from './doubleStats';
import { countsTowardStats } from './scoring';

/** Vain viimeisimmät ottelut lasketaan, jotta suositus seuraa nykyistä tasoa eikä vuoden takaista. */
export const ADVICE_MATCH_WINDOW = 20;

/** Pienin aineisto, josta mittarista uskalletaan päätellä mitään. */
export const ADVICE_MIN_SAMPLE = { doubleRate: 30, tripleRate: 90, average: 150 } as const;

/** Tämän alittava luku on harjoittelun paikka (prosentteja, average pisteitä / 3 tikkaa). */
export const ADVICE_LIMIT = { doubleRate: 20, tripleRate: 10, average: 45 } as const;

/** Tätä suuremmasta jäännöksestä ei voi lopettaa, joten tikka tähdätään pisteisiin eli triplaan. */
const HIGHEST_CHECKOUT = 170;

export type AdviceMetricId = keyof typeof ADVICE_MIN_SAMPLE;

export interface AdviceMetric {
  id: AdviceMetricId;
  value: number;
  /** Tuplayritykset tai tikat, joista luku on laskettu. */
  sample: number;
  /** Osumat (tuplat ja triplat). */
  hits?: number;
  enough: boolean;
  weak: boolean;
}

export interface TrainingAdvice {
  area: 'doubles' | 'scoring';
  /** Suositellut harjoitukset, ensisijainen ensin. */
  games: TrainingSession['game'][];
  /** Heikot luvut, joihin suositus perustuu. */
  reasons: AdviceMetric[];
}

export interface TrainingAdviceResult {
  matchCount: number;
  metrics: AdviceMetric[];
  advice: TrainingAdvice[];
}

function metric(id: AdviceMetricId, value: number, sample: number, hits?: number): AdviceMetric {
  const enough = sample >= ADVICE_MIN_SAMPLE[id];
  return { id, value: Number(value.toFixed(1)), sample, hits, enough, weak: enough && value < ADVICE_LIMIT[id] };
}

/** Pelaajan triplaosuudet pisteytysvaiheessa sekä 3 tikan keskiarvon ainekset. */
function scoringNumbers(matches: MatchState[], playerId: string) {
  let darts = 0;
  let points = 0;
  let scoringDarts = 0;
  let triples = 0;

  for (const match of matches) {
    for (const turn of match.allTurns) {
      if (turn.playerId !== playerId) continue;
      let remaining = turn.startScore;
      for (const dart of turn.darts) {
        darts++;
        if (!turn.isBust) points += dart.score;
        // Arvioidun tikan sektoria ei tiedetä, ja ennen avaavaa tuplaa tähdätään tuplaan.
        if (remaining > HIGHEST_CHECKOUT && !dart.estimated && !dart.notCounted) {
          scoringDarts++;
          if (dart.isTriple) triples++;
        }
        remaining -= dart.score;
      }
    }
  }
  return { darts, points, scoringDarts, triples };
}

export function computeTrainingAdvice(matches: MatchState[], playerId: string): TrainingAdviceResult {
  const recent = matches
    .filter((m) => countsTowardStats(m) && m.players.some((p) => p.id === playerId))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, ADVICE_MATCH_WINDOW);

  const doubles = computeDoubleStats(recent, playerId);
  const attempts = doubles.reduce((sum, d) => sum + d.attempts, 0);
  const doubleHits = doubles.reduce((sum, d) => sum + d.hits, 0);
  const { darts, points, scoringDarts, triples } = scoringNumbers(recent, playerId);

  const doubleRate = metric('doubleRate', attempts ? (doubleHits / attempts) * 100 : 0, attempts, doubleHits);
  const tripleRate = metric('tripleRate', scoringDarts ? (triples / scoringDarts) * 100 : 0, scoringDarts, triples);
  const average = metric('average', darts ? (points / darts) * 3 : 0, darts);

  const advice: TrainingAdvice[] = [];
  // Tuplat ensin: ilman lopetusta legi ei pääty, vaikka pisteytys olisi kunnossa.
  if (doubleRate.weak) {
    advice.push({ area: 'doubles', games: ['bobs27', 'checkout121'], reasons: [doubleRate] });
  }
  const scoringReasons = [tripleRate, average].filter((m) => m.weak);
  if (scoringReasons.length > 0) {
    advice.push({ area: 'scoring', games: ['shanghai_practice', 'jdc'], reasons: scoringReasons });
  }

  return { matchCount: recent.length, metrics: [doubleRate, tripleRate, average], advice };
}
