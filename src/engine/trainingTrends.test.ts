// Yksikkötestit harjoituspelien kehityssarjoille ja ennätyksille (ajetaan npm test -komennolla).

import { computeTrainingTrends, filterTrainingSource, isOnlineTraining } from './trainingTrends';
import { createBobs27 } from './bobs27';
import { createAtc } from './atc';
import { createCatch40 } from './catch40';
import { createCheckout121 } from './checkout121';
import { createHalveIt } from './halveit';
import { createShanghaiPractice } from './shanghaiJdc';
import { createDuelState } from './practiceDuel';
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

  // 121: sarjassa vain täydet pelit, ennätys on korkein katkaistu luku myös kesken lopetetusta pelistä.
  const c121 = (successes: number, attempts: number, day: number): TrainingSession => ({
    ...createCheckout121('p1', 'P', at(day)),
    attempts: Array.from({ length: attempts }, (_, i) => ({ target: 121 + Math.min(i, successes), success: i < successes, darts: 3 })),
    isFinished: true,
    finishedAt: at(day)
  });
  const c121Series = computeTrainingTrends([c121(2, 20, 1), c121(5, 6, 2)], 'p1').find((s) => s.id === 'checkout121');
  check('121: kesken lopetettu ei ole sarjassa', c121Series?.points.length === 1 && c121Series.points[0].value === 2);
  check('121: korkein lopetus ennätyksenä', c121Series?.record?.value === 125 && c121Series.recordKind === 'highestCheckout');

  // Catch 40: vain kaikki 40 kohdetta pelanneet.
  const catch40 = (attempts: number): TrainingSession => ({
    ...createCatch40('p1', 'P', at(1)),
    attempts: Array.from({ length: attempts }, (_, i) => ({ target: 61 + i, success: i % 2 === 0, darts: 3 })),
    isFinished: true,
    finishedAt: at(1)
  });
  const catchSeries = computeTrainingTrends([catch40(40), catch40(10)], 'p1').find((s) => s.id === 'catch40');
  check('Catch 40: vain täydet pelit', catchSeries?.points.length === 1 && catchSeries.record?.value === 20);

  // Verkkopelien tunnistus: uusi online-merkintä ja vanhojen verkkotilojen kentät (hits, score).
  const localAtc = createAtc('p1', 'P', false, at(1));
  const localShanghai = createShanghaiPractice('p1', 'P', at(1));
  const localHalve = createHalveIt('p1', 'P', at(1));
  check('paikalliset eivät ole verkkopelejä', !isOnlineTraining(localAtc) && !isOnlineTraining(localShanghai) && !isOnlineTraining(localHalve));
  check('online-merkintä tunnistetaan', isOnlineTraining({ ...localHalve, online: true }));
  check('vanha verkko-ATC tunnistetaan', isOnlineTraining(createDuelState('atc', 'p1', 'P', at(1))));
  check('vanha verkko-Shanghai ja JDC tunnistetaan', isOnlineTraining(createDuelState('shanghai_practice', 'p1', 'P', at(1))) && isOnlineTraining(createDuelState('jdc', 'p1', 'P', at(1))));
  check('Bob\'s 27 on aina paikallinen', !isOnlineTraining(bobs(10, 1)));

  const mixed: TrainingSession[] = [halve(100, true), { ...halve(400, true), online: true } as TrainingSession];
  const onlineOnly = computeTrainingTrends(filterTrainingSource(mixed, 'online'), 'p1').find((s) => s.id === 'halveit');
  const localOnly = computeTrainingTrends(filterTrainingSource(mixed, 'local'), 'p1').find((s) => s.id === 'halveit');
  check('suodatin: verkossa pelatut', onlineOnly?.points.length === 1 && onlineOnly.record?.value === 400);
  check('suodatin: tällä laitteella', localOnly?.points.length === 1 && localOnly.record?.value === 100);
  check('suodatin: kaikki', filterTrainingSource(mixed, 'all').length === 2);

  return { allPassed: results.every((r) => r.passed), results };
}
