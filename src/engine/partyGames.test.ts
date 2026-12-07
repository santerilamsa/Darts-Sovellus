// Yksikkötestit seurapeleille Shanghai ja Killer (ajetaan npm test -komennolla).

import { Player } from '../types/darts';
import { createShanghai, shanghaiThrow, shanghaiUndo, shanghaiView, ShanghaiHit } from './shanghai';
import { createKiller, drawKillerNumbers, killerThrow, killerUndo, killerView } from './killer';

const player = (id: string): Player => ({ id, name: id, isGuest: true, avatarColor: '#fff' });

export function runPartyGameTests(): { allPassed: boolean; results: { name: string; passed: boolean }[] } {
  const results: { name: string; passed: boolean }[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  // Shanghai
  const sh = (hits: ShanghaiHit[], rounds = 7) =>
    hits.reduce((s, h) => shanghaiThrow(s, h, 1), createShanghai([player('a'), player('b')], 1, rounds));
  let v = shanghaiView(sh([3, 1, 0]));
  check('Shanghai: kierros 1, osumat kerrotaan kohteella', v.scores.a === 4 && v.activePlayerIndex === 1 && v.target === 1);
  v = shanghaiView(sh([0, 0, 0, 0, 0, 0, 2]));
  check('Shanghai: toisella kierroksella kohde on 2', v.scores.a === 4 && v.round === 2 && v.currentTurnDarts.length === 1);
  v = shanghaiView(sh([1, 2, 3]));
  check('Shanghai: yksi, tupla ja kolmoinen voittaa heti', v.isFinished && v.shanghaiBy === 'a' && v.winnerIds.join() === 'a');
  check('Shanghai: päättyneeseen ei voi heittää', sh([1, 2, 3, 1]).darts.length === 3);
  check('Shanghai: kumoaminen avaa pelin', !shanghaiView(shanghaiUndo(sh([1, 2, 3]))).isFinished);
  v = shanghaiView(sh([1, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0], 2));
  check('Shanghai: kaikkien kierrosten jälkeen eniten pisteitä voittaa', v.isFinished && v.winnerIds.join() === 'b' && v.scores.b === 4);
  v = shanghaiView(sh([1, 0, 0, 1, 0, 0], 1));
  check('Shanghai: tasapeli antaa kaksi voittajaa', v.isFinished && v.winnerIds.length === 2);

  // Killer
  const players = [player('a'), player('b'), player('c')];
  const numbers = drawKillerNumbers(players, () => 0.5);
  check('Killer: numerot ovat eri ja väliltä 1-20',
    new Set(Object.values(numbers)).size === 3 && Object.values(numbers).every((n) => n >= 1 && n <= 20));
  const k = (darts: (string | null)[], lives = 3) =>
    darts.reduce((s, d) => killerThrow(s, d, 1), createKiller(players, 1, { a: 1, b: 2, c: 3 }, lives));
  let kv = killerView(k(['b', 'a']));
  check('Killer: osuma vastustajaan ennen tappajaksi tuloa ei vie elämää', kv.lives.b === 3 && kv.killers.join() === 'a');
  kv = killerView(k(['a', 'b', 'b']));
  check('Killer: tappaja vie vastustajan elämiä', kv.lives.b === 1 && kv.activePlayerIndex === 1);
  kv = killerView(k(['a', 'a', null]));
  check('Killer: tappajan osuma omaan tuplaan vie oman elämän', kv.lives.a === 2);
  const bOut = ['a', 'b', 'b', null, null, null, null, null, null, 'b', null, null];
  kv = killerView(k(bOut));
  check('Killer: elämät menettänyt putoaa ja vuoro ohittaa hänet', kv.lives.b === 0 && kv.activePlayerIndex === 2);
  const aWins = [...bOut, null, null, null, 'c', 'c', 'c'];
  kv = killerView(k(aWins));
  check('Killer: viimeinen jäljellä oleva voittaa', kv.isFinished && kv.winnerId === 'a');
  check('Killer: päättyneeseen ei voi heittää', killerThrow(k(aWins), 'a').darts.length === aWins.length);
  check('Killer: kumoaminen palauttaa elämän', killerView(killerUndo(k(['a', 'b']))).lives.b === 3);
  check('Killer: tuntematon pelaaja ei kelpaa', killerThrow(k([]), 'x').darts.length === 0);
  kv = killerView(k(['a', 'a', 'a'], 2));
  check('Killer: oman viimeisen elämän menetys päättää vuoron', kv.lives.a === 0 && kv.activePlayerIndex === 1 && !kv.isFinished);

  return { allPassed: results.every((r) => r.passed), results };
}
