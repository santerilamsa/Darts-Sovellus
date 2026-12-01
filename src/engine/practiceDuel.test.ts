// [AI] Yksikkötestit verkkoharjoituskaksintaistelulle (ajetaan npm test -komennolla).

import { createDuelState, duelProgress, duelResult, duelStandings, duelThrowAtc, duelThrowHalveIt } from './practiceDuel';
import { AtcState, HalveItState } from '../types/darts';

export interface PracticeDuelTestResult {
  name: string;
  passed: boolean;
}

export function runPracticeDuelTests(): { allPassed: boolean; results: PracticeDuelTestResult[] } {
  const results: PracticeDuelTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const h0 = createDuelState('halveit', 'a', 'Alice', 1000) as HalveItState;
  check('Halve-It-tila alkaa 40 pisteestä', h0.game === 'halveit' && h0.score === 40 && !h0.isFinished);
  const a0 = createDuelState('atc', 'a', 'Alice', 1000) as AtcState;
  check('Around the Clock -tila alkaa nollasta osumasta ilman Bullia', a0.game === 'atc' && a0.hits === 0 && a0.includeBull === false);

  // Around the Clock: osumalaskuri pysyy mukana.
  let a = a0;
  a = duelThrowAtc(a, true, 1);
  a = duelThrowAtc(a, false, 2);
  a = duelThrowAtc(a, true, 3);
  check('Osumalaskuri seuraa osumia', a.hits === 2 && a.darts.length === 3);

  // Kokonainen ATC-peli: 20 osumaa.
  let full = createDuelState('atc', 'b', 'Bob', 1000) as AtcState;
  for (let i = 0; i < 20; i++) full = duelThrowAtc(full, true, 10 + i);
  check('Peli päättyy 20 osumaan', full.isFinished === true && full.completed === true && full.hits === 20);

  // Pidempi ATC-peli (yksi huti ensin) on hitaampi.
  let slow = createDuelState('atc', 'c', 'Carol', 1000) as AtcState;
  slow = duelThrowAtc(slow, false, 1);
  for (let i = 0; i < 20; i++) slow = duelThrowAtc(slow, true, 10 + i);
  check('Hidas peli käyttää enemmän tikkoja', slow.darts.length === 21 && full.darts.length === 20);

  const atcRes = duelResult('atc', [full, slow]);
  check('ATC: vähiten tikkoja käyttänyt voittaa', atcRes.done && atcRes.winnerIds.length === 1 && atcRes.winnerIds[0] === 'b');

  check('Ennen kaikkien valmistumista ei ole voittajaa', !duelResult('atc', [full, a]).done && duelResult('atc', [full, a]).winnerIds.length === 0);

  const atcRows = duelStandings('atc', [a, slow, full]);
  check('ATC-järjestys: valmiit ensin tikkamäärän mukaan, kesken olevat viimeisenä', atcRows.map((r) => r.playerId).join() === 'b,c,a');

  // Halve-It: kaksi pelaajaa, pistevertailu.
  const play = (s: HalveItState, points: number[]): HalveItState => points.reduce((st, p, i) => duelThrowHalveIt(st, p, 100 + i), s);
  let ha = createDuelState('halveit', 'a', 'Alice', 1000) as HalveItState;
  let hb = createDuelState('halveit', 'b', 'Bob', 1000) as HalveItState;
  for (let i = 0; i < 9; i++) {
    ha = play(ha, [10, 0, 0]);
    hb = play(hb, [20, 0, 0]);
  }
  check('Halve-It päättyy yhdeksän kierroksen jälkeen', ha.isFinished && hb.isFinished && ha.rounds.length === 9);
  const hr = duelResult('halveit', [ha, hb]);
  check('Halve-It: suurin pistemäärä voittaa', hr.done && hr.winnerIds.length === 1 && hr.winnerIds[0] === 'b');

  const tie = duelResult('halveit', [ha, { ...ha, playerId: 'c', playerName: 'Carol' }]);
  check('Tasatulos antaa useita voittajia', tie.done && tie.winnerIds.length === 2);

  check('Halve-It: kesken oleva peli ei ole valmis', !duelResult('halveit', [ha, createDuelState('halveit', 'd', 'Dan', 1)]).done);

  const prog = duelProgress(play(createDuelState('halveit', 'e', 'Eve', 1) as HalveItState, [15, 0, 0, 0]));
  check('Etenemä kertoo kierrokset ja pisteet', prog.done === 1 && prog.total === 9 && prog.score === 55 && prog.darts === 4);

  return { allPassed: results.every((r) => r.passed), results };
}
