/** @file Pelaajan tilastot otteluista: keskiarvot, lopetusprosentit ja taitotaso. Siirretty scoring.ts:stä, joka
 * hoitaa nyt vain pelin säännöt ja ottelun etenemisen. */

import { formatDartThrow, getLegOwnTurns, isCheckoutOpportunity } from './scoring';
import { DartThrow, MatchState, PlayerStats, Player } from '../types/darts';

/** [A] AI-generated code. */
function computeAdditionalStats(matches: MatchState[], playerId: string) {
  let firstDartPoints = 0;
  let firstDartCount = 0;
  let firstThreePoints = 0;
  let firstThreeCount = 0;
  let checkoutVisits = 0;
  let competitiveMatchesPlayed = 0;
  let matchesWon = 0;

  for (const match of matches) {
    if (!match.players.some((player) => player.id === playerId)) continue;

    if (match.isFinished && match.type !== 'solo' && match.players.length > 1) {
      competitiveMatchesPlayed++;
      if (match.winnerPlayerId === playerId) matchesWon++;
    }

    let legIndex = 0;
    let openingDarts = 0;
    let remainingAtVisitStart: number = match.mode;
    const legEndTurns = match.completedLegs.map((leg) => leg.turns.at(-1)?.turnIndex ?? 0);

    /** Collects opening-dart samples while the remaining score exceeds 180.  @remarks Code provenance requires author verification. */
    const recordDarts = (darts: DartThrow[], startScore: number, isBust: boolean) => {
      let remaining = startScore;
      for (const dart of darts) {
        if (openingDarts >= 3) break;
        if (remaining > 180) {
          const points = isBust ? 0 : dart.score;
          if (openingDarts === 0 && !dart.estimated) {
            firstDartPoints += points;
            firstDartCount++;
          }
          firstThreePoints += points;
          firstThreeCount++;
        }
        remaining -= dart.score;
        openingDarts++;
      }
    };

    for (const turn of match.allTurns) {
      while (legIndex < legEndTurns.length && turn.turnIndex > legEndTurns[legIndex]) {
        legIndex++;
        openingDarts = 0;
        remainingAtVisitStart = match.mode;
      }
      if (turn.playerId !== playerId) continue;
      if (remainingAtVisitStart > 0 && remainingAtVisitStart <= 180) checkoutVisits++;
      recordDarts(turn.darts, remainingAtVisitStart, turn.isBust);
      // Older solo records may have a stale startScore after a completed visit.
      if (!turn.isBust) remainingAtVisitStart = turn.endScore;
    }

    if (!match.isFinished && match.players[match.activePlayerIndex]?.id === playerId) {
      if (legIndex < legEndTurns.length) {
        openingDarts = 0;
        remainingAtVisitStart = match.mode;
      }
      recordDarts(match.currentTurnDarts, remainingAtVisitStart, false);
    }
  }

  return {
    firstDartAvg: firstDartCount ? Number((firstDartPoints / firstDartCount).toFixed(2)) : 0,
    firstThreeDartsAvg: firstThreeCount ? Number((firstThreePoints / firstThreeCount).toFixed(2)) : 0,
    checkoutVisits,
    competitiveMatchesPlayed,
    matchesWon,
    winPercentage: competitiveMatchesPlayed ? Number((100 * matchesWon / competitiveMatchesPlayed).toFixed(1)) : 0,
  };
}

/**
 * Computes live and post-game player statistics from match state
  @remarks Code provenance requires author verification. */
