// [AI] Yksikkötestit Shanghai-harjoitukselle ja JDC Challengelle (ajetaan npm test -komennolla).

import * as SJ from './shanghaiJdc';
import {
  createJdc,
  createShanghaiPractice,
  practiceBest,
  practiceFinish,
  practiceMaxScore,
  practiceProgress,
  practiceSteps,
  practiceThrow,
  practiceUndo,
  shanghaiRoundPoints
} from './shanghaiJdc';
import { JdcState, ShanghaiPracticeState } from '../types/darts';

export interface ShanghaiJdcTestResult {
  name: string;
  passed: boolean;
}

const throwAll = <T extends ShanghaiPracticeState | JdcState>(state: T, values: number[], now = 1000): T =>
  values.reduce((s, v, i) => practiceThrow(s, v, now + i), state);

export function runShanghaiJdcTests(): { allPassed: boolean; results: ShanghaiJdcTestResult[] } {
  const results: ShanghaiJdcTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  // Kierroksen pisteet
  check('Osumat lasketaan kertoimen mukaan', shanghaiRoundPoints(10, [1, 0, 3]).points === 40);
  const sh = shanghaiRoundPoints(15, [3, 1, 2]);
  check('Shanghai antaa 100 bonusta järjestyksestä riippumatta', sh.shanghai && sh.points === 15 + 30 + 45 + 100);
  check('Kolme triplaa ei ole Shanghai', !shanghaiRoundPoints(20, [3, 3, 3]).shanghai && shanghaiRoundPoints(20, [3, 3, 3]).points === 180);

  // Shanghai-harjoitus
  const s0 = createShanghaiPractice('p1', 'Testaaja', 1000);
  const p0 = practiceProgress(s0);
  check('Shanghai-harjoitus alkaa numerosta 1', p0.current?.target === 1 && p0.current.kind === 'shanghai' && p0.score === 0);
  check('Shanghai-harjoituksessa on 20 kierrosta', practiceSteps('shanghai_practice').length === 20);
  const s1 = throwAll(s0, [1, 2]);
  check('Kesken kierroksen osumat näkyvät pisteissä', practiceProgress(s1).score === 3 && practiceProgress(s1).currentDarts.length === 2);
  const s2 = practiceThrow(s1, 3, 2000);
  const p2 = practiceProgress(s2);
  check('Shanghai kierroksella 1: 6 + 100', p2.score === 106 && p2.shanghais === 1 && p2.current?.target === 2);
  check('Virheellinen kerroin ei muuta tilaa', practiceThrow(s0, 4) === s0 && practiceThrow(s0, -1) === s0 && practiceThrow(s0, 1.5) === s0);
  check('Kumoaminen poistaa viimeisen tikan', practiceProgress(practiceUndo(s2)).score === 3);
  check('Kumoaminen alussa ei muuta mitään', practiceUndo(s0) === s0);

  const full = throwAll(s0, Array(60).fill(1));
  check('Shanghai-harjoitus päättyy 60 tikan jälkeen', full.isFinished && full.completed === true && full.finishedAt !== undefined);
  check('Pelkät singlet 1–20: 3 × 210 = 630', practiceProgress(full).score === 630);
  check('Päättynyt peli ei ota tikkoja', practiceThrow(full, 1) === full);
  const reopened = practiceUndo(full, 5000);
  check('Kumoaminen avaa päättyneen pelin', !reopened.isFinished && reopened.completed === undefined && reopened.darts.length === 59);
  check('Shanghai-harjoituksen maksimi on 3260', practiceMaxScore('shanghai_practice') === 3260);

  // JDC Challenge
  const steps = practiceSteps('jdc');
  check('JDC: 6 + 21 + 6 kohdetta', steps.length === 33);
  check(
    'JDC: osuudet Shanghai 10–15, tuplat D1–D20 + Bull, Shanghai 15–20',
    steps[0].target === 10 && steps[5].target === 15 && steps[6].kind === 'double' && steps[6].target === 1 &&
      steps[26].target === 25 && steps[27].kind === 'shanghai' && steps[27].target === 15 && steps[32].target === 20
  );
  check('JDC:n maksimi on 3380', practiceMaxScore('jdc') === 3380);

  const j0 = createJdc('p1', 'Testaaja', 1000);
  const jPart1 = throwAll(j0, Array(18).fill(0));
  const jp1 = practiceProgress(jPart1);
  check('JDC: 18 tikan jälkeen vuorossa D1', jp1.current?.kind === 'double' && jp1.current.target === 1 && jp1.score === 0);
  check('JDC: tuplassa kerroin yli 1 ei kelpaa', practiceThrow(jPart1, 2) === jPart1);
  const jDoubles = throwAll(jPart1, [1, 0, 1, ...Array(17).fill(0), 1]);
  const jpd = practiceProgress(jDoubles);
  check('JDC: tupla 50 ja Bull 100', jpd.sectionScores[1] === 200 && jpd.doublesHit === 3 && jpd.doublesThrown === 21);
  check('JDC: tuplien jälkeen Shanghai 15', jpd.current?.kind === 'shanghai' && jpd.current.target === 15);
  const jEnd = throwAll(jDoubles, [1, 2, 3, ...Array(15).fill(0)]);
  const jpe = practiceProgress(jEnd);
  check('JDC päättyy 57 tikan jälkeen', jEnd.isFinished && jEnd.completed === true && jEnd.darts.length === 57);
  check('JDC: osuuksien pisteet ja kokonaistulos', jpe.sectionScores[2] === 190 && jpe.score === 390 && jpe.shanghais === 1);

  const perfect = throwAll(j0, [...Array(6).fill([1, 2, 3]).flat(), ...Array(21).fill(1), ...Array(6).fill([1, 2, 3]).flat()]);
  check('JDC: täydellinen peli on 3380', perfect.isFinished && practiceProgress(perfect).score === 3380);

  // Kesken lopetus ja paras tulos
  check('Lopetus ilman tikkoja ei onnistu', practiceFinish(j0) === j0);
  const quit = practiceFinish(throwAll(j0, [3, 3, 3]), 6000);
  check('Kesken lopetettu peli ei ole suoritettu', quit.isFinished && quit.completed === false);
  check('Paras tulos huomioi vain loppuun pelatut', practiceBest([quit, jEnd]) === 390 && practiceBest([quit]) === null);

  // [AI] Etuajassa lopetettu peli avautuu kumoamalla, tikka säilyy.
  const sjOpen = SJ.practiceUndo(SJ.practiceFinish(SJ.practiceThrow(SJ.createJdc('p', 'P', 1), 3, 2), 3), 4);
  check('Etuajassa lopetetun kumoaminen avaa pelin', !sjOpen.isFinished && sjOpen.darts.length === 1 && sjOpen.completed === undefined);

  return { allPassed: results.every((r) => r.passed), results };
}
