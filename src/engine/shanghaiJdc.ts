/**
 * @file Shanghai-harjoituksen (1–20) ja JDC Challengen pelilogiikka puhtaina funktioina.
 * Tila on pelkkä tikkalista, josta pisteet, eteneminen ja yhteenveto lasketaan; kumoaminen poistaa viimeisen tikan.
 */

import { JdcState, ShanghaiPracticeState } from '../types/darts';

/** Shanghai-bonus: yksi, tupla ja tripla samaan numeroon samalla kierroksella. */
export const SHANGHAI_BONUS = 100;
/** Tuplaosuman arvo JDC Challengen tuplaosuudessa. */
export const JDC_DOUBLE_POINTS = 50;
/** Bullin (sisempi, 50) arvo JDC Challengen tuplaosuudessa. */
export const JDC_BULL_POINTS = 100;
/** Bull-kohteen tunnus. */
export const BULL = 25;

export type ScoringPracticeState = ShanghaiPracticeState | JdcState;

/** Yksi kohde: Shanghai-kierros (kolme tikkaa numeroon) tai tupla (yksi tikka). */
export interface PracticeStep {
  kind: 'shanghai' | 'double';
  target: number; // 1–20, tuplissa myös 25 = Bull
  section: number; // JDC: 1 = Shanghai 10–15, 2 = tuplat, 3 = Shanghai 15–20; Shanghai-harjoitus: 1
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const SHANGHAI_PRACTICE_STEPS: PracticeStep[] = range(1, 20).map((target) => ({ kind: 'shanghai', target, section: 1 }));

const JDC_STEPS: PracticeStep[] = [
  ...range(10, 15).map((target): PracticeStep => ({ kind: 'shanghai', target, section: 1 })),
  ...[...range(1, 20), BULL].map((target): PracticeStep => ({ kind: 'double', target, section: 2 })),
  ...range(15, 20).map((target): PracticeStep => ({ kind: 'shanghai', target, section: 3 }))
];

/** Pelin kohteet järjestyksessä. */
export function practiceSteps(game: ScoringPracticeState['game']): PracticeStep[] {
  return game === 'jdc' ? JDC_STEPS : SHANGHAI_PRACTICE_STEPS;
}

/** Tikkoja kohdetta kohti. */
export const dartsForStep = (step: PracticeStep): number => (step.kind === 'shanghai' ? 3 : 1);

/** Shanghai-kierroksen pisteet: osumien arvot ja bonus, jos kerroin 1, 2 ja 3 ovat kaikki mukana. */
export function shanghaiRoundPoints(target: number, hits: number[]): { points: number; shanghai: boolean } {
  const shanghai = hits.includes(1) && hits.includes(2) && hits.includes(3);
  const points = hits.reduce((sum, m) => sum + m * target, 0) + (shanghai ? SHANGHAI_BONUS : 0);
  return { points, shanghai };
}

/** Tuplakohteen pisteet. */
export const doublePoints = (target: number, hit: boolean): number =>
  hit ? (target === BULL ? JDC_BULL_POINTS : JDC_DOUBLE_POINTS) : 0;

/** Suurin mahdollinen tulos (Shanghai-harjoitus 3260, JDC Challenge 3380). */
export function practiceMaxScore(game: ScoringPracticeState['game']): number {
  return practiceSteps(game).reduce(
    (sum, step) =>
      sum +
      (step.kind === 'shanghai'
        ? Math.max(shanghaiRoundPoints(step.target, [1, 2, 3]).points, 9 * step.target)
        : doublePoints(step.target, true)),
    0
  );
}

/** Pelattu kohde tuloksineen. */
export interface PlayedStep {
  step: PracticeStep;
  darts: number[];
  points: number;
  shanghai: boolean;
}

/** Tikoista laskettu tilanne. */
export interface PracticeProgress {
  played: PlayedStep[]; // loppuun heitetyt kohteet
  current: PracticeStep | null; // seuraava kohde, null kun kaikki heitetty
  currentDarts: number[]; // keskeneräisen kohteen tikat
  score: number; // valmiiden kohteiden pisteet ja keskeneräisen kierroksen osumat
  sectionScores: number[]; // osuuksien pisteet (indeksi = osuus - 1)
  shanghais: number;
  doublesHit: number;
  doublesThrown: number;
  allThrown: boolean;
}

/** Laskee pisteet ja etenemisen tikoista. */
export function practiceProgress(state: ScoringPracticeState): PracticeProgress {
  const steps = practiceSteps(state.game);
  const played: PlayedStep[] = [];
  let index = 0;
  let pos = 0;
  while (index < steps.length) {
    const step = steps[index];
    const need = dartsForStep(step);
    if (state.darts.length - pos < need) break;
    const darts = state.darts.slice(pos, pos + need);
    const result =
      step.kind === 'shanghai'
        ? shanghaiRoundPoints(step.target, darts)
        : { points: doublePoints(step.target, darts[0] === 1), shanghai: false };
    played.push({ step, darts, ...result });
    pos += need;
    index++;
  }
  const current = steps[index] ?? null;
  const currentDarts = current ? state.darts.slice(pos) : [];
  const pending = current && current.kind === 'shanghai' ? currentDarts.reduce((sum, m) => sum + m * current.target, 0) : 0;
  const sectionCount = Math.max(...steps.map((s) => s.section));
  const sectionScores = Array.from({ length: sectionCount }, (_, i) =>
    played.filter((p) => p.step.section === i + 1).reduce((sum, p) => sum + p.points, 0)
  );
  if (current) sectionScores[current.section - 1] += pending;
  const doubles = played.filter((p) => p.step.kind === 'double');
  return {
    played,
    current,
    currentDarts,
    score: played.reduce((sum, p) => sum + p.points, 0) + pending,
    sectionScores,
    shanghais: played.filter((p) => p.shanghai).length,
    doublesHit: doubles.filter((p) => p.darts[0] === 1).length,
    doublesThrown: doubles.length,
    allThrown: current === null
  };
}

const newId = (prefix: string, now: number) => `${prefix}_${now}_${Math.random().toString(36).substring(2, 7)}`;

/** Luo uuden Shanghai-harjoituksen (numerot 1–20). */
export function createShanghaiPractice(playerId: string, playerName: string, now: number = Date.now()): ShanghaiPracticeState {
  return {
    id: newId('shanghaip', now),
    game: 'shanghai_practice',
    playerId,
    playerName,
    darts: [],
    isFinished: false,
    createdAt: now,
    updatedAt: now
  };
}

/** Luo uuden JDC Challengen. */
export function createJdc(playerId: string, playerName: string, now: number = Date.now()): JdcState {
  return { id: newId('jdc', now), game: 'jdc', playerId, playerName, darts: [], isFinished: false, createdAt: now, updatedAt: now };
}

/**
 * Kirjaa tikan. Shanghai-kierroksella value on kerroin 0–3, tuplakohteessa 1 = osuma ja 0 = ohi.
 * Viimeisen kohteen viimeinen tikka päättää pelin.
 */
export function practiceThrow<T extends ScoringPracticeState>(state: T, value: number, now: number = Date.now()): T {
  if (state.isFinished) return state;
  const { current } = practiceProgress(state);
  if (!current || !Number.isInteger(value) || value < 0 || value > (current.kind === 'shanghai' ? 3 : 1)) return state;
  const next = { ...state, darts: [...state.darts, value], updatedAt: now };
  if (practiceProgress(next).allThrown) {
    return { ...next, isFinished: true, completed: true, finishedAt: now };
  }
  return next;
}

/** Kumoaa viimeisen tikan; päättynyt peli avautuu uudelleen. */
export function practiceUndo<T extends ScoringPracticeState>(state: T, now: number = Date.now()): T {
  if (state.darts.length === 0) return state;
  // [AI] Etuajassa lopetettu peli ("Tallenna tulos") vain avataan uudelleen: viimeistä tikkaa ei poisteta.
  if (state.isFinished && state.completed === false) {
    return { ...state, isFinished: false, completed: undefined, finishedAt: undefined, updatedAt: now };
  }
  return {
    ...state,
    darts: state.darts.slice(0, -1),
    isFinished: false,
    completed: undefined,
    finishedAt: undefined,
    updatedAt: now
  };
}

/** Lopettaa pelin kesken (vähintään yksi tikka vaaditaan). */
export function practiceFinish<T extends ScoringPracticeState>(state: T, now: number = Date.now()): T {
  if (state.isFinished || state.darts.length === 0) return state;
  return { ...state, isFinished: true, completed: false, finishedAt: now, updatedAt: now };
}

/** Paras loppuun asti pelattu tulos, tai null jos ei yhtään. */
export function practiceBest(games: ScoringPracticeState[]): number | null {
  const done = games.filter((g) => g.completed === true);
  return done.length > 0 ? Math.max(...done.map((g) => practiceProgress(g).score)) : null;
}

/** Kohteen nimi näytölle: Shanghai-kierros "15", tupla "D15" tai "Bull". */
export function stepLabel(step: PracticeStep): string {
  if (step.kind === 'double') return step.target === BULL ? 'Bull' : `D${step.target}`;
  return String(step.target);
}
