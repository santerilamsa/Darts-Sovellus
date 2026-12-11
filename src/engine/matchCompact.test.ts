// Yksikkötestit tiiviille tallennusmuodolle (ajetaan npm test -komennolla).
import { createDartThrow, initializeMatch, processThrow } from './scoring';
import { compactMatch, hydrateMatch, restoreSnapshot, storedAfterThrow, undoSnapshot } from './matchCompact';
import { MatchState, Multiplier, Player } from '../types/darts';

export function runMatchCompactTests() {
  const results: { name: string; passed: boolean }[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  const player = (id: string): Player => ({ id, name: id, isGuest: false, avatarColor: '#fff' });
  // Vertailu ei välitä olion avainten järjestyksestä.
  const sorted = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sorted)
      : v && typeof v === 'object'
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted((v as Record<string, unknown>)[k])]))
      : v;
  const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
  const sameLegTurns = (a: MatchState, b: MatchState) =>
    same(a.completedLegs.map((l) => l.turns), b.completedLegs.map((l) => l.turns));

  // Kolme 101-legiä: kymmenen hutivuoroa (5 kummallekin), sitten legin aloittaja lopettaa T20, S1, D20.
  // Sama ottelu pelataan kahdesti: täytenä ja huoneen tapaan tiiviinä, joka luetaan ennen jokaista heittoa.
  let full = initializeMatch([player('a'), player('b')], 101, 'double_out', 1, 3, 'online');
  let stored = full;
  let beforeLast = full;
  const darts: [number, Multiplier][] = [];
  for (let leg = 0; leg < 3; leg++) {
    for (let i = 0; i < 30; i++) darts.push([0, 0]);
    darts.push([20, 3], [1, 1], [20, 2]);
  }
  for (const [sector, multiplier] of darts) {
    const dart = createDartThrow(sector, multiplier);
    beforeLast = stored;
    full = processThrow(full, dart).nextState;
    stored = storedAfterThrow(stored, processThrow(hydrateMatch(stored), dart).nextState);
  }

  check('Testiottelussa on kolme legiä', full.completedLegs.length === 3);
  check('Tallennetussa muodossa legit eivät toista vuoroja', stored.completedLegs.every((l) => !('turns' in l)));
  check('Vuorot palautuvat legeille samoina', sameLegTurns(hydrateMatch(stored), full));
  check('Koko ottelun tiivistys ja palautus säilyttää vuorot', sameLegTurns(hydrateMatch(compactMatch(full)), full));
  check('Vanha muoto (vuorot mukana) pysyy ennallaan', hydrateMatch(full) === full);
  check('Tiivis muoto on selvästi pienempi', JSON.stringify(compactMatch(full)).length < JSON.stringify(full).length * 0.7);

  const snapshot = undoSnapshot('a', beforeLast);
  const restored = restoreSnapshot(stored, snapshot);
  check('Kumoamistila palauttaa täsmälleen heittoa edeltävän tilan', same(restored, beforeLast));
  check('Kumoamistila ei sisällä historiaa', !('allTurns' in snapshot.matchState) && !('completedLegs' in snapshot.matchState));
  check(
    'Vanha kokonainen kumoamistila palautetaan sellaisenaan',
    restoreSnapshot(stored, { by: 'a', matchState: beforeLast }) === beforeLast
  );

  return { allPassed: results.every((r) => r.passed), results };
}
