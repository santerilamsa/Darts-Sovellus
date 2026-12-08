/** @file [AI] Tuplakohtainen onnistumisprosentti: kuinka usein pelaaja osuu kuhunkin tuplaan lopetusyrityksessä. */
import { MatchState } from '../types/darts';

export interface DoubleStat {
  /** Tuplan numero 1-20, tai 25 = Bull (50). */
  double: number;
  attempts: number;
  hits: number;
  percentage: number;
}

/** [AI] Palauttaa tuplan numeron, jos pistemäärän voi lopettaa yhdellä tuplalla (2-40 parillinen tai 50). */
function finishingDouble(remaining: number): number | null {
  if (remaining === 50) return 25;
  if (remaining >= 2 && remaining <= 40 && remaining % 2 === 0) return remaining / 2;
  return null;
}

/**
 * [AI] Laskee pelaajan tuplakohtaiset yritykset ja osumat Double Out -peleistä.
 * Tikka on yritys tuplaan, kun jäljellä oleva pistemäärä on lopetettavissa sillä tuplalla
 * (esim. 32 = D16). Osuma = tikka lopetti legin. Toimii myös vanhoille tallennetuille peleille.
 */
export function computeDoubleStats(matches: MatchState[], playerId: string): DoubleStat[] {
  const byDouble = new Map<number, { attempts: number; hits: number }>();

  for (const match of matches) {
    if (match.finishRule !== 'double_out') continue;

    for (const turn of match.allTurns) {
      if (turn.playerId !== playerId) continue;
      // Summana kirjatussa vuorossa tikat ovat arvioituja, joten tuplayrityksiä ei tiedetä.
      if (turn.darts.some((d) => d.estimated)) continue;
      let remaining = turn.startScore;

      for (const dart of turn.darts) {
        const target = finishingDouble(remaining);
        if (target !== null) {
          const entry = byDouble.get(target) ?? { attempts: 0, hits: 0 };
          entry.attempts++;
          if (!dart.isBust && dart.isDouble && dart.score === remaining) entry.hits++;
          byDouble.set(target, entry);
        }
        if (dart.isBust) break; // bust päättää vuoron
        remaining -= dart.score;
        if (remaining <= 0) break;
      }
    }
  }

  return [...byDouble.entries()]
    .map(([double, { attempts, hits }]) => ({
      double,
      attempts,
      hits,
      percentage: attempts > 0 ? Number(((hits / attempts) * 100).toFixed(1)) : 0
    }))
    .sort((a, b) => b.attempts - a.attempts || a.double - b.double);
}
