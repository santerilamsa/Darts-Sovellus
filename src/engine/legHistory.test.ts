// Yksikkötestit legin heittohistorialle (ajetaan npm test -komennolla).
import { buildLegHistories, legAverageByPlayer } from './legHistory';
import { compactMatch } from './matchCompact';
import { createDartThrow, initializeMatch, processThrow } from './scoring';
import { splitTurnTotal } from './turnTotal';
import { MatchState, Multiplier, Player, StartRule } from '../types/darts';

export function runLegHistoryTests(): { allPassed: boolean; results: { name: string; passed: boolean }[] } {
  const results: { name: string; passed: boolean }[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  const a: Player = { id: 'a', name: 'Aino', isGuest: false, avatarColor: '#00C896' };
  const b: Player = { id: 'b', name: 'Mikko', isGuest: false, avatarColor: '#FF8800' };

  // Heittää tikat vuorossa olevan pelaajan nimissä.
  const play = (match: MatchState, darts: [number, Multiplier][]) =>
    darts.reduce((m, [s, mult]) => processThrow(m, createDartThrow(s, mult)).nextState, match);
  const misses = (n: number): [number, Multiplier][] => Array.from({ length: n }, () => [0, 0]);

  // Legi 1 (101, Double Out): vuoroasetelma riippumatta aloittajasta.
  // Aloittaja: T20 S1 S1 (39 jäljellä) | toinen: kolme huttia | aloittaja: S19 D10 lopettaa.
  let match = initializeMatch([a, b], 101, 'double_out', 1, 2, 'local');
  match = play(match, [[20, 3], [1, 1], [1, 1], ...misses(3), [19, 1], [10, 2]]);
  const starter = match.completedLegs[0].winnerPlayerId!;
  const other = starter === 'a' ? 'b' : 'a';
  // Legi 2: ensimmäinen vuorossa oleva bustaa (T20 + T20 yli 101), toinen heittää 3 huttia.
  match = play(match, [[20, 3], [20, 3], ...misses(3)]);

  const legs = buildLegHistories(match);
  check('Päättynyt legi + keskeneräinen legi', legs.length === 2 && legs[0].finished && !legs[1].finished);
  check('Voittaja ja lopetus näkyvät', legs[0].winnerPlayerId === starter && legs[0].turns.at(-1)?.isCheckout === true);
  const l1 = legs[0];
  const s1 = l1.players.find((p) => p.playerId === starter)!;
  check('Voittajan vuorot ja tikat', s1.turns === 2 && s1.darts === 5 && s1.points === 101 && s1.won);
  check('Voittajan keskiarvo 101 / 5 * 3 = 60.6', s1.average === 60.6);
  check('Jäljellä-sarja alkaa alkupisteistä ja päättyy nollaan', l1.remainingSeries[starter].join() === '101,39,0');
  check('Vuorosummat', l1.turnPointsSeries[starter].join() === '62,39');
  check('Hutivuoro: 0 pistettä, jäljellä ennallaan', l1.turnPointsSeries[other].join() === '0' && l1.remainingSeries[other].join() === '101,101');
  check('Kierroksia kaksi, toisella kierroksella vain aloittajan vuoro', l1.rounds.length === 2 && l1.rounds[1].filter(Boolean).length === 1);

  const l2 = legs[1];
  const bust = l2.turns[0];
  check('Bust: 0 pistettä ja jäljellä alkupisteet', bust.isBust && bust.points === 0 && bust.remaining === 101);
  check('Keskeneräisen legin voittajaa ei ole', l2.winnerPlayerId === undefined && l2.players.every((p) => !p.won));
  check('Bust-vuoron tikat lasketaan keskiarvoon (0 / 2 tikkaa)', l2.players.find((p) => p.playerId === bust.playerId)?.average === 0);

  // Tiivis tallennusmuoto antaa saman historian.
  check(
    'Tiivistetty ottelu antaa saman historian',
    JSON.stringify(buildLegHistories(compactMatch(match))) === JSON.stringify(legs)
  );

  // Vanha muoto: legin 2 vuorot sisältävät myös legin 1 vuorot.
  let long = initializeMatch([a, b], 101, 'double_out', 1, 2, 'local');
  long = play(long, [[20, 3], [1, 1], [1, 1], ...misses(3), [19, 1], [10, 2]]);
  long = play(long, [[20, 3], [1, 1], [1, 1], ...misses(3), [19, 1], [10, 2]]);
  check('Testiottelussa kaksi legiä', long.completedLegs.length === 2);
  const cumulative: MatchState = {
    ...long,
    completedLegs: long.completedLegs.map((leg, i) =>
      i === 1 ? { ...leg, turns: [...long.completedLegs[0].turns, ...leg.turns] } : leg
    )
  };
  check(
    'Vanhan muodon kertyneet vuorot eivät kasaannu legille',
    JSON.stringify(buildLegHistories(cumulative)) === JSON.stringify(buildLegHistories(long))
  );
  const full = buildLegHistories(long);
  check('Kahden legin ottelussa ei keskeneräistä legiä', full.length === 2 && full.every((l) => l.finished));
  const avgs = legAverageByPlayer(full);
  check('Keskiarvot legeittäin kummallekin pelaajalle', avgs.a?.length === 2 && avgs.b?.length === 2);
  check('Keskiarvon nimiö on legin numero', avgs.a?.map((p) => p.label).join() === '1,2');

  // Double In: laskematon tikka on tikka mutta nollapisteinen.
  let din = initializeMatch([a, b], 101, 'double_out', 1, 1, 'local', 'double_in' as StartRule);
  din = play(din, [[20, 1], [20, 3], [10, 2]]); // S20 + T20 eivät avaa, D10 avaa (20 pistettä)
  const dinTurn = buildLegHistories(din)[0].turns[0];
  check('Double In: kaikki kolme tikkaa lasketaan', dinTurn.darts.length === 3);
  check('Double In: vuoron summa vain avaavasta tikasta', dinTurn.points === 20 && dinTurn.remaining === 81);
  check('Double In: laskematon tikka merkitään', dinTurn.hasUncounted);

  // Summana kirjattu vuoro: tikat ovat arvioita.
  let est = initializeMatch([a, b], 501, 'double_out', 1, 1, 'local');
  const estimated = splitTurnTotal(100, 501, 'double_out')!;
  for (const dart of estimated) est = processThrow(est, dart).nextState;
  const estTurn = buildLegHistories(est)[0].turns[0];
  check('Summavuoro tunnistetaan arvioiduksi', estTurn.estimated && estTurn.points === 100 && estTurn.remaining === 401);

  // Ei vuoroja: ei legejä.
  check('Tuore ottelu ei tuota legejä', buildLegHistories(initializeMatch([a, b], 501, 'double_out', 1, 1, 'local')).length === 0);

  return { allPassed: results.every((r) => r.passed), results };
}
