// [AI] Yksikkötestit vuoron summan syötölle (ajetaan npm test -komennolla).

import { bustTurnDarts, checkoutDartOptions, isPossibleTurnTotal, splitTurnTotal, turnTotalError } from './turnTotal';
import { initializeMatch, processThrow } from './scoring';
import { computePlayerStats } from './playerStats';
import { computeDoubleStats } from './doubleStats';
import { DartThrow, MatchState, Player } from '../types/darts';

export interface TurnTotalTestResult {
  name: string;
  passed: boolean;
}

const solo: Player[] = [{ id: 'p1', name: 'Pelaaja', isGuest: false, avatarColor: '#10b981' }];
const play = (m: MatchState, darts: DartThrow[]): MatchState => {
  let state = m;
  for (const d of darts) {
    const r = processThrow(state, d);
    state = r.nextState;
    if (r.turnCompleted) break;
  }
  return state;
};
const sum = (darts: DartThrow[] | null) => (darts ?? []).reduce((s, d) => s + d.score, 0);

export function runTurnTotalTests(): { allPassed: boolean; results: TurnTotalTestResult[] } {
  const results: TurnTotalTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  // Mahdolliset summat
  check('180 ja 0 ovat mahdollisia', isPossibleTurnTotal(180) && isPossibleTurnTotal(0));
  check('Mahdottomat summat', [163, 166, 169, 172, 173, 175, 176, 178, 179, 181, -1].every((t) => !isPossibleTurnTotal(t)));
  check('Desimaali ei kelpaa', !isPossibleTurnTotal(10.5));

  // Tavallinen vuoro: kolme arvioitua tikkaa, summa täsmää
  for (const total of [0, 1, 26, 45, 100, 140, 162, 180]) {
    const darts = splitTurnTotal(total, 501, 'double_out');
    check(`Summa ${total} pilkotaan kolmeksi tikaksi`, darts?.length === 3 && sum(darts) === total && darts.every((d) => d.estimated));
  }
  check('Mahdoton summa ei pilkkoudu', splitTurnTotal(179, 501, 'double_out') === null);

  // Bust-summat ohjataan BUST-nappiin
  check('Yli jäljellä olevan on virhe', turnTotalError(60, 40, 'double_out') !== null);
  check('Jättää 1 Double Outissa on virhe', turnTotalError(39, 40, 'double_out') !== null);
  check('Jättää 1 Straight Outissa kelpaa', turnTotalError(39, 40, 'straight_out') === null);
  check('Master Out: 1 ei ole lopetus', turnTotalError(1, 1, 'master_out') !== null);
  check('3 lopetetaan S1 D1', checkoutDartOptions(3, 3, 'double_out').join() === '2,3');

  // Lopetuksen tikkamäärät
  check('40 lopetetaan 1–3 tikalla', checkoutDartOptions(40, 40, 'double_out').join() === '1,2,3');
  check('100 vaatii kaksi tikkaa', checkoutDartOptions(100, 100, 'double_out').join() === '2,3');
  check('170 vaatii kolme tikkaa', checkoutDartOptions(170, 170, 'double_out').join() === '3');
  check('Master Out: 60 yhdellä (T20)', checkoutDartOptions(60, 60, 'master_out').includes(1));
  check('Straight Out: 1 yhdellä', checkoutDartOptions(1, 1, 'straight_out').join() === '1,2,3');
  check('Ei lopetus, kun summa ≠ jäljellä', checkoutDartOptions(40, 100, 'double_out').length === 0);
  const co = splitTurnTotal(81, 81, 'double_out', 2);
  check('Lopetus 81 kahdella: viimeinen tupla', co?.length === 2 && sum(co) === 81 && co[1].isDouble);
  const co40 = splitTurnTotal(40, 40, 'double_out', 3);
  check('Lopetus 40 kolmella: hudit ensin', co40?.map((d) => d.score).join() === '0,0,40');
  check('Lopetus ilman tikkamäärää ei pilkkoudu', splitTurnTotal(40, 40, 'double_out') === null);

  // Bust-vuoro
  for (const [start, rule] of [[40, 'double_out'], [2, 'double_out'], [181, 'double_out'], [61, 'master_out'], [5, 'straight_out']] as const) {
    let m = initializeMatch(solo, 501, rule, 1, 1, 'solo');
    m = { ...m, playerScores: { p1: start }, turnStartScore: { p1: start } };
    const darts = bustTurnDarts(start, rule);
    const after = play(m, darts ?? []);
    const turn = after.allTurns[0];
    check(`Bust ${start} (${rule}): kolme tikkaa ja pisteet palautuvat`, darts?.length === 3 && !!turn?.isBust && turn.darts.length === 3 && after.playerScores.p1 === start);
  }
  check('Bust ei mahdollinen 501:stä', bustTurnDarts(501, 'double_out') === null);
  check(
    'Bustin ylärajat: 181 (Double ja Master Out) ja 179 (Straight Out)',
    !!bustTurnDarts(181, 'double_out') && !!bustTurnDarts(181, 'master_out') && !!bustTurnDarts(179, 'straight_out') &&
      bustTurnDarts(182, 'double_out') === null && bustTurnDarts(180, 'straight_out') === null
  );
  check('Straight Out: 182 ei voi bustata', bustTurnDarts(182, 'straight_out') === null);

  // Summa moottorin läpi ja tilastot
  let m = initializeMatch(solo, 101, 'double_out', 1, 1, 'solo');
  m = play(m, splitTurnTotal(60, 101, 'double_out')!); // 101 -> 41
  check('Summa vähentää pisteet', m.playerScores.p1 === 41 && m.allTurns[0].turnScore === 60);
  m = play(m, splitTurnTotal(41, 41, 'double_out', 2)!); // lopetus kahdella tikalla
  check('Summana kirjattu lopetus voittaa ottelun', m.isFinished && m.winnerPlayerId === 'p1');
  const stats = computePlayerStats(m, 'p1');
  check('Tikkamäärä ja keskiarvo summasta', stats.totalDarts === 5 && stats.threeDartAvg === 60.6);
  check('Arvioidut tikat eivät näy sektoriosumissa', Object.keys(stats.sectorHits).length === 0);
  check('Ensimmäisen tikan ka ohittaa arvioidun tikan', stats.firstDartAvg === 0);
  check('Tuplatilasto ohittaa summavuorot', computeDoubleStats([m], 'p1').length === 0);
  check('Lopetus näkyy checkout-tilastossa', stats.checkoutSuccesses === 1 && stats.bestCheckout === 41);

  return { allPassed: results.every((r) => r.passed), results };
}
