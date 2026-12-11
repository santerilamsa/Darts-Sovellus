// [AI] Yksikkötestit bottivastustajalle (ajetaan npm test -komennolla).

import {
  BOT_LEVELS,
  aimFromCode,
  aimPoint,
  botCricketDart,
  botX01Dart,
  chooseCricketAim,
  chooseX01Aim,
  hitAt,
  seededRandom,
  simulateDart
} from './bot';
import { createDartThrow, initializeMatch, processThrow } from './scoring';
import { computePlayerStats } from './playerStats';
import { createCricket, cricketThrow } from './cricket';
import { BotLevel, MatchState, Player } from '../types/darts';

export interface BotTestResult {
  name: string;
  passed: boolean;
}

const bot = (level: BotLevel): Player => ({ id: 'bot', name: 'Botti', isGuest: true, avatarColor: '#888', bot: level });
const human: Player = { id: 'me', name: 'Minä', isGuest: false, avatarColor: '#10b981' };

/** Pelaa botilla 501-legejä ja palauttaa 3 tikan keskiarvon. */
function simulatedAverage(level: BotLevel, legs: number, seed: number): number {
  const random = seededRandom(seed);
  let darts = 0;
  let scored = 0;
  for (let i = 0; i < legs; i++) {
    let m = initializeMatch([bot(level)], 501, 'double_out', 1, 1, 'solo');
    let guard = 0;
    while (!m.isFinished && guard++ < 900) m = processThrow(m, botX01Dart(m, level, random)).nextState;
    const s = computePlayerStats(m, 'bot');
    darts += s.totalDarts;
    scored += s.totalScored;
  }
  return (scored / darts) * 3;
}

