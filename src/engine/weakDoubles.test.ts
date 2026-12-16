/** @file Tuplakohtaisten heikkouksien yksikkötestit (ajetaan npm test -komennolla). */
import { computeWeakDoubles, PRACTICE_GAME_WINDOW } from './weakDoubles';
import { bobs27ThrowRound, createBobs27 } from './bobs27';
import { createJdc, practiceThrow } from './shanghaiJdc';
import { createDartThrow } from './scoring';
import { MatchState, TrainingSession } from '../types/darts';

export interface WeakDoublesTestResult {
  name: string;
  passed: boolean;
}

/** Bob's 27, jossa jokaiseen tuplaan osuu annettu määrä tikkoja. */
function bobs(hits: (double: number) => number, updatedAt = 1000, playerId = 'p1'): TrainingSession {
  let game = createBobs27(playerId, 'P', false, updatedAt);
  // Pisteet eivät saa loppua kesken, joten aloitetaan isosta luvusta.
  game = { ...game, score: 100000 };
  for (let double = 1; double <= 20; double++) game = bobs27ThrowRound(game, hits(double), updatedAt);
  return game;
}

/** Ottelu, jossa sama tupla on yritettävänä `attempts` kertaa ja `hits` niistä osuu. */
function match(double: number, attempts: number, hits: number): MatchState {
  return {
    finishRule: 'double_out',
    allTurns: Array.from({ length: attempts }, (_, i) => ({
      playerId: 'p1',
      startScore: double * 2,
      darts: [i < hits ? createDartThrow(double, 2) : createDartThrow(0, 0)]
    }))
  } as unknown as MatchState;
}

export function runWeakDoublesTests(): { allPassed: boolean; results: WeakDoublesTestResult[] } {
  const results: WeakDoublesTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  const run = (sessions: TrainingSession[], matches: MatchState[] = []) => computeWeakDoubles(matches, sessions, 'p1');
  const weak = (sessions: TrainingSession[], matches: MatchState[] = []) =>
    run(sessions, matches).weak.map((d) => d.double).join(',');
  const games = (count: number, hits: (d: number) => number) =>
    Array.from({ length: count }, (_, i) => bobs(hits, 1000 + i));

  check('Ei aineistoa: ei päätelmiä', !run([]).enough && run([]).weak.length === 0);

  // D16 ja D8 aina ohi, muut osuvat kerran kolmesta.
  const bad = (d: number) => (d === 16 || d === 8 ? 0 : 1);
  check('Alle vähimmäisyritysten: ei heikkoja', !run(games(6, bad)).enough && weak(games(6, bad)) === '');
  check('Muita heikommat tuplat löytyvät', weak(games(8, bad)) === '8,16');
  const d16 = run(games(8, bad)).weak.find((d) => d.double === 16);
  check('Vertailutaso lasketaan muista tuplista', d16?.attempts === 24 && d16.hits === 0 && d16.expectedRate > 30);

  check('Tasaisen heikko pelaaja: ei yksittäisiä heikkoja', weak(games(8, () => 0)) === '' && weak(games(8, () => 1)) === '');
  check('Enintään kolme tuplaa', run(games(8, (d) => (d <= 5 ? 0 : 1))).weak.length === 3);
  check('Toisen pelaajan pelit eivät ole mukana', !run([bobs(bad, 1000, 'p2')]).enough);

  const old = games(8, bad).map((g) => ({ ...g, updatedAt: 1 }));
  const recent = Array.from({ length: PRACTICE_GAME_WINDOW }, (_, i) => bobs(() => 1, 2000 + i));
  check('Vain viimeisimmät harjoituspelit lasketaan', weak([...old, ...recent]) === '');

  // Ottelun tuplataso on eri kuin harjoituksen: D16 on otteluissa yhtä hyvä kuin muutkin.
  const mixed = [match(16, 40, 4), match(20, 40, 4)];
  check('Lähteet verrataan omaan tasoonsa', weak(games(8, () => 2), mixed) === '');

  // JDC:n tuplaosuus: 18 Shanghai-tikkaa ja sitten D1, D2, …
  let jdc = createJdc('p1', 'P', 1000);
  for (let i = 0; i < 18 + 21; i++) jdc = practiceThrow(jdc, i < 18 ? 0 : 1, 1000);
  const jdcResult = run([jdc, { ...jdc, id: 'jdc2' }, ...games(1, () => 0)]);
  check('JDC:n tuplat ovat mukana', jdcResult.maxAttempts === 5);

  return { allPassed: results.every((r) => r.passed), results };
}
