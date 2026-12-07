// [AI] Yksikkötestit Around the Clock -harjoitukselle (ajetaan npm test -komennolla).

import * as ATC from './atc';
import {
  atcBestDarts,
  atcCurrentTarget,
  atcFinish,
  atcProgress,
  atcSummary,
  atcThrow,
  atcUndo,
  createAtc,
  getAtcTargets
} from './atc';
import { AtcState } from '../types/darts';

export interface AtcTestResult {
  name: string;
  passed: boolean;
}

export function runAtcTests(): { allPassed: boolean; results: AtcTestResult[] } {
  const results: AtcTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  check('Kohteet 1-20 ilman Bullia', getAtcTargets(false).length === 20 && getAtcTargets(false)[19] === 20);
  check('Kohteet 1-20 ja Bull', getAtcTargets(true).length === 21 && getAtcTargets(true)[20] === 25);

  const s0 = createAtc('p1', 'Testaaja', false, 1000);
  check('Peli alkaa kohteesta 1', atcCurrentTarget(s0) === 1 && s0.darts.length === 0 && !s0.isFinished);

  const miss = atcThrow(s0, false, 1001);
  check('Huti ei siirrä kohdetta mutta kuluttaa tikan', atcCurrentTarget(miss) === 1 && miss.darts.length === 1);

  const hit = atcThrow(miss, true, 1002);
  check('Osuma siirtää seuraavaan kohteeseen', atcCurrentTarget(hit) === 2 && atcProgress(hit) === 1);

  const undone = atcUndo(hit, 1003);
  check('Kumoaminen poistaa viimeisen tikan', atcCurrentTarget(undone) === 1 && undone.darts.length === 1);
  check('Tyhjää peliä ei voi kumota', atcUndo(s0) === s0);

  // Täysi peli ilman Bullia: 20 osumaa 20 tikalla.
  let full: AtcState = createAtc('p1', 'Testaaja', false, 2000);
  for (let i = 0; i < 20; i++) full = atcThrow(full, true, 2001 + i);
  check('Peli päättyy viimeisen kohteen osumaan', full.isFinished && full.completed === true && full.finishedAt !== undefined);
  check('Päättynyttä peliä ei voi jatkaa', atcThrow(full, true) === full);
  check('Päättynyt peli: kohdetta ei ole', atcCurrentTarget(full) === null);
  const reopened = atcUndo(full, 3000);
  check('Päättäneen tikan kumoaminen avaa pelin', !reopened.isFinished && reopened.completed === undefined && atcCurrentTarget(reopened) === 20);

  // Bull-peli ei pääty 20:een.
  let bull: AtcState = createAtc('p1', 'Testaaja', true, 4000);
  for (let i = 0; i < 20; i++) bull = atcThrow(bull, true, 4001 + i);
  check('Bull-pelissä 20:n jälkeen kohde on Bull', !bull.isFinished && atcCurrentTarget(bull) === 25);
  bull = atcThrow(bull, true, 4100);
  check('Bull-peli päättyy Bullin osumaan', bull.isFinished && bull.completed === true);

  // Kesken lopetus.
  check('Lopetus vaatii vähintään yhden tikan', atcFinish(s0) === s0);
  const early = atcFinish(hit, 5000);
  check('Kesken lopetettu peli ei ole suoritettu loppuun', early.isFinished && early.completed === false);

  const summary = atcSummary(hit);
  check('Yhteenveto: 2 tikkaa, 1 osuma, 50 %', summary.darts === 2 && summary.hits === 1 && summary.hitPercentage === 50 && summary.total === 20);

  // Paras: vain loppuun pelatut, Bull ja ei-Bull erikseen.
  let slow: AtcState = createAtc('p1', 'Testaaja', false, 6000);
  for (let i = 0; i < 20; i++) {
    slow = atcThrow(slow, false, 6001 + i * 2);
    slow = atcThrow(slow, true, 6002 + i * 2);
  }
  check('Paras tikkamäärä valitaan loppuun pelatuista', atcBestDarts([slow, full, early], false) === 20);
  check('Bull-pelejä ei sekoiteta ilman Bullia', atcBestDarts([slow, full], true) === null);

  // [AI] Etuajassa lopetettu peli avautuu kumoamalla, viimeinen tikka säilyy.
  const atcEarly = ATC.atcFinish(ATC.atcThrow(ATC.createAtc('p', 'P', false, 1), true, 2), 3);
  const atcOpen = ATC.atcUndo(atcEarly, 4);
  check('Etuajassa lopetetun kumoaminen avaa pelin', !atcOpen.isFinished && atcOpen.darts.length === 1 && atcOpen.completed === undefined);

  return { allPassed: results.every((r) => r.passed), results };
}
