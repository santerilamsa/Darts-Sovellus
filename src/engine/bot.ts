/**
 * @file Bottivastustaja x01- ja Cricket-peleihin. Tikka simuloidaan taulun oikealla geometrialla:
 * botti tähtää kohteen keskelle, ja osumakohta poikkeaa siitä normaalijakauman mukaan (hajonta riippuu tasosta).
 * Puhtaat funktiot; satunnaisluvut annetaan parametrina, joten testit voivat käyttää siemenellistä generaattoria.
 */

import { BotLevel, CricketDart, CricketState, DartThrow, MatchState } from '../types/darts';
import { awaitsDoubleIn, createDartThrow } from './scoring';
import { getCheckoutRoute } from './checkouts';
import { CRICKET_MARKS_TO_CLOSE, CRICKET_NUMBERS, isCutThroat } from './cricket';

export type Random = () => number;

/** Taitotasot helpoimmasta vaikeimpaan. sigma = osumakohdan keskihajonta millimetreinä kumpaankin suuntaan. */
export const BOT_LEVELS: { level: BotLevel; nameFi: string; nameEn: string; average: number; sigma: number }[] = [
  { level: 'beginner', nameFi: 'Aloittelija', nameEn: 'Beginner', average: 35, sigma: 24 },
  { level: 'casual', nameFi: 'Harrastaja', nameEn: 'Casual', average: 48, sigma: 16.5 },
  { level: 'club', nameFi: 'Klubipelaaja', nameEn: 'Club player', average: 65, sigma: 12.2 },
  { level: 'pro', nameFi: 'Mestari', nameEn: 'Pro', average: 85, sigma: 8.4 }
];

export const botLevelInfo = (level: BotLevel) => BOT_LEVELS.find((l) => l.level === level) ?? BOT_LEVELS[1];

/** Botin nimi tason mukaan, esim. "Botti (Harrastaja)". */
export const botName = (level: BotLevel, isFi: boolean): string =>
  isFi ? `Botti (${botLevelInfo(level).nameFi})` : `Bot (${botLevelInfo(level).nameEn})`;

// Taulun mitat (mm, keskipisteestä) ja numerojärjestys myötäpäivään ylhäältä alkaen.
const R_INNER_BULL = 6.35;
const R_OUTER_BULL = 15.9;
const R_TRIPLE_IN = 99;
const R_TRIPLE_OUT = 107;
const R_DOUBLE_IN = 162;
const R_DOUBLE_OUT = 170;
const BOARD_ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

/** Tähtäyskohde: numero 1–20 tai 25 (Bull) ja kerroin (Bullissa 2 = sisempi). */
export interface Aim {
  sector: number;
  multiplier: 1 | 2 | 3;
}

/** Osuma: sector 0 = ohi taulun. */
export interface Hit {
  sector: number;
  multiplier: 1 | 2 | 3;
}

