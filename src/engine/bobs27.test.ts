// [AI] Yksikkötestit Bob's 27 -harjoituspelille (ajetaan npm test -komennolla).
import {
  BOBS27_START_SCORE,
  bobs27CurrentTarget,
  bobs27MaxScore,
  bobs27RoundDelta,
  bobs27Summary,
  bobs27Throw,
  bobs27ThrowRound,
  bobs27Undo,
  createBobs27,
  getBobs27Targets
} from './bobs27';
import { StorageService } from './storage';
import { Bobs27State } from '../types/darts';

export interface Bobs27TestResult {
  name: string;
  passed: boolean;
}

export function runBobs27Tests(): { allPassed: boolean; results: Bobs27TestResult[] } {
  const results: Bobs27TestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const fresh = () => createBobs27('p1', 'Testaaja', false, 1000);

  // Aloitus
  const start = fresh();
  check('Aloituspisteet 27', start.score === BOBS27_START_SCORE && start.score === 27);
  check('Ensimmäinen kohde D1', bobs27CurrentTarget(start) === 1);
  check('Ilman Bullia 20 kohdetta', getBobs27Targets(false).length === 20);
  check('Bullin kanssa 21 kohdetta, viimeisenä Bull', getBobs27Targets(true).length === 21 && getBobs27Targets(true)[20] === 25);

  // Pistemuutokset
  check('D5: 2 osumaa = +20', bobs27RoundDelta(5, 2) === 20);
  check('D5: 0 osumaa = -10', bobs27RoundDelta(5, 0) === -10);
  check('Bull: 1 osuma = +50', bobs27RoundDelta(25, 1) === 50);
  check('Bull: 0 osumaa = -50', bobs27RoundDelta(25, 0) === -50);

  // Tikka kerrallaan: kierros päättyy vasta kolmannen tikan jälkeen
  let s = bobs27Throw(start, true);
  check('Yksi tikka ei vielä muuta pisteitä', s.score === 27 && s.currentDarts.length === 1 && s.rounds.length === 0);
  s = bobs27Throw(s, false);
  s = bobs27Throw(s, true);
  check('D1: 2 osumaa -> 27 + 4 = 31', s.score === 31 && s.rounds.length === 1 && s.rounds[0].hits === 2);
  check('Seuraava kohde D2', bobs27CurrentTarget(s) === 2);
  check('Keskeneräinen kierros tyhjä', s.currentDarts.length === 0);

  // Huti koko kierros
  s = bobs27ThrowRound(s, 0);
  check('D2: 0 osumaa -> 31 - 4 = 27', s.score === 27 && s.rounds[1].delta === -4);

  // Kumoaminen
  const undone = bobs27Undo(s);
  check('Kumoaminen palauttaa kierroksen kahteen tikkaan', undone.score === 31 && undone.rounds.length === 1 && undone.currentDarts.length === 2);
  const undone2 = bobs27Undo(undone);
  check('Toinen kumoaminen poistaa tikan', undone2.currentDarts.length === 1 && undone2.score === 31);
  check('Kumoaminen tyhjästä pelistä ei muuta mitään', bobs27Undo(start) === start);

  // Pisteet loppuvat: 27 -> D1 -2 = 25, D2 -4 = 21, D3 -6 = 15, D4 -8 = 7, D5 -10 = -3
  let bust: Bobs27State = fresh();
  for (let i = 0; i < 5; i++) bust = bobs27ThrowRound(bust, 0, 2000);
  check('Viisi hutikierrosta -> pisteet -3', bust.score === -3);
  check('Peli päättyy, kun pisteet menevät alle nollan', bust.isFinished && bust.completedAllDoubles === false && bust.finishedAt === 2000);
  check('Päättyneessä pelissä ei ole kohdetta', bobs27CurrentTarget(bust) === null);
  check('Päättyneeseen peliin ei voi heittää', bobs27Throw(bust, true) === bust);
  const revived = bobs27Undo(bust);
  check('Päättävän tikan kumoaminen avaa pelin', !revived.isFinished && revived.score === 7 && revived.currentDarts.length === 2 && revived.finishedAt === undefined);

  // Kaikki tuplat heitetty, täydellinen peli
  let perfect: Bobs27State = fresh();
  for (let i = 0; i < 20; i++) perfect = bobs27ThrowRound(perfect, 3);
  check('Täydellinen peli ilman Bullia = 1287', perfect.score === 1287 && perfect.score === bobs27MaxScore(false));
  check('Peli päättyy D20:n jälkeen', perfect.isFinished && perfect.completedAllDoubles === true);

  // Bull lopuksi
  let withBull: Bobs27State = createBobs27('p1', 'Testaaja', true);
  for (let i = 0; i < 20; i++) withBull = bobs27ThrowRound(withBull, 1);
  check('Bull-valinnalla peli jatkuu D20:n jälkeen', !withBull.isFinished && bobs27CurrentTarget(withBull) === 25);
  withBull = bobs27ThrowRound(withBull, 1);
  check('Bull-kierroksen jälkeen peli päättyy', withBull.isFinished && withBull.rounds.length === 21);
  check('1 osuma per tupla Bullin kanssa = 27 + 420 + 50', withBull.score === 497);
  check('Maksimi Bullin kanssa = 1437', bobs27MaxScore(true) === 1437);

  // Yhteenveto
  const summary = bobs27Summary(s);
  check('Yhteenveto: 6 tikkaa, 2 osumaa, 33,3 %', summary.darts === 6 && summary.hits === 2 && summary.hitPercentage === 33.3);

  // Tallennus erillään otteluhistoriasta
  StorageService.clearHistory();
  StorageService.saveActiveTraining(bust);
  StorageService.saveCompletedTraining(bust);
  check('Päättynyt harjoitus tallentuu harjoitushistoriaan', StorageService.getTrainingHistory().some((t) => t.id === bust.id));
  check('Päättynyt harjoitus tyhjentää keskeneräisen', StorageService.getActiveTraining() === null);
  check('Harjoitus ei mene otteluhistoriaan', StorageService.getMatchHistory().every((m) => m.id !== bust.id));
  StorageService.saveActiveTraining(fresh());
  StorageService.clearUserData();
  check('Uloskirjautuminen säilyttää harjoitushistorian', StorageService.getTrainingHistory().some((t) => t.id === bust.id));
  check('Uloskirjautuminen poistaa keskeneräisen harjoituksen', StorageService.getActiveTraining() === null);
  StorageService.clearHistory();
  check('Historian tyhjennys tyhjentää myös harjoitukset', StorageService.getTrainingHistory().length === 0);

  return { allPassed: results.every((r) => r.passed), results };
}
