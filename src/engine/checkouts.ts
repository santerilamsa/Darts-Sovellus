/** @file Provides standard checkout routes and routes to a preferred finishing double. Code provenance requires author verification. */

import { FinishRule } from '../types/darts';

/**
 * Deterministic Checkout routes for Darts Double-Out
 * Standard professional checkout combinations (1 to 3 darts)
 */

export interface CheckoutRoute {
  score: number;
  darts: string[]; // e.g. ["T20", "T20", "Bull"]
  alternate?: string[]; // e.g. ["T20", "T18", "D18"]
  note?: string;
  // [AI] Englanninkielinen huomautus (note on suomeksi).
  noteEn?: string;
  // [AI] Valmisteluehdotus: pistemäärä, joka vuoron jälkeen jää (esim. 32 = D16). Puuttuu, jos reitti lopettaa.
  leave?: number;
}

// Canonical checkout table for scores 2 - 170
export const CHECKOUT_MAP: Record<number, CheckoutRoute> = {
  // 1-Dart Checkouts (Even numbers 2-40 and 50)
  2: { score: 2, darts: ['D1'] },
  3: { score: 3, darts: ['S1', 'D1'] },
  4: { score: 4, darts: ['D2'] },
  5: { score: 5, darts: ['S1', 'D2'] },
  6: { score: 6, darts: ['D3'] },
  7: { score: 7, darts: ['S3', 'D2'], alternate: ['S1', 'D3'] },
  8: { score: 8, darts: ['D4'] },
  9: { score: 9, darts: ['S1', 'D4'], alternate: ['S5', 'D2'] },
  10: { score: 10, darts: ['D5'] },
  11: { score: 11, darts: ['S3', 'D4'], alternate: ['S7', 'D2'] },
  12: { score: 12, darts: ['D6'] },
  13: { score: 13, darts: ['S5', 'D4'] },
  14: { score: 14, darts: ['D7'] },
  15: { score: 15, darts: ['S7', 'D4'] },
  16: { score: 16, darts: ['D8'] },
  17: { score: 17, darts: ['S9', 'D4'], alternate: ['S1', 'D8'] },
  18: { score: 18, darts: ['D9'] },
  19: { score: 19, darts: ['S3', 'D8'], alternate: ['S11', 'D4'] },
  20: { score: 20, darts: ['D10'] },
  21: { score: 21, darts: ['S5', 'D8'], alternate: ['S13', 'D4'] },
  22: { score: 22, darts: ['D11'] },
  23: { score: 23, darts: ['S7', 'D8'], alternate: ['S15', 'D4'] },
  24: { score: 24, darts: ['D12'] },
  25: { score: 25, darts: ['S9', 'D8'], alternate: ['S17', 'D4'] },
  26: { score: 26, darts: ['D13'] },
  27: { score: 27, darts: ['S11', 'D8'], alternate: ['S19', 'D4'] },
  28: { score: 28, darts: ['D14'] },
  29: { score: 29, darts: ['S13', 'D8'], alternate: ['S17', 'D6'] },
  30: { score: 30, darts: ['D15'] },
  31: { score: 31, darts: ['S15', 'D8'], alternate: ['S7', 'D12'] },
  32: { score: 32, darts: ['D16'] },
  33: { score: 33, darts: ['S1', 'D16'], alternate: ['S17', 'D8'] },
  34: { score: 34, darts: ['D17'] },
  35: { score: 35, darts: ['S3', 'D16'], alternate: ['S19', 'D8'] },
  36: { score: 36, darts: ['D18'] },
  37: { score: 37, darts: ['S5', 'D16'], alternate: ['S17', 'D10'] },
  38: { score: 38, darts: ['D19'] },
  39: { score: 39, darts: ['S7', 'D16'], alternate: ['S19', 'D10'] },
  40: { score: 40, darts: ['D20'] },

  // 41 - 60
  41: { score: 41, darts: ['S9', 'D16'], alternate: ['S1', 'D20'] },
  42: { score: 42, darts: ['S10', 'D16'], alternate: ['S6', 'D18'] },
  43: { score: 43, darts: ['S11', 'D16'], alternate: ['S3', 'D20'] },
  44: { score: 44, darts: ['S12', 'D16'], alternate: ['S4', 'D20'] },
  45: { score: 45, darts: ['S13', 'D16'], alternate: ['S5', 'D20'] },
  46: { score: 46, darts: ['S14', 'D16'], alternate: ['S6', 'D20'] },
  47: { score: 47, darts: ['S15', 'D16'], alternate: ['S7', 'D20'] },
  48: { score: 48, darts: ['S16', 'D16'], alternate: ['S8', 'D20'] },
  49: { score: 49, darts: ['S17', 'D16'], alternate: ['S9', 'D20'] },
  50: { score: 50, darts: ['Bull'], alternate: ['S10', 'D20'] },
  51: { score: 51, darts: ['S19', 'D16'], alternate: ['S11', 'D20'] },
  52: { score: 52, darts: ['S20', 'D16'], alternate: ['S12', 'D20'] },
  53: { score: 53, darts: ['S13', 'D20'], alternate: ['S17', 'D18'] },
  54: { score: 54, darts: ['S14', 'D20'], alternate: ['S18', 'D18'] },
  55: { score: 55, darts: ['S15', 'D20'], alternate: ['S19', 'D18'] },
  56: { score: 56, darts: ['S16', 'D20'], alternate: ['S20', 'D18'] },
  57: { score: 57, darts: ['S17', 'D20'], alternate: ['S19', 'D19'] },
  58: { score: 58, darts: ['S18', 'D20'], alternate: ['S20', 'D19'] },
  59: { score: 59, darts: ['S19', 'D20'] },
  60: { score: 60, darts: ['S20', 'D20'] },

  // 61 - 80
  61: { score: 61, darts: ['T15', 'D8'], alternate: ['25', 'D18'] },
  62: { score: 62, darts: ['T10', 'D16'], alternate: ['S12', 'Bull'] },
  63: { score: 63, darts: ['T13', 'D12'], alternate: ['T17', 'D6'] },
  64: { score: 64, darts: ['T16', 'D8'], alternate: ['D16', 'D16'] },
  65: { score: 65, darts: ['T15', 'D10'], alternate: ['25', 'D20'] },
  66: { score: 66, darts: ['T10', 'D18'], alternate: ['T14', 'D12'] },
  67: { score: 67, darts: ['T17', 'D8'], alternate: ['S17', 'Bull'] },
  68: { score: 68, darts: ['T20', 'D4'], alternate: ['T16', 'D10'] },
  69: { score: 69, darts: ['T15', 'D12'], alternate: ['T19', 'D6'] },
  70: { score: 70, darts: ['T10', 'D20'], alternate: ['T18', 'D8'] },
  71: { score: 71, darts: ['T13', 'D16'], alternate: ['T17', 'D10'] },
  72: { score: 72, darts: ['T16', 'D12'], alternate: ['T20', 'D6'] },
  73: { score: 73, darts: ['T19', 'D8'], alternate: ['T15', 'D14'] },
  74: { score: 74, darts: ['T14', 'D16'], alternate: ['T20', 'D7'] },
  75: { score: 75, darts: ['T17', 'D12'], alternate: ['T15', 'D15'] },
  76: { score: 76, darts: ['T20', 'D8'], alternate: ['T16', 'D14'] },
  77: { score: 77, darts: ['T19', 'D10'], alternate: ['T15', 'D16'] },
  78: { score: 78, darts: ['T18', 'D12'], alternate: ['T14', 'D18'] },
  79: { score: 79, darts: ['T19', 'D11'], alternate: ['T13', 'D20'] },
  80: { score: 80, darts: ['T20', 'D10'], alternate: ['T16', 'D16'] },

  // 81 - 100
  81: { score: 81, darts: ['T19', 'D12'], alternate: ['T15', 'D18'] },
  82: { score: 82, darts: ['Bull', 'D16'], alternate: ['T14', 'D20'] },
  83: { score: 83, darts: ['T17', 'D16'], alternate: ['T19', 'D13'] },
  84: { score: 84, darts: ['T20', 'D12'], alternate: ['T16', 'D18'] },
  85: { score: 85, darts: ['T15', 'D20'], alternate: ['T19', 'D14'] },
  86: { score: 86, darts: ['T18', 'D16'], alternate: ['T16', 'D19'] },
  87: { score: 87, darts: ['T17', 'D18'], alternate: ['T19', 'D15'] },
  88: { score: 88, darts: ['T20', 'D14'], alternate: ['T16', 'D20'] },
  89: { score: 89, darts: ['T19', 'D16'], alternate: ['T17', 'D19'] },
  90: { score: 90, darts: ['T20', 'D15'], alternate: ['T18', 'D18'] },
  91: { score: 91, darts: ['T17', 'D20'], alternate: ['T19', 'D17'] },
  92: { score: 92, darts: ['T20', 'D16'], alternate: ['T18', 'D19'] },
  93: { score: 93, darts: ['T19', 'D18'] },
  94: { score: 94, darts: ['T18', 'D20'], alternate: ['T20', 'D17'] },
  95: { score: 95, darts: ['T19', 'D19'], alternate: ['T15', 'Bull'] },
  96: { score: 96, darts: ['T20', 'D18'] },
  97: { score: 97, darts: ['T19', 'D20'] },
  98: { score: 98, darts: ['T20', 'D19'], alternate: ['T16', 'Bull'] },
  99: { score: 99, darts: ['T19', 'S10', 'D16'], alternate: ['T17', 'S16', 'D16'] },
  100: { score: 100, darts: ['T20', 'D20'] },

  // 101 - 120 (3 Darts usually)
  101: { score: 101, darts: ['T20', 'S1', 'D20'], alternate: ['T17', 'S10', 'D20'] },
  102: { score: 102, darts: ['T20', 'S10', 'D16'], alternate: ['T20', 'S2', 'D20'] },
  103: { score: 103, darts: ['T20', 'S3', 'D20'], alternate: ['T19', 'S10', 'D18'] },
  104: { score: 104, darts: ['T20', 'S12', 'D16'], alternate: ['T18', 'S18', 'D16'] },
  105: { score: 105, darts: ['T20', 'S13', 'D16'], alternate: ['T19', 'S16', 'D16'] },
  106: { score: 106, darts: ['T20', 'S14', 'D16'], alternate: ['T20', 'S6', 'D20'] },
  107: { score: 107, darts: ['T19', 'S18', 'D16'], alternate: ['T20', 'S15', 'D16'] },
  108: { score: 108, darts: ['T20', 'S16', 'D16'], alternate: ['T19', 'S19', 'D16'] },
  109: { score: 109, darts: ['T20', 'S17', 'D16'], alternate: ['T19', 'S20', 'D16'] },
  110: { score: 110, darts: ['T20', 'S18', 'D16'], alternate: ['T20', 'Bull'] },
  111: { score: 111, darts: ['T20', 'S19', 'D16'], alternate: ['T19', 'S14', 'D20'] },
  112: { score: 112, darts: ['T20', 'T12', 'D8'], alternate: ['T20', 'S20', 'D16'] },
  113: { score: 113, darts: ['T19', 'S16', 'D20'], alternate: ['T20', 'S13', 'D20'] },
  114: { score: 114, darts: ['T20', 'S14', 'D20'], alternate: ['T19', 'S17', 'D20'] },
  115: { score: 115, darts: ['T20', 'S15', 'D20'], alternate: ['T19', 'S18', 'D20'] },
  116: { score: 116, darts: ['T20', 'S16', 'D20'], alternate: ['T19', 'S19', 'D20'] },
  117: { score: 117, darts: ['T20', 'S17', 'D20'], alternate: ['T19', 'S20', 'D20'] },
  118: { score: 118, darts: ['T20', 'S18', 'D20'], alternate: ['T18', 'T8', 'D20'] },
  119: { score: 119, darts: ['T19', 'T12', 'D13'], alternate: ['T20', 'S19', 'D20'] },
  120: { score: 120, darts: ['T20', 'S20', 'D20'] },

  // 121 - 140
  121: { score: 121, darts: ['T20', 'T15', 'D8'], alternate: ['T20', 'S11', 'Bull'] },
  122: { score: 122, darts: ['T18', 'T18', 'D7'], alternate: ['T20', 'S12', 'Bull'] },
  123: { score: 123, darts: ['T19', 'T16', 'D9'], alternate: ['T20', 'S13', 'Bull'] },
  124: { score: 124, darts: ['T20', 'T16', 'D8'], alternate: ['T20', 'S14', 'Bull'] },
  125: { score: 125, darts: ['25', 'T20', 'D20'], alternate: ['T19', 'S18', 'Bull'] },
  126: { score: 126, darts: ['T19', 'T19', 'D6'], alternate: ['T20', 'S16', 'Bull'] },
  127: { score: 127, darts: ['T20', 'T17', 'D8'], alternate: ['T20', 'S17', 'Bull'] },
  128: { score: 128, darts: ['T18', 'T14', 'D16'], alternate: ['T20', 'S18', 'Bull'] },
  129: { score: 129, darts: ['T19', 'T16', 'D12'], alternate: ['T20', 'S19', 'Bull'] },
  130: { score: 130, darts: ['T20', 'T20', 'D5'], alternate: ['T20', 'T18', 'D8'] },
  131: { score: 131, darts: ['T20', 'T13', 'D16'], alternate: ['T19', 'T14', 'D16'] },
  132: { score: 132, darts: ['T20', 'T16', 'D12'], alternate: ['Bull', 'Bull', 'D16'] },
  133: { score: 133, darts: ['T20', 'T19', 'D8'], alternate: ['T17', 'T16', 'D17'] },
  134: { score: 134, darts: ['T20', 'T14', 'D16'], alternate: ['T19', 'T17', 'D13'] },
  135: { score: 135, darts: ['25', 'T20', 'Bull'], alternate: ['T20', 'T17', 'D12'] },
  136: { score: 136, darts: ['T20', 'T20', 'D8'], alternate: ['T20', 'T16', 'D14'] },
  137: { score: 137, darts: ['T19', 'T20', 'D10'], alternate: ['T17', 'T18', 'D16'] },
  138: { score: 138, darts: ['T20', 'T18', 'D12'], alternate: ['T19', 'T19', 'D12'] },
  139: { score: 139, darts: ['T20', 'T19', 'D11'], alternate: ['T19', 'T18', 'D14'] },
  140: { score: 140, darts: ['T20', 'T20', 'D10'], alternate: ['T20', 'T16', 'D16'] },

  // 141 - 160
  141: { score: 141, darts: ['T20', 'T19', 'D12'], alternate: ['T20', 'T15', 'D18'] },
  142: { score: 142, darts: ['T20', 'T14', 'D20'], alternate: ['T20', 'T18', 'D14'] },
  143: { score: 143, darts: ['T20', 'T17', 'D16'], alternate: ['T19', 'T18', 'D16'] },
  144: { score: 144, darts: ['T20', 'T20', 'D12'], alternate: ['T20', 'T16', 'D18'] },
  145: { score: 145, darts: ['T20', 'T15', 'D20'], alternate: ['T19', 'T16', 'D20'] },
  146: { score: 146, darts: ['T20', 'T18', 'D16'], alternate: ['T19', 'T19', 'D16'] },
  147: { score: 147, darts: ['T20', 'T17', 'D18'], alternate: ['T19', 'T18', 'D18'] },
  148: { score: 148, darts: ['T20', 'T20', 'D14'], alternate: ['T20', 'T16', 'D20'] },
  149: { score: 149, darts: ['T20', 'T19', 'D16'], alternate: ['T19', 'T20', 'D16'] },
  150: { score: 150, darts: ['T20', 'T18', 'D18'], alternate: ['Bull', 'Bull', 'Bull'] },
  151: { score: 151, darts: ['T20', 'T17', 'D20'], alternate: ['T19', 'T18', 'D20'] },
  152: { score: 152, darts: ['T20', 'T20', 'D16'] },
  153: { score: 153, darts: ['T20', 'T19', 'D18'] },
  154: { score: 154, darts: ['T20', 'T18', 'D20'] },
  155: { score: 155, darts: ['T20', 'T19', 'D19'], alternate: ['T20', 'T15', 'Bull'] },
  156: { score: 156, darts: ['T20', 'T20', 'D18'] },
  157: { score: 157, darts: ['T20', 'T19', 'D20'] },
  158: { score: 158, darts: ['T20', 'T20', 'D19'] },
  160: { score: 160, darts: ['T20', 'T20', 'D20'] },

  // Big Out Shots
  161: { score: 161, darts: ['T20', 'T17', 'Bull'] },
  164: { score: 164, darts: ['T20', 'T18', 'Bull'], alternate: ['T19', 'T19', 'Bull'] },
  167: { score: 167, darts: ['T20', 'T19', 'Bull'] },
  170: { score: 170, darts: ['T20', 'T20', 'Bull'], note: 'Maksimicheckout ("The Big Fish")', noteEn: 'Maximum checkout ("The Big Fish")' }
};