export function computePlayerStats(match: MatchState, playerId: string): PlayerStats {
  const player = match.players.find((p) => p.id === playerId);
  const playerName = player ? player.name : 'Pelaaja';

  const playerTurns = match.allTurns.filter((t) => t.playerId === playerId);
  let totalDarts = 0;
  let totalScored = 0;
  let highestTurn = 0;
  let count180 = 0;
  let count140Plus = 0;
  let count100Plus = 0;
  let checkoutAttempts = 0;
  let checkoutSuccesses = 0;
  let bestCheckout = 0;
  const sectorHits: Record<string, number> = {};

  // First 9 darts score tracking per leg
  let first9DartsScored = 0;
  let first9DartsCount = 0;

  playerTurns.forEach((turn) => {
    totalDarts += turn.darts.length;
    // [AI] Bust-vuoro tuottaa 0 pistettä, koska pisteet palautetaan vuoron alkuun.
    const scoreInTurn = turn.isBust ? 0 : turn.darts.reduce((sum, d) => sum + d.score, 0);
    totalScored += scoreInTurn;

    if (scoreInTurn > highestTurn) highestTurn = scoreInTurn;
    if (scoreInTurn === 180) count180++;
    else if (scoreInTurn >= 140) count140Plus++;
    else if (scoreInTurn >= 100) count100Plus++;

    // [AI] Lasketaan aloituspisteestä (ei tallennetusta lipusta), jotta vanhatkin pelit korjautuvat.
    if (turn.checkoutHit || isCheckoutOpportunity(turn.startScore, match.finishRule)) {
      checkoutAttempts++;
    }
    if (turn.checkoutHit) {
      checkoutSuccesses++;
      if (scoreInTurn > bestCheckout) bestCheckout = scoreInTurn;
    }

    turn.darts.forEach((d) => {
      if (d.estimated) return; // summana kirjatun vuoron tikat eivät kuulu sektoriosumiin
      const code = formatDartThrow(d);
      sectorHits[code] = (sectorHits[code] || 0) + 1;
    });
  });

  // Include in-progress turn darts if any
  if (match.players[match.activePlayerIndex]?.id === playerId) {
    match.currentTurnDarts.forEach((d) => {
      totalDarts += 1;
      totalScored += d.isBust ? 0 : d.score;
      if (d.estimated) return;
      const code = formatDartThrow(d);
      sectorHits[code] = (sectorHits[code] || 0) + 1;
    });
  }

  // Calculate First 9 Darts average
  match.completedLegs.forEach((_leg, legIdx) => {
    let legDarts = 0;
    getLegOwnTurns(match.completedLegs, legIdx) // [AI] vain tämän legin vuorot
      .filter((t) => t.playerId === playerId)
      .forEach((turn) => {
        turn.darts.forEach((d) => {
          if (legDarts < 9) {
            first9DartsCount++;
            first9DartsScored += turn.isBust ? 0 : d.score; // [AI] bust-vuoro = 0
            legDarts++;
          }
        });
      });
  });

  const threeDartAvg = totalDarts > 0 ? Number(((totalScored / totalDarts) * 3).toFixed(2)) : 0;
  const first9Avg = first9DartsCount > 0 ? Number(((first9DartsScored / first9DartsCount) * 3).toFixed(2)) : threeDartAvg;
  const checkoutPercentage = checkoutAttempts > 0 ? Number(((checkoutSuccesses / checkoutAttempts) * 100).toFixed(1)) : 0;

  const wonLegsCount = match.completedLegs.filter((l) => l.winnerPlayerId === playerId).length;
  const totalLegsDarts = match.completedLegs
    .filter((l) => l.winnerPlayerId === playerId)
    .reduce((sum, l) => sum + (l.dartsCount[playerId] || 0), 0);
  const averageDartsPerLeg = wonLegsCount > 0 ? Number((totalLegsDarts / wonLegsCount).toFixed(1)) : 0;

  return {
    playerId,
    playerName,
    matchesPlayed: 1,
    ...computeAdditionalStats([match], playerId),
    legsWon: wonLegsCount,
    totalDarts,
    totalScored,
    threeDartAvg,
    first9Avg,
    highestTurn,
    count180,
    count140Plus,
    count100Plus,
    checkoutAttempts,
    checkoutSuccesses,
    checkoutPercentage,
    bestCheckout,
    averageDartsPerLeg,
    sectorHits
  };
}

/**
 * Calculates aggregate stats across multiple stored matches
  @remarks Code provenance requires author verification. */
