/** @file [A] Detects a nine-dart 501 double-out leg from its actual turns. */
import { MatchState } from '../types/darts';
import { splitTurnsByLeg } from './legTrends';

/** [A] Counts only the winning player's darts in this leg, including misses and busts. */
export function isNineDarter(match: MatchState, legIndex: number): boolean {
  const leg = match.completedLegs[legIndex];
  if (match.practice || match.mode !== 501 || match.finishRule !== 'double_out' || (match.startRule ?? 'straight_in') !== 'straight_in' ||
    !leg?.winnerPlayerId) return false;
  const turns = (splitTurnsByLeg(match)[legIndex] ?? []).filter(turn => turn.playerId === leg.winnerPlayerId);
  const darts = turns.flatMap(turn => turn.darts);
  const lastTurn = turns.at(-1);
  return darts.length === 9 && lastTurn?.endScore === 0 && lastTurn.checkoutHit &&
    darts.at(-1)?.isDouble === true && !turns.some(turn => turn.isBust) &&
    darts.reduce((total, dart) => total + dart.score, 0) === 501;
}