// Bogey numbers (cannot checkout with 3 darts in Double Out)
export const BOGEY_NUMBERS = [159, 162, 163, 165, 166, 168, 169];

/**
 * Returns the recommended checkout route for remaining score and darts left
 */
export function getCheckoutRoute(
  score: number,
  dartsRemaining: number,
  finishRule: FinishRule,
  preferredDoubles: readonly number[] = []
): CheckoutRoute | null {
  if (finishRule === 'master_out') return getMasterOutRoute(score, dartsRemaining, preferredDoubles);

  if (finishRule === 'double_out') {
    // Lyhin suosikkituplaan päättyvä reitti; tasatilanteessa tärkeysjärjestys ratkaisee.
    const favourite = getFavouriteRoutes(score, dartsRemaining, preferredDoubles)[0];
    if (favourite) {
      // [AI] Lyhyempi tavallinen lopetus voittaa (esim. 20 = D10 yhdellä tikalla vs. S18 + D1);
      // suosikkireitti näkyy silloin ensimmäisenä vaihtoehtona.
      const standard = getCheckoutRoute(score, dartsRemaining, 'double_out');
      if (standard && standard.leave === undefined && standard.darts.length < favourite.length) return standard;
      return { score, darts: favourite };
    }
  }

  // [AI] Straight Outissa 1 on lopetettavissa (S1); tuplalopetuksessa ei.
  if (score < 1 || (score === 1 && finishRule !== 'straight_out')) return null;
  if (score > 180) return null;

  // Straight Out checkouts
  if (finishRule === 'straight_out') {
    // [AI] Lyhin reitti oikeilla sektoreilla (aiemmin esim. 100 -> "S40", jota ei ole taululla).
    for (let count = 1; count <= dartsRemaining; count++) {
      const darts = findDartsSumming(score, count, SETUP_DARTS);
      if (darts) return { score, darts };
    }
    // Ei lopetusta näillä tikoilla: suurin tikka, joka jättää vähintään 1 (petaus, ei lopetus).
    const best = SETUP_DARTS.find((d) => d.value < score);
    return best ? { score, darts: [best.code], leave: score - best.value } : null;
  }

  // Double Out checkouts
  if (BOGEY_NUMBERS.includes(score)) {
    // [AI] Bogey-luvusta ei voi lopettaa: petataan hyvä jättö (aiemmin T20-T20-T20, joka meni yli).
    return getSetupRoute(score, dartsRemaining, preferredDoubles);
  }

  const route = CHECKOUT_MAP[score];
  if (!route) {
    // [AI] Ei lopetusta (esim. 171-180): petataan hyvä jättö.
    return getSetupRoute(score, dartsRemaining, preferredDoubles);
  }

  // If player has fewer darts remaining than the full route, check if partial route is possible
  if (route.darts.length > dartsRemaining) {
    // Check if 1-dart or 2-dart finish can be made
    if (dartsRemaining === 1) {
      if (score <= 40 && score % 2 === 0) {
        return { score, darts: [`D${score / 2}`] };
      }
      if (score === 50) {
        return { score, darts: ['Bull'] };
      }
      return getSetupRoute(score, dartsRemaining, preferredDoubles); // [AI] petaus, kun lopetus ei onnistu
    }
    if (dartsRemaining === 2) {
      // [AI] Kahdella tikalla lopetus: mikä tahansa tikka + loppu tupla/Bull (esim. 101 = T17 + Bull).
      // Aiempi ehto (route.darts.length === 2) ei koskaan toteutunut, koska tämä haara ajetaan vain 3 tikan reiteille.
      const twoDart = findTwoDartFinish(score);
      if (twoDart) {
        return { score, darts: twoDart };
      }
      if (route.alternate && route.alternate.length <= 2) {
        return { score, darts: route.alternate };
      }
      return getSetupRoute(score, dartsRemaining, preferredDoubles); // [AI] petaus, kun lopetus ei onnistu
    }
  }

  return route;
}
// Paras reitti kuhunkin suosikkituplaan: lyhimmät ensin, muuten pelaajan tärkeysjärjestyksessä.
function getFavouriteRoutes(score: number, dartsRemaining: number, preferredDoubles: readonly number[]): string[][] {
  return preferredDoubles
    .flatMap((double) => getRoutesToDouble(score, double, dartsRemaining, 1))
    .sort((a, b) => a.length - b.length); // vakaa lajittelu säilyttää tärkeysjärjestyksen
}

