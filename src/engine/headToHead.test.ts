// Yksikkötestit keskinäisille tilastoille (ajetaan npm test -komennolla).
import { computeHeadToHead, opponentKey } from './headToHead';
import { createDartThrow, initializeMatch, processThrow } from './scoring';
import { MatchState, Multiplier, Player } from '../types/darts';

const makePlayer = (id: string, name: string): Player => ({ id, name, isGuest: false, avatarColor: '#00C896' });

type Dart = [number, Multiplier];

/** Pelaa 101 Double Out -ottelun annetuilla tikoilla (aloittaja on listan ensimmäinen). */
function play(players: Player[], darts: Dart[], id: string, createdAt: number): MatchState {
  let match = initializeMatch(players, 101, 'double_out', 1, 1, 'local');
  for (const [sector, multiplier] of darts) {
    match = processThrow(match, createDartThrow(sector, multiplier)).nextState;
  }
  return { ...match, id, createdAt };
}

// Aloittaja lopettaa: T17 (50) + Bull (D25).
const STARTER_WINS: Dart[] = [[17, 3], [25, 2]];
// Aloittaja heittää kolme ohi, toinen lopettaa.
const SECOND_WINS: Dart[] = [[0, 0], [0, 0], [0, 0], [17, 3], [25, 2]];

export function runHeadToHeadTests() {
  const results: { name: string; passed: boolean }[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });

  const me = makePlayer('uid_me', 'Minä');
  // Sama kaveri lisättynä kahdesti: eri tunnus, nimessä eri kirjainkoko ja välit.
  const matti1 = makePlayer('player_1_aaa', 'Matti');
  const matti2 = makePlayer('player_2_bbb', ' matti ');
  const liisa = makePlayer('uid_liisa', 'Liisa');

  const matches = [
    play([me, matti1], STARTER_WINS, 'a', 1000),
    play([matti2, me], STARTER_WINS, 'b', 2000),
    play([me, matti2], SECOND_WINS, 'c', 3000),
    play([me, liisa], STARTER_WINS, 'd', 4000),
    play([liisa, me, matti1], STARTER_WINS, 'e', 500)
  ];
  const rows = computeHeadToHead(matches, me.id);
  const matti = rows.find((r) => r.key === opponentKey(matti1));
  const liisaRow = rows.find((r) => r.key === opponentKey(liisa));

  check('vastustajia on kaksi, eniten pelattu ensin', rows.length === 2 && rows[0] === matti);
  check('kaverin eri tunnukset yhdistetään nimen perusteella', matti?.matches === 4 && !matti.isAccount);
  check('nimi on uusimmasta ottelusta', matti?.name === ' matti ');
  check('voitot ja tappiot', matti?.player.wins === 1 && matti.opponent.wins === 2);
  check('kolmannen voittama peli ei ole voitto eikä tappio', matti?.otherWinner === 1);
  check('legit', matti?.player.legsWon === 1 && matti.opponent.legsWon === 2);
  // Omat: a (101 pist./2 tikkaa), c (0/3). b:ssä ja e:ssä en ehtinyt heittää.
  check('3 tikan ka. painotetaan tikkojen mukaan', matti?.player.totalDarts === 5 && matti.player.threeDartAvg === 60.6);
  check('lopetusprosentti', matti?.player.checkoutPercentage === 50 && matti.player.checkoutSuccesses === 1);
  check('paras lopetus', matti?.player.bestCheckout === 101 && matti.opponent.bestCheckout === 101);

  check('tilivastustaja tunnistetaan tunnuksesta', liisaRow?.isAccount === true && liisaRow.matches === 2);
  const renamed = play([me, { ...liisa, name: 'Liisa K.' }], STARTER_WINS, 'f', 5000);
  check('tilin nimenvaihto ei jaa vastustajaa', computeHeadToHead([...matches, renamed], me.id)
    .filter((r) => r.isAccount).length === 1);
  check('samanniminen tili ja kaveri pidetään erillään', opponentKey(makePlayer('uid_x', 'Matti')) !== opponentKey(matti1));

  const unfinished = play([me, liisa], [[0, 0]], 'g', 6000);
  const solo = play([me], STARTER_WINS, 'h', 7000);
  check('keskeneräiset ja yksinpelit ohitetaan', computeHeadToHead([unfinished, solo], me.id).length === 0);
  check('vastustajan näkökulma', computeHeadToHead(matches, liisa.id).find((r) => r.key === opponentKey(me))?.player.wins === 1);

  return { allPassed: results.every((r) => r.passed), results };
}
