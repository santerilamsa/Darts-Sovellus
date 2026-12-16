// [AI] Yksikkötestit vierasotteluiden siirrolle kirjautuneen käyttäjän nimiin (ajetaan npm test -komennolla).
import { adoptGuestCricket, adoptGuestMatch, GUEST_PLAYER_ID, selectGuestMatches } from './guestMatches';
import { createCricket, cricketThrow } from './cricket';
import { createDartThrow, initializeMatch, processThrow } from './scoring';
import { MatchState, Multiplier, Player } from '../types/darts';

export interface GuestMatchTestResult {
  name: string;
  passed: boolean;
}

export function runGuestMatchTests(): { allPassed: boolean; results: GuestMatchTestResult[] } {
  const results: GuestMatchTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const guest: Player = { id: GUEST_PLAYER_ID, name: 'Vieras', isGuest: true, avatarColor: '#3b82f6' };
  const friend: Player = { id: 'p2', name: 'Kaveri', isGuest: true, avatarColor: '#00C896' };

  let match: MatchState = initializeMatch([guest, friend], 101, 'double_out', 1, 1, 'local');
  const throwDart = (sector: number, multiplier: Multiplier) => {
    match = processThrow(match, createDartThrow(sector, multiplier)).nextState;
  };
  // Vieras: T20, S1, D20 -> voittaa legin ja ottelun.
  throwDart(20, 3);
  throwDart(1, 1);
  throwDart(20, 2);

  const adopted = adoptGuestMatch(match, 'uid123', 'Santeri');
  const json = JSON.stringify(adopted);

  check('Vierastunnus ei jää mihinkään kohtaan', !json.includes(GUEST_PLAYER_ID));
  check('Pelaajan tunnus ja nimi vaihtuvat', adopted.players[0].id === 'uid123' && adopted.players[0].name === 'Santeri');
  check('Pelaaja ei ole enää vieras', adopted.players[0].isGuest === false);
  check('Toinen pelaaja säilyy ennallaan', adopted.players[1].id === 'p2' && adopted.players[1].name === 'Kaveri');
  check('Pisteet siirtyvät uudelle tunnukselle', adopted.playerScores['uid123'] !== undefined && adopted.playerScores['p2'] !== undefined);
  check('Vuorohistorian pelaajatunnus vaihtuu', adopted.allTurns.length > 0 && adopted.allTurns.every((t) => t.playerId !== GUEST_PLAYER_ID));
  check('Voittaja vaihtuu', match.winnerPlayerId === GUEST_PLAYER_ID ? adopted.winnerPlayerId === 'uid123' : true);
  check('Alkuperäinen ottelu ei muutu', match.players[0].id === GUEST_PLAYER_ID);

  // [AI] Vierastilan Cricket-peli siirtyy käyttäjälle: tunnus vaihtuu merkinnöissä, pisteissä ja voittajassa.
  const guestPlayer: Player = { id: GUEST_PLAYER_ID, name: 'Vieras', isGuest: true, avatarColor: '#888' };
  const cricketFriend: Player = { id: 'friend', name: 'Kaveri', isGuest: true, avatarColor: '#999' };
  let cg = createCricket([guestPlayer, cricketFriend], 1000);
  cg = cricketThrow(cg, { sector: 20, multiplier: 3 });
  const adoptedCricket = adoptGuestCricket({ ...cg, winnerPlayerId: GUEST_PLAYER_ID }, 'uid1', 'Santeri');
  check('Cricket: vierailijan tunnus vaihtuu kaikkialla', !JSON.stringify(adoptedCricket).includes(GUEST_PLAYER_ID) &&
    adoptedCricket.marks.uid1?.[20] === 3 && adoptedCricket.winnerPlayerId === 'uid1');
  check('Cricket: nimi päivittyy ja vieras-merkintä poistuu', adoptedCricket.players[0].name === 'Santeri' && !adoptedCricket.players[0].isGuest &&
    adoptedCricket.players[1].id === 'friend');
  const othersGame = createCricket([cricketFriend], 1000);
  check('Cricket: muiden pelit pysyvät ennallaan', adoptGuestCricket(othersGame, 'uid1', 'S') === othersGame);

  // Toisen tilin otteluita ei siirretä, vaikka ne olisivat jääneet selaimen muistiin.
  const others = { ...match, id: 'other', isFinished: true, players: [{ ...friend, id: 'uid999' }] };
  const unfinished = { ...match, id: 'open', isFinished: false };
  check(
    'Siirrettäväksi valitaan vain vierailijan omat valmiit ottelut',
    selectGuestMatches([match, others, unfinished]).map((m) => m.id).join() === match.id
  );

  return { allPassed: results.every((r) => r.passed), results };
}
