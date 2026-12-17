/**
 * @file Esimerkkidata (demo-tila): keksitty, deterministinen pelihistoria vierastilaan, jotta tilastot, lämpökartta
 * ja valmentaja näkyvät täytettyinä ilman pelaamista. Pelit pelataan moottorin omilla funktioilla, joten data on
 * sääntöjen mukaista. Kaikkien tunnukset alkavat `demo_`, ja niistä tunnistetaan, mitä poistetaan ja mitä ei viedä
 * tilille, pilveen tai tulostauluun.
 */

import { CricketState, DartThrow, MatchState, Player, TrainingSession } from '../types/darts';
import { aimPoint, botCricketDart, chooseX01Aim, hitAt, Hit, Random, seededRandom } from './bot';
import { bobs27ThrowRound, createBobs27 } from './bobs27';
import { checkout121Attempt, createCheckout121 } from './checkout121';
import { cricketThrow, createCricket } from './cricket';
import { createDoublesDrill, drillCurrentTarget, drillThrow } from './doublesDrill';
import { DEMO_ID_PREFIX, GUEST_PLAYER_ID, isDemoId } from './guestMatches';
import { createDartThrow, initializeMatch, processThrow } from './scoring';
import { createJdc, createShanghaiPractice, practiceProgress, practiceThrow } from './shanghaiJdc';

const DAY = 24 * 60 * 60 * 1000;
const DEMO_SEED = 20261217;
/** Ottelut ulottuvat näin monta päivää taaksepäin. */
const DEMO_SPAN_DAYS = 42;
/** Yhden tikan heittoon kuluva aika demossa (ms). */
const DART_MS = 5000;
/** Varmistus: ottelua, joka ei pääty tähän mennessä, ei oteta mukaan. */
const MAX_DARTS_PER_MATCH = 900;

/** Pelaajan heikot tuplat: osuma näihin muuttuu tämän todennäköisyydellä viereiseksi yksöiseksi. */
const WEAK_DOUBLES: Record<number, number> = { 7: 0.55, 12: 0.5 };

const OPPONENTS: { player: Player; sigma: number }[] = [
  { player: { id: 'friend_demo_mikael', name: 'Mikael (demo)', isGuest: true, avatarColor: '#f59e0b' }, sigma: 15.2 },
  { player: { id: 'friend_demo_aino', name: 'Aino (demo)', isGuest: true, avatarColor: '#ec4899' }, sigma: 19 }
];

export interface DemoData {
  matches: MatchState[];
  cricket: CricketState[];
  training: TrainingSession[];
}

export interface DemoOptions {
  /** Pelaajan tunnus ja nimi (vieraalla GUEST_PLAYER_ID). */
  playerId?: string;
  playerName?: string;
  /** Nykyhetki; kaikki ajat lasketaan siitä taaksepäin. */
  now?: number;
}

/** Ajaa funktion niin, että moottorin Date.now ja Math.random ovat hallittuja: sama siemen tuottaa saman datan. */
function withControlledRuntime<T>(random: Random, clock: { time: number }, run: () => T): T {
  const realNow = Date.now;
  const realRandom = Math.random;
  Date.now = () => clock.time;
  Math.random = random;
  try {
    return run();
  } finally {
    Date.now = realNow;
    Math.random = realRandom;
  }
}

