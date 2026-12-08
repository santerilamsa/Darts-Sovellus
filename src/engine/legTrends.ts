/** @file Groups match turns into legs and calculates development chart data. Code provenance requires author verification. */

// [A] Legikohtaiset kehityssarjat pelaajan graafeja varten.
// Laskee jokaisesta päättyneestä legistä yhden arvon (katkaisuprosentti lasketaan otteluittain).
import { MatchState, TurnRecord } from '../types/darts';
import { isCheckoutOpportunity } from './scoring';

export interface TrendPoint {
  label: string; // lyhyt tunniste x-akselille, esim. "3.2" = 3. ottelu, 2. legi
  value: number;
}

export interface LegTrends {
  firstDart: TrendPoint[]; // legin ensimmäisen tikan pisteet
  firstThreeDarts: TrendPoint[]; // legin kolmen ensimmäisen tikan keskiarvo (pistettä / tikka)
  legAverage: TrendPoint[]; // legin kolmen tikan keskiarvo (kaikki tikat)
  checkoutDarts: TrendPoint[]; // voitetun legin tikkamäärä katkaisuun asti
  checkoutRate: TrendPoint[]; // ottelun katkaisuprosentti (osumat / mahdollisuudet)
}

/** Rounds a calculated trend value to the requested decimal precision.  @remarks Code provenance requires author verification. */
const round = (n: number, decimals = 1) => Number(n.toFixed(decimals));

/**
 * [A] Jakaa ottelun vuorot legeihin vuoronumeron (turnIndex) perusteella.
 * Legin raja on sen viimeisen vuoron turnIndex. Näin toimitaan myös selaimen muistista
 * ladatulla datalla, jossa LegRecord.turns voi sisältää myös aiempien legien vuoroja.
 */
export function splitTurnsByLeg(match: MatchState): TurnRecord[][] {
  const legEnds = match.completedLegs.map((leg) => leg.turns.at(-1)?.turnIndex ?? 0);
  const legs: TurnRecord[][] = legEnds.map(() => []);
  for (const turn of match.allTurns) {
    const legIdx = legEnds.findIndex((end) => turn.turnIndex <= end);
    if (legIdx >= 0) legs[legIdx].push(turn); // keskeneräisen legin vuoroja ei lasketa
  }
  return legs;
}

/** [A] Laskee pelaajan kehityssarjat. Ottelut järjestetään vanhimmasta uusimpaan. */
export function computeLegTrends(matches: MatchState[], playerId: string): LegTrends {
  const trends: LegTrends = { firstDart: [], firstThreeDarts: [], legAverage: [], checkoutDarts: [], checkoutRate: [] };
  const chronological = matches
    .filter((m) => m.players.some((p) => p.id === playerId))
    .sort((a, b) => a.createdAt - b.createdAt);

  chronological.forEach((match, matchIdx) => {
    const matchNo = matchIdx + 1;

    splitTurnsByLeg(match).forEach((legTurns, legIdx) => {
      const turns = legTurns.filter((t) => t.playerId === playerId);
      if (turns.length === 0) return;
      const label = `${matchNo}.${legIdx + 1}`;

      // Tikkakohtaiset pisteet: bustatun vuoron tikat ovat 0 pistettä.
      const dartPoints = turns.flatMap((t) => t.darts.map((d) => (t.isBust ? 0 : d.score)));
      const dartsThrown = dartPoints.length;
      if (dartsThrown === 0) return;

      // Summana kirjatun vuoron ensimmäinen tikka on arvio, joten se ei kuulu ensimmäisen tikan kaavioon.
      if (!turns[0].darts[0]?.estimated) trends.firstDart.push({ label, value: dartPoints[0] });

      const firstThree = dartPoints.slice(0, 3);
      trends.firstThreeDarts.push({ label, value: round(firstThree.reduce((s, p) => s + p, 0) / firstThree.length) });

      // Lasketaan tikkojen pisteistä eikä TurnRecord.turnScore-kentästä, koska voittavan vuoron
      // turnScore voi soolopelissä poiketa todellisista pisteistä.
      const legScore = dartPoints.reduce((s, p) => s + p, 0);
      trends.legAverage.push({ label, value: round((legScore / dartsThrown) * 3) });

      if (match.completedLegs[legIdx]?.winnerPlayerId === playerId) {
        trends.checkoutDarts.push({ label, value: dartsThrown });
      }
    });

    // Katkaisuprosentti otteluittain: vuorot, joissa pelaajalla oli mahdollisuus lopettaa.
    const playerTurns = match.allTurns.filter((t) => t.playerId === playerId);
    // [AI] Mahdollisuus lasketaan aloituspisteestä, jotta myös vanhat tallennetut pelit korjautuvat.
    const attempts = playerTurns.filter((t) => t.checkoutHit || isCheckoutOpportunity(t.startScore, match.finishRule)).length;
    if (attempts > 0) {
      const hits = playerTurns.filter((t) => t.checkoutHit).length;
      trends.checkoutRate.push({ label: `${matchNo}`, value: round((hits / attempts) * 100) });
    }
  });

  return trends;
}
