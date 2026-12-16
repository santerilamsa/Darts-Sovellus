/** @file Harjoitussuositusten yksikkötestit (ajetaan npm test -komennolla). */
import { ADVICE_MATCH_WINDOW, computeTrainingAdvice } from './trainingAdvice';
import { createDartThrow } from './scoring';
import { DartThrow, MatchState } from '../types/darts';

export interface TrainingAdviceTestResult {
  name: string;
  passed: boolean;
}

const single = () => createDartThrow(20, 1);
const triple = () => createDartThrow(20, 3);
const miss = () => createDartThrow(0, 0);
const d16 = () => createDartThrow(16, 2);

/** Sama vuoro toistettuna; vain suosituksen lukemat kentät. */
function match(turns: number, startScore: number, darts: () => DartThrow[], extra: Partial<MatchState> = {}): MatchState {
  return {
    mode: 501,
    finishRule: 'double_out',
    createdAt: 1000,
    players: [{ id: 'p1' }],
    allTurns: Array.from({ length: turns }, () => ({ playerId: 'p1', startScore, darts: darts(), isBust: false })),
    ...extra
  } as unknown as MatchState;
}

export function runTrainingAdviceTests(): { allPassed: boolean; results: TrainingAdviceTestResult[] } {
  const results: TrainingAdviceTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  const run = (matches: MatchState[]) => computeTrainingAdvice(matches, 'p1');
  const areas = (matches: MatchState[]) => run(matches).advice.map((a) => a.area).join(',');

  check('Ei otteluita: ei suosituksia', run([]).advice.length === 0 && run([]).matchCount === 0);

  // 29 tuplayritystä on alle rajan, 30 riittää.
  const doubleMisses = (turns: number, lastDarts: number) => [
    match(turns, 32, () => [miss(), miss(), miss()]),
    match(1, 32, () => Array.from({ length: lastDarts }, miss))
  ];
  check('Liian vähän tuplayrityksiä: ei tuplasuositusta', !areas(doubleMisses(9, 2)).includes('doubles'));

  const weakDoubles = run(doubleMisses(9, 3));
  const doubles = weakDoubles.advice[0];
  check('Heikko tuplaosuma: Bob’s 27 ensin, sitten 121', doubles?.games.join(',') === 'bobs27,checkout121');
  check('Perusteluna tuplaosuus ja yritysten määrä', doubles?.reasons[0].value === 0 && doubles.reasons[0].sample === 30);

  // Joka kolmas vuoro lopettaa ensimmäisellä tikalla: 10 osumaa / 30 yritystä.
  check('Hyvä tuplaosuma: ei tuplasuositusta', !areas([
    match(10, 32, () => [d16()]),
    match(10, 32, () => [miss(), miss()])
  ]).includes('doubles'));

  check('Liian vähän tikkoja: ei pistesuositusta', run([match(29, 501, () => [single(), single(), single()])]).advice.length === 0);

  const singlesOnly = run([match(30, 501, () => [single(), single(), single()])]);
  check('Vähän triploja: Shanghai ja JDC', singlesOnly.advice[0]?.games.join(',') === 'shanghai_practice,jdc');
  check('Keskiarvo 60 ei ole perustelu', singlesOnly.advice[0]?.reasons.map((r) => r.id).join(',') === 'tripleRate');

  const lowAverage = run([match(50, 501, () => [miss(), miss(), single()])]);
  check('Heikko keskiarvo mukana perusteluissa', lowAverage.advice[0]?.reasons.map((r) => r.id).join(',') === 'tripleRate,average');

  check('Hyvä pisteytys: ei suosituksia', run([match(50, 501, () => [triple(), single(), single()])]).advice.length === 0);

  const summed = run([match(50, 501, () => [single(), single(), single()].map((d) => ({ ...d, estimated: true })))]);
  check('Summana kirjatut tikat eivät kuulu triplaosuuteen', summed.metrics[1].sample === 0 && summed.advice.length === 0);

  check('Lopetusalueen tikat eivät kuulu triplaosuuteen', run([match(30, 170, () => [miss(), miss(), miss()])]).metrics[1].sample === 0);

  const practice = match(50, 101, () => [miss(), miss(), miss()], { mode: 101 });
  check('Harjoitusotteluita ei lasketa', run([practice]).matchCount === 0);

  const good = Array.from({ length: ADVICE_MATCH_WINDOW }, () =>
    match(3, 501, () => [triple(), triple(), single()], { createdAt: 2000 })
  );
  const oldBad = match(100, 501, () => [miss(), miss(), miss()]);
  check('Vain viimeisimmät ottelut lasketaan', run([oldBad, ...good]).advice.length === 0);

  // D16 aina ohi, D20 osuu joka neljännellä: kokonaisosuus 25 % ei ole heikko, mutta D16 on.
  const oneBadDouble = run([
    match(30, 32, () => [miss(), miss()]),
    match(30, 40, () => [createDartThrow(20, 2)]),
    match(30, 40, () => [miss()])
  ]);
  const targeted = oneBadDouble.advice.find((a) => a.area === 'doubles');
  check(
    'Yksittäinen heikko tupla nostetaan esiin, vaikka tuplaosuus on kunnossa',
    targeted?.area === 'doubles' && targeted.reasons.length === 0 && targeted.targets.map((t) => t.double).join(',') === '16'
  );

  return { allPassed: results.every((r) => r.passed), results };
}
