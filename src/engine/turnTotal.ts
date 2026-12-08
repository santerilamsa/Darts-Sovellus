/**
 * Vuoron summan syöttö: pelaaja kirjaa vuoron kokonaispisteet tikkojen sijaan, ja summa pilkotaan
 * uskottaviksi tikoiksi, jotka syötetään tavalliselle processThrow'lle. Tikat merkitään arvioiduiksi
 * (estimated), joten heat map, tuplatilasto ja ensimmäisen tikan keskiarvo ohittavat ne.
 */

import { DartThrow, FinishRule, Multiplier } from '../types/darts';
import { createDartThrow } from './scoring';

interface Candidate {
  sector: number;
  multiplier: Multiplier;
  score: number;
}

const candidate = (sector: number, multiplier: Multiplier): Candidate => ({
  sector,
  multiplier,
  score: sector === 25 ? (multiplier === 2 ? 50 : 25) : sector * multiplier
});

const range20 = Array.from({ length: 20 }, (_, i) => 20 - i);

// Petaavat tikat uskottavuusjärjestyksessä: triplat, singlet, 25, Bull, tuplat, huti.
const SETUP_CANDIDATES: Candidate[] = [
  ...range20.map((n) => candidate(n, 3)),
  ...range20.map((n) => candidate(n, 1)),
  candidate(25, 1),
  candidate(25, 2),
  ...range20.map((n) => candidate(n, 2)),
  candidate(0, 0)
];

// Lopettavat tikat säännön mukaan: tuplat (D20 ensin) ja Bull; Master Outissa myös triplat; Straight Outissa kaikki.
function finishers(rule: FinishRule): Candidate[] {
  const doubles = [...range20.map((n) => candidate(n, 2)), candidate(25, 2)];
  if (rule === 'double_out') return doubles;
  if (rule === 'master_out') return [...doubles, ...range20.map((n) => candidate(n, 3))];
  return SETUP_CANDIDATES.filter((c) => c.score > 0);
}

// SUMS[k] = pistemäärät, jotka saa täsmälleen k tikalla (hudit mukaan lukien).
const SUMS: Set<number>[] = [new Set([0])];
for (let k = 1; k <= 3; k++) {
  const next = new Set<number>();
  SUMS[k - 1].forEach((s) => SETUP_CANDIDATES.forEach((c) => next.add(s + c.score)));
  SUMS.push(next);
}

const isFinisher = (c: Candidate, rule: FinishRule) =>
  rule === 'straight_out' ? c.score > 0 : rule === 'master_out' ? c.multiplier >= 2 && c.score > 0 : c.multiplier === 2;

/** Pilkkoo summan k tikaksi ahneesti uskottavuusjärjestyksessä (null = ei mahdollinen). */
function splitSetup(total: number, darts: number): Candidate[] | null {
  if (!SUMS[darts]?.has(total)) return null;
  const result: Candidate[] = [];
  let left = total;
  for (let k = darts; k > 0; k--) {
    const pick = SETUP_CANDIDATES.find((c) => c.score <= left && SUMS[k - 1].has(left - c.score));
    if (!pick) return null;
    result.push(pick);
    left -= pick.score;
  }
  return result;
}

/** Voiko summan heittää kolmella tikalla (esim. 179 ja 163 eivät ole mahdollisia). */
export function isPossibleTurnTotal(total: number): boolean {
  return Number.isInteger(total) && SUMS[3].has(total);
}

/** Vuoron summa, jota ei voi kirjata: syy suomeksi ja englanniksi, tai null kun summa kelpaa. */
export function turnTotalError(total: number, startScore: number, rule: FinishRule): { fi: string; en: string } | null {
  if (!isPossibleTurnTotal(total)) {
    return { fi: `${total} ei ole mahdollinen kolmen tikan summa`, en: `${total} is not a possible three-dart total` };
  }
  if (total === startScore) {
    return checkoutDartOptions(total, startScore, rule).length > 0
      ? null
      : { fi: 'Tätä ei voi lopettaa säännön mukaan – käytä BUST-nappia', en: 'Not a valid finish – use the BUST button' };
  }
  if (total > startScore || (rule !== 'straight_out' && startScore - total === 1)) {
    return { fi: 'Summa menee yli – käytä BUST-nappia', en: 'That total busts – use the BUST button' };
  }
  return null;
}

