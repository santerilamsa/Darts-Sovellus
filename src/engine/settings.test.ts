/** @file Tests defines defaults and validates settings loaded from storage or forms. Code provenance requires author verification. */

// [A] Yksikkötestit asetusten puhdistukselle (ajetaan npm test -komennolla).
import { sanitizeSettings, DEFAULT_SETTINGS } from './settings';

export interface SettingsTestResult {
  name: string;
  passed: boolean;
}

/** Runs the test cases and returns individual results and overall status.  @remarks Code provenance requires author verification. */
export function runSettingsTests(): { allPassed: boolean; results: SettingsTestResult[] } {
  const results: SettingsTestResult[] = [];
  /** Records whether the named test condition passed.  @remarks Code provenance requires author verification. */
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  /** Compares serialized test values for structural equality.  @remarks Code provenance requires author verification. */
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  check('Tyhjä syöte palauttaa oletukset', same(sanitizeSettings(undefined), DEFAULT_SETTINGS));
  check('Vanha tallenne ilman uusia kenttiä saa oletukset', same(
    sanitizeSettings({ language: 'en', soundEnabled: false }),
    { ...DEFAULT_SETTINGS, language: 'en', soundEnabled: false }
  ));
  check('Kelvollinen teema säilyy', sanitizeSettings({ theme: 'light' }).theme === 'light');
  check('Tuntematon teema -> tumma', sanitizeSettings({ theme: 'pink' }).theme === 'dark');
  check('Tuntematon kieli -> suomi', sanitizeSettings({ language: 'sv' }).language === 'fi');
  check('Liian suuri tulostaulu rajataan maksimiin', sanitizeSettings({ leaderboardSize: 9999 }).leaderboardSize === 100);
  check('Negatiivinen reittimäärä rajataan nollaan', sanitizeSettings({ checkoutAlternatives: -3 }).checkoutAlternatives === 0);
  check('Desimaali pyöristetään', sanitizeSettings({ leaderboardSize: 12.6 }).leaderboardSize === 13);
  check('Numeroteksti muutetaan luvuksi', sanitizeSettings({ leaderboardSize: '15' }).leaderboardSize === 15);
  check('Graafin pituus rajataan', sanitizeSettings({ chartLengths: { legAverage: 1000 } }).chartLengths.legAverage === 50);
  check('Puuttuva graafin pituus saa oletuksen', sanitizeSettings({ chartLengths: { legAverage: 20 } }).chartLengths.firstDart === 10);
  check('Ääni ei muutu tekstistä', sanitizeSettings({ soundEnabled: 'false' }).soundEnabled === true);
  check('Ylimääräiset kentät pudotetaan', !('isAdmin' in sanitizeSettings({ isAdmin: true })));
  check('Suosikkitupla säilyy', sanitizeSettings({ preferredDouble: 16 }).preferredDouble === 16);
  check('Suosikkitupla tekstinä muutetaan luvuksi', sanitizeSettings({ preferredDouble: '8' }).preferredDouble === 8);
  check('Puuttuva suosikkitupla on null', sanitizeSettings({}).preferredDouble === null);
  check('Kelvoton suosikkitupla (21, 0, teksti, desimaali) -> null',
    [21, 0, -4, 'abc', 7.5, NaN].every((v) => sanitizeSettings({ preferredDouble: v }).preferredDouble === null));
  check('Suosikkitupla säilyy toisen sanitoinnin läpi (tallennus + luku)',
    sanitizeSettings(sanitizeSettings({ preferredDouble: 20 })).preferredDouble === 20);

  return { allPassed: results.every((r) => r.passed), results };
}
