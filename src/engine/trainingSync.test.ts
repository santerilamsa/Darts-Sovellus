// Yksikkötestit harjoitusten pilvisynkronoinnille (ajetaan npm test -komennolla).
import type { AtcState, Bobs27State, Checkout121State, TrainingSession } from '../types/darts';
import { StorageService } from './storage';
import {
  MAX_TRAINING_BYTES,
  TRAINING_GAME_IDS,
  flushPendingTraining,
  isCloudTraining,
  mergeTraining,
  queueMissingTraining,
  queueTrainingUpload,
  toCloudTraining
} from './trainingSync';

export interface TrainingSyncTestResult {
  name: string;
  passed: boolean;
}

export async function runTrainingSyncTests(): Promise<{ allPassed: boolean; results: TrainingSyncTestResult[] }> {
  const results: TrainingSyncTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const atc = (id: string, playerId: string, createdAt = 1, extra: Partial<AtcState> = {}): AtcState => ({
    id, game: 'atc', playerId, playerName: 'Testaaja', includeBull: false, darts: [true, false],
    isFinished: true, createdAt, updatedAt: createdAt, ...extra
  });
  const sent: string[] = [];
  const ok = async (s: TrainingSession) => void sent.push(s.id);
  const fail = async () => {
    throw new Error('offline');
  };

  // Mikä kuuluu pilveen
  check('Päättynyt oma peli kuuluu pilveen', isCloudTraining(atc('a1', 'u1'), 'u1'));
  check('Keskeneräinen peli ei kuulu pilveen', !isCloudTraining(atc('a1', 'u1', 1, { isFinished: false }), 'u1'));
  check('Kaverin tai toisen tilin peli ei kuulu pilveen', !isCloudTraining(atc('a1', 'friend_1'), 'u1'));
  check('Esimerkkidata ei kuulu pilveen', !isCloudTraining(atc('demo_a1', 'u1'), 'u1'));
  check('Tuntematon pelityyppi ei kuulu pilveen', !isCloudTraining({ ...atc('a1', 'u1'), game: 'muu' } as unknown as TrainingSession, 'u1'));
  check('Kaikki kahdeksan pelityyppiä on lueteltu', TRAINING_GAME_IDS.length === 8 && new Set(TRAINING_GAME_IDS).size === 8);

  // Dokumentin koko: pisimmätkin pelit (sääntöjen ylärajat) jäävät reilusti alle 1 MiB:n ja omaan rajaan
  const longAtc = atc('big1', 'u1', 1, { darts: Array.from({ length: 3000 }, (_, i) => i % 2 === 0) });
  const longRounds = Array.from({ length: 200 }, () => ({ target: 20, darts: [true, false, true], hits: 2, delta: 80, scoreAfter: 1000 }));
  const longBobs = { ...atc('big2', 'u1'), game: 'bobs27', includeBull: true, score: 27, rounds: longRounds, currentDarts: [] } as unknown as Bobs27State;
  const longAttempts = Array.from({ length: 500 }, () => ({ target: 121, success: false, darts: 3 }));
  const long121 = { ...atc('big3', 'u1'), game: 'checkout121', target: 121, attempts: longAttempts } as unknown as Checkout121State;
  check(
    'Pisimmät sallitut pelit mahtuvat dokumenttirajaan',
    [longAtc, longBobs, long121].every((s) => JSON.stringify(s).length < MAX_TRAINING_BYTES / 2 && isCloudTraining(s, 'u1'))
  );
  check('Liian suuri peli jää pois pilvestä', !isCloudTraining(atc('big4', 'u1', 1, { darts: Array.from({ length: 150_000 }, () => true) }), 'u1'));

  check('Pilvimuodosta puuttuvat undefined-kentät', !('hits' in toCloudTraining(atc('a1', 'u1', 1, { hits: undefined }))));

  // Yhdistäminen
  const merged = mergeTraining([atc('a1', 'u1', 2), atc('a2', 'u1', 1)], [atc('a1', 'u1', 2, { playerName: 'Pilvi' }), atc('a3', 'u1', 3)]);
  check(
    'Yhdistäminen poistaa tuplat (aiempi voittaa) ja järjestää uusimmasta',
    merged.map((s) => s.id).join() === 'a3,a1,a2' && merged[1].playerName === 'Testaaja'
  );

  // Lähetysjono
  StorageService.clearHistory();
  StorageService.saveTrainingHistory([atc('a1', 'u1'), atc('demo_a2', 'u1'), atc('a3', 'friend_1')]);
  StorageService.getTrainingHistory().forEach((s) => queueTrainingUpload('u1', s));
  queueTrainingUpload('u1', atc('a1', 'u1'));
  check('Jonoon tulee vain pilveen kuuluva peli, kerran', StorageService.getPendingTraining('u1').join() === 'a1');

  await flushPendingTraining('u1', fail);
  check('Epäonnistunut lähetys pitää pelin jonossa', StorageService.getPendingTraining('u1').join() === 'a1');
  await flushPendingTraining('u1', ok);
  check('Onnistunut lähetys poistaa pelin jonosta', StorageService.getPendingTraining('u1').length === 0 && sent.join() === 'a1');

  StorageService.addPendingTraining('u1', 'poistettu');
  await flushPendingTraining('u1', ok);
  check('Historiasta poistettu peli pudotetaan jonosta lähettämättä', StorageService.getPendingTraining('u1').length === 0 && sent.length === 1);

  queueTrainingUpload('u1', atc('a1', 'u1'));
  check('Jonot ovat käyttäjäkohtaisia', StorageService.getPendingTraining('u2').length === 0);
  StorageService.clearHistory('u1');
  check('Historian tyhjennys tyhjentää käyttäjän jonon', StorageService.getPendingTraining('u1').length === 0);

  StorageService.saveTrainingHistory([atc('b1', 'u3')]);
  queueTrainingUpload('u3', atc('b1', 'u3'));
  queueTrainingUpload('u4', atc('b2', 'u4'));
  StorageService.removeAccountData('u3');
  check('Tilin poisto tyhjentää vain tilin oman jonon', StorageService.getPendingTraining('u3').length === 0 && StorageService.getPendingTraining('u4').length === 1);
  StorageService.clearHistory();

  // Ensimmäinen synkronointi: laitteella jo olleet pelit jonoon kerran, pilvessä olevia ei
  StorageService.saveTrainingHistory([atc('c1', 'u5'), atc('c2', 'u5'), atc('c3', 'u5')]);
  queueMissingTraining('u5', [atc('c2', 'u5')]);
  check('Täydennys jonottaa vain pilvestä puuttuvat', StorageService.getPendingTraining('u5').join() === 'c1,c3');
  StorageService.removePendingTraining('u5', 'c1');
  queueMissingTraining('u5', []);
  check('Täydennys tehdään vain kerran', StorageService.getPendingTraining('u5').join() === 'c3');

  // Uloskirjautuminen ei hävitä lähettämätöntä harjoitusta
  StorageService.clearUserData();
  check(
    'Uloskirjautuminen säilyttää lähettämättömän harjoituksen ja jonon',
    StorageService.getTrainingHistory().some((s) => s.id === 'c3') && StorageService.getPendingTraining('u5').join() === 'c3'
  );
  StorageService.clearHistory();

  return { allPassed: results.every((r) => r.passed), results };
}
