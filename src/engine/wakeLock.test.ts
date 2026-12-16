// Yksikkötestit näytön lukolle (ajetaan npm test -komennolla).
import { keepScreenAwake, ScreenLock, VisibilityDocument } from './wakeLock';

export interface WakeLockTestResult {
  name: string;
  passed: boolean;
}

export async function runWakeLockTests(): Promise<{ allPassed: boolean; results: WakeLockTestResult[] }> {
  const results: WakeLockTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  // Odottaa, että ketjutetut pyynnöt ehtivät valmistua.
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  /** Keksitty selain: näkyvyyden voi vaihtaa, ja taustalle siirtyminen vapauttaa lukot kuten oikeasti. */
  const browser = () => {
    const locks: (ScreenLock & { released: boolean })[] = [];
    let listeners: (() => void)[] = [];
    let visibility: DocumentVisibilityState = 'visible';
    let reject = false;
    const api = {
      request: async () => {
        if (reject) throw new Error('NotAllowedError');
        const lock = {
          released: false,
          release: async () => {
            lock.released = true;
          }
        };
        locks.push(lock);
        return lock;
      }
    };
    const doc = {
      get visibilityState() {
        return visibility;
      },
      addEventListener: (_: string, fn: () => void) => void listeners.push(fn),
      removeEventListener: (_: string, fn: () => void) => void (listeners = listeners.filter((l) => l !== fn))
    } as unknown as VisibilityDocument;
    return {
      api,
      doc,
      held: () => locks.filter((l) => !l.released).length,
      requested: () => locks.length,
      listeners: () => listeners.length,
      reject: (value: boolean) => void (reject = value),
      show: (value: DocumentVisibilityState) => {
        visibility = value;
        if (value === 'hidden') locks.forEach((l) => (l.released = true));
        listeners.forEach((fn) => fn());
      }
    };
  };

  let b = browser();
  let stop = keepScreenAwake(b.api, b.doc);
  await flush();
  check('Lukko pyydetään heti', b.held() === 1);
  b.show('visible');
  await flush();
  check('Voimassa olevaa lukkoa ei pyydetä toiseen kertaan', b.requested() === 1);
  b.show('hidden');
  await flush();
  check('Taustalla ei pyydetä uutta lukkoa', b.requested() === 1);
  b.show('visible');
  b.show('visible');
  await flush();
  check('Näkyviin palattaessa pyydetään yksi uusi lukko', b.requested() === 2 && b.held() === 1);
  stop();
  await flush();
  check('Poistuttaessa lukko ja kuuntelija vapautetaan', b.held() === 0 && b.listeners() === 0);

  b = browser();
  stop = keepScreenAwake(b.api, b.doc);
  stop();
  await flush();
  check('Pyynnön aikana suljettu näkymä ei jätä lukkoa päälle', b.requested() === 1 && b.held() === 0);

  b = browser();
  b.reject(true);
  stop = keepScreenAwake(b.api, b.doc);
  await flush();
  check('Hylätty pyyntö ei kaada', b.held() === 0);
  b.reject(false);
  b.show('visible');
  await flush();
  check('Hylkäyksen jälkeen yritetään uudelleen näkyviin palattaessa', b.held() === 1);
  stop();

  b = browser();
  keepScreenAwake(undefined, b.doc)();
  check('Selain ilman tukea ohitetaan', b.listeners() === 0);

  return { allPassed: results.every((r) => r.passed), results };
}
