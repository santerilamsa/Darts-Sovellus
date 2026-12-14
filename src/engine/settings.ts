/** @file Defines defaults and validates settings loaded from storage or forms. Code provenance requires author verification. */

// [A] Käyttäjän asetusten oletusarvot, sallitut rajat ja puhdistus.
// Puhdasta logiikkaa ilman Firebasea tai selainta, joten tämän voi testata suoraan.
import { AppSettings, ChartLengths, FinishRule, GameMode, MatchState } from '../types/darts';

/** Suosikkituplien enimmäismäärä. */
export const MAX_PREFERRED_DOUBLES = 3;

/** Bull suosikkituplana (lopetus 50). */
export const BULL_DOUBLE = 25;

/** Suosikkituplan nimi: D1-D20 tai Bull. */
export function preferredDoubleLabel(double: number): string {
  return double === BULL_DOUBLE ? 'Bull' : `D${double}`;
}

// [A] Numeeristen asetusten sallitut rajat. Käyttöliittymä ja puhdistus käyttävät samoja arvoja.
export const SETTINGS_LIMITS = {
  chartLength: { min: 3, max: 50 },
  checkoutAlternatives: { min: 0, max: 3 },
  leaderboardSize: { min: 3, max: 100 },
  setsOrLegs: { min: 1, max: 11 }
} as const;

export const DEFAULT_CHART_LENGTHS: ChartLengths = {
  firstDart: 10,
  firstThreeDarts: 10,
  legAverage: 10,
  checkoutDarts: 10,
  checkoutRate: 10,
  training: 20
};

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'fi',
  soundEnabled: true,
  defaultMode: 501,
  defaultFinishRule: 'double_out',
  defaultSetsToWin: 1,
  defaultLegsToWin: 2,
  hapticsEnabled: true,
  celebrationsEnabled: true,
  theme: 'dark',
  checkoutAlternatives: 1,
  leaderboardSize: 10,
  chartLengths: DEFAULT_CHART_LENGTHS,
  preferredDoubles: [] // ei suosikkituplia
};

const GAME_MODES: GameMode[] = [101, 301, 501, 701, 1001];
const FINISH_RULES: FinishRule[] = ['double_out', 'master_out', 'straight_out'];

// [A] Muuttaa arvon kokonaisluvuksi rajojen sisälle. Kelvoton arvo -> oletus.
export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (value === null || value === undefined || value === '') return fallback;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Accepts a boolean value or returns the supplied fallback.  @remarks Code provenance requires author verification. */
function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Accepts a value from the allowed options or returns the fallback.  @remarks Code provenance requires author verification. */
function oneOf<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/**
 * [A] Muuttaa minkä tahansa syötteen (selaimen muisti, Firestore, lomake) kelvollisiksi asetuksiksi.
 * Puuttuvat kentät saavat oletusarvon, liian isot/pienet luvut rajataan ja ylimääräiset kentät pudotetaan.
 */
export function sanitizeSettings(raw: unknown): AppSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const D = DEFAULT_SETTINGS;
  const L = SETTINGS_LIMITS;
  const charts = (r.chartLengths && typeof r.chartLengths === 'object' ? r.chartLengths : {}) as Record<string, unknown>;
  /** Validates one chart length against its bounds and default.  @remarks Code provenance requires author verification. */
  const chart = (key: keyof ChartLengths) =>
    clampInt(charts[key], L.chartLength.min, L.chartLength.max, DEFAULT_CHART_LENGTHS[key]);

  return {
    language: oneOf(r.language, ['fi', 'en'] as const, D.language),
    soundEnabled: bool(r.soundEnabled, D.soundEnabled),
    defaultMode: oneOf(Number(r.defaultMode) as GameMode, GAME_MODES, D.defaultMode),
    defaultFinishRule: oneOf(r.defaultFinishRule, FINISH_RULES, D.defaultFinishRule),
    defaultSetsToWin: clampInt(r.defaultSetsToWin, L.setsOrLegs.min, L.setsOrLegs.max, D.defaultSetsToWin),
    defaultLegsToWin: clampInt(r.defaultLegsToWin, L.setsOrLegs.min, L.setsOrLegs.max, D.defaultLegsToWin),
    hapticsEnabled: bool(r.hapticsEnabled, D.hapticsEnabled),
    celebrationsEnabled: bool(r.celebrationsEnabled, D.celebrationsEnabled ?? true),
    theme: oneOf(r.theme, ['dark', 'light'] as const, D.theme),
    checkoutAlternatives: clampInt(
      r.checkoutAlternatives,
      L.checkoutAlternatives.min,
      L.checkoutAlternatives.max,
      D.checkoutAlternatives
    ),
    leaderboardSize: clampInt(r.leaderboardSize, L.leaderboardSize.min, L.leaderboardSize.max, D.leaderboardSize),
    chartLengths: {
      firstDart: chart('firstDart'),
      firstThreeDarts: chart('firstThreeDarts'),
      legAverage: chart('legAverage'),
      checkoutDarts: chart('checkoutDarts'),
      checkoutRate: chart('checkoutRate'),
      training: chart('training')
    },
    // Vanha tallenne sisältää vain yksittäisen preferredDouble-kentän.
    preferredDoubles: sanitizePreferredDoubles(r.preferredDoubles ?? [r.preferredDouble])
  };
}

/**
 * Asetukset, jotka jäävät laitteelle, kun käyttäjä kirjautuu ulos tai vaihtuu: vain kieli, teema, äänet ja värinä.
 * Muut (suosikkituplat, oletuspeli ym.) ovat tilikohtaisia, eivätkä saa siirtyä seuraavan käyttäjän tilille.
 */
export function deviceSettings(s: AppSettings): AppSettings {
  return {
    ...DEFAULT_SETTINGS,
    language: s.language,
    theme: s.theme,
    soundEnabled: s.soundEnabled,
    hapticsEnabled: s.hapticsEnabled
  };
}

/** Keeps unique favorite doubles 1-20 or 25 = Bull (numbers or numeric text) in priority order, up to the maximum. */
export function sanitizePreferredDoubles(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const doubles = value
    .map((v) => (typeof v === 'number' || typeof v === 'string' ? Number(v) : NaN))
    .filter((n) => Number.isInteger(n) && ((n >= 1 && n <= 20) || n === BULL_DOUBLE));
  return [...new Set(doubles)].slice(0, MAX_PREFERRED_DOUBLES);
}

/** Ottelulle valitut suosikkituplat ohittavat asetukset; ilman ottelukohtaista valintaa käytetään asetuksia. */
export function resolvePreferredDoubles(
  match: Pick<MatchState, 'preferredDoubles' | 'preferredDouble'>,
  fallback: readonly number[]
): number[] {
  if (match.preferredDoubles !== undefined) return sanitizePreferredDoubles(match.preferredDoubles);
  if (match.preferredDouble !== undefined) return sanitizePreferredDoubles([match.preferredDouble]);
  return [...fallback];
}
