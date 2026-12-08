// [AI] Yksikkötestit Catch 40 -harjoitukselle (ajetaan npm test -komennolla).

import * as C40 from './catch40';
import {
  CATCH40_COUNT,
  CATCH40_FIRST,
  catch40Attempt,
  catch40Best,
  catch40Finish,
  catch40Successes,
  catch40Target,
  catch40Undo,
  createCatch40
} from './catch40';
import { getCheckoutRoute } from './checkouts';
import { Catch40State } from '../types/darts';

export interface Catch40TestResult {
  name: string;
  passed: boolean;
}

export function runCatch40Tests(): { allPassed: boolean; results: Catch40TestResult[] } {
  const results: Catch40TestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const s0 = createCatch40('p1', 'Testaaja', 1000);
  check('Peli alkaa luvusta 61', catch40Target(s0) === CATCH40_FIRST && s0.attempts.length === 0);

  const s1 = catch40Attempt(s0, 3, 1001);
  check('Onnistunut yritys siirtää kohteeseen 62', catch40Target(s1) === 62 && s1.attempts[0].success && s1.attempts[0].darts === 3);

  const s2 = catch40Attempt(s1, null, 1002);
  check('Epäonnistuminenkin siirtää seuraavaan lukuun (ei toistoa)', catch40Target(s2) === 63 && !s2.attempts[1].success && s2.attempts[1].target === 62);
  check('Onnistumiset lasketaan', catch40Successes(s2) === 1);

  const undone = catch40Undo(s2, 1003);
  check('Kumoaminen palauttaa edellisen kohteen', catch40Target(undone) === 62 && undone.attempts.length === 1);
  check('Tyhjää peliä ei voi kumota', catch40Undo(s0) === s0);

  let full: Catch40State = createCatch40('p1', 'Testaaja', 2000);
  for (let i = 0; i < CATCH40_COUNT; i++) full = catch40Attempt(full, i % 2 === 0 ? 3 : null, 2001 + i);
  check('Peli päättyy 40 yrityksen jälkeen', full.isFinished && full.attempts.length === CATCH40_COUNT && full.finishedAt !== undefined);
  check('Viimeinen kohde on 100', full.attempts[CATCH40_COUNT - 1].target === 100);
  check('Päättynyttä peliä ei voi jatkaa', catch40Attempt(full, 2) === full && catch40Target(full) === null);
  check('Täyden pelin onnistumiset: 20 / 40', catch40Successes(full) === 20);
  const reopened = catch40Undo(full, 3000);
  check('Päättäneen yrityksen kumoaminen avaa pelin', !reopened.isFinished && reopened.finishedAt === undefined && catch40Target(reopened) === 100);

  check('Etuajassa lopettaminen vaatii yrityksen', catch40Finish(s0) === s0 && catch40Finish(s2, 5000).isFinished);
  check('Paras tulos vain täysistä peleistä', catch40Best([s2, full]) === 20 && catch40Best([s2]) === null);

  // Kaikilla kohteilla 61-100 on olemassa kolmen tikan lopetusreitti.
  let missing = 0;
  for (let n = CATCH40_FIRST; n < CATCH40_FIRST + CATCH40_COUNT; n++) {
    const route = getCheckoutRoute(n, 3, 'double_out');
    if (!route || route.darts.length > 3) missing++;
  }
  check('Kaikilla kohteilla 61-100 on lopetusreitti', missing === 0);

  // [AI] Etuajassa lopetettu peli avautuu kumoamalla, yritys säilyy.
  const c40Open = C40.catch40Undo(C40.catch40Finish(C40.catch40Attempt(C40.createCatch40('p', 'P', 1), 2, 2), 3), 4);
  check('Etuajassa lopetetun kumoaminen avaa pelin', !c40Open.isFinished && c40Open.attempts.length === 1);

  // 99:ää ei voi lopettaa kahdella tikalla.
  let at99: Catch40State = createCatch40('p1', 'Testaaja', 6000);
  while (catch40Target(at99) !== 99) at99 = catch40Attempt(at99, null, 6001);
  check('99 ei kelpaa kahdella tikalla', catch40Attempt(at99, 2) === at99);
  check('99 kelpaa kolmella tikalla', catch40Target(catch40Attempt(at99, 3)) === 100);
  check('100 kelpaa kahdella tikalla', catch40Successes(catch40Attempt(catch40Attempt(at99, null), 2)) === 1);

  return { allPassed: results.every((r) => r.passed), results };
}
