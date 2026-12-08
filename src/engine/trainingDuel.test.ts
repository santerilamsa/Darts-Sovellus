// [AI] Yksikkötestit harjoittelulle kaverin kanssa samalla laitteella (ajetaan npm test -komennolla).

import {
  TrainingDuelState,
  createTrainingDuel,
  dartCount,
  duelApply,
  duelFinished,
  duelRematch,
  duelStandings,
  duelUndo,
  unitCount
} from './trainingDuel';
import { atcFinish, atcThrow, atcUndo } from './atc';
import { checkout121Attempt, checkout121Undo } from './checkout121';
import { halveItDart, halveItFinish } from './halveit';
import { practiceThrow } from './shanghaiJdc';
import { bobs27ThrowRound } from './bobs27';
import { AtcState, Bobs27State, Checkout121State, HalveItState, JdcState } from '../types/darts';

export interface TrainingDuelTestResult {
  name: string;
  passed: boolean;
}

const A = { id: 'a', name: 'Alice' };
const B = { id: 'b', name: 'Bob' };
const C = { id: 'c', name: 'Carol' };

/** Heittää vuorossa olevan pelaajan ATC-tikan. */
const atc = (d: TrainingDuelState, hit: boolean, now = 2000) =>
  duelApply(d, atcThrow(d.sessions[d.active] as AtcState, hit, now), now);