// Täydentävien vaihtoehtojen tuplat yleisessä suosituimmuusjärjestyksessä.
const COMMON_DOUBLES = [16, 20, 18, 12, 8, 10, 14, 4, 2, 25];

/**
 * Palauttaa enintään `limit` vaihtoehtoista lopetusreittiä suositellun reitin `primary` lisäksi.
 * Järjestys: muut suosikkituplat, vakioreitti ja sen vaihtoehto, lopuksi yleiset tuplat.
 * Yleisiin tupliin päättyvä reitti ei ole koskaan suositusta pidempi eikä valmistele tuplalla tai Bullilla.
 * Tyhjä lista, jos suositus ei lopeta (petaus) tai pelataan Straight Out -säännöillä.
 */
export function getCheckoutAlternatives(
  primary: CheckoutRoute | null,
  dartsRemaining: number,
  finishRule: FinishRule,
  preferredDoubles: readonly number[] = [],
  limit: number = 1
): string[][] {
  if (!primary || primary.leave !== undefined || finishRule === 'straight_out' || limit <= 0) return [];

  // Master Outissa myös tuplaan päättyvät reitit kelpaavat vaihtoehdoiksi.
  const { score } = primary;
  const standard = getCheckoutRoute(score, dartsRemaining, 'double_out');
  const standardRoutes =
    standard && standard.leave === undefined
      ? [standard.darts, ...(standard.alternate ? [standard.alternate] : [])]
      : [];
  const commonRoutes = COMMON_DOUBLES.flatMap((double) => getRoutesToDouble(score, double, dartsRemaining, 1)).filter(
    (route) => route.length <= primary.darts.length && route.slice(0, -1).every((code) => /^[ST]\d/.test(code))
  );

  const seen = new Set([primary.darts.join(' ')]);
  const alternatives: string[][] = [];
  for (const route of [...getFavouriteRoutes(score, dartsRemaining, preferredDoubles), ...standardRoutes, ...commonRoutes]) {
    const key = route.join(' ');
    if (seen.has(key) || route.length > dartsRemaining) continue;
    seen.add(key);
    alternatives.push(route);
    if (alternatives.length >= limit) break;
  }
  return alternatives;
}

