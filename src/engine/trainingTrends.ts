/** @file Harjoituspelien kehityssarjat ja ennätykset tilastosivua varten.
 * Pelit, jotka ennätykseen lasketaan, ovat samat kuin harjoitussivun "Paras"-luvuissa: kesken lopetetut pelit
 * eivät ole vertailukelpoisia (esim. Halve-It ilman kaikkia kierroksia), joten niitä ei piirretä. */

import type {
  AtcState,
  Bobs27State,
  Catch40State,
  Checkout121State,
  DoublesDrillState,
  HalveItState,
  TrainingSession
} from '../types/darts';
import type { TrendPoint } from './legTrends';
import { drillSummary } from './doublesDrill';
import { CHECKOUT121_MAX_ATTEMPTS, checkout121Highest, checkout121Successes } from './checkout121';
import { CATCH40_COUNT, catch40Successes } from './catch40';
import { practiceProgress, type ScoringPracticeState } from './shanghaiJdc';

export type TrainingSeriesId =
  | 'bobs27'
  | 'bobs27_bull'
  | 'checkout121'
  | 'atc'
  | 'atc_bull'
  | 'catch40'
  | 'halveit'
  | 'shanghai_practice'
  | 'jdc'
  | 'doubles';

export interface TrainingRecord {
  value: number;
  date: number;
}

export interface TrainingSeries {
  id: TrainingSeriesId;
  // Pelit vanhimmasta uusimpaan; label on pelin päivämäärä.
  points: TrendPoint[];
  record: TrainingRecord | null;
  // Pienempi on parempi (Around the Clock: tikkoja kierrokseen).
  lowerIsBetter: boolean;
  // 121-harjoituksessa ennätys on korkein katkaistu luku, vaikka sarjassa on onnistumisten määrä.
  recordKind?: 'highestCheckout';
}

/**
 * Pelattiinko harjoitus verkossa. Ennen online-merkintää tallennetut verkkopelit tunnistetaan kentistä, jotka vain
 * verkkohuone lisää (Around the Clockin hits, Shanghain ja JDC:n score); vanhaa verkko-Halve-Itiä ei voi tunnistaa.
 */
export function isOnlineTraining(s: TrainingSession): boolean {
  if ('online' in s && s.online === true) return true;
  if (s.game === 'atc') return s.hits !== undefined;
  if (s.game === 'shanghai_practice' || s.game === 'jdc') return s.score !== undefined;
  return false;
}

/** Tilastosivun suodatin: kaikki, vain paikalliset tai vain verkossa pelatut harjoitukset. */
export type TrainingSource = 'all' | 'local' | 'online';

export function filterTrainingSource(history: TrainingSession[], source: TrainingSource): TrainingSession[] {
  if (source === 'all') return history;
  return history.filter((s) => isOnlineTraining(s) === (source === 'online'));
}

const finishedAt = (s: TrainingSession) => s.finishedAt ?? s.updatedAt;

const dayLabel = (ms: number) => {
  const d = new Date(ms);
  return `${d.getDate()}.${d.getMonth() + 1}.`;
};

/** Sarja annetuista peleistä: arvo per peli aikajärjestyksessä ja ennätys (aikaisin, jos sama arvo toistuu). */
function buildSeries<T extends TrainingSession>(
  id: TrainingSeriesId,
  games: T[],
  value: (g: T) => number,
  lowerIsBetter = false
): TrainingSeries {
  const sorted = [...games].sort((a, b) => finishedAt(a) - finishedAt(b));
  const points = sorted.map((g) => ({ label: dayLabel(finishedAt(g)), value: value(g) }));
  let record: TrainingRecord | null = null;
  for (const g of sorted) {
    const v = value(g);
    if (!record || (lowerIsBetter ? v < record.value : v > record.value)) record = { value: v, date: finishedAt(g) };
  }
  return { id, points, record, lowerIsBetter };
}

/**
 * Pelaajan harjoituspelien kehityssarjat. Vain sarjat, joissa on vähintään yksi peli, palautetaan.
 * Bob's 27 ja Around the Clock jaetaan Bullin mukaan, koska tulokset eivät ole keskenään vertailukelpoisia.
 */
export function computeTrainingTrends(history: TrainingSession[], playerId: string): TrainingSeries[] {
  const own = history.filter((s) => s.playerId === playerId && s.isFinished);
  const of = <G extends TrainingSession['game']>(game: G) =>
    own.filter((s): s is Extract<TrainingSession, { game: G }> => s.game === game);

  const bobs = of('bobs27') as Bobs27State[];
  const c121 = of('checkout121') as Checkout121State[];
  const atc = (of('atc') as AtcState[]).filter((g) => g.completed === true);
  const catch40 = (of('catch40') as Catch40State[]).filter((g) => g.attempts.length >= CATCH40_COUNT);
  const halveit = (of('halveit') as HalveItState[]).filter((g) => g.completed === true);
  const shanghai = (of('shanghai_practice') as ScoringPracticeState[]).filter((g) => g.completed === true);
  const jdc = (of('jdc') as ScoringPracticeState[]).filter((g) => g.completed === true);

  const drills = (of('doubles') as DoublesDrillState[]).filter((g) => g.completed === true);

  // 121: sarjassa onnistumiset per peli, joten vain täydet pelit ovat vertailukelpoisia. Ennätys (korkein katkaistu
  // luku) lasketaan kaikista peleistä kuten harjoitussivulla, koska katkaisu on tehty, vaikka peli jäi kesken.
  const c121Full = c121.filter((g) => g.attempts.length >= CHECKOUT121_MAX_ATTEMPTS);
  const c121Series = buildSeries('checkout121', c121Full, checkout121Successes);
  let highest: TrainingRecord | null = null;
  for (const g of [...c121].sort((a, b) => finishedAt(a) - finishedAt(b))) {
    const h = checkout121Highest(g);
    if (h !== null && (!highest || h > highest.value)) highest = { value: h, date: finishedAt(g) };
  }

  const all: TrainingSeries[] = [
    buildSeries('bobs27', bobs.filter((g) => !g.includeBull), (g) => g.score),
    buildSeries('bobs27_bull', bobs.filter((g) => g.includeBull), (g) => g.score),
    { ...c121Series, record: highest, recordKind: 'highestCheckout' },
    buildSeries('atc', atc.filter((g) => !g.includeBull), (g) => g.darts.length, true),
    buildSeries('atc_bull', atc.filter((g) => g.includeBull), (g) => g.darts.length, true),
    buildSeries('catch40', catch40, catch40Successes),
    buildSeries('halveit', halveit, (g) => g.score),
    buildSeries('shanghai_practice', shanghai, (g) => practiceProgress(g).score),
    buildSeries('jdc', jdc, (g) => practiceProgress(g).score),
    buildSeries('doubles', drills, (g) => drillSummary(g).hitPercentage)
  ];
  return all.filter((s) => s.points.length > 0);
}
