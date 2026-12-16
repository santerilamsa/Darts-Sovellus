// [AI] Yksikkötestit ottelun tallennukselle: päättynyt ottelu ei saa poistaa toista keskeneräistä peliä (ajetaan npm test -komennolla).
import { StorageService } from './storage';
import { createDartThrow, initializeMatch, processThrow } from './scoring';
import { CricketState, Multiplier, Player, TrainingSession } from '../types/darts';

export interface StorageTestResult {
  name: string;
  passed: boolean;
}

export function runStorageTests(): { allPassed: boolean; results: StorageTestResult[] } {
  const results: StorageTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const player: Player = { id: 'p1', name: 'Testaaja', isGuest: false, avatarColor: '#00C896' };
  StorageService.clearHistory();

  const local = initializeMatch([player], 501, 'double_out', 1, 2, 'local');
  const online = { ...initializeMatch([player], 301, 'double_out', 1, 1, 'online'), id: 'online_match_1' };

  // Verkkopelin päättyminen ei saa poistaa käynnissä olevaa paikallista peliä.
  StorageService.saveActiveMatch(local);
  StorageService.saveCompletedMatch(online);
  check('Verkkopelin päättyminen jättää paikallisen pelin talteen', StorageService.getActiveMatch()?.id === local.id);
  check('Päättynyt verkkopeli tallentuu historiaan', StorageService.getMatchHistory().some((m) => m.id === online.id));

  // Paikallisen pelin oma päättyminen tyhjentää keskeneräisen pelin.
  StorageService.saveCompletedMatch(local);
  check('Paikallisen pelin päättyminen tyhjentää keskeneräisen pelin', StorageService.getActiveMatch() === null);
  check('Päättynyt paikallinen peli tallentuu historiaan', StorageService.getMatchHistory().some((m) => m.id === local.id));

  // Sama ottelu ei tuplaannu historiassa.
  StorageService.saveCompletedMatch(online);
  check('Sama ottelu ei tuplaannu historiassa', StorageService.getMatchHistory().filter((m) => m.id === online.id).length === 1);

  // [AI] Koko historian korvaus (käytetään vierasotteluiden siirrossa kirjautuessa).
  StorageService.saveMatchHistory([local, online]);
  const replaced = StorageService.getMatchHistory();
  check('saveMatchHistory korvaa historian', replaced.length === 2 && replaced[0].id === local.id);

  // Tilin poisto vie poistetun käyttäjän harjoitukset ja Cricket-pelit, muiden tiedot säilyvät.
  const other: Player = { ...player, id: 'p2' };
  const training = (id: string, playerId: string) => ({ id, playerId }) as TrainingSession;
  const cricket = (id: string, players: Player[]) => ({ id, players }) as CricketState;
  StorageService.saveTrainingHistory([training('t1', 'p1'), training('t2', 'p2')]);
  StorageService.saveCricketHistory([cricket('c1', [player, other]), cricket('c2', [other])]);
  StorageService.addPendingUpload('p1', 'm1');
  StorageService.addPendingUpload('p2', 'm2');
  StorageService.removeAccountData('p1');
  check('Tilin poisto poistaa käyttäjän harjoitukset', StorageService.getTrainingHistory().map((s) => s.id).join() === 't2');
  check('Tilin poisto poistaa käyttäjän Cricket-pelit', StorageService.getCricketHistory().map((g) => g.id).join() === 'c2');
  check(
    'Tilin poisto poistaa vain käyttäjän lähetysjonon',
    StorageService.getPendingUploads('p1').length === 0 && StorageService.getPendingUploads('p2').length === 1
  );

  // Historian tyhjennys koskee vain omaa tiliä: toisen tilin harjoitukset ja Cricket-pelit säilyvät.
  const friend: Player = { ...player, id: 'player_123' };
  const bot: Player = { ...player, id: 'bot_1' };
  StorageService.saveTrainingHistory([training('t1', 'p1'), training('t2', 'p2')]);
  StorageService.saveCricketHistory([
    cricket('own', [player, other]),
    cricket('others', [other, friend]),
    cricket('local', [friend, bot])
  ]);
  StorageService.clearHistory('p1');
  check('Tyhjennys säilyttää toisen tilin harjoitukset', StorageService.getTrainingHistory().map((s) => s.id).join() === 't2');
  check(
    'Tyhjennys poistaa omat ja paikallisten Cricket-pelit, ei toisen tilin',
    StorageService.getCricketHistory().map((g) => g.id).join() === 'others'
  );

  // Täysi selaimen muisti: juuri tallennettu ottelu ei saa kadota historiasta, vaikka tallennus epäonnistuu.
  const g = globalThis as { window?: unknown };
  const prevWindow = g.window;
  const data: Record<string, string> = {};
  g.window = {
    localStorage: {
      getItem: (k: string) => data[k] ?? null,
      setItem: (k: string, v: string) => {
        if (v.length > 200) throw new Error('QuotaExceededError');
        data[k] = v;
      },
      removeItem: (k: string) => {
        delete data[k];
      }
    }
  };
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    StorageService.clearHistory();
    StorageService.saveCompletedMatch(online);
    check('Täysi muisti: tallennettu ottelu näkyy historiassa', StorageService.getMatchHistory().some((m) => m.id === online.id));
    StorageService.saveActiveMatch(local);
    check('Täysi muisti: keskeneräinen ottelu luetaan uusimpana', StorageService.getActiveMatch()?.id === local.id);
    StorageService.clearHistory();
    check('Täysi muisti: tyhjennys toimii', StorageService.getMatchHistory().length === 0);
  } finally {
    console.warn = warn;
    g.window = prevWindow;
  }

  // Historia tallentuu tiiviinä, mutta luetaan legien vuorojen kanssa.
  let played = initializeMatch([player, { ...player, id: 'p2', name: 'Toinen' }], 101, 'double_out', 1, 2, 'local');
  for (const [sector, mult] of [[20, 3], [1, 1], [20, 2]] as [number, Multiplier][]) {
    played = processThrow(played, createDartThrow(sector, mult)).nextState;
  }
  StorageService.saveMatchHistory([played]);
  const readBack = StorageService.getMatchHistory()[0];
  check('Historian legillä on vuorot luettaessa', readBack.completedLegs[0]?.turns.length === 1);
  check(
    'Legin vuorot säilyvät tallennuksessa samoina',
    JSON.stringify(readBack.completedLegs[0].turns) === JSON.stringify(played.completedLegs[0].turns)
  );

  StorageService.clearHistory();
  return { allPassed: results.every((r) => r.passed), results };
}
