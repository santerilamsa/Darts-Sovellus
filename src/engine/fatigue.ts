/** @file Väsyminen: putoaako 3 tikan keskiarvo ottelun myöhemmissä legeissä. */

import { MatchState, TurnRecord } from '../types/darts';
import { splitTurnsByLeg } from './legTrends';
import { hydrateMatch } from './matchCompact';

/** Lyhyemmässä ottelussa ei ole erikseen alkua ja loppua. */
export const FATIGUE_MIN_LEGS = 3;
/** Pienin aineisto: otteluita ja tikkoja sekä alku- että loppupuoliskolla. Keskiarvo heiluu paljon vuorosta toiseen. */
export const FATIGUE_MIN = { matches: 5, darts: 150 } as const;
/** Näin monen pisteen pudotus 3 tikan keskiarvossa on harjoittelun paikka. */
export const FATIGUE_DROP = 5;

export interface FatigueAnalysis {
  /** Vertailuun kelpaavat ottelut. */
  matches: number;
  earlyDarts: number;
  lateDarts: number;
  earlyAverage: number;
  lateAverage: number;
  /** Alku miinus loppu; negatiivinen = keskiarvo nousee loppua kohti. */
  drop: number;
  /** Ottelut, joissa loppupuolen keskiarvo oli alkua huonompi. */
  droppedMatches: number;
  enough: boolean;
  weak: boolean;
}

function tally(legs: TurnRecord[][], playerId: string) {
  let darts = 0;
  let points = 0;
  for (const turn of legs.flat()) {
    if (turn.playerId !== playerId) continue;
    darts += turn.darts.length;
    if (!turn.isBust) points += turn.darts.reduce((sum, d) => sum + d.score, 0);
  }
  return { darts, points };
}

const average = (points: number, darts: number) => (darts ? (points / darts) * 3 : 0);

/**
 * Vertaa ottelun sisällä ensimmäisen ja toisen puoliskon legejä (parittomassa määrässä keskimmäinen jää pois),
 * joten vastustajan tai päivän taso ei sotke vertailua.
 */
export function computeFatigue(matches: MatchState[], playerId: string): FatigueAnalysis {
  const early = { darts: 0, points: 0 };
  const late = { darts: 0, points: 0 };
  let count = 0;
  let dropped = 0;

  for (const match of matches) {
    // Vajaassa tallenteessa legilista voi puuttua kokonaan.
    if (!match.completedLegs) continue;
    // Tiivistetyssä tallenteessa legeillä ei ole vuoroja, joten ne palautetaan ensin.
    const legs = splitTurnsByLeg(hydrateMatch(match));
    if (legs.length < FATIGUE_MIN_LEGS) continue;
    const half = Math.floor(legs.length / 2);
    const first = tally(legs.slice(0, half), playerId);
    const last = tally(legs.slice(-half), playerId);
    if (first.darts === 0 || last.darts === 0) continue;

    count++;
    if (average(last.points, last.darts) < average(first.points, first.darts)) dropped++;
    early.darts += first.darts;
    early.points += first.points;
    late.darts += last.darts;
    late.points += last.points;
  }

  const earlyAverage = average(early.points, early.darts);
  const lateAverage = average(late.points, late.darts);
  const drop = Number((earlyAverage - lateAverage).toFixed(1));
  const enough =
    count >= FATIGUE_MIN.matches && early.darts >= FATIGUE_MIN.darts && late.darts >= FATIGUE_MIN.darts;

  return {
    matches: count,
    earlyDarts: early.darts,
    lateDarts: late.darts,
    earlyAverage: Number(earlyAverage.toFixed(1)),
    lateAverage: Number(lateAverage.toFixed(1)),
    drop,
    droppedMatches: dropped,
    enough,
    // Yksittäinen huono ilta ei riitä: pudotuksen pitää näkyä useimmissa otteluissa.
    weak: enough && drop >= FATIGUE_DROP && dropped > count / 2
  };
}