// Master Outin lopetustikat: triplat suurimmasta alkaen ja Bull. Tuplat tulevat Double Out -reiteistä.
const MASTER_FINISHERS: { code: string; value: number }[] = [
  ...Array.from({ length: 20 }, (_, i) => ({ code: `T${20 - i}`, value: (20 - i) * 3 })),
  { code: 'Bull', value: 50 }
];

/**
 * Master Out: lopetus tuplalla, triplalla tai Bullilla. Käytetään Double Out -reittiä (suosikkituplineen),
 * ellei triplalla lopettava reitti ole lyhyempi (esim. 60 = T20, 171-180 tai bogey-luvut).
 */
function getMasterOutRoute(score: number, dartsRemaining: number, preferredDoubles: readonly number[]): CheckoutRoute | null {
  if (score <= 1 || score > 180) return null;
  const standard = score <= 170 ? getCheckoutRoute(score, dartsRemaining, 'double_out', preferredDoubles) : null;
  const standardLength = standard && standard.leave === undefined ? standard.darts.length : Infinity;

  for (let count = 1; count <= dartsRemaining && count < standardLength; count++) {
    for (const finisher of MASTER_FINISHERS) {
      const setup = findDartsSumming(score - finisher.value, count - 1, SETUP_DARTS);
      if (setup) return { score, darts: [...setup, finisher.code] };
    }
  }
  return standard ?? getSetupRoute(score, dartsRemaining, preferredDoubles);
}

