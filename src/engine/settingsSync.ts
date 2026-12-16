/** @file Kirjautuneen käyttäjän asetusten pilvisynkronointi: pilveen kirjoitetaan vasta, kun sieltä on luettu. */
import type { AppSettings } from '../types/darts';

type SettingKey = keyof AppSettings;

/**
 * Asetukset tallennetaan aina kokonaisina. Jos pilviasetuksia ei ole vielä saatu luettua (haku kesken tai
 * epäonnistunut), selaimen asetukset voivat olla pelkkiä oletuksia, ja niiden tallennus hävittäisi käyttäjän
 * omat. Siksi ensin luetaan, ja pilven arvojen päälle otetaan vain ne kentät, jotka käyttäjä itse muutti.
 */
export class SettingsSync {
  private uid: string | null = null;
  private loaded = false;
  private changed = new Set<SettingKey>();

  constructor(
    private readonly fetchCloud: (uid: string) => Promise<AppSettings | null>,
    private readonly saveCloud: (uid: string, settings: AppSettings) => Promise<void>
  ) {}

  /** Kirjautumistila vaihtui: edellisen tilin muutokset eivät kuulu seuraavalle. */
  reset(uid: string | null): void {
    this.uid = uid;
    this.loaded = false;
    this.changed = new Set();
  }

  /** Kirjaa käyttäjän muuttamat kentät. */
  markChanged(previous: AppSettings, next: AppSettings): void {
    for (const key of Object.keys(next) as SettingKey[]) {
      if (JSON.stringify(previous[key]) !== JSON.stringify(next[key])) this.changed.add(key);
    }
  }

  /**
   * Lukee pilviasetukset (kerran) tai tallentaa selaimen asetukset, jos luku on jo tehty.
   * Haun virhe heitetään eteenpäin, eikä pilveen silloin kirjoiteta mitään.
   */
  async sync(uid: string, getLocal: () => AppSettings, apply: (settings: AppSettings) => void): Promise<void> {
    if (uid !== this.uid) return;
    if (this.loaded) {
      await this.saveCloud(uid, getLocal());
      return;
    }
    const cloud = await this.fetchCloud(uid);
    if (uid !== this.uid) return;
    const local = getLocal();
    const merged: AppSettings = cloud
      ? { ...cloud, ...Object.fromEntries([...this.changed].map((key) => [key, local[key]])) }
      : local;
    this.loaded = true;
    if (cloud) apply(merged);
    if (!cloud || this.changed.size > 0) await this.saveCloud(uid, merged);
  }
}
