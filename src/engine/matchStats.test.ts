// [AI] Yksikkötestit ottelukohtaisille tilastoille (ajetaan npm test -komennolla).

import { bestLegDarts, bestOfText, compareFavouriteDoubles, linearTrend, matchInfo, matchTrend } from './matchStats';
import { createDartThrow, initializeMatch, processThrow } from './scoring';
import { DartThrow, MatchState, Player } from '../types/darts';

export interface MatchStatsTestResult {
  name: string;
  passed: boolean;
}

const solo: Player[] = [{ id: 'p1', name: 'Pelaaja', isGuest: false, avatarColor: '#10b981' }];
const play = (m: MatchState, darts: DartThrow[]): MatchState => darts.reduce((s, d) => processThrow(s, d).nextState, m);
const t20 = createDartThrow(20, 3);
const s20 = createDartThrow(20, 1);
const miss = createDartThrow(0, 0);

export function runMatchStatsTests(): { allPassed: boolean; results: MatchStatsTestResult[] } {
  const results: MatchStatsTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  // Best of -teksti
  check('Best of legit', bestOfText(1, 3, true) === 'Best of 5 legiä (voittoon 3)');
  check('Best of erät', bestOfText(2, 3, true) === 'Best of 3 erää (voittoon 2), erässä best of 5 legiä (voittoon 3)');

  // 101-ottelu, kaksi legiä, kumpikin viidellä tikalla (T20, S20, ohi, S1, D10).
  let m = { ...initializeMatch(solo, 101, 'double_out', 1, 2, 'solo'), createdAt: 1_000_000 };
  m = play(m, [t20, s20, miss]); // 101 - 80 = 21
  m = play(m, [createDartThrow(1, 1), createDartThrow(10, 2)]); // 21 -> 20 -> 0 (D10)
  m = play(m, [t20, s20, miss, createDartThrow(1, 1), createDartThrow(10, 2)]);
  const info = matchInfo({ ...m, updatedAt: 1_000_000 + 25 * 60000 });
  check('Ottelu päättyi kahteen legiin', m.isFinished && info.legsPlayed === 2);
  check('Tulos: legit pelaajittain', info.result[0].legs === 2 && !info.usesSets);
  check('Kesto minuutteina', info.durationMinutes !== null && info.durationMinutes >= 25);
  check('Paras legi tikkoina', bestLegDarts(m, 'p1') === 5);
  check('Paras legi puuttuu pelaajalta ilman voittoja', bestLegDarts(m, 'muu') === null);

  // Kehitys otteluittain
  const m2 = { ...play(initializeMatch(solo, 101, 'double_out', 1, 1, 'solo'), [createDartThrow(17, 3), createDartThrow(25, 2)]), createdAt: 500 };
  const trend = matchTrend([m, m2], 'p1');
  check('Ottelut järjestetään vanhimmasta', trend.length === 2 && trend[0].date === 500 && trend[0].matchNo === 1);
  check('Ottelun keskiarvo lasketaan', trend[0].threeDartAvg === 151.5);
  check('Checkout-prosentti on mukana', trend[1].checkoutPct !== null && trend[1].checkoutPct > 0);
  const noCheckout = matchTrend([{ ...play(initializeMatch(solo, 501, 'double_out', 1, 1, 'solo'), [t20, t20, t20]), createdAt: 1 }], 'p1');
  check('Ilman lopetusmahdollisuuksia checkout-% on null', noCheckout[0].checkoutPct === null);
  check('Muiden pelaajien ottelut eivät tule mukaan', matchTrend([m], 'muu').length === 0);

  // Trendiviiva
  const lt = linearTrend([40, 45, 50, 55]);
  check('Nouseva trendi: kulmakerroin 5', lt !== null && Math.abs(lt.slope - 5) < 1e-9 && Math.abs(lt.intercept - 40) < 1e-9);
  const flat = linearTrend([50, 50, 50]);
  check('Tasainen trendi: kulmakerroin 0', flat !== null && flat.slope === 0 && flat.intercept === 50);
  check('Yksi piste ei riitä trendiin', linearTrend([50]) === null);

  // Suosikkituplien vertailu
  const cmp = compareFavouriteDoubles(
    [
      { double: 20, attempts: 10, hits: 4, percentage: 40 },
      { double: 16, attempts: 5, hits: 1, percentage: 20 },
      { double: 8, attempts: 5, hits: 3, percentage: 60 }
    ],
    [20, 16]
  );
  check('Suosikit lasketaan yhteen', cmp.favourites.attempts === 15 && cmp.favourites.hits === 5 && cmp.favourites.percentage === 33.3);
  check('Muut tuplat erikseen', cmp.others.attempts === 5 && cmp.others.percentage === 60);
  check('Ilman yrityksiä prosentti on null', compareFavouriteDoubles([], [20]).favourites.percentage === null);

  return { allPassed: results.every((r) => r.passed), results };
}
