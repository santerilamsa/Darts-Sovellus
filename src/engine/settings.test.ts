/** @file Tests defines defaults and validates settings loaded from storage or forms. Code provenance requires author verification. */

// [A] Yksikkötestit asetusten puhdistukselle (ajetaan npm test -komennolla).
import { sanitizeSettings, resolvePreferredDoubles, deviceSettings, DEFAULT_SETTINGS } from './settings';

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
  check('Reittivaihtoehtoja enintään kolme', sanitizeSettings({ checkoutAlternatives: 3 }).checkoutAlternatives === 3 &&
    sanitizeSettings({ checkoutAlternatives: 9 }).checkoutAlternatives === 3);
  check('Desimaali pyöristetään', sanitizeSettings({ leaderboardSize: 12.6 }).leaderboardSize === 13);
  check('Numeroteksti muutetaan luvuksi', sanitizeSettings({ leaderboardSize: '15' }).leaderboardSize === 15);
  check('Graafin pituus rajataan', sanitizeSettings({ chartLengths: { legAverage: 1000 } }).chartLengths.legAverage === 50);
  check('Harjoitusgraafin oletuspituus', sanitizeSettings({}).chartLengths.training === 20);
  check('Puuttuva graafin pituus saa oletuksen', sanitizeSettings({ chartLengths: { legAverage: 20 } }).chartLengths.firstDart === 10);
  check('Ääni ei muutu tekstistä', sanitizeSettings({ soundEnabled: 'false' }).soundEnabled === true);
  check('Ylimääräiset kentät pudotetaan', !('isAdmin' in sanitizeSettings({ isAdmin: true })));
  check('Suosikkituplat säilyvät järjestyksessä', same(sanitizeSettings({ preferredDoubles: [16, 20, 8] }).preferredDoubles, [16, 20, 8]));
  check('Vanha yksittäinen suosikkitupla siirtyy listaan', same(sanitizeSettings({ preferredDouble: 16 }).preferredDoubles, [16]));
  check('Vanha suosikkitupla tekstinä muutetaan luvuksi', same(sanitizeSettings({ preferredDouble: '8' }).preferredDoubles, [8]));
  check('Tyhjä lista ohittaa vanhan kentän', same(sanitizeSettings({ preferredDoubles: [], preferredDouble: 16 }).preferredDoubles, []));
  check('Puuttuva suosikkitupla on tyhjä lista', same(sanitizeSettings({}).preferredDoubles, []));
  check('Kelvottomat ja toistuvat suosikit pudotetaan',
    same(sanitizeSettings({ preferredDoubles: [21, 0, -4, 'abc', 7.5, NaN, null, 10, 10] }).preferredDoubles, [10]));
  check('Bull kelpaa suosikiksi', same(sanitizeSettings({ preferredDoubles: [25, 16] }).preferredDoubles, [25, 16]));
  check('Suosikkeja enintään kolme', same(sanitizeSettings({ preferredDoubles: [1, 2, 3, 4, 5] }).preferredDoubles, [1, 2, 3]));
  check('Suosikit säilyvät toisen sanitoinnin läpi (tallennus + luku)',
    same(sanitizeSettings(sanitizeSettings({ preferredDoubles: [20, 16] })).preferredDoubles, [20, 16]));
  check('Ottelun suosikit ohittavat asetukset', same(resolvePreferredDoubles({ preferredDoubles: [8] }, [16]), [8]));
  check('Ottelussa tyhjä lista = ei suosikkia', same(resolvePreferredDoubles({ preferredDoubles: [] }, [16]), []));
  check('Vanhan ottelun yksittäinen suosikki toimii', same(resolvePreferredDoubles({ preferredDouble: 12 }, [16]), [12]) &&
    same(resolvePreferredDoubles({ preferredDouble: null }, [16]), []));
  check('Ilman ottelukohtaista valintaa käytetään asetuksia', same(resolvePreferredDoubles({}, [16, 20]), [16, 20]));
  const previousUser = sanitizeSettings({
    language: 'en', theme: 'light', soundEnabled: false, hapticsEnabled: false,
    preferredDoubles: [16], defaultMode: 301, leaderboardSize: 50
  });
  check('Käyttäjän vaihtuessa vain laitteen asetukset säilyvät', same(
    deviceSettings(previousUser),
    { ...DEFAULT_SETTINGS, language: 'en', theme: 'light', soundEnabled: false, hapticsEnabled: false }
  ));

  return { allPassed: results.every((r) => r.passed), results };
}
