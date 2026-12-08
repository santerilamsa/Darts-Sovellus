// [AI] Yksikkötestit pilvilähetysjonolle (ajetaan npm test -komennolla).
import { flushPendingUploads, mergeMatches, queueMatchUpload, queueMissingLongMatches } from './cloudSync';
import { StorageService } from './storage';
import { initializeMatch } from './scoring';
import { Player } from '../types/darts';

export interface CloudSyncTestResult {
  name: string;
  passed: boolean;
}

export async function runCloudSyncTests(): Promise<{ allPassed: boolean; results: CloudSyncTestResult[] }> {
  const results: CloudSyncTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const player: Player = { id: 'u1', name: 'Testaaja', isGuest: false, avatarColor: '#00C896' };
  const match = { ...initializeMatch([player], 501, 'double_out', 1, 1, 'solo'), id: 'm1', isFinished: true };
  const practice = { ...match, id: 'm2', practice: true };
  const sent: string[] = [];
  const ok = async (m: { id: string }) => void sent.push(m.id);
  const fail = async () => {
    throw new Error('offline');
  };

  StorageService.clearHistory();
  StorageService.saveMatchHistory([match, practice]);
  queueMatchUpload('u1', match);
  queueMatchUpload('u1', match);
  queueMatchUpload('u1', practice);
  check('Jonoon tulee vain pilveen kuuluva ottelu, kerran', StorageService.getPendingUploads('u1').join() === 'm1');

  // Vastaus, joka ei koskaan tule (ei verkkoa): ottelu pysyy jonossa.
  void flushPendingUploads('u1', () => new Promise<void>(() => {}));
  check('Kesken jäänyt lähetys pitää ottelun jonossa', StorageService.getPendingUploads('u1').join() === 'm1');
  await flushPendingUploads('u1', ok);
  check('Käynnissä olevaa lähetystä ei aloiteta uudelleen', sent.length === 0);

  // Toinen käyttäjä, jotta edellinen roikkuva lähetys ei vaikuta.
  queueMatchUpload('u2', match);
  await flushPendingUploads('u2', fail);
  check('Epäonnistunut lähetys pitää ottelun jonossa', StorageService.getPendingUploads('u2').join() === 'm1');
  await flushPendingUploads('u2', ok);
  check('Onnistunut lähetys poistaa ottelun jonosta', StorageService.getPendingUploads('u2').length === 0 && sent.join() === 'm1');

  queueMatchUpload('u3', match);
  check('Jonot ovat käyttäjäkohtaisia', StorageService.getPendingUploads('u4').length === 0);
  StorageService.clearHistory();
  check('Historian tyhjennys tyhjentää jonon', StorageService.getPendingUploads('u3').length === 0);

  const local = { ...match, createdAt: 2, mode: 301 };
  const cloud = [{ ...match, createdAt: 2 }, { ...match, id: 'm3', createdAt: 3 }];
  const merged = mergeMatches([local], cloud);
  check(
    'Yhdistäminen poistaa tuplat (aiempi voittaa) ja järjestää uusimmasta',
    merged.map((m) => m.id).join() === 'm3,m1' && merged[1].mode === 301
  );

  // Uloskirjautuminen ei saa hävittää lähettämätöntä ottelua.
  StorageService.saveMatchHistory([match]);
  queueMatchUpload('u5', match);
  StorageService.clearUserData();
  StorageService.clearUserData();
  check(
    'Lähettämätön ottelu säilyy uloskirjautuessa',
    StorageService.getMatchHistory().length === 0 && StorageService.getStashedMatches('u5').map((m) => m.id).join() === 'm1'
  );
  StorageService.clearHistory('u6');
  check('Toisen käyttäjän historian tyhjennys ei poista talteen otettua', StorageService.getStashedMatches('u5').length === 1);
  sent.length = 0;
  await flushPendingUploads('u5', ok);
  check('Talteen otettu ottelu lähetetään ja poistuu jonosta', sent.join() === 'm1' && StorageService.getPendingUploads('u5').length === 0);

  const long701 = { ...match, id: 'm7', mode: 701 };
  const long1001 = { ...match, id: 'm10', mode: 1001 };
  StorageService.saveMatchHistory([long701, long1001]);
  queueMissingLongMatches('u1', [long1001]);
  check('Pilvestä puuttuva 701-ottelu lisätään jonoon', StorageService.getPendingUploads('u1').join() === 'm7');
  StorageService.removePendingUpload('u1', 'm7');
  queueMissingLongMatches('u1', []);
  check('Vanhat 701/1001-ottelut lisätään vain kerran', StorageService.getPendingUploads('u1').length === 0);
  StorageService.clearHistory();

  return { allPassed: results.every((r) => r.passed), results };
}
