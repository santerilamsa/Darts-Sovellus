/** @file Näytön pitäminen päällä (Screen Wake Lock). Selaimen rajapinnat annetaan parametreina, jotta logiikan voi testata. */

export interface ScreenLock {
  readonly released: boolean;
  release(): Promise<void>;
}

export interface ScreenLockApi {
  request(type: 'screen'): Promise<ScreenLock>;
}

export type VisibilityDocument = Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;

/**
 * Pyytää näytön lukon ja pyytää sen uudelleen aina, kun välilehti palaa näkyviin, koska selain
 * vapauttaa lukon taustalle siirryttäessä. Palauttaa funktion, joka vapauttaa lukon lopullisesti.
 * Puuttuva tuki tai hylätty pyyntö (esim. virransäästö) ohitetaan: peli toimii ilmankin.
 */
export function keepScreenAwake(api: ScreenLockApi | undefined, doc: VisibilityDocument): () => void {
  if (!api) return () => {};

  let stopped = false;
  let lock: ScreenLock | null = null;

  const acquire = async () => {
    if (stopped || doc.visibilityState !== 'visible' || (lock && !lock.released)) return;
    try {
      const next = await api.request('screen');
      // Näkymä ehti sulkeutua pyynnön aikana: lukko ei saa jäädä voimaan.
      if (stopped) await next.release();
      else lock = next;
    } catch {
      // Uusi yritys tehdään, kun välilehti seuraavan kerran palaa näkyviin.
    }
  };

  // Pyynnöt ketjutetaan: peräkkäiset näkyvyystapahtumat eivät saa jättää ylimääräistä lukkoa päälle.
  let queue = acquire();
  const onVisibilityChange = () => {
    queue = queue.then(acquire);
  };
  doc.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    stopped = true;
    doc.removeEventListener('visibilitychange', onVisibilityChange);
    lock?.release().catch(() => {});
    lock = null;
  };
}
