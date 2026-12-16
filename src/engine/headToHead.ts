/** @file Keskinäiset tilastot: valitun pelaajan voitot, tappiot ja keskiarvot yhtä vastustajaa vastaan. */

import { MatchState, Player } from '../types/darts';
import { aggregatePlayerStats } from './playerStats';
import { isLocalPlayerId } from './guestMatches';

/** Yhden osapuolen luvut keskinäisistä otteluista. */
export interface HeadToHeadSide {
  wins: number;
  legsWon: number;
  totalDarts: number;
  totalScored: number;
  threeDartAvg: number;
  checkoutAttempts: number;
  checkoutSuccesses: number;
  checkoutPercentage: number;
  bestCheckout: number; // 0 = ei lopetuksia
}

/** Valitun pelaajan ja yhden vastustajan keskinäinen vertailu. */
export interface HeadToHead {
  key: string;
  name: string; // vastustajan nimi uusimmasta yhteisestä ottelusta
  isAccount: boolean;
  matches: number;
  // Ottelut, joissa kumpikaan ei voittanut: 3+ pelaajan pelin voitti joku muu.
  otherWinner: number;
  lastPlayedAt: number;
  player: HeadToHeadSide;
  opponent: HeadToHeadSide;
}

/**
 * Vastustajan tunniste otteluiden yli. Tilipelaaja ja laitteen vierailija tunnistetaan tunnuksesta, joka pysyy
 * samana nimen vaihtuessa. Paikallinen kaveri saa uuden tunnuksen aina kun hänet lisätään, joten hänet
 * tunnistetaan nimestä (kirjainkoosta ja ylimääräisistä väleistä välittämättä).
 */
export function opponentKey(player: Pick<Player, 'id' | 'name'>): string {
  if (!isLocalPlayerId(player.id)) return `id:${player.id}`;
  return `name:${player.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fi')}`;
}

const emptySide = (): HeadToHeadSide => ({
  wins: 0,
  legsWon: 0,
  totalDarts: 0,
  totalScored: 0,
  threeDartAvg: 0,
  checkoutAttempts: 0,
  checkoutSuccesses: 0,
  checkoutPercentage: 0,
  bestCheckout: 0
});

/** Lisää yhden ottelun luvut osapuolen summiin. */
function addMatch(side: HeadToHeadSide, match: MatchState, player: Player): void {
  // Sama laskenta kuin tilastosivun muissa luvuissa; summataan raakaluvut, jotta keskiarvo painottuu tikkojen mukaan.
  const stats = aggregatePlayerStats([match], player.id, player.name);
  if (match.winnerPlayerId === player.id) side.wins++;
  side.legsWon += stats.legsWon;
  side.totalDarts += stats.totalDarts;
  side.totalScored += stats.totalScored;
  side.checkoutAttempts += stats.checkoutAttempts;
  side.checkoutSuccesses += stats.checkoutSuccesses;
  side.bestCheckout = Math.max(side.bestCheckout, stats.bestCheckout);
}

/** Laskee summista keskiarvon ja lopetusprosentin. */
function finishSide(side: HeadToHeadSide): void {
  side.threeDartAvg = side.totalDarts > 0 ? Number(((side.totalScored / side.totalDarts) * 3).toFixed(2)) : 0;
  side.checkoutPercentage =
    side.checkoutAttempts > 0 ? Number(((side.checkoutSuccesses / side.checkoutAttempts) * 100).toFixed(1)) : 0;
}

/**
 * Pelaajan keskinäiset tilastot jokaista vastustajaa vastaan, eniten pelattu ensin. Mukaan lasketaan annetuista
 * otteluista päättyneet usean pelaajan ottelut; pelimuodon ja ajanjakson rajaus tehdään ennen kutsua.
 */
export function computeHeadToHead(matches: MatchState[], playerId: string): HeadToHead[] {
  const byOpponent = new Map<string, HeadToHead>();
  const newestFirst = matches
    .filter((m) => m.isFinished && m.type !== 'solo' && m.players.some((p) => p.id === playerId))
    .sort((a, b) => b.createdAt - a.createdAt);

  for (const match of newestFirst) {
    const self = match.players.find((p) => p.id === playerId)!;
    // Kaksi samannimistä kaveria samassa pelissä ei saa laskea ottelua kahteen kertaan.
    const seen = new Set<string>();
    for (const other of match.players) {
      const key = opponentKey(other);
      if (other.id === playerId || other.bot || seen.has(key)) continue;
      seen.add(key);

      let row = byOpponent.get(key);
      if (!row) {
        row = {
          key,
          name: other.name,
          isAccount: !isLocalPlayerId(other.id),
          matches: 0,
          otherWinner: 0,
          lastPlayedAt: match.createdAt,
          player: emptySide(),
          opponent: emptySide()
        };
        byOpponent.set(key, row);
      }
      row.matches++;
      if (match.winnerPlayerId !== playerId && match.winnerPlayerId !== other.id) row.otherWinner++;
      addMatch(row.player, match, self);
      addMatch(row.opponent, match, other);
    }
  }

  const rows = [...byOpponent.values()];
  rows.forEach((row) => {
    finishSide(row.player);
    finishSide(row.opponent);
  });
  return rows.sort((a, b) => b.matches - a.matches || b.lastPlayedAt - a.lastPlayedAt);
}
