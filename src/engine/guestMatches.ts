// [AI] Vierastilassa pelattujen otteluiden siirto kirjautuneen käyttäjän nimiin kirjautumisen yhteydessä.
import { MatchState } from '../types/darts';

/** Vierailijan paikallinen pelaaja- ja profiilitunnus. */
export const GUEST_PLAYER_ID = 'guest_local';

/**
 * Vaihtaa ottelun vierailijatunnuksen kirjautuneen käyttäjän tunnukseen kaikkialla
 * (pelaajalista, pisteet, vuorot, legit ja erät) ja päivittää pelaajan nimen.
 * Palauttaa uuden kopion, alkuperäinen ottelu ei muutu.
 */
export function adoptGuestMatch(match: MatchState, userId: string, displayName: string): MatchState {
  // Tunnus esiintyy sekä avaimina (playerScores jne.) että arvoina (playerId), joten vaihto tehdään JSON:ssa.
  const renamed = JSON.parse(
    JSON.stringify(match).split(`"${GUEST_PLAYER_ID}"`).join(JSON.stringify(userId))
  ) as MatchState;
  return {
    ...renamed,
    players: renamed.players.map((p) =>
      p.id === userId ? { ...p, name: displayName, isGuest: false } : p
    )
  };
}
