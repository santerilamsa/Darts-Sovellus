/** @file Uusinnan havaitseminen verkkohuoneessa. Kuuntelija voi saada vain huoneen uusimman tilan (esim. puhelin
 * on ollut lukittuna), joten uusinta tunnistetaan ottelun tunnuksen vaihtumisesta eikä tilojen järjestyksestä. */

export interface RematchView {
  status: 'waiting' | 'playing' | 'finished';
  // Ottelun tai Cricket-pelin tunnus: uusinta luo aina uuden.
  gameId: string;
  memberIds: string[];
}

/** Pitääkö tulosnäkymässä (tai pelissä) ollut pelaaja liittää takaisin uusinnan aulaan. */
export function shouldJoinRematch(previous: RematchView, next: RematchView, userId: string): boolean {
  return (
    previous.gameId !== next.gameId &&
    next.status === 'waiting' &&
    previous.memberIds.includes(userId) &&
    !next.memberIds.includes(userId)
  );
}

/**
 * Uusinnan säilyttämä päättynyt peli, jos se on sama, jota tämä pelaaja viimeksi seurasi; muuten null.
 * Säilytettyyn peliin luotetaan vain tunnuksen vaihtuessa: vain uusinta vaihtaa tunnuksen, ja siinä säännöt
 * vaativat säilytetyn pelin olevan täsmälleen päättynyt peli.
 */
export function missedResult<T extends { id: string; isFinished: boolean; players: { id: string }[] }>(
  knownGameId: string,
  nextGameId: string,
  kept: T | undefined,
  userId: string
): T | null {
  return kept && nextGameId !== knownGameId && kept.id === knownGameId && kept.isFinished && kept.players.some((p) => p.id === userId) ? kept : null;
}
