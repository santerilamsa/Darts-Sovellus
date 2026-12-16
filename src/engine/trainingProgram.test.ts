/** @file Tuplatreenin ja harjoitusohjelman yksikkötestit (ajetaan npm test -komennolla). */
import {
  createDoublesDrill,
  drillBest,
  drillCurrentTarget,
  drillFinish,
  drillSummary,
  drillThrow,
  drillTotalDarts,
  drillUndo
} from './doublesDrill';
import { computeDoubleProgress, computeTrainingProgram } from './trainingProgram';
import { computeWeakDoubles } from './weakDoubles';
import { computeTrainingTrends } from './trainingTrends';
import { bobs27ThrowRound, createBobs27 } from './bobs27';
import { createDartThrow } from './scoring';
import { DartThrow, DoublesDrillState, MatchState, TrainingSession } from '../types/darts';

export interface TrainingProgramTestResult {
  name: string;
  passed: boolean;
}

/** Loppuun pelattu treeni; `hits` kertoo, montako tikkaa vuorosta osuu kuhunkin tuplaan. */
function drill(targets: number[], hits: (target: number) => number, time = 1000): DoublesDrillState {
  let game = createDoublesDrill('p1', 'P', targets, time)!;
  while (!game.isFinished) {
    const target = drillCurrentTarget(game)!;
    game = drillThrow(game, game.darts.length % 3 < hits(target), time);
  }
  return game;
}

/** Bob's 27, jossa jokaiseen tuplaan osuu annettu määrä tikkoja. */
function bobs(hits: (double: number) => number, time: number): TrainingSession {
  let game = { ...createBobs27('p1', 'P', false, time), score: 100000 };
  for (let double = 1; double <= 20; double++) game = bobs27ThrowRound(game, hits(double), time);
  return game;
}

/** Ottelu, jossa sama vuoro toistuu; vain analyysin lukemat kentät. */
function match(turns: number, startScore: number, darts: () => DartThrow[], createdAt = 1000): MatchState {
  return {
    mode: 501,
    finishRule: 'double_out',
    createdAt,
    players: [{ id: 'p1' }],
    allTurns: Array.from({ length: turns }, () => ({ playerId: 'p1', startScore, darts: darts(), isBust: false }))
  } as unknown as MatchState;
}

export function runTrainingProgramTests(): { allPassed: boolean; results: TrainingProgramTestResult[] } {
  const results: TrainingProgramTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  // Tuplatreeni
  check('Ilman kelvollisia tuplia peliä ei synny', createDoublesDrill('p1', 'P', [0, 21]) === null);
  const start = createDoublesDrill('p1', 'P', [16, 16, 8], 1000)!;
  check('Sama tupla vain kerran', start.targets.join(',') === '16,8');
  check('Jokainen tupla saa yhtä monta vuoroa', drillTotalDarts(start) === 30 && drillTotalDarts({ ...start, targets: [1, 2, 3] }) === 36);
  let game = start;
  for (let i = 0; i < 3; i++) game = drillThrow(game, false, 1000);
  check('Tupla vaihtuu kolmen tikan jälkeen', drillCurrentTarget(start) === 16 && drillCurrentTarget(game) === 8);

  const full = drill([16, 8], (t) => (t === 16 ? 1 : 0));
  const summary = drillSummary(full);
  check('Peli päättyy viimeiseen tikkaan', full.completed === true && full.darts.length === 30);
  check('Osumat tuplittain', summary.perTarget.map((t) => `${t.hits}/${t.attempts}`).join(' ') === '5/15 0/15');
  check('Kumoaminen avaa päättyneen pelin', !drillUndo(full).isFinished && drillUndo(full).darts.length === 29);

  const stopped = drillFinish(game, 2000);
  check('Kesken lopetettu tallentuu keskeneräisenä', stopped.isFinished && stopped.completed === false);
  check('Lopetuksen kumoaminen ei poista tikkaa', drillUndo(stopped).darts.length === 3 && !drillUndo(stopped).isFinished);
  check('Paras ja kehityssarja vain täysistä peleistä', drillBest([stopped]) === null && drillBest([full, stopped]) === 16.7);
  check(
    'Treeni näkyy kehityskaavioissa',
    computeTrainingTrends([full, stopped], 'p1').find((s) => s.id === 'doubles')?.points.length === 1
  );

  // Treenin osumat analyysissa
  const bad = (d: number) => (d === 16 ? 0 : 1);
  const bobsGames = Array.from({ length: 4 }, (_, i) => bobs(bad, 1000 + i));
  const misses = drill([16], () => 0);
  const alone = computeWeakDoubles([], bobsGames, 'p1');
  const withDrill = computeWeakDoubles([], [...bobsGames, misses], 'p1');
  check('Treenin yritykset lasketaan mukaan', !alone.enough && withDrill.weak[0]?.double === 16 && withDrill.weak[0].attempts === 42);
  const onlyWeak = computeWeakDoubles([], [...bobsGames, drill([16, 8], () => 0)], 'p1');
  check(
    'Treenin vertailutaso ei tule toisista treenatuista',
    (onlyWeak.doubles.find((d) => d.double === 16)?.expectedRate ?? 0) > 25
  );

  // Kehitys
  const early = drill([16, 8], () => 0, 1000);
  const later = drill([16, 8], () => 1, 2000);
  const short = computeDoubleProgress([], [early], 'p1', 16);
  check('Liian vähän yrityksiä: ei vertailua', short.now === null && short.attempts === 15);
  const progress = computeDoubleProgress([], [drill([16], () => 0, 1000), drill([16], () => 1, 2000)], 'p1', 16);
  check('Ennen ja nyt aikajärjestyksessä', progress.before?.value === 0 && progress.now?.value === 33.3);
  check('Harjoitus ja ottelut eivät sekoitu', computeDoubleProgress([match(50, 32, () => [createDartThrow(0, 0)])], [early, later], 'p1', 16).group === 'match');

  // Ohjelma
  const empty = computeTrainingProgram([], 'p1');
  check('Ei aineistoa: aloitusohjelma', empty.kind === 'starter' && empty.steps.map((s) => s.game).join(',') === 'bobs27,jdc');

  const personal = computeTrainingProgram([], 'p1', [...bobsGames, misses]);
  check(
    'Heikko tupla: treeni ensin oikeilla kohteilla',
    personal.kind === 'personal' && personal.steps[0].game === 'doubles' && personal.steps[0].targets?.join(',') === '16'
  );
  check('Heikko tupla on kehityksen seurannassa', personal.doubleProgress[0]?.double === 16);

  const singles = () => [createDartThrow(20, 1), createDartThrow(20, 1), createDartThrow(20, 1)];
  const triples = () => [createDartThrow(20, 3), createDartThrow(20, 1), createDartThrow(20, 1)];
  const scoring = computeTrainingProgram([match(60, 501, singles, 1000), match(60, 501, singles, 2000)], 'p1');
  check('Heikko pisteytys: Shanghai ja JDC', scoring.steps.map((s) => s.game).join(',') === 'shanghai_practice,jdc');
  const improving = computeTrainingProgram([match(60, 501, singles, 1000), match(60, 501, triples, 2000), match(400, 501, singles, 500)], 'p1');
  check('Pisteytyksen kehitys näkyy', improving.scoringProgress.some((p) => p.now > p.before));

  const good = computeTrainingProgram([match(40, 501, triples)], 'p1');
  check('Ei heikkouksia: ylläpito-ohjelma', good.kind === 'maintenance' && good.steps.length === 2);

  return { allPassed: results.every((r) => r.passed), results };
}