// [A] Suosikkitupla: laskee lopetusreitit, jotka päättyvät pelaajan valitsemaan tuplaan.
interface SetupDart {
  code: string;
  value: number;
}

// Valmistelutikat arvon mukaan suurimmasta pienimpään; samalla arvolla S ennen T ennen D.
const SETUP_DARTS: SetupDart[] = (() => {
  const darts: SetupDart[] = [{ code: 'Bull', value: 50 }, { code: '25', value: 25 }];
  for (let n = 1; n <= 20; n++) {
    darts.push({ code: `S${n}`, value: n }, { code: `T${n}`, value: n * 3 }, { code: `D${n}`, value: n * 2 });
  }
  const rank = (code: string) => (code.startsWith('S') ? 0 : code.startsWith('T') ? 1 : 2);
  return darts.sort((a, b) => b.value - a.value || rank(a.code) - rank(b.code));
})();

// Valmistelutikan vaikeus: yksöinen helpoin, tupla vaikein.
function setupEffort(code: string): number {
  if (code === 'Bull') return 3;
  if (code === '25') return 2;
  if (code.startsWith('D')) return 4;
  return code.startsWith('T') ? 1 : 0;
}

/**
* Palauttaa enintään `limit` reittiä, jotka päättyvät tuplaan `double` (1-20 tai 25 = Bull).
* Lyhyet reitit tulevat ensin, ja samanpituisista helpoimmat valmistelutikat. Tyhjä lista, jos reittiä ei ole.
*/
export function getRoutesToDouble(
  score: number,
  double: number,
  dartsRemaining: number = 3,
  limit: number = 2
): string[][] {
  const validDouble = (Number.isInteger(double) && double >= 1 && double <= 20) || double === 25;
  if (!validDouble || !Number.isInteger(score) || score < 2) return [];

  const finishCode = double === 25 ? 'Bull' : `D${double}`;
  const rest = score - double * 2;
  if (rest < 0) return [];
  if (rest === 0) return [[finishCode]];

  const routes: string[][] = [];

  if (dartsRemaining >= 2) {
    for (const a of SETUP_DARTS) {
      if (a.value === rest) routes.push([a.code, finishCode]);
    }
  }

  if (dartsRemaining >= 3) {
    for (let i = 0; i < SETUP_DARTS.length; i++) {
      for (let j = i; j < SETUP_DARTS.length; j++) {
        if (SETUP_DARTS[i].value + SETUP_DARTS[j].value === rest) {
          routes.push([SETUP_DARTS[i].code, SETUP_DARTS[j].code, finishCode]);
        }
      }
    }
  }

  // Vakaa lajittelu: samanarvoisista suurin ensimmäinen tikka säilyy kärjessä.
  const effort = (route: string[]) => route.slice(0, -1).reduce((sum, code) => sum + setupEffort(code), 0);
  routes.sort((a, b) => a.length - b.length || effort(a) - effort(b));

  return routes.slice(0, limit);
}