/** Normaalijakautunut luku (Box–Muller). */
function gaussian(random: Random): number {
  let u = 0;
  while (u === 0) u = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

/** Heitto kohti kohdetta annetulla hajonnalla (mm); hajonta on pelaajakohtainen eikä botin tasoista. */
function throwAt(aim: Parameters<typeof aimPoint>[0], sigma: number, random: Random): Hit {
  const p = aimPoint(aim);
  return hitAt(p.x + gaussian(random) * sigma, p.y + gaussian(random) * sigma);
}

interface MatchPlan {
  mode: 301 | 501 | 701;
  legsToWin: 2 | 3;
  opponents: number[]; // indeksit OPPONENTS-listaan
  daysAgo: number;
}

/** Ottelut vanhimmasta uusimpaan: 501 pääasiassa, mukana 301/701, kaksi kolmen pelaajan ottelua. */
function matchPlans(random: Random): MatchPlan[] {
  const plans: MatchPlan[] = [];
  const count = 36;
  for (let i = 0; i < count; i++) {
    const mode = i % 9 === 4 ? 301 : i % 17 === 8 ? 701 : 501;
    const threePlayers = i === 11 || i === 24;
    plans.push({
      mode,
      // Pitkät ottelut (best of 5) ovat väsymysanalyysin aineisto.
      legsToWin: i % 5 === 0 || i % 5 === 3 ? 3 : 2,
      opponents: threePlayers ? [0, 1] : [random() < 0.55 ? 0 : 1],
      daysAgo: DEMO_SPAN_DAYS - (i * (DEMO_SPAN_DAYS - 1)) / (count - 1)
    });
  }
  return plans;
}

/** Pelaa yhden ottelun loppuun moottorilla. Palauttaa null, jos ottelu ei pääty kohtuullisessa tikkamäärässä. */
function playMatch(
  index: number,
  plan: MatchPlan,
  me: Player,
  random: Random,
  clock: { time: number }
): MatchState | null {
  const players = [me, ...plan.opponents.map((i) => OPPONENTS[i].player)];
  // Aloittaja vaihtelee, jotta voittoja ja aloittajan etua ei ole sidottu paikkaan.
  if (index % 2 === 1) players.reverse();
  // Taito paranee viikkojen mittaan (kehityskaaviot).
  const progress = index / 35;
  const mySigma = 14.2 - 1.2 * progress;

  let match: MatchState = initializeMatch(players, plan.mode, 'double_out', 1, plan.legsToWin, 'local');
  let darts = 0;
  while (!match.isFinished) {
    if (++darts > MAX_DARTS_PER_MATCH) return null;
    const active = match.players[match.activePlayerIndex];
    const aim = chooseX01Aim(match);
    let sigma: number;
    if (active.id === me.id) {
      // Väsyminen: kolmannesta legistä alkaen heitto huononee (pitkissä otteluissa loppupuolen keskiarvo laskee).
      const leg = match.completedLegs.length;
      sigma = mySigma * (leg >= 2 ? 1 + 0.16 * (leg - 1) : 1);
    } else {
      sigma = OPPONENTS.find((o) => o.player.id === active.id)!.sigma;
    }
    let hit = throwAt(aim, sigma, random);
    // Heikko tupla: osuma tuplaan jää usein viereiseen yksöiseen.
    const weak = active.id === me.id ? WEAK_DOUBLES[aim.sector] : undefined;
    if (weak && aim.multiplier === 2 && hit.sector === aim.sector && hit.multiplier === 2 && random() < weak) {
      hit = { sector: aim.sector, multiplier: 1 };
    }
    clock.time += DART_MS + Math.floor(random() * 3000);
    const dart: DartThrow = hit.sector === 0 ? createDartThrow(0, 0) : createDartThrow(hit.sector, hit.multiplier);
    match = processThrow(match, dart).nextState;
  }
  return match;
}

/** Cricket-peli moottorin botti-funktioilla: pelaaja ja vastustaja heittävät eri tasoilla. */
function playCricket(
  me: Player,
  opponent: { player: Player; sigma: number },
  variant: 'standard' | 'cut_throat',
  id: string,
  random: Random,
  clock: { time: number }
): CricketState | null {
  let game = createCricket([me, opponent.player], clock.time, id, variant);
  const levelOf = (playerId: string) => (playerId === me.id ? 'casual' : opponent.sigma > 17 ? 'beginner' : 'casual');
  for (let i = 0; i < 400 && !game.isFinished; i++) {
    const active = game.players[game.activePlayerIndex];
    clock.time += DART_MS;
    game = cricketThrow(game, botCricketDart(game, levelOf(active.id), random), clock.time);
  }
  return game.isFinished ? game : null;
}

/** Tuplan osumatodennäköisyys harjoituksessa: heikot tuplat selvästi alle muiden, taso nousee ajan myötä. */
const doubleHitChance = (double: number, level: number): number => {
  const weak = WEAK_DOUBLES[double] !== undefined;
  const base = double === 25 ? 0.15 : double === 20 || double === 16 || double === 8 ? 0.4 : 0.34;
  return Math.min(0.7, (weak ? 0.1 : base) * level);
};

function trainingGames(me: Player, now: number, random: Random, clock: { time: number }): TrainingSession[] {
  const sessions: TrainingSession[] = [];
  const at = (daysAgo: number) => {
    clock.time = now - daysAgo * DAY;
    return clock.time;
  };
  const rename = <T extends TrainingSession>(game: T, name: string): T => ({ ...game, id: `${DEMO_ID_PREFIX}${name}` });

  // Bob's 27: kahdeksan peliä; tulos paranee, D7 ja D12 pysyvät heikkoina.
  for (let i = 0; i < 8; i++) {
    const time = at(40 - i * 5);
    const level = 0.9 + i * 0.045;
    let game = createBobs27(me.id, me.name, false, time);
    for (let double = 1; double <= 20 && !game.isFinished; double++) {
      const p = doubleHitChance(double, level);
      const hits = [random(), random(), random()].filter((r) => r < p).length;
      game = bobs27ThrowRound(game, hits, time + double * 20000);
    }
    sessions.push(rename(game, `bobs27_${i}`));
  }

  // 121: kahdeksan täyttä peliä (20 yritystä); onnistumisprosentti nousee.
  for (let i = 0; i < 8; i++) {
    const time = at(39 - i * 5);
    let game = createCheckout121(me.id, me.name, time);
    while (!game.isFinished) {
      game = checkout121Attempt(game, random() < 0.3 + i * 0.03 ? 3 : null, time + game.attempts.length * 30000);
    }
    sessions.push(rename(game, `checkout121_${i}`));
  }

  // JDC ja Shanghai-harjoitus: pelataan tikka kerrallaan moottorin kohdejärjestyksessä.
  const playScoring = (kind: 'jdc' | 'shanghai_practice', daysAgo: number, level: number, name: string) => {
    const time = at(daysAgo);
    let game = kind === 'jdc' ? createJdc(me.id, me.name, time) : createShanghaiPractice(me.id, me.name, time);
    while (!game.isFinished) {
      const current = practiceProgress(game).current;
      if (!current) break;
      let value: number;
      if (current.kind === 'double') {
        value = random() < doubleHitChance(current.target, level) ? 1 : 0;
      } else {
        // Yksittäinen tikka numeroon: ohi, yksöinen, tupla tai tripla.
        const r = random();
        value = r < 0.3 / level ? 0 : r < 0.72 ? 1 : r < 0.84 ? 2 : 3;
      }
      game = practiceThrow(game, value, game.updatedAt + 8000);
    }
    sessions.push(rename(game, name));
  };
  for (let i = 0; i < 5; i++) playScoring('jdc', 36 - i * 7, 0.9 + i * 0.05, `jdc_${i}`);
  for (let i = 0; i < 4; i++) playScoring('shanghai_practice', 33 - i * 8, 0.9 + i * 0.06, `shanghai_${i}`);

  // Tuplatreeni D7/D12/D11: kolme treeniä, viimeisin vähän parempi kuin ensimmäinen ("ennen → nyt").
  for (let i = 0; i < 3; i++) {
    const time = at(20 - i * 8);
    let game = createDoublesDrill(me.id, me.name, [7, 12, 11], time)!;
    while (!game.isFinished) {
      const target = drillCurrentTarget(game)!;
      const p = target === 11 ? 0.32 : 0.08 + i * 0.07;
      game = drillThrow(game, random() < p, time + game.darts.length * 6000);
    }
    sessions.push(rename(game, `doubles_${i}`));
  }

  return sessions.sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Luo esimerkkidatan: otteluita usealta viikolta, Cricketiä ja harjoituspelejä. Sama siemen ja aika antavat aina
 * saman tuloksen; kaikki tunnukset alkavat `demo_`. Ottelut on lajiteltu uusin ensin kuten historia.
 */
export function generateDemoData(options: DemoOptions = {}): DemoData {
  const now = options.now ?? Date.now();
  const playerId = options.playerId ?? GUEST_PLAYER_ID;
  const playerName = options.playerName ?? 'Vieras';
  const me: Player = { id: playerId, name: playerName, isGuest: true, avatarColor: '#3b82f6' };

  const random = seededRandom(DEMO_SEED);
  const clock = { time: now };

  return withControlledRuntime(random, clock, () => {
    const matches: MatchState[] = [];
    matchPlans(random).forEach((plan, index) => {
      // Ottelut pelataan iltaisin (17–21); viimeisin on aikaisintaan eilen, ettei kellonaika ylitä nykyhetkeä.
      const day = new Date(now - Math.round(plan.daysAgo) * DAY);
      day.setHours(17 + ((index * 7) % 5), (index * 13) % 60, 0, 0);
      clock.time = day.getTime();
      const match = playMatch(index, plan, me, random, clock);
      if (match) matches.push({ ...match, id: `${DEMO_ID_PREFIX}match_${index}` });
    });

    const cricket: CricketState[] = [];
    for (let i = 0; i < 6; i++) {
      clock.time = Math.round(now - (38 - i * 6.5) * DAY);
      const game = playCricket(me, OPPONENTS[i % 2], i % 3 === 2 ? 'cut_throat' : 'standard', `${DEMO_ID_PREFIX}cricket_${i}`, random, clock);
      if (game) cricket.push(game);
    }

    return {
      matches: matches.sort((a, b) => b.createdAt - a.createdAt),
      cricket: cricket.sort((a, b) => b.createdAt - a.createdAt),
      training: trainingGames(me, now, random, clock)
    };
  });
}

/** Onko historiassa esimerkkidataa. */
export const hasDemoData = (data: { matches: { id: string }[]; cricket: { id: string }[]; training: { id: string }[] }): boolean =>
  [...data.matches, ...data.cricket, ...data.training].some((item) => isDemoId(item.id));

/** Onko historiassa muuta kuin esimerkkidataa (oikeita pelejä, joita ei saa ylikirjoittaa). */
export const hasRealData = (data: { matches: { id: string }[]; cricket: { id: string }[]; training: { id: string }[] }): boolean =>
  [...data.matches, ...data.cricket, ...data.training].some((item) => !isDemoId(item.id));
