/** @file Julkisen tulostaulun yhteenvedot: pelaajan tilastot pelimuodoittain, jotka voi jakaa muille kirjautuneille. */

import { MatchState, PlayerStats } from '../types/darts';
import { countsTowardStats } from './scoring';
import { aggregatePlayerStats } from './playerStats';

/** Tulostaulun nimimerkin enimmäispituus (sama raja on Firestore-säännöissä). */
export const LEADERBOARD_NAME_MAX = 40;

/** Pelimuodot, joille tulostaulu lasketaan. */
export const LEADERBOARD_MODES = [501, 301] as const;
export type LeaderboardMode = (typeof LEADERBOARD_MODES)[number];

/** Tulostaulurivillä tarvittavat luvut (PlayerStats on tämän yläjoukko). */
export type LeaderboardRow = Pick<
  PlayerStats,
  | 'playerId'
  | 'playerName'
  | 'matchesPlayed'
  | 'matchesWon'
  | 'threeDartAvg'
  | 'checkoutPercentage'
  | 'checkoutSuccesses'
  | 'checkoutAttempts'
  | 'count180'
>;

/** Yhden pelimuodon yhteenveto Firestore-dokumentissa. */
export interface LeaderboardModeStats {
  matchesPlayed: number;
  matchesWon: number;
  threeDartAvg: number;
  checkoutPercentage: number;
  checkoutSuccesses: number;
  checkoutAttempts: number;
  count180: number;
}

/** Dokumentti leaderboardStats/{userId}: vain lasketut luvut, ei otteluita eikä heittoja. */
export interface LeaderboardEntry {
  id: string;
  nickname: string;
  avatarColor: string;
  updatedAt: number;
  modes: Partial<Record<'501' | '301', LeaderboardModeStats>>;
}

/** Laskee pelaajan yhteenvedon 301- ja 501-otteluista. Palauttaa null, jos yhtään tilastoihin kuuluvaa ottelua ei ole. */
export function buildLeaderboardEntry(
  matches: MatchState[],
  userId: string,
  nickname: string,
  avatarColor: string,
  now: number = Date.now()
): LeaderboardEntry | null {
  // Firestore-säännöt sallivat nimimerkin pituudeksi 1–40 merkkiä; liian pitkä tai tyhjä nimi estäisi koko tallennuksen.
  const safeName = nickname.trim().slice(0, LEADERBOARD_NAME_MAX) || 'Pelaaja';
  const modes: LeaderboardEntry['modes'] = {};
  for (const mode of LEADERBOARD_MODES) {
    const stats = aggregatePlayerStats(
      matches.filter((m) => m.isFinished && countsTowardStats(m) && m.mode === mode),
      userId,
      nickname
    );
    if (stats.matchesPlayed === 0) continue;
    modes[String(mode) as '501' | '301'] = {
      matchesPlayed: stats.matchesPlayed,
      matchesWon: stats.matchesWon,
      threeDartAvg: stats.threeDartAvg,
      checkoutPercentage: stats.checkoutPercentage,
      checkoutSuccesses: stats.checkoutSuccesses,
      checkoutAttempts: stats.checkoutAttempts,
      count180: stats.count180
    };
  }
  if (Object.keys(modes).length === 0) return null;
  return { id: userId, nickname: safeName, avatarColor, updatedAt: now, modes };
}

/** Muuntaa dokumentin tulostaulun riviksi valitulle pelimuodolle, tai null jos pelaajalla ei ole sitä. */
export function entryToRow(entry: LeaderboardEntry, mode: number): LeaderboardRow | null {
  const m = entry.modes?.[String(mode) as '501' | '301'];
  if (!m) return null;
  return {
    playerId: entry.id,
    playerName: entry.nickname,
    matchesPlayed: m.matchesPlayed,
    matchesWon: m.matchesWon,
    threeDartAvg: m.threeDartAvg,
    checkoutPercentage: m.checkoutPercentage,
    checkoutSuccesses: m.checkoutSuccesses,
    checkoutAttempts: m.checkoutAttempts,
    count180: m.count180
  };
}

/**
 * Yhdistää tulostaulun rivit: muiden pelaajien rivit tulevat pilvestä, oma ja paikalliset pelaajat lasketaan
 * paikallisesta historiasta. Pilvirivi voittaa paikallisen, paitsi omalla tunnuksella (oma paikallinen historia on tuorein).
 */
export function mergeLeaderboardRows(
  localRows: LeaderboardRow[],
  entries: LeaderboardEntry[],
  mode: number,
  selfId: string | null
): LeaderboardRow[] {
  const byId = new Map<string, LeaderboardRow>();
  localRows.forEach((r) => byId.set(r.playerId, r));
  entries.forEach((e) => {
    if (e.id === selfId) return;
    const row = entryToRow(e, mode);
    if (row) byId.set(row.playerId, row);
  });
  return [...byId.values()];
}
