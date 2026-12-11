/** @file Tests applies darts rules, advances matches and computes player statistics. Code provenance requires author verification. */

import {
  createDartThrow,
  evaluateThrow,
  initializeMatch,
  processThrow,
  isCheckoutOpportunity,
  formatDartThrow,
  countsTowardStats,
  awaitsDoubleIn
} from './scoring';
import { computePlayerStats, aggregatePlayerStats } from './playerStats';
import { getCheckoutRoute, CHECKOUT_MAP } from './checkouts';
import { isNineDarter } from './nineDarter';
import { DartThrow, Player } from '../types/darts';

export interface TestResult {
  name: string;
  passed: boolean;
  message?: string;
}

/** Runs the test cases and returns individual results and overall status.  @remarks Code provenance requires author verification. */
export function runScoringTests(): { allPassed: boolean; results: TestResult[] } {
  const results: TestResult[] = [];

  /** Records a test result and its failure details.  @remarks Code provenance requires author verification. */
  const assert = (name: string, condition: boolean, message?: string) => {
    results.push({ name, passed: condition, message: condition ? undefined : message });
  };

  // 1. Normal scoring: Single 20, Double 20, Triple 20
  const s20 = createDartThrow(20, 1);
  assert('Single 20 creates 20 points', s20.score === 20 && !s20.isDouble && !s20.isTriple);

  const d20 = createDartThrow(20, 2);
  assert('Double 20 creates 40 points and isDouble is true', d20.score === 40 && d20.isDouble);

  const t20 = createDartThrow(20, 3);
  assert('Triple 20 creates 60 points and isTriple is true', t20.score === 60 && t20.isTriple);

  // 2. Bullseye: Outer bull (25 pts) and Inner Bullseye (50 pts, counts as double)
  const outerBull = createDartThrow(25, 1);
  assert('Outer bull is 25 points and not double', outerBull.score === 25 && !outerBull.isDouble);

  const innerBull = createDartThrow(25, 2);
  assert('Inner bull is 50 points and counts as double', innerBull.score === 50 && innerBull.isDouble);

  // 3. Miss: 0 points
  const miss = createDartThrow(0, 0);
  assert('Miss creates 0 points', miss.score === 0);

  // 4. Double Out Bust: Score becomes < 0
  const evalNeg = evaluateThrow(30, t20, 'double_out'); // 30 - 60 = -30
  assert('Double Out: Negative score is BUST', evalNeg.isBust && evalNeg.newScore === 30);

  // 5. Double Out Bust: Score becomes 1 (impossible to finish on double)
  const evalOne = evaluateThrow(21, createDartThrow(20, 1), 'double_out'); // 21 - 20 = 1
  assert('Double Out: Score of 1 is BUST', evalOne.isBust && evalOne.newScore === 21);

  // 6. Double Out Bust: Score reaches 0 without a double
  const evalZeroSingle = evaluateThrow(20, s20, 'double_out'); // 20 - 20 = 0 with Single 20
  assert('Double Out: Reaching 0 with a single is BUST', evalZeroSingle.isBust && evalZeroSingle.newScore === 20);

  // 7. Double Out Win: Score reaches 0 with a double
  const evalZeroDouble = evaluateThrow(40, d20, 'double_out');
  assert('Double Out: Reaching 0 with D20 is LEG WIN', !evalZeroDouble.isBust && evalZeroDouble.isLegWin && evalZeroDouble.newScore === 0);

  // 8. Double Out Win: Score reaches 0 with Bullseye (50)
  const evalZeroBull = evaluateThrow(50, innerBull, 'double_out');
  assert('Double Out: Reaching 0 with Bullseye (50) is LEG WIN', !evalZeroBull.isBust && evalZeroBull.isLegWin && evalZeroBull.newScore === 0);

  // 9. Straight Out Win: Reaching 0 with any valid dart
  const evalStraightSingle = evaluateThrow(20, s20, 'straight_out');
  assert('Straight Out: Reaching 0 with single is LEG WIN', !evalStraightSingle.isBust && evalStraightSingle.isLegWin);

  // 10. Match Flow: Initializing 501 match with 2 players
  const testPlayers: Player[] = [
    { id: 'p1', name: 'Player 1', isGuest: false, avatarColor: '#10b981' },
    { id: 'p2', name: 'Player 2', isGuest: false, avatarColor: '#3b82f6' }
  ];
  let match = initializeMatch(testPlayers, 501, 'double_out', 1, 1);
  assert('Match starts with 501 for both players', match.playerScores['p1'] === 501 && match.playerScores['p2'] === 501);

  // Process a throw: Player 1 throws T20
  const throw1 = processThrow(match, t20);
  match = throw1.nextState;
  assert('Player 1 score is now 441 after T20', match.playerScores['p1'] === 441);
  assert('Current turn has 1 dart', match.currentTurnDarts.length === 1);

  // Player 1 throws 2 more T20s to complete 180 turn
  const throw2 = processThrow(match, t20);
  match = throw2.nextState;
  const throw3 = processThrow(match, t20);
  match = throw3.nextState;
  assert('Player 1 score is 321 after 180 turn', match.playerScores['p1'] === 321);
  assert('Turn completed and active player moved to Player 2', match.activePlayerIndex === 1);
  assert('Current turn darts reset to empty', match.currentTurnDarts.length === 0);

  // Test Checkout routes
  const checkout170 = getCheckoutRoute(170, 3, 'double_out');
  assert('Checkout for 170 recommends T20, T20, Bull', checkout170 !== null && checkout170.darts.join(',') === 'T20,T20,Bull');

  const checkout40 = getCheckoutRoute(40, 1, 'double_out');
  assert('Checkout for 40 with 1 dart recommends D20', checkout40 !== null && checkout40.darts.join(',') === 'D20');

  const checkoutBogey = getCheckoutRoute(169, 3, 'double_out');
  assert('Bogey number 169 gives a setup route that leaves a double', checkoutBogey !== null && checkoutBogey.leave === 32);

  const solo = initializeMatch([testPlayers[0]], 301, 'straight_out', 1, 2, 'solo');
  const at180 = [t20, t20, createDartThrow(1, 1)].reduce(
    (state, dart) => processThrow(state, dart).nextState,
    solo
  );
  const opening = computePlayerStats(at180, 'p1');
  assert('Opening first dart is measured in points per dart', opening.firstDartAvg === 60);
  assert('Opening three darts are averaged per dart', opening.firstThreeDartsAvg === 40.33);
  const atCheckout = [miss, miss, miss, t20, t20, t20].reduce(
    (state, dart) => processThrow(state, dart).nextState,
    at180
  );
  const nextLeg = processThrow(atCheckout, s20).nextState;
  const resumed = computePlayerStats(JSON.parse(JSON.stringify(nextLeg)), 'p1');
  assert('Checkout visits include a missed visit and successful visit starting at 180', resumed.checkoutVisits === 2);
  assert('Opening stats reset for the next leg including a live dart', resumed.firstDartAvg === 40 && resumed.firstThreeDartsAvg === 35.25);

  const shortGame = initializeMatch([testPlayers[0]], 101, 'straight_out', 1, 1, 'solo');
  const soloWin = [t20, d20, createDartThrow(1, 1)].reduce(
    (state, dart) => processThrow(state, dart).nextState,
    shortGame
  );
  const shortStats = computePlayerStats(soloWin, 'p1');
  assert('Opening averages exclude darts thrown with 180 or fewer remaining', shortStats.firstDartAvg === 0 && shortStats.firstThreeDartsAvg === 0);
  assert('Solo games count checkout visits but not wins', shortStats.checkoutVisits === 1 && shortStats.matchesWon === 0);

  const versus = initializeMatch(testPlayers, 101, 'straight_out', 1, 1);
  const won = { ...versus, isFinished: true, winnerPlayerId: 'p1' };
  const lost = { ...versus, isFinished: true, winnerPlayerId: 'p2' };
  const history = aggregatePlayerStats([won, lost, versus, soloWin], 'p1', 'Player 1');
  assert('Win rate uses only finished multiplayer matches', history.matchesWon === 1 && history.competitiveMatchesPlayed === 2 && history.winPercentage === 50);
  assert('A completed multiplayer win has a 100 percent match win rate', computePlayerStats(won, 'p1').winPercentage === 100);

  assert('[A] Preferred D16 route for 52', getCheckoutRoute(52, 3, 'double_out', [16])?.darts.join(',') === 'S20,D16');
  assert('[A] Preferred double works directly', getCheckoutRoute(32, 1, 'double_out', [16])?.darts.join(',') === 'D16');
  // [AI] Yhdellä tikalla 52:sta ei voi lopettaa: petaus S20 jättää suosikkituplan D16 (32).
  assert('[A] Preferred double respects darts remaining', getCheckoutRoute(52, 1, 'double_out', [16])?.darts.join(',') === 'S20' && getCheckoutRoute(52, 1, 'double_out', [16])?.leave === 32);
  assert('[A] Unreachable preferred double uses normal checkout', getCheckoutRoute(40, 1, 'double_out', [16])?.darts.join(',') === 'D20');
  assert('[A] Straight out ignores preferred double', getCheckoutRoute(20, 3, 'straight_out', [16])?.darts.join(',') === 'S20');
  assert('[A] Three-dart preferred route', getCheckoutRoute(152, 3, 'double_out', [16])?.darts.join(',') === 'T20,T20,D16');
  // [A] Real engine transitions verify the perfect-leg detector and per-leg boundaries.
  const perfectDarts = [t20, t20, t20, t20, t20, t20, t20, createDartThrow(19, 3), createDartThrow(12, 2)];
  let perfect = initializeMatch([testPlayers[0]], 501, 'double_out', 1, 2, 'solo');
  perfect = perfectDarts.reduce((state, dart) => processThrow(state, dart).nextState, perfect);
  assert('Nine darter detected from a real 501 checkout', isNineDarter(perfect, 0));
  const secondPerfect = perfectDarts.reduce((state, dart) => processThrow(state, dart).nextState, perfect);
  assert('Nine darter counts only darts in the current leg', isNineDarter(JSON.parse(JSON.stringify(secondPerfect)), 1));
  const tenDarts = [miss, ...perfectDarts].reduce((state, dart) => processThrow(state, dart).nextState,
    initializeMatch([testPlayers[0]], 501, 'double_out', 1, 1, 'solo'));
  assert('Ten-dart leg does not trigger the effect', !isNineDarter(tenDarts, 0));
  assert('Straight out is excluded', !isNineDarter({ ...perfect, finishRule: 'straight_out' }, 0));
  assert('Other starting scores are excluded', !isNineDarter({ ...perfect, mode: 301 }, 0));
  assert('Missing completed leg is excluded', !isNineDarter(perfect, 5));
  // [AI] Legin tikkamäärä lasketaan vain kyseisestä legistä: kaksi 4 tikan legiä (101 straight out).
  let twoLegs = initializeMatch([testPlayers[0]], 101, 'straight_out', 1, 2, 'solo');
  for (let leg = 0; leg < 2; leg++) {
    for (const dart of [createDartThrow(20, 3), createDartThrow(20, 1), createDartThrow(1, 1), createDartThrow(20, 1)]) {
      twoLegs = processThrow(twoLegs, dart).nextState;
    }
  }
  const p1 = testPlayers[0].id;
  assert('Darts per leg counts only that leg', twoLegs.completedLegs.length === 2 &&
    twoLegs.completedLegs[0].dartsCount[p1] === 4 && twoLegs.completedLegs[1].dartsCount[p1] === 4);
  assert('Average darts per leg is 4 for two 4-dart legs', computePlayerStats(twoLegs, p1).averageDartsPerLeg === 4);
  // [AI] Bust-vuoron pisteet eivät saa nostaa keskiarvoa: 101 -> T20 (jää 41) -> T19 = 57 > 41 = bust.
  let bustMatch = initializeMatch([testPlayers[0]], 101, 'double_out', 1, 1, 'solo');
  bustMatch = processThrow(bustMatch, createDartThrow(20, 3)).nextState;
  bustMatch = processThrow(bustMatch, createDartThrow(19, 3)).nextState;
  const bustStats = computePlayerStats(bustMatch, testPlayers[0].id);
  assert('Bust turn scores 0 points in live stats', bustStats.totalScored === 0 && bustStats.highestTurn === 0 && bustStats.threeDartAvg === 0);
  const bustHistory = aggregatePlayerStats([bustMatch], testPlayers[0].id, testPlayers[0].name);
  assert('Bust turn scores 0 points in history stats', bustHistory.totalScored === 0 && bustHistory.highestTurn === 0);
  // [AI] Ladatussa pelissä (JSON) uuden legin vuorot eivät saa sisältää edellisen legin vuoroja.
  let reloaded = initializeMatch([testPlayers[0]], 101, 'straight_out', 1, 2, 'solo');
  for (const dart of [createDartThrow(20, 3), createDartThrow(20, 1), createDartThrow(1, 1), createDartThrow(20, 1)]) {
    reloaded = processThrow(JSON.parse(JSON.stringify(reloaded)), dart).nextState;
  }
  // Toinen legi eri tikoilla (S1, S1, S1 | T20, S19, S19), jotta legien sekoittuminen näkyy keskiarvossa.
  for (const dart of [createDartThrow(1, 1), createDartThrow(1, 1), createDartThrow(1, 1), createDartThrow(20, 3), createDartThrow(19, 1), createDartThrow(19, 1)]) {
    reloaded = processThrow(JSON.parse(JSON.stringify(reloaded)), dart).nextState;
  }
  assert('Leg turns contain only that leg after reload', reloaded.completedLegs.length === 2 &&
    reloaded.completedLegs[0].turns.length === 2 && reloaded.completedLegs[1].turns.length === 2);
  // [AI] Vanha data, jossa toisen legin turns sisältää myös ensimmäisen legin vuorot: first 9 lasketaan silti oikein.
  const legacy = JSON.parse(JSON.stringify(reloaded));
  legacy.completedLegs[1].turns = [...legacy.completedLegs[0].turns, ...legacy.completedLegs[1].turns];
  assert('First 9 average ignores earlier legs in old saved data',
    computePlayerStats(legacy, testPlayers[0].id).first9Avg === computePlayerStats(reloaded, testPlayers[0].id).first9Avg);
  // [AI] Lopetusmahdollisuudet: bogey-luvut ja yli 170 eivät ole mahdollisuuksia double outissa.
  assert('170 is a double-out checkout opportunity', isCheckoutOpportunity(170, 'double_out'));
  assert('Bogey numbers are not checkout opportunities', [159, 162, 163, 165, 166, 168, 169].every((n) => !isCheckoutOpportunity(n, 'double_out')));
  assert('1 and 171 are not double-out opportunities', !isCheckoutOpportunity(1, 'double_out') && !isCheckoutOpportunity(171, 'double_out'));
  assert('Bull (50) and 2 are double-out opportunities', isCheckoutOpportunity(50, 'double_out') && isCheckoutOpportunity(2, 'double_out'));
  assert('Straight out allows 180 but not 179', isCheckoutOpportunity(180, 'straight_out') && !isCheckoutOpportunity(179, 'straight_out'));
  // [AI] Soolopelissä uuden vuoron aloituspisteet ovat edellisen vuoron lopputulos, ja bust palauttaa ne.
  let soloStart = initializeMatch([testPlayers[0]], 101, 'double_out', 1, 1, 'solo');
  for (const dart of [createDartThrow(20, 3), createDartThrow(9, 1), createDartThrow(16, 1)]) {
    soloStart = processThrow(soloStart, dart).nextState; // 101 -> 16
  }
  assert('Solo: next turn starts from the score after the previous turn', soloStart.turnStartScore[testPlayers[0].id] === 16);
  soloStart = processThrow(soloStart, createDartThrow(20, 1)).nextState; // 20 > 16 = bust
  assert('Solo: bust restores the correct turn start score', soloStart.playerScores[testPlayers[0].id] === 16);

  // Master Out: lopetus tuplalla, triplalla tai Bullilla
  assert('Master Out: triple finishes', evaluateThrow(60, createDartThrow(20, 3), 'master_out').isLegWin);
  assert('Master Out: double finishes', evaluateThrow(40, createDartThrow(20, 2), 'master_out').isLegWin);
  assert('Master Out: bull finishes', evaluateThrow(50, createDartThrow(25, 2), 'master_out').isLegWin);
  assert('Master Out: single to zero is bust', evaluateThrow(20, createDartThrow(20, 1), 'master_out').isBust);
  assert('Master Out: leaving 1 is bust', evaluateThrow(4, createDartThrow(3, 1), 'master_out').isBust);
  assert('Master Out: 180 is a checkout opportunity, 179 is not',
    isCheckoutOpportunity(180, 'master_out') && !isCheckoutOpportunity(179, 'master_out'));

  // Double In: pisteet alkavat laskea vasta tuplasta tai Bullista
  let di = initializeMatch([testPlayers[0]], 301, 'double_out', 1, 1, 'solo', 'double_in');
  assert('Double In: player starts unopened', awaitsDoubleIn(di, p1));
  di = processThrow(di, t20).nextState;
  assert('Double In: dart before the double does not score', di.playerScores[p1] === 301 && di.currentTurnDarts[0].notCounted === true &&
    di.currentTurnDarts[0].score === 0 && formatDartThrow(di.currentTurnDarts[0]) === 'T20');
  di = processThrow(di, createDartThrow(10, 2)).nextState;
  assert('Double In: the opening double scores', di.playerScores[p1] === 281 && !awaitsDoubleIn(di, p1));
  di = processThrow(di, t20).nextState;
  assert('Double In: darts after opening score', di.playerScores[p1] === 221 && di.allTurns[0].turnScore === 80);
  let diBull = initializeMatch([testPlayers[0]], 501, 'double_out', 1, 1, 'solo', 'double_in');
  diBull = processThrow(diBull, createDartThrow(25, 2)).nextState;
  assert('Double In: bull opens the leg', diBull.playerScores[p1] === 451);
  let diOuter = initializeMatch([testPlayers[0]], 501, 'double_out', 1, 1, 'solo', 'double_in');
  diOuter = processThrow(diOuter, createDartThrow(25, 1)).nextState;
  assert('Double In: outer bull does not open', diOuter.playerScores[p1] === 501);
  // Master In: tupla, tripla ja Bull avaavat, yksittäinen ei
  const miSingle = processThrow(initializeMatch([testPlayers[0]], 501, 'double_out', 1, 1, 'solo', 'master_in'), s20).nextState;
  assert('Master In: single does not open', miSingle.playerScores[p1] === 501);
  const miTriple = processThrow(initializeMatch([testPlayers[0]], 501, 'double_out', 1, 1, 'solo', 'master_in'), t20).nextState;
  assert('Master In: triple opens the leg', miTriple.playerScores[p1] === 441);
  const miDouble = processThrow(initializeMatch([testPlayers[0]], 501, 'double_out', 1, 1, 'solo', 'master_in'), createDartThrow(20, 2)).nextState;
  assert('Master In: double opens the leg', miDouble.playerScores[p1] === 461);
  const diTriple = processThrow(initializeMatch([testPlayers[0]], 501, 'double_out', 1, 1, 'solo', 'double_in'), t20).nextState;
  assert('Double In: triple does not open', diTriple.playerScores[p1] === 501);
  const si = processThrow(initializeMatch([testPlayers[0]], 501, 'double_out', 1, 1, 'solo'), t20).nextState;
  assert('Straight In is the default and scores immediately', si.startRule === 'straight_in' && si.playerScores[p1] === 441);

  // 701 ja 1001 ovat virallisia ottelumuotoja, harjoitusottelut eivät
  assert('701 and 1001 count toward statistics', countsTowardStats({ mode: 701 }) && countsTowardStats({ mode: 1001 }));
  assert('Practice and 101 do not count', !countsTowardStats({ mode: 701, practice: true }) && !countsTowardStats({ mode: 101 }));

  // Aloittajan kierto: erän sisällä edellisen legin, uudessa erässä edellisen erän aloittajasta
  const trio: Player[] = [...testPlayers, { id: 'p3', name: 'Player 3', isGuest: false, avatarColor: '#f59e0b' }];
  // Pelaa legin niin, että haluttu pelaaja voittaa (101 straight out: T20, S20, S1, S20); muut heittävät ohi.
  const winnerDarts: Record<number, DartThrow> = { 101: t20, 41: s20, 21: createDartThrow(1, 1), 20: s20 };
  const winLeg = (state: ReturnType<typeof initializeMatch>, winner: string) => {
    let s = state;
    for (let i = 0; i < 30 && s.completedLegs.length === state.completedLegs.length; i++) {
      const id = s.players[s.activePlayerIndex].id;
      s = processThrow(s, id === winner ? winnerDarts[s.playerScores[id]] : miss).nextState;
    }
    return s;
  };
  const starters = (state: ReturnType<typeof initializeMatch>, winners: string[]) => {
    const order = [state.activePlayerIndex];
    let s = state;
    for (const winner of winners) {
      s = winLeg(s, winner);
      order.push(s.activePlayerIndex);
    }
    return order.join(',');
  };
  const sets = initializeMatch(testPlayers, 101, 'straight_out', 3, 2);
  assert('Sets ending 2-0 alternate the set starter', starters(sets, ['p1', 'p1', 'p2', 'p2']) === '0,1,1,0,0');
  const forfeitedMid = { ...initializeMatch(trio, 101, 'straight_out', 1, 5), forfeitedPlayerIds: ['p2'] };
  assert('Forfeited player is skipped without giving anyone two starts in a row', starters(forfeitedMid, ['p1', 'p1', 'p1']) === '0,2,0,2');

  const allPassed = results.every((r) => r.passed);
  return { allPassed, results };
}
