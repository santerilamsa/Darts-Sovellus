/** @file Ottelukohtaiset tilastot: ottelun tiedot, kehitys otteluittain trendiviivoineen ja suosikkituplien vertailu. */

import { MatchState } from '../types/darts';
import { computePlayerStats } from './playerStats';
import { DoubleStat } from './doubleStats';

/** "Best of" -kuvaus: montako legiä (ja erää) pelataan enintään. */
export function bestOfText(setsToWin: number, legsToWin: number, isFi: boolean): string {
  const legs = isFi
    ? `best of ${legsToWin * 2 - 1} legiä (voittoon ${legsToWin})`
    : `best of ${legsToWin * 2 - 1} legs (first to ${legsToWin})`;
  if (setsToWin <= 1) return legs.charAt(0).toUpperCase() + legs.slice(1);
  return isFi
    ? `Best of ${setsToWin * 2 - 1} erää (voittoon ${setsToWin}), erässä ${legs}`
    : `Best of ${setsToWin * 2 - 1} sets (first to ${setsToWin}), each set ${legs}`;
}

/** Ottelun yleistiedot infolaatikkoa varten. */
export interface MatchInfo {
  durationMinutes: number | null; // null, jos kestoa ei voi päätellä
  legsPlayed: number;
  setsPlayed: number;
  usesSets: boolean;
  // Pelaajan voittamat legit koko ottelussa ja erät (jos eräpeli).
  result: { playerId: string; legs: number; sets: number }[];
}

export function matchInfo(match: MatchState): MatchInfo {
  const lastLegAt = match.completedLegs.reduce((max, l) => Math.max(max, l.completedAt ?? 0), 0);
  const end = Math.max(lastLegAt, match.isFinished ? match.updatedAt : 0);
  const duration = end > match.createdAt ? Math.round((end - match.createdAt) / 60000) : null;
  return {
    durationMinutes: duration,
    legsPlayed: match.completedLegs.length,
    setsPlayed: match.completedSets.length,
    usesSets: match.setsToWin > 1,
    result: match.players.map((p) => ({
      playerId: p.id,
      legs: match.completedLegs.filter((l) => l.winnerPlayerId === p.id).length,
      sets: match.completedSets.filter((s) => s.winnerPlayerId === p.id).length
    }))
  };
}

/** Pelaajan paras (vähiten tikkoja) voitettu legi ottelussa, tai null. */
export function bestLegDarts(match: MatchState, playerId: string): number | null {
  const darts = match.completedLegs
    .filter((l) => l.winnerPlayerId === playerId && (l.dartsCount[playerId] ?? 0) > 0)
    .map((l) => l.dartsCount[playerId]);
  return darts.length > 0 ? Math.min(...darts) : null;
}

/** Yhden ottelun arvot kehityskaaviossa. */
export interface MatchTrendPoint {
  matchNo: number; // järjestysnumero vanhimmasta alkaen
  date: number;
  threeDartAvg: number;
  first9Avg: number;
  checkoutPct: number | null; // null = ei lopetusmahdollisuuksia
}

/** Pelaajan ottelukohtaiset arvot vanhimmasta uusimpaan. */
export function matchTrend(matches: MatchState[], playerId: string): MatchTrendPoint[] {
  return matches
    .filter((m) => m.players.some((p) => p.id === playerId))
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((m, i) => {
      const s = computePlayerStats(m, playerId);
      return {
        matchNo: i + 1,
        date: m.createdAt,
        threeDartAvg: s.threeDartAvg,
        first9Avg: s.first9Avg,
        checkoutPct: s.checkoutAttempts > 0 ? s.checkoutPercentage : null
      };
    });
}

/** Pienimmän neliösumman suora: arvo = intercept + slope * indeksi. Alle kaksi pistettä → null. */
export function linearTrend(values: number[]): { slope: number; intercept: number } | null {
  const n = values.length;
  if (n < 2) return null;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let den = 0;
  values.forEach((v, i) => {
    num += (i - meanX) * (v - meanY);
    den += (i - meanX) ** 2;
  });
  const slope = den === 0 ? 0 : num / den;
  return { slope, intercept: meanY - slope * meanX };
}

/** Suosikkituplien ja muiden tuplien osumaprosentit rinnakkain. */
export interface DoubleComparisonRow {
  attempts: number;
  hits: number;
  percentage: number | null; // null = ei yrityksiä
}

export function compareFavouriteDoubles(
  stats: DoubleStat[],
  favourites: number[]
): { favourites: DoubleComparisonRow; others: DoubleComparisonRow } {
  const sum = (rows: DoubleStat[]): DoubleComparisonRow => {
    const attempts = rows.reduce((s, r) => s + r.attempts, 0);
    const hits = rows.reduce((s, r) => s + r.hits, 0);
    return { attempts, hits, percentage: attempts > 0 ? Number(((hits / attempts) * 100).toFixed(1)) : null };
  };
  return {
    favourites: sum(stats.filter((s) => favourites.includes(s.double))),
    others: sum(stats.filter((s) => !favourites.includes(s.double)))
  };
}