// [AI] Hyvät jätöt ammattilaisten suosimassa järjestyksessä: tuplat, joista hudin jälkeen jää vielä tupla
// (esim. 32 -> S16 -> 16 = D8). Pelaajan suosikkituplat menevät listan kärkeen.
const PREFERRED_LEAVES = [32, 40, 36, 24, 16, 20, 8, 12, 28, 38, 34, 30, 26, 22, 18, 14, 10, 6, 4, 2, 50];

// [AI] Petauksessa käytetään vain yksöisiä ja triploja (ei tuplia eikä bullia).
const SETUP_ONLY_DARTS: SetupDart[] = SETUP_DARTS.filter((d) => d.code.startsWith('S') || d.code.startsWith('T'));

/**
 * [AI] Etsii täsmälleen `count` tikkaa, joiden summa on `target`. Tikat laskevassa järjestyksessä,
 * joten ensimmäinen löydetty reitti käyttää suurimpia tikkoja (esim. T20 ensin).
 */
function findDartsSumming(target: number, count: number, pool: SetupDart[], start: number = 0): string[] | null {
  if (count === 0) return target === 0 ? [] : null;
  for (let i = start; i < pool.length; i++) {
    const dart = pool[i];
    if (dart.value > target) continue;
    if (dart.value * count < target) break; // loput tikat ovat pienempiä eivätkä riitä
    const rest = findDartsSumming(target - dart.value, count - 1, pool, i);
    if (rest) return [dart.code, ...rest];
  }
  return null;
}

