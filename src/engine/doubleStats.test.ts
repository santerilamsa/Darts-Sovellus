// [AI] Yksikkötestit tuplakohtaiselle onnistumisprosentille (ajetaan npm test -komennolla).
import { computeDoubleStats } from './doubleStats';
import { createDartThrow, initializeMatch, processThrow } from './scoring';
import { MatchState, Multiplier, Player } from '../types/darts';

export interface DoubleStatsTestResult {
  name: string;
  passed: boolean;
}

export function runDoubleStatsTests(): { allPassed: boolean; results: DoubleStatsTestResult[] } {
  const results: DoubleStatsTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const player: Player = { id: 'p1', name: 'Testaaja', isGuest: false, avatarColor: '#00C896' };
  let match: MatchState = initializeMatch([player], 101, 'double_out', 1, 1, 'solo');
  const throwDart = (sector: number, multiplier: Multiplier) => {
    match = processThrow(match, createDartThrow(sector, multiplier)).nextState;
  };

  // 101: T20 (41) + S9 (32) -> D16-yritys: S16 (16) -> seuraavalla vuorolla D8-yrityksiä.
  throwDart(20, 3);
  throwDart(9, 1);
  throwDart(16, 1); // yritys D16, huti (jää 16)
  throwDart(8, 1); // yritys D8, huti (jää 8)
  throwDart(4, 2); // yritys D4, osuma -> legi voitettu

  const stats = computeDoubleStats([match], 'p1');
  const get = (d: number) => stats.find((s) => s.double === d);

  check('D16: 1 yritys, 0 osumaa', get(16)?.attempts === 1 && get(16)?.hits === 0);
  check('D8: 1 yritys, 0 osumaa', get(8)?.attempts === 1 && get(8)?.hits === 0);
  check('D4: 1 yritys, 1 osuma, 100 %', get(4)?.attempts === 1 && get(4)?.hits === 1 && get(4)?.percentage === 100);
  check('Muita tuplia ei lasketa', stats.length === 3);
  check('Toisen pelaajan tilastot ovat tyhjät', computeDoubleStats([match], 'nobody').length === 0);

  const straight = initializeMatch([player], 101, 'straight_out', 1, 1, 'solo');
  check('Straight Out -pelejä ei lasketa', computeDoubleStats([straight], 'p1').length === 0);

  return { allPassed: results.every((r) => r.passed), results };
}
