// Yksikkötestit harjoituspelien kehityssarjoille ja ennätyksille (ajetaan npm test -komennolla).

import { computeTrainingTrends } from './trainingTrends';
import { createBobs27 } from './bobs27';
import { createAtc } from './atc';
import { createCatch40 } from './catch40';
import { createCheckout121 } from './checkout121';
import { createHalveIt } from './halveit';
import type { TrainingSession } from '../types/darts';

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date(2026, 11, 1, 12).getTime();

export function runTrainingTrendsTests(): { allPassed: boolean; results: { name: string; passed: boolean }[] } {
  const results: { name: string; passed: boolean }[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  const at = (n: number) => T0 + n * DAY;

  const bobs = (score: number, day: number, includeBull = false, playerId = 'p1'): TrainingSession => ({
    ...createBobs27(playerId, 'P', includeBull, at(day)),
    score,
    isFinished: true,
    finishedAt: at(day)
  });

  // Järjestys aikajärjestykseen, ennätys ja Bullin mukainen jako.
  const trends = computeTrainingTrends(
    [bobs(80, 3), bobs(-27, 1), bobs(120, 2), bobs(200, 4, true), bobs(500, 5, false, 'muu')],
    'p1'
  );
  const plain = trends.find((s) => s.id === 'bobs27');
  const bull = trends.find((s) => s.id === 'bobs27_bull');
  check('vanhimmasta uusimpaan', plain?.points.map((p) => p.value).join() === '-27,120,80');
  check('ennätys ja sen päivä', plain?.record?.value === 120 && plain.record.date === at(2));
  check('päivämäärä x-akselilla', plain?.points[0].label === '2.12.');
  check('Bull-versio omana sarjanaan', bull?.points.length === 1 && bull.record?.value === 200);
  check('muiden pelaajien pelit eivät näy', !trends.some((s) => s.points.some((p) => p.value === 500)));
  check('tyhjät sarjat jätetään pois', trends.every((s) => s.points.length > 0) && !trends.some((s) => s.id === 'jdc'));

  // Keskeneräinen peli ei kuulu tilastoihin.
  const unfinished = { ...createBobs27('p1', 'P', false, at(1)), score: 999 };
  check('kesken oleva peli ohitetaan', computeTrainingTrends([unfinished], 'p1').length === 0);

  // Around the Clock: vain loppuun pelatut, pienempi tikkamäärä on ennätys.
  const atc = (darts: number, completed: boolean, day: number): TrainingSession => ({
    ...createAtc('p1', 'P', false, at(day)),
    darts: Array.from({ length: darts }, () => true),
    isFinished: true,
    completed,
    finishedAt: at(day)
  });
  const atcSeries = computeTrainingTrends([atc(40, true, 1), atc(30, true, 2), atc(10, false, 3)], 'p1').find((s) => s.id === 'atc');
  check('ATC: kesken lopetettu ei mukana', atcSeries?.points.length === 2);
  check('ATC: vähiten tikkoja on ennätys', atcSeries?.record?.value === 30 && atcSeries.lowerIsBetter);

  // Halve-It: vain kaikki kierrokset pelanneet.
  const halve = (score: number, completed: boolean): TrainingSession => ({
    ...createHalveIt('p1', 'P', at(1)),
    score,
    isFinished: true,
    completed,
    finishedAt: at(1)
  });
  const halveSeries = computeTrainingTrends([halve(300, true), halve(900, false)], 'p1').find((s) => s.id === 'halveit');
  check('Halve-It: kesken lopetettu ei mukana', halveSeries?.points.length === 1 && halveSeries.record?.value === 300);

  // 121: sarjassa onnistumiset, ennätys on korkein katkaistu luku.
  const c121: TrainingSession = {
    ...createCheckout121('p1', 'P', at(1)),
    attempts: [
      { target: 121, success: true, darts: 3 },
      { target: 122, success: true, darts: 3 },
      { target: 123, success: false, darts: 3 }
    ],
    isFinished: true,
    finishedAt: at(1)
  };
  const c121Series = computeTrainingTrends([c121], 'p1').find((s) => s.id === 'checkout121');
  check('121: onnistumiset sarjassa', c121Series?.points[0].value === 2);
  check('121: korkein lopetus ennätyksenä', c121Series?.record?.value === 122 && c121Series.recordKind === 'highestCheckout');

  // Catch 40: vain kaikki 40 kohdetta pelanneet.
  const catch40 = (attempts: number): TrainingSession => ({
    ...createCatch40('p1', 'P', at(1)),
    attempts: Array.from({ length: attempts }, (_, i) => ({ target: 61 + i, success: i % 2 === 0, darts: 3 })),
    isFinished: true,
    finishedAt: at(1)
  });
  const catchSeries = computeTrainingTrends([catch40(40), catch40(10)], 'p1').find((s) => s.id === 'catch40');
  check('Catch 40: vain täydet pelit', catchSeries?.points.length === 1 && catchSeries.record?.value === 20);

  return { allPassed: results.every((r) => r.passed), results };
}
