/** @file Esimerkkidatan (demo-tila) yksikkötestit: sääntöjen mukaisuus, valmentajan löydökset ja eristys tilistä ja pilvestä. */
import { generateDemoData, hasDemoData, hasRealData } from './demoData';
import { GUEST_PLAYER_ID, isDemoId, selectGuestMatches, withoutDemo } from './guestMatches';
import { isCloudMatch, queueMatchUpload } from './cloudSync';
import { StorageService } from './storage';
import { computeTrainingProgram } from './trainingProgram';
import { computeHeadToHead } from './headToHead';
import { aggregatePlayerStats } from './playerStats';
import { buildLeaderboardEntry } from './leaderboard';
import { createDartThrow, initializeMatch, processThrow } from './scoring';
import { MatchState, Player } from '../types/darts';

export interface DemoDataTestResult {
  name: string;
  passed: boolean;
}

const DAY = 24 * 60 * 60 * 1000;

export function runDemoDataTests(): { allPassed: boolean; results: DemoDataTestResult[] } {
  const results: DemoDataTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const now = Date.UTC(2026, 11, 17, 12);
  const realNow = Date.now;
  const realRandom = Math.random;
  const demo = generateDemoData({ now });

  // Deterministinen, eikä jätä moottorin aikaa tai satunnaisuutta sekaisin
  check('Sama siemen ja aika antavat saman datan', JSON.stringify(generateDemoData({ now })) === JSON.stringify(demo));
  check('Generointi palauttaa Date.now- ja Math.random-funktiot ennalleen', Date.now === realNow && Math.random === realRandom);

  // Määrä ja kattavuus
  check('30–40 x01-ottelua', demo.matches.length >= 30 && demo.matches.length <= 40);
  const oldest = Math.min(...demo.matches.map((m) => m.createdAt));
  check('Ottelut ulottuvat usealle viikolle, eikä yksikään ole tulevaisuudessa', now - oldest >= 28 * DAY && demo.matches.every((m) => m.createdAt <= now));
  check('Ottelut ovat uusin ensin', demo.matches.every((m, i) => i === 0 || demo.matches[i - 1].createdAt >= m.createdAt));
  check('Osa otteluista on 3+ legin otteluita', demo.matches.filter((m) => m.completedLegs.length >= 3).length >= 10);
  check('Kaikki ottelut ovat päättyneet voittajaan', demo.matches.every((m) => m.isFinished && !!m.winnerPlayerId));
  const darts = demo.matches.flatMap((m) => m.allTurns.flatMap((t) => t.darts));
  check('Tikat on kirjattu sektoreittain (ei arvioituja)', darts.length > 2000 && darts.every((d) => !d.estimated));
  check('Mukana tuplayrityksiä ja lopetuksia', aggregatePlayerStats(demo.matches, GUEST_PLAYER_ID, 'x').checkoutSuccesses > 20);
  check('Cricket-pelejä on useita ja ne ovat päättyneet', demo.cricket.length >= 4 && demo.cricket.every((g) => g.isFinished));
  const games = new Set(demo.training.map((t) => t.game));
  check('Harjoituksia kaikista demon peleistä', ['bobs27', 'jdc', 'checkout121', 'doubles', 'shanghai_practice'].every((g) => games.has(g as never)));
  check('121-pelit ovat täysiä (20 yritystä)', demo.training.filter((t) => t.game === 'checkout121').every((t) => t.game === 'checkout121' && t.attempts.length === 20));

  // Nimet ja tunnukset
  const everyId = [...demo.matches, ...demo.cricket, ...demo.training].map((x) => x.id);
  check('Kaikkien tunnukset alkavat demo_ ja ovat yksilöllisiä', everyId.every(isDemoId) && new Set(everyId).size === everyId.length);
  const names = new Set([...demo.matches.flatMap((m) => m.players.map((p) => p.name)), ...demo.cricket.flatMap((g) => g.players.map((p) => p.name))]);
  check('Vastustajat on merkitty demoksi', [...names].filter((n) => n !== 'Vieras').every((n) => n.endsWith('(demo)')));
  check('Datassa ei ole sähköpostiosoitteita', !JSON.stringify(demo).includes('@'));
  const custom = generateDemoData({ now, playerId: 'u1', playerName: 'Testaaja' });
  check('Pelaajan tunnus ja nimi tulevat parametreista', custom.matches.every((m) => m.players.some((p) => p.id === 'u1' && p.name === 'Testaaja')));

  // Valmentaja löytää heikot tuplat ja väsymisen; keskinäisiä tilastoja kahdesta vastustajasta
  const program = computeTrainingProgram(demo.matches, GUEST_PLAYER_ID, demo.training);
  const weak = program.advice.doubles.weak.map((d) => d.double);
  check('Valmentaja löytää heikot tuplat D7 ja D12', weak.includes(7) && weak.includes(12));
  check('Valmentaja huomaa tason laskun pitkissä otteluissa', program.advice.fatigue.enough && program.advice.fatigue.weak);
  check('Harjoitusohjelma on henkilökohtainen ja sisältää tuplatreenin', program.kind === 'personal' && program.steps.some((s) => s.game === 'doubles'));
  check('Heikoista tuplista on kehitysvertailu ennen → nyt', program.doubleProgress.some((p) => p.double === 7 && p.before !== null && p.now !== null));
  const h2h = computeHeadToHead(demo.matches, GUEST_PLAYER_ID);
  check('Keskinäiset tilastot kahdesta vastustajasta', h2h.length === 2 && h2h.every((r) => r.matches >= 5));

  // Eristys: esimerkkidata ei siirry tilille, pilveen eikä tulostauluun
  const realGuest: Player = { id: GUEST_PLAYER_ID, name: 'Vieras', isGuest: true, avatarColor: '#3b82f6' };
  let real: MatchState = initializeMatch([realGuest, { ...realGuest, id: 'friend_x', name: 'Kaveri' }], 101, 'double_out', 1, 1, 'local');
  for (const [sector, mult] of [[20, 3], [1, 1], [20, 2]] as const) real = processThrow(real, createDartThrow(sector, mult)).nextState;
  const mixed = [...demo.matches, real];
  check('Tilille siirretään vain oikeat vieraspelit, ei esimerkkidataa', selectGuestMatches(mixed).map((m) => m.id).join() === real.id);
  check('Pelkästä esimerkkidatasta ei siirry mitään', selectGuestMatches(demo.matches).length === 0);
  check('withoutDemo poistaa esimerkkiharjoitukset ja -Cricketin', withoutDemo(demo.training).length === 0 && withoutDemo(demo.cricket).length === 0);
  check('Esimerkkiottelu ei kuulu pilveen', demo.matches.every((m) => !isCloudMatch(m)) && isCloudMatch({ ...demo.matches[0], id: 'match_1' }));
  queueMatchUpload('uid-demo-test', demo.matches[0]);
  check('Esimerkkiottelu ei pääse pilvilähetysjonoon', StorageService.getPendingUploads('uid-demo-test').length === 0);
  const entry = buildLeaderboardEntry(withoutDemo(demo.matches), 'uid', 'Nimi', '#000');
  check('Tulostauluun ei muodostu yhteenvetoa esimerkkidatasta', entry === null);

  // Uloskirjautuminen poistaa esimerkkiharjoitukset ja -Cricketin laitteelta, mutta ei oikeita
  const realTraining = { ...demo.training[0], id: 'bobs27_real' };
  StorageService.saveTrainingHistory([...demo.training, realTraining]);
  StorageService.saveCricketHistory(demo.cricket);
  StorageService.clearUserData();
  check('clearUserData poistaa esimerkkidatan mutta säilyttää oikeat harjoitukset',
    StorageService.getTrainingHistory().map((t) => t.id).join() === 'bobs27_real' && StorageService.getCricketHistory().length === 0);
  StorageService.saveTrainingHistory([]);

  // Tyhjä ja oikea historia
  check('hasDemoData tunnistaa esimerkkidatan', hasDemoData(demo) && !hasDemoData({ matches: [real], cricket: [], training: [] }));
  check('hasRealData erottaa oikeat pelit', !hasRealData(demo) && hasRealData({ matches: [...demo.matches, real], cricket: [], training: [] }));

  return { allPassed: results.every((r) => r.passed), results };
}
