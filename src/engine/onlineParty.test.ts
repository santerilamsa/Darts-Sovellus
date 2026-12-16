// Yksikkötestit verkkoseurapelin pelitaululle (ajetaan npm test -komennolla).

import { Player } from '../types/darts';
import { createKiller, killerTableView, killerThrow, killerView } from './killer';
import { createShanghai, ShanghaiHit, shanghaiTableView, shanghaiThrow, shanghaiView } from './shanghai';
import {
  createOnlineParty,
  forfeitParty,
  killerNumbers,
  OnlineKiller,
  OnlineShanghai,
  onlineKillerThrow,
  onlineShanghaiThrow
} from './onlineParty';

const player = (id: string): Player => ({ id, name: id, isGuest: true, avatarColor: '#fff' });

export function runOnlinePartyTests(): { allPassed: boolean; results: { name: string; passed: boolean }[] } {
  const results: { name: string; passed: boolean }[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  const ids = ['a', 'b', 'c'];
  const players = ids.map(player);
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);

  // Verkkotaulu ja paikallinen peli etenevät samoin samoilla tikoilla (toistettava satunnaisjono).
  let seed = 7;
  const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  let killerSame = true;
  let shanghaiSame = true;
  for (let game = 0; game < 20; game++) {
    let local = createKiller(players, 1, { a: 1, b: 2, c: 3 });
    let online = createOnlineParty('killer', ids) as OnlineKiller;
    for (let i = 0; i < 80 && !killerView(local).isFinished; i++) {
      const lives = killerView(local).lives;
      const targets = ['', ...ids.filter((id) => lives[id] > 0)];
      const target = targets[rand(targets.length)];
      local = killerThrow(local, target || null, 1);
      online = onlineKillerThrow(online, target);
      killerSame &&= same(killerView(local), killerTableView(online));
    }
    let sh = createShanghai(players, 1);
    let shOnline = createOnlineParty('shanghai', ids) as OnlineShanghai;
    for (let i = 0; i < 70 && !shanghaiView(sh).isFinished; i++) {
      const hit = rand(4) as ShanghaiHit;
      sh = shanghaiThrow(sh, hit, 1);
      shOnline = onlineShanghaiThrow(shOnline, hit);
      shanghaiSame &&= same(shanghaiView(sh), shanghaiTableView(shOnline));
    }
  }
  check('Killer: verkkotaulu vastaa paikallista peliä', killerSame);
  check('Shanghai: verkkotaulu vastaa paikallista peliä', shanghaiSame);

  const k = createOnlineParty('killer', ids) as OnlineKiller;
  check('Killer: pudonneen tai tuntemattoman tuplaa ei voi valita', onlineKillerThrow(k, 'x') === k);
  const kf = forfeitParty(k, 'a') as OnlineKiller;
  check('Killer: vuorossa olevan luovutus siirtää vuoron ja nollaa elämät',
    kf.activePlayerIndex === 1 && kf.livesLeft.a === 0 && same(kf.out, ['a']) && kf.winnerIds.length === 0);
  check('Killer: kaksi luovutusta jättää voittajan', same(forfeitParty(kf, 'b').winnerIds, ['c']));
  check('Luovuttanutta ei voi merkitä uudelleen', forfeitParty(kf, 'a') === kf);

  let s = createOnlineParty('shanghai', ids) as OnlineShanghai;
  s = onlineShanghaiThrow(s, 3);
  const sf = forfeitParty(s, 'b') as OnlineShanghai;
  check('Shanghai: muun kuin vuorossa olevan luovutus ei katkaise vuoroa', sf.activePlayerIndex === 0 && sf.turnDarts.length === 1);
  const skipped = onlineShanghaiThrow(onlineShanghaiThrow(sf, 0), 0);
  check('Shanghai: luovuttanut ohitetaan', skipped.activePlayerIndex === 2 && skipped.round === 1);

  // Viimeisen kierroksen viimeinen heittäjä luovuttaa: voittajat ratkaistaan jäljelle jääneistä.
  const last: OnlineShanghai = { ...s, round: 7, activePlayerIndex: 2, turnDarts: [], scores: { a: 10, b: 10, c: 50 } };
  const ended = forfeitParty(last, 'c') as OnlineShanghai;
  check('Shanghai: luovutus viimeisellä vuorolla päättää pelin', same(ended.winnerIds, ['a', 'b']));

  const numbers = killerNumbers(['a', 'b', 'c', 'd', 'e', 'f'], 1_760_000_000_123);
  check('Killer: numerot ovat eri, väliltä 1-20 ja samat kaikilla laitteilla',
    new Set(Object.values(numbers)).size === 6 &&
    Object.values(numbers).every((n) => n >= 1 && n <= 20) &&
    same(numbers, killerNumbers(['a', 'b', 'c', 'd', 'e', 'f'], 1_760_000_000_123)) &&
    !same(numbers, killerNumbers(['a', 'b', 'c', 'd', 'e', 'f'], 1_760_000_000_124)));

  return { allPassed: results.every((r) => r.passed), results };
}
