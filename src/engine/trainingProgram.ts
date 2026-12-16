/**
 * @file Henkilökohtainen harjoitusohjelma valmentajan analyysista: harjoitukset tärkeysjärjestyksessä ja kehitys.
 * Ohjelmaa ei tallenneta, vaan se lasketaan aina pelatuista otteluista ja harjoituksista.
 */

import { MatchState, TrainingSession } from '../types/darts';
import {
  ADVICE_MIN_SAMPLE,
  adviceMatches,
  computeTrainingAdvice,
  scoringNumbers,
  TrainingAdviceResult
} from './trainingAdvice';
import { computeDoubleStats } from './doubleStats';
import { countsTowardStats } from './scoring';
import { practiceDoubles, PRACTICE_GAME_WINDOW, WEAK_DOUBLE_MIN_ATTEMPTS } from './weakDoubles';

/** Näin monta tuplaa näytetään kehityksessä enintään. */
export const PROGRESS_MAX_DOUBLES = 6;

/**
 * Miksi harjoitus on ohjelmassa. 'starter' = aineistoa ei vielä ole, 'maintenance' = selvää heikkoutta ei löydy.
 */
export type ProgramReason = 'weakDoubles' | 'allDoubles' | 'finishing' | 'triples' | 'scoringTest' | 'starter' | 'maintenance';

export interface ProgramStep {
  game: TrainingSession['game'];
  reason: ProgramReason;
  /** Tuplatreenin kohteet. */
  targets?: number[];
}

export interface Rate {
  attempts: number;
  hits: number;
  value: number;
}

export interface DoubleProgress {
  double: number;
  /** Ottelut ja harjoitukset verrataan erikseen, koska osumataso on niissä eri. */
  group: 'match' | 'practice';
  before: Rate | null;
  now: Rate | null;
  /** Yrityksiä yhteensä tässä ryhmässä; kertoo, kuinka kaukana vertailu on. */
  attempts: number;
}

export interface ScoringProgress {
  id: 'average' | 'tripleRate';
  before: number;
  now: number;
}

export interface TrainingProgram {
  kind: 'starter' | 'personal' | 'maintenance';
  steps: ProgramStep[];
  doubleProgress: DoubleProgress[];
  scoringProgress: ScoringProgress[];
  advice: TrainingAdviceResult;
}

interface Sample {
  time: number;
  attempts: number;
  hits: number;
}

/** Uusimmat näytteet, kunnes `min` täyttyy, ovat "nyt" ja loput "aiemmin". Näytettä (peliä) ei pilkota. */
function splitSamples(samples: Sample[], min: number): { before: Rate | null; now: Rate | null } {
  const sorted = [...samples].sort((a, b) => b.time - a.time);
  const before = { attempts: 0, hits: 0 };
  const now = { attempts: 0, hits: 0 };
  for (const s of sorted) {
    const side = now.attempts < min ? now : before;
    side.attempts += s.attempts;
    side.hits += s.hits;
  }
  if (now.attempts < min || before.attempts < min) return { before: null, now: null };
  const rate = (r: { attempts: number; hits: number }): Rate => ({
    ...r,
    value: Number(((r.hits / r.attempts) * 100).toFixed(1))
  });
  return { before: rate(before), now: rate(now) };
}

/** Tuplan kehitys siitä ryhmästä, josta on vertailu; molemmista löytyessä tuoreimmin pelatusta. */
export function computeDoubleProgress(
  matches: MatchState[],
  sessions: TrainingSession[],
  playerId: string,
  double: number
): DoubleProgress {
  const fromMatches: Sample[] = [];
  for (const match of matches) {
    if (!countsTowardStats(match)) continue;
    const found = computeDoubleStats([match], playerId).find((d) => d.double === double);
    if (found && found.attempts > 0) {
      fromMatches.push({ time: match.createdAt, attempts: found.attempts, hits: found.hits });
    }
  }

  const fromPractice: Sample[] = [];
  for (const session of sessions) {
    if (session.playerId !== playerId) continue;
    for (const d of practiceDoubles(session)) {
      if (d.double === double && d.attempts > 0) {
        fromPractice.push({ time: session.updatedAt, attempts: d.attempts, hits: d.hits });
      }
    }
  }

  const groups = [
    { group: 'practice' as const, samples: fromPractice },
    { group: 'match' as const, samples: fromMatches }
  ].map(({ group, samples }) => ({
    double,
    group,
    ...splitSamples(samples, WEAK_DOUBLE_MIN_ATTEMPTS),
    attempts: samples.reduce((sum, s) => sum + s.attempts, 0),
    latest: samples.reduce((max, s) => Math.max(max, s.time), 0)
  }));

  const ready = groups.filter((g) => g.now).sort((a, b) => b.latest - a.latest);
  const { latest, ...result } = ready[0] ?? [...groups].sort((a, b) => b.attempts - a.attempts)[0];
  return result;
}

