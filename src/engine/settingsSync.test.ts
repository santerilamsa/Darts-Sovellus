// Yksikkötestit asetusten pilvisynkronoinnille (ajetaan npm test -komennolla).
import { SettingsSync } from './settingsSync';
import { DEFAULT_SETTINGS } from './settings';
import type { AppSettings } from '../types/darts';

export interface SettingsSyncTestResult {
  name: string;
  passed: boolean;
}

export async function runSettingsSyncTests(): Promise<{ allPassed: boolean; results: SettingsSyncTestResult[] }> {
  const results: SettingsSyncTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  let cloud: AppSettings | null = { ...DEFAULT_SETTINGS, preferredDoubles: [16], leaderboardSize: 25 };
  let online = false;
  let saved: AppSettings[] = [];
  let local: AppSettings = DEFAULT_SETTINGS;
  const sync = new SettingsSync(
    async () => {
      if (!online) throw new Error('offline');
      return cloud;
    },
    async (_uid, s) => void saved.push(s)
  );
  const run = (uid = 'u1') => sync.sync(uid, () => local, (s) => (local = s)).catch(() => undefined);
  const change = (patch: Partial<AppSettings>) => {
    const next = { ...local, ...patch };
    sync.markChanged(local, next);
    local = next;
  };

  sync.reset('u1');
  await run();
  change({ soundEnabled: false });
  await run();
  check('Epäonnistuneen haun jälkeinen muutos ei kirjoita pilveen', saved.length === 0);

  online = true;
  await run();
  check(
    'Onnistunut haku säilyttää pilven asetukset ja lisää vain muutetut',
    saved.length === 1 && saved[0].preferredDoubles.join() === '16' && saved[0].leaderboardSize === 25 && !saved[0].soundEnabled
  );
  check('Yhdistetyt asetukset otetaan käyttöön', local.leaderboardSize === 25 && !local.soundEnabled);

  change({ leaderboardSize: 50 });
  await run();
  check('Luvun jälkeen muutos tallennetaan suoraan', saved.length === 2 && saved[1].leaderboardSize === 50);

  saved = [];
  sync.reset('u2');
  local = DEFAULT_SETTINGS;
  await run('u2');
  check('Uudella kirjautumisella pilvi luetaan, ei kirjoiteta', saved.length === 0 && local.leaderboardSize === 25);
  await run('u1');
  check('Edellisen tilin viivästetty tallennus ohitetaan', saved.length === 0);

  cloud = null;
  sync.reset('u3');
  await run('u3');
  check('Tyhjään pilveen tallennetaan selaimen asetukset', saved.length === 1);

  return { allPassed: results.every((r) => r.passed), results };
}