export function aggregatePlayerStats(matches: MatchState[], playerId: string, playerName: string): PlayerStats {
  const sectorHits: Record<string, number> = {};
  let matchesPlayed = 0;
  let legsWon = 0;
  let totalDarts = 0;
  let totalScored = 0;
  let highestTurn = 0;
  let count180 = 0;
  let count140Plus = 0;
  let count100Plus = 0;
  let checkoutAttempts = 0;
  let checkoutSuccesses = 0;
  let bestCheckout = 0;
  let totalLegsDarts = 0;
  let legsWithDartsCount = 0;
  let first9DartsCount = 0;
  let first9DartsScored = 0;

  matches.forEach((match) => {
    const isPlayerInMatch = match.players.some((p) => p.id === playerId);
    if (!isPlayerInMatch) return;

    matchesPlayed++;

    match.allTurns
      .filter((t) => t.playerId === playerId)
      .forEach((turn) => {
        totalDarts += turn.darts.length;
        // [AI] Bust-vuoro tuottaa 0 pistettä, koska pisteet palautetaan vuoron alkuun.
        const turnScore = turn.isBust ? 0 : turn.darts.reduce((sum, d) => sum + d.score, 0);
        totalScored += turnScore;

        if (turnScore > highestTurn) highestTurn = turnScore;
        if (turnScore === 180) count180++;
        else if (turnScore >= 140) count140Plus++;
        else if (turnScore >= 100) count100Plus++;

        if (turn.checkoutHit || isCheckoutOpportunity(turn.startScore, match.finishRule)) checkoutAttempts++; // [AI]
        if (turn.checkoutHit) {
          checkoutSuccesses++;
          if (turnScore > bestCheckout) bestCheckout = turnScore;
        }

        turn.darts.forEach((d) => {
          if (d.estimated) return;
          const code = formatDartThrow(d);
          sectorHits[code] = (sectorHits[code] || 0) + 1;
        });
      });

    match.completedLegs.forEach((leg, legIdx) => {
      if (leg.winnerPlayerId === playerId) {
        legsWon++;
        if (leg.dartsCount[playerId]) {
          totalLegsDarts += leg.dartsCount[playerId];
          legsWithDartsCount++;
        }
      }

      let legDarts = 0;
      getLegOwnTurns(match.completedLegs, legIdx) // [AI] vain tämän legin vuorot
        .filter((t) => t.playerId === playerId)
        .forEach((turn) => {
          turn.darts.forEach((d) => {
            if (legDarts < 9) {
              first9DartsCount++;
              first9DartsScored += turn.isBust ? 0 : d.score; // [AI] bust-vuoro = 0
              legDarts++;
            }
          });
        });
    });
  });

  const threeDartAvg = totalDarts > 0 ? Number(((totalScored / totalDarts) * 3).toFixed(2)) : 0;
  const first9Avg = first9DartsCount > 0 ? Number(((first9DartsScored / first9DartsCount) * 3).toFixed(2)) : threeDartAvg;
  const checkoutPercentage = checkoutAttempts > 0 ? Number(((checkoutSuccesses / checkoutAttempts) * 100).toFixed(1)) : 0;
  const averageDartsPerLeg = legsWithDartsCount > 0 ? Number((totalLegsDarts / legsWithDartsCount).toFixed(1)) : 0;

  return {
    playerId,
    playerName,
    matchesPlayed,
    ...computeAdditionalStats(matches, playerId),
    legsWon,
    totalDarts,
    totalScored,
    threeDartAvg,
    first9Avg,
    highestTurn,
    count180,
    count140Plus,
    count100Plus,
    checkoutAttempts,
    checkoutSuccesses,
    checkoutPercentage,
    bestCheckout,
    averageDartsPerLeg,
    sectorHits
  };
}

/**
 * Categorizes a player into skill tiers based on 3-dart average and checkout efficiency
  @remarks Code provenance requires author verification. */
export function getSkillLevel(avg: number): { titleFi: string; titleEn: string; rank: number; color: string; nextThreshold?: number } {
  if (avg >= 85) return { titleFi: 'Mestari (Pro)', titleEn: 'Professional', rank: 6, color: 'text-amber-400 bg-amber-400/10 border-amber-500/30' };
  if (avg >= 70) return { titleFi: 'Kilpapelaaja', titleEn: 'Competitive', rank: 5, color: 'text-purple-400 bg-purple-400/10 border-purple-500/30', nextThreshold: 85 };
  if (avg >= 55) return { titleFi: 'Edistynyt', titleEn: 'Advanced', rank: 4, color: 'text-emerald-400 bg-emerald-400/10 border-emerald-500/30', nextThreshold: 70 };
  if (avg >= 40) return { titleFi: 'Klubipelaaja', titleEn: 'Club Player', rank: 3, color: 'text-cyan-400 bg-cyan-400/10 border-cyan-500/30', nextThreshold: 55 };
  if (avg >= 25) return { titleFi: 'Harrastaja', titleEn: 'Novice', rank: 2, color: 'text-blue-400 bg-blue-400/10 border-blue-500/30', nextThreshold: 40 };
  return { titleFi: 'Aloittelija', titleEn: 'Beginner', rank: 1, color: 'text-stone-400 bg-stone-800 border-stone-700', nextThreshold: 25 };
}
