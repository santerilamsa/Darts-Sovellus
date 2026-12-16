/** @file Väsymisanalyysin yksikkötestit (ajetaan npm test -komennolla). */
import { computeFatigue, FATIGUE_MIN } from './fatigue';
import { compactMatch } from './matchCompact';
import { createDartThrow } from './scoring';
import { LegRecord, MatchState, TurnRecord } from '../types/darts';

export interface FatigueTestResult {
  name: string;
  passed: boolean;
}

/** Ottelu, jossa jokaisessa legissä on kymmenen kolmen tikan vuoroa annetulla sektorilla. */
function match(sectors: number[], turnsPerLeg = 10): MatchState {
  const allTurns: TurnRecord[] = [];
  const completedLegs = sectors.map((sector) => {
    const turns = Array.from({ length: turnsPerLeg }, () => {
      const turn = {
        playerId: 'p1',
        turnIndex: allTurns.length + 1,
        darts: [1, 2, 3].map(() => createDartThrow(sector, 1)),
        isBust: false
      } as unknown as TurnRecord;
      allTurns.push(turn);
      return turn;
    });
    return { turns } as unknown as LegRecord;
  });
  return { allTurns, completedLegs } as unknown as MatchState;
}

export function runFatigueTests(): { allPassed: boolean; results: FatigueTestResult[] } {
  const results: FatigueTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  const run = (matches: MatchState[]) => computeFatigue(matches, 'p1');
  const many = (count: number, sectors: number[]) => Array.from({ length: count }, () => match(sectors));

  // Alku 60, loppu 45 pistettä / 3 tikkaa.
  const tiring = [20, 18, 15];
  const result = run(many(FATIGUE_MIN.matches, tiring));
  check('Keskiarvon pudotus huomataan', result.weak && result.earlyAverage === 60 && result.lateAverage === 45);
  check('Keskimmäinen legi jää pois', result.earlyDarts === 150 && result.lateDarts === 150);

  const few = run(many(FATIGUE_MIN.matches - 1, tiring));
  check('Liian vähän otteluita: ei päätelmää', !few.enough && !few.weak);
  check('Liian vähän tikkoja: ei päätelmää', !run(Array.from({ length: 5 }, () => match(tiring, 9))).enough);
  check('Alle kolmen legin otteluita ei lasketa', run(many(10, [20, 10])).matches === 0);
  check('Tasainen taso: ei heikkoutta', run(many(5, [20, 20, 20])).weak === false);
  check('Paraneva taso: ei heikkoutta', run(many(5, [15, 18, 20])).weak === false);

  // Yksi romahdus neljän hieman paranevan joukossa nostaa keskieron yli rajan, mutta ei useimmissa otteluissa.
  const oneBad = [match([20, 20, 1], 10), ...many(4, [18, 18, 19])];
  const uneven = run([...oneBad, match([20, 20, 1])]);
  check('Pari huonoa iltaa ei riitä', uneven.drop >= 5 && !uneven.weak);

  const compact = run(many(5, tiring).map(compactMatch));
  check('Tiivistetty tallennus toimii', compact.weak && compact.earlyDarts === 150);

  return { allPassed: results.every((r) => r.passed), results };
}
