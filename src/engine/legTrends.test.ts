/** @file Tests groups match turns into legs and calculates development chart data. Code provenance requires author verification. */

// [A] Yksikkötestit legikohtaisille kehityssarjoille (ajetaan npm test -komennolla).
import { computeLegTrends } from './legTrends';
import { createDartThrow, initializeMatch, processThrow } from './scoring';
import { MatchState, Multiplier, Player } from '../types/darts';

export interface LegTrendsTestResult {
  name: string;
  passed: boolean;
}

/** Runs the test cases and returns individual results and overall status.  @remarks Code provenance requires author verification. */
export function runLegTrendsTests(): { allPassed: boolean; results: LegTrendsTestResult[] } {
  const results: LegTrendsTestResult[] = [];
  /** Records whether the named test condition passed.  @remarks Code provenance requires author verification. */
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const player: Player = { id: 'p1', name: 'Testaaja', isGuest: false, avatarColor: '#00C896' };
  let match: MatchState = initializeMatch([player], 101, 'straight_out', 1, 2, 'solo');
  /** Applies a dart to the test match and retains the next state.  @remarks Code provenance requires author verification. */
  const throwDart = (sector: number, multiplier: Multiplier) => {
    match = processThrow(match, createDartThrow(sector, multiplier)).nextState;
  };

  // Legi 1 (101): T20 + S20 + S1 = 81 -> jää 20; seuraava vuoro S20 lopettaa. Yhteensä 4 tikkaa.
  throwDart(20, 3);
  throwDart(20, 1);
  throwDart(1, 1);
  throwDart(20, 1);

  const trends = computeLegTrends([match], 'p1');

  check('Yksi päättynyt legi tuottaa yhden pisteen', trends.legAverage.length === 1);
  check('Ensimmäinen tikka = 60', trends.firstDart[0]?.value === 60);
  check('Kolmen ensimmäisen tikan keskiarvo = 27', trends.firstThreeDarts[0]?.value === 27);
  check('Legin kolmen tikan keskiarvo = 75.8', trends.legAverage[0]?.value === 75.8);
  check('Katkaisuun 4 tikkaa', trends.checkoutDarts[0]?.value === 4);
  check('Katkaisuprosentti 50 (1 osuma / 2 mahdollisuutta)', trends.checkoutRate[0]?.value === 50);
  check('Keskeneräinen legi ei näy graafissa', trends.firstDart.length === 1);
  check('Tuntemattomalla pelaajalla ei tuloksia', computeLegTrends([match], 'nobody').legAverage.length === 0);

  return { allPassed: results.every((r) => r.passed), results };
}