export function runTrainingDuelTests(): { allPassed: boolean; results: TrainingDuelTestResult[] } {
  const results: TrainingDuelTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  check('Yksi pelaaja ei riitä', createTrainingDuel('atc', [A]) === null);
  check('Viisi pelaajaa on liikaa', createTrainingDuel('atc', [A, B, C, { id: 'd', name: 'D' }, { id: 'e', name: 'E' }]) === null);

  const d0 = createTrainingDuel('atc', [A, B, C], false, 1000)!;
  check('Jokaisella on oma peli', d0.sessions.length === 3 && d0.sessions.map((s) => s.playerId).join() === 'a,b,c' && d0.active === 0);

  // Around the Clock: vuoro vaihtuu kolmen tikan jälkeen.
  let d = atc(atc(d0, true), false);
  check('Kesken vuoron vuoro ei vaihdu', d.active === 0 && dartCount(d.sessions[0]) === 2);
  d = atc(d, true);
  check('Kolmen tikan jälkeen vuoro siirtyy seuraavalle', d.active === 1 && d.log.join() === '0,0,0');

  // Vuoron alussa kumoaminen palaa edelliselle pelaajalle.
  const back = duelUndo(d, 3000);
  check('Kumoaminen vuoron alussa palaa edellisen pelaajan tikkaan', back.active === 0 && dartCount(back.sessions[0]) === 2 && back.log.length === 2);
  check('Palautetun vuoron jatko vaihtaa taas vuoron', atc(back, false).active === 1);

  // Pelikomponentin oma kumoa-painike vuoron alussa: tila tulee pelaajalta jolla ei ole tikkoja tässä vuorossa.
  let d2 = atc(atc(atc(d, true), true), true); // Bob heittää kolme, vuoro Carolille
  d2 = atc(atc(atc(d2, true), true), true); // Carol, vuoro Alicelle
  check('Kierros kiertää takaisin ensimmäiselle', d2.active === 0);
  const aliceOwnUndo = atcUndo(d2.sessions[0] as AtcState, 4000);
  const viaComponent = duelApply(d2, aliceOwnUndo, 4000);
  check('Komponentin kumoaminen vuoron alussa kumoaa edellisen pelaajan tikan', viaComponent.active === 2 && dartCount(viaComponent.sessions[2]) === 2 && dartCount(viaComponent.sessions[0]) === 3);

  // Kumoaminen kesken omaa vuoroa.
  const mid = atc(d2, true);
  const own = duelApply(mid, atcUndo(mid.sessions[0] as AtcState, 5000), 5000);
  check('Oma kumoaminen kesken vuoron pysyy omassa vuorossa', own.active === 0 && dartCount(own.sessions[0]) === 3 && own.log.length === 9);

  // Väärän pelaajan tila hylätään.
  check('Muun kuin vuorossa olevan tila hylätään', duelApply(d2, d2.sessions[1]) === d2);

  // Päättynyt pelaaja ohitetaan.
  const two = createTrainingDuel('atc', [A, B], false, 1000)!;
  let t = atc(two, true);
  const quitAlice = duelApply(t, atcFinish(t.sessions[0] as AtcState, 2000), 2000);
  check('Kesken lopettanut pelaaja ohitetaan', quitAlice.active === 1 && quitAlice.sessions[0].isFinished);
  // [AI] Kesken lopettaneen pelaajan kumoaminen avaa pelin poistamatta tikkaa (loki ei lyhene).
  const reopenedAlice = duelUndo(quitAlice, 2100);
  check('Kesken lopettaneen kumoaminen avaa pelin, tikka ja loki säilyvät', reopenedAlice.active === 0 &&
    !reopenedAlice.sessions[0].isFinished && dartCount(reopenedAlice.sessions[0]) === 1 && reopenedAlice.log.length === quitAlice.log.length);
  t = atc(atc(atc(quitAlice, true), true), true);
  check('Jos muut ovat valmiita, sama pelaaja jatkaa', t.active === 1 && !duelFinished(t));

  // 121: vuoro on yksi yritys.
  let c = createTrainingDuel('checkout121', [A, B], false, 1000)!;
  c = duelApply(c, checkout121Attempt(c.sessions[0] as Checkout121State, 3, 2000), 2000);
  check('121: yksi yritys päättää vuoron', c.active === 1 && c.log.length === 3);
  const cUndo = duelApply(c, checkout121Undo(c.sessions[1] as Checkout121State), 2100);
  check('121: tyhjän pelin kumoaminen ei muuta mitään', cUndo === c);
  const cBack = duelUndo(c, 2200);
  check('121: koko yritys kumoutuu kerralla', cBack.active === 0 && cBack.log.length === 0 && unitCount(cBack.sessions[0]) === 0);

  // Halve-It: vuoro on kolmen tikan kierros.
  let h = createTrainingDuel('halveit', [A, B], false, 1000)!;
  for (const p of [15, 0, 30]) h = duelApply(h, halveItDart(h.sessions[h.active] as HalveItState, p, 2000), 2000);
  check('Halve-It: kierros päättää vuoron', h.active === 1 && (h.sessions[0] as HalveItState).score === 85);
  const hBack = duelUndo(h, 2100);
  check('Halve-It: kumoaminen avaa edellisen pelaajan kierroksen', hBack.active === 0 && (hBack.sessions[0] as HalveItState).currentDarts.length === 2);

  // [AI] Halve-It: tuloksen tallennus kesken kierroksen hylkää keskeneräiset tikat, mutta ei ole kumoaminen.
  let hq = createTrainingDuel('halveit', [A, B], false, 1000)!;
  for (const p of [15, 0, 30, 0, 0, 0, 16]) hq = duelApply(hq, halveItDart(hq.sessions[hq.active] as HalveItState, p, 2000), 2000);
  const hQuit = duelApply(hq, halveItFinish(hq.sessions[0] as HalveItState, 2200), 2200);
  check('Halve-It: tallennus kesken kierroksen siirtää vuoron', hQuit.active === 1 && hQuit.sessions[0].isFinished);
  check('Halve-It: hylätyt tikat poistuvat lokista', hQuit.log.join() === '0,0,0,1,1,1');
  const hQuitBack = duelUndo(hQuit, 2300);
  check('Halve-It: kumoaminen tallennuksen jälkeen kumoaa toisen pelaajan tikan', hQuitBack.active === 1 &&
    (hQuitBack.sessions[1] as HalveItState).currentDarts.length === 2 && hQuitBack.sessions[0].isFinished);

  // Bob's 27: koko kierros kerralla.
  let bb = createTrainingDuel('bobs27', [A, B], true, 1000)!;
  check('Asetus (Bull) välittyy kaikille', bb.sessions.every((s) => (s as Bobs27State).includeBull));
  bb = duelApply(bb, bobs27ThrowRound(bb.sessions[0] as Bobs27State, 1, 2000), 2000);
  check("Bob's 27: kierros kerralla kirjaa kolme tikkaa ja vaihtaa vuoron", bb.active === 1 && bb.log.length === 3);

  // JDC loppuun: tulosjärjestys.
  let j = createTrainingDuel('jdc', [A, B], false, 1000)!;
  let guard = 0;
  while (!duelFinished(j) && guard++ < 500) {
    const s = j.sessions[j.active] as JdcState;
    j = duelApply(j, practiceThrow(s, j.active === 1 ? 1 : 0, 3000), 3000);
  }
  check('JDC: kaksintaistelu päättyy, kun molemmat ovat valmiita', duelFinished(j) && j.log.length === 114);
  const st = duelStandings(j);
  check('Tulosjärjestys: suurin pistemäärä ensin', st[0].playerId === 'b' && st[0].rank === 1 && st[1].rank === 2 && st[1].score.value === 0);

  const tie = duelStandings({ ...j, sessions: [j.sessions[1], { ...j.sessions[1], playerId: 'c', playerName: 'Carol' }] });
  check('Tasatulos jakaa sijan', tie[0].rank === 1 && tie[1].rank === 1);

  // ATC: valmis vähemmillä tikoilla voittaa keskeneräisen.
  const atcDone = { ...(two.sessions[0] as AtcState), darts: Array(20).fill(true), isFinished: true, completed: true };
  const atcHalf = { ...(two.sessions[1] as AtcState), darts: Array(30).fill(true).map((_, i) => i < 15), isFinished: true, completed: false };
  const atcSt = duelStandings({ ...two, sessions: [atcHalf, atcDone] });
  check('ATC: loppuun pelannut voittaa, tulos tikkoina', atcSt[0].playerId === 'a' && atcSt[0].score.unit === 'darts' && atcSt[0].score.value === 20 && atcSt[1].score.unit === 'targets');

  const re = duelRematch(bb, 9000);
  check('Uusi peli samoilla pelaajilla ja asetuksilla', re.sessions.length === 2 && re.active === 0 && re.log.length === 0 && (re.sessions[0] as Bobs27State).includeBull && re.id !== bb.id);

  return { allPassed: results.every((r) => r.passed), results };
}
