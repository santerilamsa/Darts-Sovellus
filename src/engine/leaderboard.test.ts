// [AI] Yksikkötestit julkisen tulostaulun yhteenvedoille (ajetaan npm test -komennolla).

import { initializeMatch, createDartThrow, processThrow, countsTowardStats } from './scoring';
import { LeaderboardEntry, buildLeaderboardEntry, entryToRow, mergeLeaderboardRows } from './leaderboard';
import { MatchState, Multiplier, Player } from '../types/darts';

export interface LeaderboardTestResult {
  name: string;
  passed: boolean;
}

const player: Player = { id: 'alice', name: 'Alice', isGuest: false, avatarColor: '#fff' };

/** Pelaa yhden legin ottelun loppuun annetussa pelimuodossa. */
function finishedMatch(mode: 301 | 501): MatchState {
  let m = initializeMatch([player], mode, 'double_out', 1, 1, 'solo');
  // Heitetään suurimmat sallitut tikat kunnes jäljellä on 40, sitten D20.
  let extra = mode - 40;
  const sectors: { s: number; x: Multiplier }[] = [];
  while (extra > 0) {
    if (extra >= 60) {
      sectors.push({ s: 20, x: 3 });
      extra -= 60;
    } else {
      const s = Math.min(20, extra);
      sectors.push({ s, x: 1 });
      extra -= s;
    }
  }
  sectors.push({ s: 20, x: 2 });
  for (const t of sectors) {
    m = processThrow(m, createDartThrow(t.s, t.x)).nextState;
  }
  return m;
}

export function runLeaderboardTests(): { allPassed: boolean; results: LeaderboardTestResult[] } {
  const results: LeaderboardTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const m501 = finishedMatch(501);
  check('Testiottelu päättyy', m501.isFinished === true);

  check('Ilman otteluita ei muodosteta dokumenttia', buildLeaderboardEntry([], 'alice', 'Alice', '#fff', 1) === null);

  const harjoitus = { ...m501, mode: 101 };
  check('Harjoitusottelut eivät kuulu yhteenvetoon', buildLeaderboardEntry([harjoitus], 'alice', 'Alice', '#fff', 1) === null);

  // Harjoitusottelu 501-pisteillä ei kuulu tilastoihin eikä tulostauluun.
  const practice501 = { ...m501, practice: true };
  check('Harjoitus 501-pisteillä ei kuulu tilastoihin', !countsTowardStats(practice501) && countsTowardStats(m501));
  check('Harjoitus 501-pisteillä ei tule tulostauluun', buildLeaderboardEntry([practice501], 'alice', 'Alice', '#fff', 1) === null);
  check('301 ja 501 ilman harjoitusmerkintää kuuluvat tilastoihin, muut pistemäärät eivät', countsTowardStats({ mode: 301 }) && countsTowardStats({ mode: 501 }) && !countsTowardStats({ mode: 170 }) && !countsTowardStats({ mode: 101 }));

  // Nimimerkki katkaistaan 40 merkkiin ja tyhjä nimi korvataan oletuksella (Firestore-sääntö sallii 1-40 merkkiä).
  const longName = buildLeaderboardEntry([m501], 'alice', 'x'.repeat(64), '#fff', 1);
  check('Pitkä nimimerkki katkaistaan 40 merkkiin', longName?.nickname.length === 40);
  check('Tyhjä nimimerkki korvataan oletuksella', buildLeaderboardEntry([m501], 'alice', '   ', '#fff', 1)?.nickname === 'Pelaaja');

  const entry = buildLeaderboardEntry([m501], 'alice', 'Alice', '#fff', 1234);
  check('Yhteenveto sisältää 501-muodon', entry !== null && entry.modes['501']?.matchesPlayed === 1 && entry.modes['301'] === undefined);
  check('Yhteenveto sisältää tunnuksen ja nimimerkin', entry?.id === 'alice' && entry?.nickname === 'Alice' && entry?.updatedAt === 1234);
  check('Yksinpelin voittoa ei lasketa voitoksi', entry?.modes['501']?.matchesWon === 0);

  const row = entry ? entryToRow(entry, 501) : null;
  check('Rivi muodostuu valitulle pelimuodolle', row !== null && row.playerId === 'alice' && row.matchesPlayed === 1);
  check('Puuttuvalle pelimuodolle ei ole riviä', entry !== null && entryToRow(entry, 301) === null);

  const other: LeaderboardEntry = {
    id: 'bob',
    nickname: 'Bob',
    avatarColor: '#000',
    updatedAt: 1,
    modes: { '501': { matchesPlayed: 3, matchesWon: 2, threeDartAvg: 55.5, checkoutPercentage: 20, checkoutSuccesses: 3, checkoutAttempts: 15, count180: 1 } }
  };
  const selfStale: LeaderboardEntry = { ...other, id: 'alice', nickname: 'Alice vanha' };
  const localRows = [{ playerId: 'alice', playerName: 'Alice', matchesPlayed: 1, matchesWon: 1, threeDartAvg: 60, checkoutPercentage: 100, checkoutSuccesses: 1, checkoutAttempts: 1, count180: 0 }];
  const merged = mergeLeaderboardRows(localRows, [other, selfStale], 501, 'alice');
  check('Muiden pelaajien rivit tulevat pilvestä', merged.some((r) => r.playerId === 'bob' && r.threeDartAvg === 55.5));
  check('Oma rivi lasketaan paikallisesta historiasta', merged.filter((r) => r.playerId === 'alice').length === 1 && merged.find((r) => r.playerId === 'alice')?.threeDartAvg === 60);
  check('Pelaajalta, jolla ei ole muotoa, ei tule riviä', mergeLeaderboardRows([], [other], 301, null).length === 0);

  return { allPassed: results.every((r) => r.passed), results };
}
