// [AI] Yksikkötestit 121-lopetusharjoitukselle (ajetaan npm test -komennolla).

import * as C121 from './checkout121';
import {
  CHECKOUT121_MAX_ATTEMPTS,
  CHECKOUT121_START,
  checkout121Attempt,
  checkout121Finish,
  checkout121Highest,
  checkout121Successes,
  checkout121Undo,
  createCheckout121
} from './checkout121';

export interface Checkout121TestResult {
  name: string;
  passed: boolean;
}

export function runCheckout121Tests(): { allPassed: boolean; results: Checkout121TestResult[] } {
  const results: Checkout121TestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const fresh = () => createCheckout121('p1', 'Testaaja', 1000);
  const s0 = fresh();
  check('Peli alkaa luvusta 121', s0.target === CHECKOUT121_START && s0.attempts.length === 0 && !s0.isFinished);

  const s1 = checkout121Attempt(s0, 3, 1001);
  check('Onnistunut yritys nostaa kohdetta yhdellä', s1.target === 122 && s1.attempts[0].success && s1.attempts[0].darts === 3);

  const s2 = checkout121Attempt(s1, null, 1002);
  check('Epäonnistunut yritys jättää kohteen ennalleen', s2.target === 122 && !s2.attempts[1].success);

  check('Onnistumiset ja korkein lukema', checkout121Successes(s2) === 1 && checkout121Highest(s2) === 121);

  const undone = checkout121Undo(s2, 1003);
  check('Kumoaminen poistaa yrityksen ja säilyttää kohteen', undone.target === 122 && undone.attempts.length === 1);
  const undone2 = checkout121Undo(undone, 1004);
  check('Onnistuneen yrityksen kumoaminen palauttaa kohteen 121', undone2.target === 121 && undone2.attempts.length === 0);

  let full = fresh();
  for (let i = 0; i < CHECKOUT121_MAX_ATTEMPTS; i++) full = checkout121Attempt(full, 2, 2000 + i);
  check('Peli päättyy yritysten loputtua', full.isFinished && full.attempts.length === CHECKOUT121_MAX_ATTEMPTS && full.finishedAt !== undefined);
  check('Päättynyttä peliä ei voi jatkaa', checkout121Attempt(full, 1) === full);
  const reopened = checkout121Undo(full, 3000);
  check('Päättäneen yrityksen kumoaminen avaa pelin', !reopened.isFinished && reopened.finishedAt === undefined);

  check('Etuajassa lopettaminen vaatii yrityksen', checkout121Finish(s0) === s0 && checkout121Finish(s2, 5000).isFinished);

  // [AI] Onnistuminen on aina kolme tikkaa; etuajassa lopetettu peli avautuu kumoamalla.
  const ok = C121.checkout121Attempt(C121.createCheckout121('p', 'P', 1), 1, 2);
  check('121: onnistuminen kirjataan kolmella tikalla', ok.attempts[0].darts === 3);
  const early = C121.checkout121Finish(ok, 3);
  const reopenedEarly = C121.checkout121Undo(early, 4);
  check('121: etuajassa lopetetun kumoaminen avaa pelin poistamatta yritystä', !reopenedEarly.isFinished && reopenedEarly.attempts.length === 1);

  return { allPassed: results.every((r) => r.passed), results };
}
