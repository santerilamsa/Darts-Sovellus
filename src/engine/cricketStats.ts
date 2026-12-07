/** @file Cricket-tilastot: omat mittarit (MPR, voitto-%, korkeat kierrokset, paras peli). */

import { CricketState } from '../types/darts';

export interface CricketStats {
  playerId: string;
  gamesPlayed: number;
  /** [AI] Vähintään kahden pelaajan pelit; voitto-% lasketaan vain niistä (yksinpeli päättyy aina "voittoon"). */
  competitiveGames: number;
  gamesWon: number;
  winPercentage: number;
  roundsPlayed: number;
  totalMarks: number;
  /** Merkintöjä per kierros (Marks Per Round). */
  mpr: number;
  /** Paras yksittäinen kierros merkintöinä. */
  bestRoundMarks: number;
  /** Kierrokset, joissa vähintään 5 / 6 / 7 / 9 merkintää. */
  rounds5Plus: number;
  rounds6Plus: number;
  rounds7Plus: number;
  rounds9: number;
  totalPoints: number;
  /** Paras voitettu peli: vähiten heitettyjä tikkoja, null jos ei voittoja. */
  bestGameDarts: number | null;
}

/** Laskee pelaajan Cricket-tilastot päättyneistä peleistä. */
export function computeCricketStats(games: CricketState[], playerId: string): CricketStats {
  const played = games.filter((g) => g.isFinished && g.players.some((p) => p.id === playerId));
  const turns = played.flatMap((g) => g.turns.filter((t) => t.playerId === playerId));
  const totalMarks = turns.reduce((sum, t) => sum + t.marks, 0);
  const wins = played.filter((g) => g.winnerPlayerId === playerId);
  const competitive = played.filter((g) => g.players.length > 1);
  const competitiveWins = competitive.filter((g) => g.winnerPlayerId === playerId).length;
  const winDarts = wins.map((g) =>
    g.turns.filter((t) => t.playerId === playerId).reduce((sum, t) => sum + t.darts.length, 0)
  );

  return {
    playerId,
    gamesPlayed: played.length,
    competitiveGames: competitive.length,
    gamesWon: competitiveWins,
    winPercentage: competitive.length > 0 ? Math.round((competitiveWins / competitive.length) * 1000) / 10 : 0,
    roundsPlayed: turns.length,
    totalMarks,
    mpr: turns.length > 0 ? Math.round((totalMarks / turns.length) * 100) / 100 : 0,
    bestRoundMarks: turns.reduce((max, t) => Math.max(max, t.marks), 0),
    rounds5Plus: turns.filter((t) => t.marks >= 5).length,
    rounds6Plus: turns.filter((t) => t.marks >= 6).length,
    rounds7Plus: turns.filter((t) => t.marks >= 7).length,
    rounds9: turns.filter((t) => t.marks >= 9).length,
    // Cut-Throatissa vuoron pisteet annetaan vastustajille, joten ne eivät kuulu omiin pisteisiin.
    totalPoints: played
      .filter((g) => g.variant !== 'cut_throat')
      .flatMap((g) => g.turns.filter((t) => t.playerId === playerId))
      .reduce((sum, t) => sum + t.points, 0),
    bestGameDarts: winDarts.length > 0 ? Math.min(...winDarts) : null
  };
}
