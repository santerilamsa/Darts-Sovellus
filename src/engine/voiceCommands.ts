/**
 * @file Ääni- ja MCP-komentojen puhdas logiikka: puheen tulkinta komennoksi ja puhuttavat vastaukset.
 *
 * @ai AI-GENERATED (Claude)
 */

import { FinishRule } from '../types/darts';
import { getCheckoutRoute } from './checkouts';

export interface SpokenDart {
  sector: number;
  multiplier: 1 | 2 | 3;
}

export type VoiceCommand =
  | { type: 'score'; total: number }
  | { type: 'darts'; darts: SpokenDart[] }
  | { type: 'bust' }
  | { type: 'undo' }
  | { type: 'checkout' }
  | { type: 'dartsUsed'; darts: number };

const FI_ONES = ['nolla', 'yksi', 'kaksi', 'kolme', 'neljä', 'viisi', 'kuusi', 'seitsemän', 'kahdeksan', 'yhdeksän'];

/**
 * Suomenkielinen lukusana (0–199) numeroksi, esim. "satakahdeksankymmentä" → 180. Muu teksti → null.
 * AI-GENERATED (Claude)
 */
export function parseFinnishNumber(word: string): number | null {
  let rest = word.replace(/[\s-]/g, '');
  if (!rest) return null;
  const takeOne = (): number | null => {
    const i = FI_ONES.findIndex((w, n) => n > 0 && rest.startsWith(w));
    if (i < 0) return null;
    rest = rest.slice(FI_ONES[i].length);
    return i;
  };
  if (rest === 'nolla') return 0;
  let total = 0;
  if (rest.startsWith('sata')) {
    total = 100;
    rest = rest.slice(4);
  }
  if (rest.startsWith('kymmenen')) {
    total += 10;
    rest = rest.slice(8);
  } else if (rest) {
    const first = takeOne();
    if (first === null) return null;
    if (rest.startsWith('kymmentä')) {
      rest = rest.slice(8);
      total += first * 10 + (rest ? takeOne() ?? NaN : 0);
    } else if (rest.startsWith('toista')) {
      rest = rest.slice(6);
      total += 10 + first;
    } else {
      total += first;
    }
  }
  return rest === '' && Number.isFinite(total) ? total : null;
}

/**
 * Yksittäiset tikat: "tripla 10", "tupla kaksikymmentä bull huti". Pelkkä numero ei ole tikka (se on vuoron summa),
 * joten yksöisen eteen sanotaan "sinkku" tai "single". Bull = 50, "sinkku bull"/"ulkobull"/"sinkku 25" = 25.
 * Muu teksti → null.
 * AI-GENERATED (Claude)
 */
export function parseDarts(text: string): SpokenDart[] | null {
  const words = text
    .replace(/(tripla|kolmois|tupla|kaksois|sinkku|single|triple|treble|double)[ -]?/g, '$1 ')
    .split(' ')
    .filter(Boolean);
  const darts: SpokenDart[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (/^(bull|bulli|napakymppi)$/.test(word)) darts.push({ sector: 25, multiplier: 2 });
    else if (/^(ulkobull|ulkobulli)$/.test(word)) darts.push({ sector: 25, multiplier: 1 });
    else if (/^(huti|ohi|miss)$/.test(word)) darts.push({ sector: 0, multiplier: 1 });
    else {
      const multiplier = /^(tripla|kolmois|triple|treble)$/.test(word)
        ? 3
        : /^(tupla|kaksois|double)$/.test(word)
          ? 2
          : /^(sinkku|single)$/.test(word)
            ? 1
            : null;
      const next = words[++i] ?? '';
      if (multiplier === null) return null;
      // Bull: tupla = 50, sinkku = ulompi 25. Triplabullia ei ole.
      if (/^(bull|bulli|25|kaksikymmentäviisi)$/.test(next)) {
        if (multiplier === 3) return null;
        darts.push({ sector: 25, multiplier });
        continue;
      }
      const sector = /^\d{1,2}$/.test(next) ? Number(next) : next === 'kymppi' ? 10 : parseFinnishNumber(next);
      if (sector === null || sector < 1 || sector > 20) return null;
      darts.push({ sector, multiplier });
    }
  }
  return darts.length >= 1 && darts.length <= 3 ? darts : null;
}

/**
 * Tulkitsee puhutun lauseen komennoksi. Koko lauseen pitää olla komento, jottei taustapuhe kirjaa pisteitä.
 * AI-GENERATED (Claude)
 */
export function parseVoiceCommand(transcript: string): VoiceCommand | null {
  const text = transcript.toLowerCase().replace(/[.,!?]/g, '').replace(/\s+/g, ' ').trim();
  if (/^(peru|peruuta|kumoa|undo)( (heitto|edellinen|that|last))?$/.test(text)) return { type: 'undo' };
  if (/^(yli|meni yli|bust|busted)$/.test(text)) return { type: 'bust' };
  if (/^(paljonko|mitä)( on)? (jäljellä|lopetus)$|^(lopetus|checkout|what's left|what is left)$/.test(text)) {
    return { type: 'checkout' };
  }
  // Lopetuksen tikkamäärä. Pelkkä "kaksi" tai "2" on summa; pelinäkymä tulkitsee sen tikkamääräksi, kun kysymys on auki.
  const darts = /^(yhdellä|kahdella|kolmella|one|two|three)( (tikalla|tikka|tikkaa|darts?))?$/.exec(text);
  if (darts) {
    const n = { yhdellä: 1, one: 1, kahdella: 2, two: 2, kolmella: 3, three: 3 }[darts[1]] as number;
    return { type: 'dartsUsed', darts: n };
  }
  const thrown = parseDarts(text.replace(/^(heitin|sain) /, ''));
  if (thrown) return { type: 'darts', darts: thrown };
  const value = text.replace(/^(heitin|sain|i scored|i threw|score) /, '').replace(/ (pistettä|points)$/, '');
  const total = /^\d{1,3}$/.test(value) ? Number(value) : parseFinnishNumber(value);
  return total === null ? null : { type: 'score', total };
}

/**
 * Yhden tikan reittikoodi puhuttavaan muotoon: 'T20' → "tripla-20".
 * AI-GENERATED (Claude)
 */
export function speakDart(code: string, isFi: boolean): string {
  if (code === 'Bull') return 'bull';
  const prefix = { T: isFi ? 'tripla-' : 'treble ', D: isFi ? 'tupla-' : 'double ', S: '' }[code[0]];
  return prefix === undefined ? code : prefix + code.slice(1);
}

/**
 * Puhuttava tilanne: paljonko on jäljellä ja millä reitillä sen voi lopettaa seuraavalla vuorolla.
 * AI-GENERATED (Claude)
 */
export function describeRemaining(
  remaining: number,
  finishRule: FinishRule,
  preferredDoubles: readonly number[],
  isFi: boolean,
  dartsLeft = 3
): string {
  if (remaining <= 0) return isFi ? 'Legi voitettu!' : 'Leg won!';
  const left = isFi ? `Jäljellä ${remaining}.` : `${remaining} remaining.`;
  const route = getCheckoutRoute(remaining, dartsLeft, finishRule, preferredDoubles);
  if (!route || route.leave !== undefined || route.darts.length === 0) return left;
  const darts = route.darts.map((d) => speakDart(d, isFi)).join(', ');
  return `${left} ${isFi ? 'Suosittelen reittiä' : 'Suggested route'}: ${darts}.`;
}
