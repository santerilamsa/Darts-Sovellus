// [AI] Yksikkötestit ottelun tallennukselle: päättynyt ottelu ei saa poistaa toista keskeneräistä peliä (ajetaan npm test -komennolla).
import { StorageService } from './storage';
import { initializeMatch } from './scoring';
import { CricketState, Player, TrainingSession } from '../types/darts';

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

  StorageService.clearHistory();
  return { allPassed: results.every((r) => r.passed), results };
}
