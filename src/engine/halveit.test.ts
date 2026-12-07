// [AI] Yksikkötestit Halve-It-harjoitukselle (ajetaan npm test -komennolla).

import * as HI from './halveit';
import {
  HALVEIT_START,
  HALVEIT_TARGETS,
  createHalveIt,
  halveItBest,
  halveItDart,
  halveItFinish,
  halveItSummary,
  halveItTarget,
  halveItUndo
} from './halveit';
import { HalveItState } from '../types/darts';

export interface HalveItTestResult {
  name: string;
  passed: boolean;
}

/** Heittää kierroksen annetuilla tikoilla (täydennetään nollilla kolmeen). */
const playRound = (state: HalveItState, darts: number[], now = 1000): HalveItState => {
  const three = [...darts, 0, 0, 0].slice(0, 3);
  return three.reduce((s, p) => halveItDart(s, p, now), state);
};

export function runHalveItTests(): { allPassed: boolean; results: HalveItTestResult[] } {
  const results: HalveItTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const s0 = createHalveIt('p1', 'Testaaja', 1000);
  check('Peli alkaa 40 pisteestä ja kohteesta 15', s0.score === HALVEIT_START && halveItTarget(s0) === '15' && !s0.isFinished);
  check('Kohteita on yhdeksän', HALVEIT_TARGETS.length === 9);

  const d1 = halveItDart(s0, 15, 1001);
  check('Kesken kierroksen pisteet eivät muutu', d1.score === 40 && d1.currentDarts.length === 1 && d1.rounds.length === 0);

  const r1 = playRound(s0, [15, 30]);
  check('Osumat lisätään pisteisiin', r1.score === 85 && r1.rounds[0].gained === 45 && !r1.rounds[0].halved);
  check('Kierroksen jälkeen siirrytään seuraavaan kohteeseen', halveItTarget(r1) === '16' && r1.currentDarts.length === 0);

  const r2 = playRound(r1, []);
  check('Kolme huti-tikkaa puolittaa pisteet (alaspäin)', r2.score === 42 && r2.rounds[1].halved);

  const odd = playRound({ ...s0, score: 41 }, []);
  check('Pariton pistemäärä pyöristyy alas', odd.score === 20);

  const undone = halveItUndo(r2, 2000);
  check('Kumoaminen avaa puolituksen päättäneen kierroksen', undone.rounds.length === 1 && undone.score === 85 && undone.currentDarts.length === 2);
  check('Kumoaminen kesken kierroksen poistaa tikan', halveItUndo(d1).currentDarts.length === 0);
  check('Kumoaminen alussa ei muuta mitään', halveItUndo(s0).rounds.length === 0 && halveItUndo(s0).score === HALVEIT_START);
  check('Ensimmäisen kierroksen kumoaus palauttaa aloituspisteet', halveItUndo(playRound(s0, [15])).score === HALVEIT_START);

  check('Virheellinen tikka ei muuta tilaa', halveItDart(s0, -1) === s0 && halveItDart(s0, 61) === s0);

  let full = s0;
  for (let i = 0; i < HALVEIT_TARGETS.length; i++) full = playRound(full, [10], 3000 + i);
  check('Peli päättyy yhdeksän kierroksen jälkeen', full.isFinished && full.completed === true && full.rounds.length === 9 && full.finishedAt !== undefined);
  check('Pisteet kertyvät yli kierrosten', full.score === 40 + 9 * 10);
  check('Päättynyt peli ei ota enää tikkoja', halveItDart(full, 5) === full);
  const reopened = halveItUndo(full, 4000);
  check('Kumoaminen avaa päättyneen pelin', !reopened.isFinished && reopened.completed === undefined && reopened.rounds.length === 8);

  check('Lopetus ilman kierroksia ei onnistu', halveItFinish(s0) === s0);
  const quit = halveItFinish(playRound(s0, [20]), 5000);
  check('Kesken lopetettu peli on päättynyt mutta ei suoritettu', quit.isFinished && quit.completed === false && quit.currentDarts.length === 0);

  const sum = halveItSummary(r2);
  check('Yhteenveto laskee puolitukset ja parhaan kierroksen', sum.halvings === 1 && sum.bestRound === 45 && sum.rounds === 2 && sum.total === 9);

  check('Paras tulos huomioi vain loppuun pelatut', halveItBest([quit, full]) === full.score && halveItBest([quit]) === null && halveItBest([]) === null);

  // [AI] Etuajassa lopetettu peli avautuu kumoamalla, tikat säilyvät.
  const hiPlayed = HI.halveItDart(HI.halveItDart(HI.halveItDart(HI.createHalveIt('p', 'P', 1), 20, 2), 20, 3), 0, 4);
  const hiOpen = HI.halveItUndo(HI.halveItFinish(hiPlayed, 5), 6);
  check('Etuajassa lopetetun kumoaminen avaa pelin', !hiOpen.isFinished && hiOpen.completed === undefined && JSON.stringify(hiOpen.rounds) === JSON.stringify(hiPlayed.rounds));

  return { allPassed: results.every((r) => r.passed), results };
}