/**
 * [AI] Etsii kahden tikan lopetuksen: ensimmäinen tikka (suurin ensin) ja viimeinen tikka tupla tai Bull.
 */
function findTwoDartFinish(score: number): string[] | null {
  for (const first of SETUP_DARTS) {
    const rest = score - first.value;
    if (rest === 50) return [first.code, 'Bull'];
    if (rest >= 2 && rest <= 40 && rest % 2 === 0) return [first.code, `D${rest / 2}`];
  }
  return null;
}

/**
 * [AI] Petausreitti, kun lopetus ei onnistu tällä vuorolla (bogey-luvut, yli 170, liian vähän tikkoja).
 * Reitti ei mene koskaan yli, ja se jättää hyvän tuplalopetuksen seuraavalle vuorolle.
 */
export function getSetupRoute(
  score: number,
  dartsRemaining: number,
  preferredDoubles: readonly number[] = []
): CheckoutRoute | null {
  // Bull (25) jättää 50.
  const favourites = preferredDoubles.filter((d) => Number.isInteger(d) && ((d >= 1 && d <= 20) || d === 25)).map((d) => d * 2);
  const leaves = [...favourites, ...PREFERRED_LEAVES.filter((l) => !favourites.includes(l))];

  for (let count = dartsRemaining; count >= 1; count--) {
    for (const leave of leaves) {
      const darts = findDartsSumming(score - leave, count, SETUP_ONLY_DARTS);
      if (darts) return { score, darts, leave };
    }
  }
  // Ei hyvää jättöä: T20 pienentää pisteitä, mutta se on petaus eikä lopetus.
  return score - 60 >= 2 ? { score, darts: ['T20'], leave: score - 60 } : null;
}