export function runBotTests(): { allPassed: boolean; results: BotTestResult[] } {
  const results: BotTestResult[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  // Taulun geometria
  const sameHit = (a: { sector: number; multiplier: number }, sector: number, multiplier: number) =>
    a.sector === sector && a.multiplier === multiplier;
  const t20 = aimPoint({ sector: 20, multiplier: 3 });
  check('T20:n keskipiste osuu T20:een', sameHit(hitAt(t20.x, t20.y), 20, 3));
  const d16 = aimPoint({ sector: 16, multiplier: 2 });
  check('D16:n keskipiste osuu D16:een', sameHit(hitAt(d16.x, d16.y), 16, 2));
  const s3 = aimPoint({ sector: 3, multiplier: 1 });
  check('S3:n keskipiste osuu yksöiseen 3', sameHit(hitAt(s3.x, s3.y), 3, 1));
  check('Keskusta on Bull (50)', sameHit(hitAt(0, 0), 25, 2));
  check('Ulompi Bull on 25', sameHit(hitAt(0, 10), 25, 1));
  check('Taulun ulkopuolella on ohi', hitAt(0, 200).sector === 0);
  check('Kaikkien numeroiden kolmoiset ovat oikeissa kohdissa', Array.from({ length: 20 }, (_, i) => i + 1).every((n) => {
    const p = aimPoint({ sector: n, multiplier: 3 });
    return sameHit(hitAt(p.x, p.y), n, 3);
  }));

  // Reittikoodit
  check('Reittikoodit tulkitaan', JSON.stringify(aimFromCode('T19')) === '{"sector":19,"multiplier":3}' &&
    aimFromCode('Bull')?.multiplier === 2 && aimFromCode('25')?.multiplier === 1 && aimFromCode('S5')?.multiplier === 1);
  check('Virheellinen koodi on null', aimFromCode('X9') === null && aimFromCode('T21') === null);

  // Tähtäys x01:ssä
  const fresh = initializeMatch([bot('pro')], 501, 'double_out', 1, 1, 'solo');
  check('Pitkällä matkalla tähdätään T20:een', JSON.stringify(chooseX01Aim(fresh)) === '{"sector":20,"multiplier":3}');
  const at40: MatchState = { ...fresh, playerScores: { bot: 40 }, turnStartScore: { bot: 40 } };
  check('40 jäljellä: tähdätään D20:een', JSON.stringify(chooseX01Aim(at40)) === '{"sector":20,"multiplier":2}');
  const at50: MatchState = { ...fresh, playerScores: { bot: 50 }, turnStartScore: { bot: 50 } };
  check('Reitin ensimmäinen tikka ohjaa tähtäystä', chooseX01Aim(at50).sector > 0);
  const doubleIn = initializeMatch([bot('pro')], 301, 'double_out', 1, 1, 'solo', 'double_in');
  check('Double In: tähdätään tuplaan', chooseX01Aim(doubleIn).multiplier === 2);

  // Simuloitu tikka
  const rnd = seededRandom(1);
  const hits = Array.from({ length: 400 }, () => simulateDart({ sector: 20, multiplier: 3 }, 'pro', rnd));
  const t20Rate = hits.filter((h) => sameHit(h, 20, 3)).length / hits.length;
  check('Mestari osuu T20:een useammin kuin aloittelija', t20Rate > 0.2 &&
    t20Rate > Array.from({ length: 400 }, () => simulateDart({ sector: 20, multiplier: 3 }, 'beginner', rnd)).filter((h) => sameHit(h, 20, 3)).length / 400);
  const dart = botX01Dart(fresh, 'casual', seededRandom(3));
  check('Botin tikka on kelvollinen DartThrow', typeof dart.score === 'number' && dart.score >= 0 && dart.score <= 60);

  // Tasot: simuloitu keskiarvo lähellä tason tavoitetta.
  const averages = BOT_LEVELS.map((l) => ({ l, avg: simulatedAverage(l.level, 120, 11) }));
  check('Tasojen keskiarvot ovat kasvavassa järjestyksessä', averages.every((a, i) => i === 0 || a.avg > averages[i - 1].avg));
  averages.forEach(({ l, avg }) =>
    check(`${l.nameFi}: keskiarvo noin ${l.average} (${avg.toFixed(1)})`, Math.abs(avg - l.average) <= 6)
  );

  // Botti pelaa ottelun loppuun ihmistä vastaan (ihminen heittää aina ohi).
  let duel = initializeMatch([human, bot('club')], 301, 'double_out', 1, 1, 'local');
  const r2 = seededRandom(5);
  let guard = 0;
  while (!duel.isFinished && guard++ < 2000) {
    const active = duel.players[duel.activePlayerIndex];
    duel = processThrow(duel, active.bot ? botX01Dart(duel, active.bot, r2) : createDartThrow(0, 0)).nextState;
  }
  check('Botti voittaa ottelun, kun vastustaja ei osu', duel.isFinished && duel.winnerPlayerId === 'bot');

  // Cricket
  const c0 = createCricket([bot('club'), human], 1000);
  check('Cricket: aloitetaan T20:stä', JSON.stringify(chooseCricketAim(c0)) === '{"sector":20,"multiplier":3}');
  const closed20 = { ...c0, marks: { ...c0.marks, bot: { ...c0.marks.bot, 20: 3 } } };
  check('Cricket: suljettu 20 ja vastustaja johtaa tai tasan -> tehdään pisteitä 20:een', chooseCricketAim(closed20).sector === 20);
  const leading = { ...closed20, points: { bot: 100, me: 0 } };
  check('Cricket: johdossa suljetaan seuraava numero', chooseCricketAim(leading).sector === 19);
  const allClosed = {
    ...c0,
    marks: { ...c0.marks, bot: { 20: 3, 19: 3, 18: 3, 17: 3, 16: 3, 15: 3, 25: 2 }, me: { 20: 3, 19: 3, 18: 3, 17: 3, 16: 3, 15: 3, 25: 3 } }
  };
  check('Cricket: Bull tähdätään sisempään', JSON.stringify(chooseCricketAim(allClosed)) === '{"sector":25,"multiplier":2}');
  const ct = createCricket([bot('club'), human], 1000, undefined, 'cut_throat');
  const ctClosed = { ...ct, marks: { ...ct.marks, bot: { ...ct.marks.bot, 20: 3 } }, points: { bot: 0, me: 0 } };
  check('Cut-Throat: tasapisteissä annetaan pisteitä vastustajalle', chooseCricketAim(ctClosed).sector === 20);
  const ctLeading = { ...ctClosed, points: { bot: 0, me: 60 } };
  check('Cut-Throat: vähemmillä pisteillä suljetaan seuraava', chooseCricketAim(ctLeading).sector === 19);

  let cg = createCricket([bot('pro')], 1000);
  const r3 = seededRandom(8);
  guard = 0;
  while (!cg.isFinished && guard++ < 500) cg = cricketThrow(cg, botCricketDart(cg, 'pro', r3));
  check('Cricket: botti sulkee kaikki numerot yksinpelissä', cg.isFinished && cg.winnerPlayerId === 'bot');

  return { allPassed: results.every((r) => r.passed), results };
}
