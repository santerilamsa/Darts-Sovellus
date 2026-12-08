// [AI] Yksikkötestit Cricket-pelille ja sen tilastoille (ajetaan npm test -komennolla).

import { CricketDart, CricketState, Player } from '../types/darts';
import { CRICKET_NUMBERS, createCricket, cricketEndTurn, cricketThrow, cricketUndo } from './cricket';
import { computeCricketStats } from './cricketStats';
import { StorageService } from './storage';

export interface CricketTestResult {
  name: string;
  passed: boolean;
}

const player = (id: string): Player => ({ id, name: id, isGuest: false, avatarColor: '#fff' });
const dart = (sector: number, multiplier: 1 | 2 | 3 = 1): CricketDart => ({ sector, multiplier });

/** Heittää samat tikat annetulla tilalla. */
function throwAll(state: CricketState, darts: CricketDart[]): CricketState {
  return darts.reduce((s, d) => cricketThrow(s, d, 5000), state);
}

export function runCricketTests(): { allPassed: boolean; results: CricketTestResult[] } {
  const results: CricketTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const base = () => createCricket([player('a'), player('b')], 1000, 'c1');
  check('Numerot ovat 20-15 ja Bull', CRICKET_NUMBERS.join(',') === '20,19,18,17,16,15,25');

  // Merkinnät ja sulkeminen
  let s = throwAll(base(), [dart(20, 3)]);
  check('Triple sulkee numeron', s.marks.a[20] === 3 && s.points.a === 0);
  check('Ylimääräinen osuma pisteyttää, kun vastustaja ei ole sulkenut', throwAll(s, [dart(20, 1)]).points.a === 20);

  // Pisteytys vain jos vastustaja ei ole sulkenut
  let b = base();
  b = throwAll(b, [dart(20, 3), dart(20, 1), dart(5, 1)]); // a: sulkee 20, +20 pistettä, huti
  check('Ylimääräinen osuma pisteyttää 20', b.points.a === 20);
  check('Kolmen tikan jälkeen vuoro vaihtuu', b.activePlayerIndex === 1 && b.currentTurnDarts.length === 0);
  check('Vuoro kirjataan tilastoihin', b.turns.length === 1 && b.turns[0].marks === 4 && b.turns[0].points === 20);

  // Vastustaja sulkee 20 -> a:n lisäosumat eivät enää pisteytä
  b = throwAll(b, [dart(20, 3), dart(5, 1), dart(5, 1)]); // b sulkee 20
  b = throwAll(b, [dart(20, 3), dart(5, 1), dart(5, 1)]); // a heittää lisää 20:tä
  check('Kun molemmat ovat sulkeneet, ei pisteitä', b.points.a === 20);

  // Pisteytys kerralla: triple kun marks on 2 antaa 2 ylimääräistä
  let t = base();
  t = throwAll(t, [dart(19, 2), dart(19, 3)]); // 2 merkintää, sitten 3 -> yhteensä 5: 2 ylimääräistä
  check('Triple kahden merkinnän päälle: 2 ylimääräistä osumaa', t.marks.a[19] === 3 && t.points.a === 38);

  // Huti ja Bull
  let m = throwAll(base(), [dart(0, 1), dart(25, 2), dart(25, 1)]);
  check('Huti ei tee mitään, Bull-merkinnät lasketaan', m.marks.a[25] === 3 && m.turns[0].marks === 3);

  // Vuoron päättäminen
  let e = cricketEndTurn(throwAll(base(), [dart(20, 1)]), 5000);
  check('Vuoro voidaan päättää ennen kolmatta tikkaa', e.activePlayerIndex === 1 && e.turns.length === 1 && e.turns[0].darts.length === 1);

  // Kumoaminen
  let u = throwAll(base(), [dart(20, 3), dart(19, 1)]);
  const u1 = cricketUndo(u, 6000);
  check('Kumoaminen poistaa viimeisen tikan', u1.marks.a[19] === 0 && u1.marks.a[20] === 3 && u1.currentTurnDarts.length === 1);
  const u2 = cricketUndo(cricketUndo(u1, 6001), 6002);
  check('Kumoaminen takaisin alkuun', u2.events.length === 0 && u2.marks.a[20] === 0);
  const turnUndo = cricketUndo(throwAll(base(), [dart(20, 1), dart(19, 1), dart(18, 1)]), 6003);
  check('Vuoron päättäneen tikan kumoaminen palauttaa vuoron samalle pelaajalle', turnUndo.activePlayerIndex === 0 && turnUndo.currentTurnDarts.length === 2 && turnUndo.turns.length === 0);

  // [AI] Harjoitusmerkintä (bottipeli) säilyy kumotessa, muuten peli päätyisi tilastoihin.
  const practiceUndone = cricketUndo(throwAll({ ...base(), practice: true }, [dart(20, 1), dart(19, 1)]), 6004);
  check('Kumoaminen säilyttää harjoitusmerkinnän', practiceUndone.practice === true);
  check('Tavalliseen peliin ei tule harjoitusmerkintää kumotessa', !('practice' in u1));

  // Voitto: a sulkee kaikki, b:llä ei pisteitä, a johtaa tasapisteissä (0 >= 0)
  let w = createCricket([player('a'), player('b')], 1000, 'w1');
  // Kahdeksan tikkaa: T20-T15 ja Bull kahdella tikalla (tuplabull + yksittäinen).
  const closeAll = [...CRICKET_NUMBERS.filter((n) => n !== 25).map((n) => dart(n, 3)), dart(25, 2), dart(25, 1)];
  for (const d of closeAll) {
    w = cricketThrow(w, d, 7000);
    if (w.currentTurnDarts.length === 0 && !w.isFinished) {
      // b:n vuoro: huti kolmesti
      w = throwAll(w, [dart(0), dart(0), dart(0)]);
    }
  }
  check('Kaikki suljettu ja pisteet johdossa = voitto', w.isFinished && w.winnerPlayerId === 'a' && w.finishedAt !== undefined);
  check('Päättynyttä peliä ei voi jatkaa', cricketThrow(w, dart(20, 1)) === w);
  const wUndo = cricketUndo(w, 8000);
  check('Voiton kumoaminen avaa pelin', !wUndo.isFinished && wUndo.winnerPlayerId === undefined);

  // Johdossa oleva pelaaja voittaa heti, kun kaikki on suljettu
  let lag = createCricket([player('a'), player('b')], 1000, 'l1');
  lag = throwAll(lag, [dart(20, 3), dart(20, 3), dart(0)]); // a sulkee 20, +60 pistettä
  lag = throwAll(lag, [dart(0), dart(0), dart(0)]);
  lag = throwAll(lag, [dart(19, 3), dart(18, 3), dart(17, 3)]);
  lag = throwAll(lag, [dart(0), dart(0), dart(0)]);
  lag = throwAll(lag, [dart(16, 3), dart(15, 3), dart(25, 2)]);
  lag = throwAll(lag, [dart(0), dart(0), dart(0)]);
  lag = throwAll(lag, [dart(25, 1)]);
  check('Pelaaja, joka on sulkenut kaiken ja johtaa, voittaa heti', lag.isFinished && lag.winnerPlayerId === 'a');

  // Kaikki suljettu mutta vastustajalla enemmän pisteitä -> peli jatkuu
  let behind = createCricket([player('a'), player('b')], 1000, 'bh');
  behind = throwAll(behind, [dart(20, 3), dart(0), dart(0)]); // a sulkee 20, ei pisteitä
  behind = throwAll(behind, [dart(19, 3), dart(19, 3), dart(0)]); // b sulkee 19 ja +57 pistettä
  behind = throwAll(behind, [dart(19, 3), dart(18, 3), dart(17, 3)]);
  behind = throwAll(behind, [dart(0), dart(0), dart(0)]);
  behind = throwAll(behind, [dart(16, 3), dart(15, 3), dart(25, 2)]);
  behind = throwAll(behind, [dart(0), dart(0), dart(0)]);
  behind = throwAll(behind, [dart(25, 1)]);
  check('Kaikki suljettu mutta vastustajalla enemmän pisteitä: peli jatkuu', !behind.isFinished && behind.points.b > behind.points.a);

  // Yksinpeli: sulkeminen riittää
  let solo = createCricket([player('a')], 1000, 's1');
  for (const d of closeAll) solo = cricketThrow(solo, d, 9000);
  check('Yksinpelissä sulkeminen riittää voittoon', solo.isFinished && solo.winnerPlayerId === 'a');
  check('Yksinpelissä vuoro palaa samalle pelaajalle', cricketEndTurn(createCricket([player('a')], 1000, 's2')).activePlayerIndex === 0);

  // Cut-Throat: ylimääräiset osumat antavat pisteitä vastustajille, joilla numero on auki
  const ct = () => createCricket([player('a'), player('b'), player('c')], 1000, 'ct', 'cut_throat');
  let c = throwAll(ct(), [dart(20, 3), dart(20, 2), dart(5)]);
  check('Cut-Throat: pisteet menevät avoimille vastustajille', c.points.a === 0 && c.points.b === 40 && c.points.c === 40);
  check('Cut-Throat: vuoron pisteet ovat annetut pisteet', c.turns[0].points === 80);
  c = throwAll(c, [dart(20, 3), dart(5), dart(5)]); // b sulkee 20
  c = throwAll(c, [dart(5), dart(5), dart(5)]); // c
  c = throwAll(c, [dart(20, 1), dart(5), dart(5)]); // a: vain c saa pisteet
  check('Cut-Throat: numeron sulkenut ei saa pisteitä', c.points.b === 40 && c.points.c === 60);
  const undone = cricketUndo(cricketUndo(cricketUndo(c)));
  check('Cut-Throat: muunnelma säilyy kumotessa', undone.variant === 'cut_throat' && undone.points.c === 40);
  check('Tavallisessa Cricketissä ei muunnelmakenttää', !('variant' in base()));
  // Voitto: kaikki suljettu ja vähiten pisteitä
  let ctWin = createCricket([player('a'), player('b')], 1000, 'cw', 'cut_throat');
  ctWin = throwAll(ctWin, [dart(20, 3), dart(19, 3), dart(18, 3), dart(5), dart(5), dart(5)]);
  ctWin = throwAll(ctWin, [dart(17, 3), dart(16, 3), dart(15, 3), dart(5), dart(5), dart(5)]);
  ctWin = throwAll(ctWin, [dart(25, 2), dart(25, 1)]);
  check('Cut-Throat: kaikki suljettu ja vähemmän pisteitä voittaa', ctWin.isFinished && ctWin.winnerPlayerId === 'a');
  let ctLose = createCricket([player('a'), player('b')], 1000, 'cl', 'cut_throat');
  ctLose = throwAll(ctLose, [dart(5), dart(5), dart(5), dart(20, 3), dart(20, 3), dart(5)]); // b antaa a:lle 60
  ctLose = throwAll(ctLose, [dart(20, 3), dart(19, 3), dart(18, 3), dart(5), dart(5), dart(5)]);
  ctLose = throwAll(ctLose, [dart(17, 3), dart(16, 3), dart(15, 3), dart(5), dart(5), dart(5)]);
  ctLose = throwAll(ctLose, [dart(25, 2), dart(25, 1)]);
  check('Cut-Throat: annetut pisteet eivät ole omia pisteitä tilastoissa', computeCricketStats([c, ctWin], 'a').totalPoints === 0);
  check('Cut-Throat: enemmän pisteitä, peli jatkuu', !ctLose.isFinished && ctLose.points.a === 60);

  // Tilastot
  const stats = computeCricketStats([w, solo, base()], 'a');
  check('Tilastot: vain päättyneet pelit', stats.gamesPlayed === 2);
  // [AI] Voitto-% vain vähintään kahden pelaajan peleistä (yksinpeli päättyy aina voittoon).
  check('Tilastot: voitto-% ilman yksinpelejä', stats.competitiveGames === 1 && stats.gamesWon === 1 && stats.winPercentage === 100);
  const soloOnly = computeCricketStats([solo], 'a');
  check('Tilastot: pelkät yksinpelit eivät anna voitto-%:ia', soloOnly.competitiveGames === 0 && soloOnly.gamesWon === 0 && soloOnly.winPercentage === 0);
  check('Tilastot: MPR ja paras kierros', stats.roundsPlayed > 0 && stats.mpr > 0 && stats.bestRoundMarks >= 3 && stats.totalMarks > 0);
  check('Tilastot: paras peli on vähimmät tikat', stats.bestGameDarts !== null && stats.bestGameDarts <= 8);
  const none = computeCricketStats([], 'a');
  check('Tilastot ilman pelejä ovat nollia', none.gamesPlayed === 0 && none.mpr === 0 && none.bestGameDarts === null);

  // Tallennus
  StorageService.saveActiveCricket(w);
  check('Keskeneräinen Cricket tallentuu', StorageService.getActiveCricket()?.id === 'w1');
  StorageService.saveActiveCricket(null);
  StorageService.saveCompletedCricket(w);
  check('Päättynyt Cricket tallentuu historiaan, ei otteluhistoriaan', StorageService.getCricketHistory().some((g) => g.id === 'w1') && StorageService.getMatchHistory().every((x) => x.id !== 'w1'));
  StorageService.clearHistory();
  check('Historian tyhjennys tyhjentää Cricket-historian', StorageService.getCricketHistory().length === 0);

  return { allPassed: results.every((r) => r.passed), results };
}