/** Normaalijakautunut satunnaisluku (Box–Muller). */
function gaussian(random: Random): number {
  let u = 0;
  while (u === 0) u = random();
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Kohteen keskipiste millimetreinä (x oikealle, y ylös). */
export function aimPoint(aim: Aim): { x: number; y: number } {
  if (aim.sector === 25) return { x: 0, y: aim.multiplier === 2 ? 0 : (R_INNER_BULL + R_OUTER_BULL) / 2 };
  const angle = ((90 - BOARD_ORDER.indexOf(aim.sector) * 18) * Math.PI) / 180;
  const r =
    aim.multiplier === 3
      ? (R_TRIPLE_IN + R_TRIPLE_OUT) / 2
      : aim.multiplier === 2
        ? (R_DOUBLE_IN + R_DOUBLE_OUT) / 2
        : (R_TRIPLE_OUT + R_DOUBLE_IN) / 2; // isompi yksöisalue
  return { x: r * Math.cos(angle), y: r * Math.sin(angle) };
}

/** Pisteen osuma taululla. */
export function hitAt(x: number, y: number): Hit {
  const r = Math.hypot(x, y);
  if (r <= R_INNER_BULL) return { sector: 25, multiplier: 2 };
  if (r <= R_OUTER_BULL) return { sector: 25, multiplier: 1 };
  if (r > R_DOUBLE_OUT) return { sector: 0, multiplier: 1 };
  // Kulma ylhäältä myötäpäivään; segmentti 20 on välillä -9°…9°.
  const deg = ((90 - (Math.atan2(y, x) * 180) / Math.PI) % 360 + 360 + 9) % 360;
  const sector = BOARD_ORDER[Math.floor(deg / 18) % 20];
  const multiplier = r >= R_DOUBLE_IN ? 2 : r >= R_TRIPLE_IN && r <= R_TRIPLE_OUT ? 3 : 1;
  return { sector, multiplier };
}

/** Heittää yhden tikan kohti tähtäyskohdetta. */
export function simulateDart(aim: Aim, level: BotLevel, random: Random = Math.random): Hit {
  const { sigma } = botLevelInfo(level);
  const p = aimPoint(aim);
  return hitAt(p.x + gaussian(random) * sigma, p.y + gaussian(random) * sigma);
}

/** Reittikoodi ('T20', 'D16', 'S5', 'Bull', '25') tähtäyskohteeksi. */
export function aimFromCode(code: string): Aim | null {
  if (code === 'Bull') return { sector: 25, multiplier: 2 };
  if (code === '25') return { sector: 25, multiplier: 1 };
  const m = /^([SDT])(\d{1,2})$/.exec(code);
  if (!m) return null;
  const n = Number(m[2]);
  if (n < 1 || n > 20) return null;
  return { sector: n, multiplier: m[1] === 'T' ? 3 : m[1] === 'D' ? 2 : 1 };
}

/** x01: mihin botti tähtää seuraavalla tikalla. */
export function chooseX01Aim(match: MatchState): Aim {
  const player = match.players[match.activePlayerIndex];
  const remaining = match.playerScores[player.id] ?? match.mode;
  if (awaitsDoubleIn(match, player.id)) return match.startRule === 'master_in' ? { sector: 20, multiplier: 3 } : { sector: 20, multiplier: 2 };
  const dartsLeft = 3 - match.currentTurnDarts.length;
  const route = getCheckoutRoute(remaining, dartsLeft, match.finishRule);
  const fromRoute = route?.darts[0] ? aimFromCode(route.darts[0]) : null;
  if (fromRoute) return fromRoute;
  if (remaining > 60) return { sector: 20, multiplier: 3 };
  // Ei reittiä (esim. jäljellä pariton pieni luku): heitä yksöinen, joka jättää parillisen.
  const single = Math.min(20, remaining % 2 === 1 ? 1 : Math.max(1, remaining - 32));
  return { sector: single, multiplier: 1 };
}

/** x01: botin seuraava tikka. */
export function botX01Dart(match: MatchState, level: BotLevel, random: Random = Math.random): DartThrow {
  const hit = simulateDart(chooseX01Aim(match), level, random);
  return hit.sector === 0 ? createDartThrow(0, 0) : createDartThrow(hit.sector, hit.multiplier);
}

/**
 * Cricket: mihin botti tähtää. Jos botti ei johda ja sillä on suljettu numero, jonka joku vastustaja on jättänyt auki,
 * se tekee pisteitä (Cut-Throat: pisteet menevät vastustajille, joten "johtaa" = vähiten pisteitä). Muuten se sulkee
 * suurimman avoimen numeron.
 */
export function chooseCricketAim(state: CricketState): Aim {
  const me = state.players[state.activePlayerIndex];
  const opponents = state.players.filter((p) => p.id !== me.id);
  const marks = (id: string, n: number) => state.marks[id]?.[n] ?? 0;
  const points = (id: string) => state.points[id] ?? 0;
  const aimFor = (n: number): Aim => (n === 25 ? { sector: 25, multiplier: 2 } : { sector: n, multiplier: 3 });

  const scoringNumber = CRICKET_NUMBERS.find(
    (n) => marks(me.id, n) >= CRICKET_MARKS_TO_CLOSE && opponents.some((p) => marks(p.id, n) < CRICKET_MARKS_TO_CLOSE)
  );
  const open = CRICKET_NUMBERS.find((n) => marks(me.id, n) < CRICKET_MARKS_TO_CLOSE);
  const notLeading =
    opponents.length > 0 &&
    (isCutThroat(state)
      ? points(me.id) >= Math.min(...opponents.map((p) => points(p.id)))
      : points(me.id) <= Math.max(...opponents.map((p) => points(p.id))));

  if (scoringNumber !== undefined && (notLeading || open === undefined)) return aimFor(scoringNumber);
  if (open !== undefined) return aimFor(open);
  return aimFor(20);
}

/** Cricket: botin seuraava tikka (sector 0 = ohi). */
export function botCricketDart(state: CricketState, level: BotLevel, random: Random = Math.random): CricketDart {
  const hit = simulateDart(chooseCricketAim(state), level, random);
  return { sector: hit.sector, multiplier: hit.multiplier };
}

/** Siemenellinen satunnaislukugeneraattori (mulberry32) testeihin. */
export function seededRandom(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Viive ennen botin tikkaa (ms), jotta heitot ehtii nähdä. */
export const BOT_DART_DELAY = 700;