/** 3 tikan keskiarvon ja triplaosuuden muutos: uusimmat ottelut vastaan aiemmat (suositusten otteluikkunassa). */
function computeScoringProgress(matches: MatchState[], playerId: string): ScoringProgress[] {
  const numbers = adviceMatches(matches, playerId).map((m) => ({ time: m.createdAt, ...scoringNumbers([m], playerId) }));

  const average = splitSamples(
    numbers.map((n) => ({ time: n.time, attempts: n.darts, hits: n.points })),
    ADVICE_MIN_SAMPLE.average
  );
  const triples = splitSamples(
    numbers.map((n) => ({ time: n.time, attempts: n.scoringDarts, hits: n.triples })),
    ADVICE_MIN_SAMPLE.tripleRate
  );

  const progress: ScoringProgress[] = [];
  if (average.before && average.now) {
    // splitSamples laskee prosentin; keskiarvo on pisteet / 3 tikkaa.
    const perVisit = (r: Rate) => Number(((r.hits / r.attempts) * 3).toFixed(1));
    progress.push({ id: 'average', before: perVisit(average.before), now: perVisit(average.now) });
  }
  if (triples.before && triples.now) {
    progress.push({ id: 'tripleRate', before: triples.before.value, now: triples.now.value });
  }
  return progress;
}

const REASONS: Partial<Record<TrainingSession['game'], ProgramReason>> = {
  doubles: 'weakDoubles',
  bobs27: 'allDoubles',
  checkout121: 'finishing',
  shanghai_practice: 'triples',
  jdc: 'scoringTest'
};

export function computeTrainingProgram(
  matches: MatchState[],
  playerId: string,
  sessions: TrainingSession[] = []
): TrainingProgram {
  const advice = computeTrainingAdvice(matches, playerId, sessions);

  let steps: ProgramStep[] = advice.advice.flatMap((a) =>
    a.games.map((game) => ({
      game,
      reason: REASONS[game] as ProgramReason,
      ...(game === 'doubles' && a.area === 'doubles' ? { targets: a.targets.map((t) => t.double) } : {})
    }))
  );
  let kind: TrainingProgram['kind'] = 'personal';

  if (steps.length === 0) {
    const measured = advice.metrics.some((m) => m.enough) || advice.doubles.enough || advice.fatigue.enough;
    kind = measured ? 'maintenance' : 'starter';
    // Aloitusohjelmassa JDC kattaa sekä pisteytyksen että tuplat.
    steps = (['bobs27', measured ? 'shanghai_practice' : 'jdc'] as const).map((game) => ({ game, reason: kind }) as ProgramStep);
  }

  // Kehitystä seurataan nyt heikoista tuplista ja niistä, joita on viime aikoina treenattu.
  const drilled = sessions
    .filter((s) => s.playerId === playerId && s.game === 'doubles')
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, PRACTICE_GAME_WINDOW)
    .flatMap((s) => (s.game === 'doubles' ? s.targets : []));
  const followed = [...new Set([...advice.doubles.weak.map((d) => d.double), ...drilled])]
    .filter((double) => double <= 20)
    .slice(0, PROGRESS_MAX_DOUBLES);

  return {
    kind,
    steps,
    doubleProgress: followed.map((double) => computeDoubleProgress(matches, sessions, playerId, double)),
    scoringProgress: advice.advice.some((a) => a.area === 'scoring') ? computeScoringProgress(matches, playerId) : [],
    advice
  };
}