/** Lopetuksen tikkamäärät (1–3), joilla summa on mahdollista heittää säännön mukaan. Tyhjä = ei lopetus. */
export function checkoutDartOptions(total: number, startScore: number, rule: FinishRule): number[] {
  if (total !== startScore || total <= 0) return [];
  return [1, 2, 3].filter((n) => splitCheckout(total, n, rule) !== null);
}

function splitCheckout(total: number, darts: number, rule: FinishRule): Candidate[] | null {
  for (const fin of finishers(rule)) {
    if (fin.score > total) continue;
    const setup = splitSetup(total - fin.score, darts - 1);
    // Hudit ensin, jotta petaavat tikat eivät näytä oudolta (esim. Huti Huti D20).
    if (setup) return [...setup.sort((a, b) => a.score - b.score), fin];
  }
  return null;
}

const toDarts = (list: Candidate[]): DartThrow[] =>
  list.map((c) => ({ ...createDartThrow(c.sector, c.multiplier), estimated: true }));

/**
 * Pilkkoo vuoron summan arvioiduiksi tikoiksi. Lopetuksessa (summa = jäljellä) checkoutDarts kertoo tikkamäärän,
 * muuten tikkoja on aina kolme. Palauttaa null, jos summaa ei voi kirjata (ks. turnTotalError).
 */
export function splitTurnTotal(
  total: number,
  startScore: number,
  rule: FinishRule,
  checkoutDarts?: number
): DartThrow[] | null {
  if (turnTotalError(total, startScore, rule)) return null;
  if (total === startScore) {
    const list = checkoutDarts ? splitCheckout(total, checkoutDarts, rule) : null;
    return list ? toDarts(list) : null;
  }
  const list = splitSetup(total, 3);
  return list ? toDarts(list) : null;
}

/**
 * Bust-vuoro kolmena arvioituna tikkana: kaksi ensimmäistä eivät vielä busti, kolmas bustaa.
 * Palauttaa null, jos jäljellä olevasta pistemäärästä ei voi bustata yhdellä vuorolla.
 */
export function bustTurnDarts(startScore: number, rule: FinishRule): DartThrow[] | null {
  // Tätä suuremmasta ei voi bustata, joten kaikkia yhdistelmiä ei käydä turhaan läpi joka piirrolla.
  if (startScore > (rule === 'straight_out' ? 179 : 181)) return null;
  const busts = (remaining: number, c: Candidate) => {
    const after = remaining - c.score;
    if (after < 0) return true;
    if (rule !== 'straight_out' && after === 1) return true;
    return after === 0 && !isFinisher(c, rule);
  };
  const safe = (remaining: number, c: Candidate) => remaining - c.score > (rule === 'straight_out' ? 0 : 1);
  // Hudit ensin: useimmiten bust syntyy yhdestä tikasta.
  const setups = [candidate(0, 0), ...SETUP_CANDIDATES.filter((c) => c.score > 0)];
  for (const a of setups) {
    if (a.score > 0 && !safe(startScore, a)) continue;
    const r1 = startScore - a.score;
    for (const b of setups) {
      if (b.score > 0 && !safe(r1, b)) continue;
      const r2 = r1 - b.score;
      const last = SETUP_CANDIDATES.find((c) => c.score > 0 && busts(r2, c));
      if (last) return toDarts([a, b, last]);
    }
  }
  return null;
}

/** Onko vuoro kirjattu summana (tikat arvioituja). */
export function isEstimatedTurn(darts: DartThrow[]): boolean {
  return darts.some((d) => d.estimated);
}
