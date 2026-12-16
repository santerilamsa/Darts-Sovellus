// [AI] Vierastilassa pelattujen otteluiden siirto kirjautuneen käyttäjän nimiin kirjautumisen yhteydessä.
import { CricketState, MatchState } from '../types/darts';

/** Vierailijan paikallinen pelaaja- ja profiilitunnus. */
export const GUEST_PLAYER_ID = 'guest_local';

/** Onko tunnus laitteella lisätyn kaverin tai botin (ei tilin eikä vierailijan itsensä). */
export const isLocalPlayerId = (id: string): boolean => /^(player|friend|bot)_/.test(id);

/**
 * Vierastilasta tilille siirrettävät ottelut: valmiit, joissa vierailija itse pelasi. Muistissa voi olla
 * myös toisen tilin otteluita (istunto päättynyt ilman uloskirjautumista), eikä niitä saa siirtää.
 */
export function selectGuestMatches(history: MatchState[]): MatchState[] {
  return history.filter((m) => m.isFinished && m.players.some((p) => p.id === GUEST_PLAYER_ID));
}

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

/**
 * [AI] Sama siirto Cricket-pelille: vierailijatunnus vaihtuu pelaajalistassa, merkinnöissä, pisteissä,
 * vuoroissa ja voittajassa. Muut kuin vierailijan pelit palautetaan sellaisenaan.
 */
export function adoptGuestCricket(game: CricketState, userId: string, displayName: string): CricketState {
  if (!game.players.some((p) => p.id === GUEST_PLAYER_ID)) return game;
  const renamed = JSON.parse(
    JSON.stringify(game).split(`"${GUEST_PLAYER_ID}"`).join(JSON.stringify(userId))
  ) as CricketState;
  return {
    ...renamed,
    players: renamed.players.map((p) => (p.id === userId ? { ...p, name: displayName, isGuest: false } : p))
  };
}
