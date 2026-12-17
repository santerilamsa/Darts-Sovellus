/** @file Verifies Firestore access permissions against the Firebase emulator. Code provenance requires author verification. */

/**
 * Official Firebase Emulator Rules Unit Tests for Darts Pro (darts-sovellus)
 * Uses @firebase/rules-unit-testing to assert ALLOW / DENY permissions.
 *
 * Local execution instructions (requires Java 11+ and Firebase Emulator):
 *   npm install -g firebase-tools
 *   npx firebase emulators:exec --project darts-sovellus "npx tsx test/firestore-rules.spec.ts"
  @remarks Code provenance requires author verification. */

import { initializeTestEnvironment, assertFails, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { initializeMatch, processThrow, createDartThrow } from '../src/engine/scoring';
import { compactMatch, restoreSnapshot, storedAfterThrow, undoSnapshot } from '../src/engine/matchCompact';
import { createCricket, cricketThrow, cricketEndTurn } from '../src/engine/cricket';
import { createDuelState, duelThrowAtc, duelThrowHalveIt, duelThrowScoring, type DuelGame } from '../src/engine/practiceDuel';
import { forfeitCricket, forfeitX01 } from '../src/engine/forfeit';
import {
  createOnlineParty,
  forfeitParty,
  onlineKillerThrow,
  onlineShanghaiThrow,
  type OnlineKiller,
  type OnlinePartyState,
  type OnlineShanghai,
  type PartyKind
} from '../src/engine/onlineParty';
import type { ShanghaiHit } from '../src/engine/shanghai';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
const firestoreDeleteField = () => firebase.firestore.FieldValue.delete();
import type { AtcState, CricketDart, CricketState, HalveItState, JdcState, MatchState, Multiplier, Player, ShanghaiPracticeState } from '../src/types/darts';
const must = (ok: boolean, message: string) => {
  if (!ok) throw new Error(message);
};
import * as fs from 'fs';
import * as path from 'path';

const PROJECT_ID = 'darts-sovellus';
const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');

/** Runs the test cases and returns individual results and overall status.  @remarks Code provenance requires author verification. */
export async function runEmulatorRulesTests() {
  console.log('--- Initializing Firebase Rules Unit Testing Environment ---');
  let testEnv: RulesTestEnvironment | null = null;

  try {
    const rules = fs.readFileSync(RULES_PATH, 'utf8');
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules,
        host: '127.0.0.1',
        port: 8080
      }
    });

    console.log('Firebase Emulator connection established on 127.0.0.1:8080');

    // Ylläpitäjä tunnistetaan /admins/{uid}-dokumentista (sähköpostia ei enää kovakoodata säännöissä)
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('admins').doc('admin_testaaja').set({ createdAt: Date.now() });
    });

    const unauthedDb = testEnv.unauthenticatedContext().firestore();
    const aliceDb = testEnv.authenticatedContext('alice', { email: 'alice@example.com' }).firestore();
    const bobDb = testEnv.authenticatedContext('bob', { email: 'bob@example.com' }).firestore();

    // Kuten sovellus: pelitoiminto (aloitus, heitto, kumoaminen, luovutus) leimataan aina palvelimen ajalla
    // (lastActionAt), ja säännöt vaativat leiman. Aulan liittyminen, poistuminen ja uusinta jäävät leimaamatta.
    // NO_STAMP-kenttä ohittaa leimauksen testeissä, jotka todentavat leimaamattoman kirjoituksen hylkäämisen.
    const NO_STAMP = '__noStamp';
    const docProto = Object.getPrototypeOf(aliceDb.collection('onlineRooms').doc('proto'));
    const originalUpdate = docProto.update;
    docProto.update = function (this: { path: string }, data: Record<string, unknown>, ...rest: unknown[]) {
      const isRoom = /^online(Cricket|Practice|Party)?Rooms\//.test(this.path);
      const lobbyChange = data.status === 'waiting' || 'leftIds' in data ||
        ('connectedPlayers' in data && data.status !== 'playing' && data.status !== 'finished');
      if (NO_STAMP in data) {
        const { [NO_STAMP]: _skip, ...rawData } = data;
        return originalUpdate.call(this, rawData, ...rest);
      }
      if (isRoom && !lobbyChange && !('lastActionAt' in data)) {
        return originalUpdate.call(this, { ...data, lastActionAt: firebase.firestore.FieldValue.serverTimestamp() }, ...rest);
      }
      return originalUpdate.call(this, data, ...rest);
    };
    const adminDb = testEnv.authenticatedContext('admin_testaaja', { 
      email: 'admin@example.com', 
      email_verified: true 
    }).firestore();

    // 1. Unauthenticated operations blocked by default-deny
    await assertFails(unauthedDb.collection('users').doc('alice').get());
    await assertFails(unauthedDb.collection('onlineRooms').doc('ROOM1').get());
    console.log('PASS 1: Unauthenticated operations denied by catch-all.');

    // 2. Private profile isolation vs public display
    await assertSucceeds(aliceDb.collection('users').doc('alice').set({
      id: 'alice',
      email: 'alice@example.com',
      nickname: 'AliceDarts',
      createdAt: Date.now()
    }));
    await assertFails(bobDb.collection('users').doc('alice').get());
    await assertFails(bobDb.collection('users').get());
    console.log('PASS 2: Private PII (/users) isolated to owner; listing denied to non-admins.');

    await assertSucceeds(aliceDb.collection('publicProfiles').doc('alice').set({
      id: 'alice',
      nickname: 'AliceDarts',
      avatarColor: '#10b981',
      joinedAt: Date.now()
    }));
    await assertSucceeds(bobDb.collection('publicProfiles').doc('alice').get());
    console.log('PASS 3: Public profile (/publicProfiles) readable by authenticated users.');

    // 3. Online room creation
    // [AI] Uuden huoneen pakolliset kentät (huoneen luontisääntö vaatii puhtaan alkutilan).
    const roomMaps = (ids: string[]) => ({
      turnStartScore: Object.fromEntries(ids.map((id) => [id, 501])),
      legsWon: Object.fromEntries(ids.map((id) => [id, 0])),
      setsWon: Object.fromEntries(ids.map((id) => [id, 0])),
      allTurns: [],
      completedLegs: [],
      currentTurnDarts: []
    });

    const initialRoomData = {
      roomCode: 'ROOM-101',
      hostUserId: 'alice',
      status: 'waiting',
      connectedPlayers: [{ userId: 'alice', name: 'Alice' }],
      matchState: {
        mode: 501,
        finishRule: 'double_out',
        setsToWin: 1,
        legsToWin: 2,
        activePlayerIndex: 0,
        isFinished: false,
        players: [{ id: 'alice', name: 'Alice', isGuest: false, avatarColor: '#10b981' }],
        playerScores: { alice: 501 },
        ...roomMaps(['alice'])
      },
      version: 1,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    await assertSucceeds(aliceDb.collection('onlineRooms').doc('ROOM-101').set(initialRoomData));
    console.log('PASS 4: Room creation succeeded for host.');

    // [AI] Huone valmiiksi muokatuilla pisteillä -> fails
    await assertFails(aliceDb.collection('onlineRooms').doc('ROOM-102').set({
      ...initialRoomData,
      roomCode: 'ROOM-102',
      matchState: { ...initialRoomData.matchState, playerScores: { alice: 40 } }
    }));
    console.log('PASS 4b: Room creation with a pre-lowered score blocked.');

    // [AI] Double In -huone, 701 ja pidempi ottelu sallitaan; tuntematon aloitussääntö hylätään.
    const doubleInRoom = {
      ...initialRoomData,
      roomCode: 'ROOM-DI',
      matchState: { ...initialRoomData.matchState, mode: 701, playerScores: { alice: 701 }, ...roomMaps(['alice']), turnStartScore: { alice: 701 }, startRule: 'double_in', setsToWin: 2, legsToWin: 3 }
    };
    await assertSucceeds(aliceDb.collection('onlineRooms').doc('ROOM-DI').set(doubleInRoom));
    await assertFails(aliceDb.collection('onlineRooms').doc('ROOM-DX').set({
      ...doubleInRoom,
      roomCode: 'ROOM-DX',
      matchState: { ...doubleInRoom.matchState, startRule: 'triple_in' }
    }));
    console.log('PASS 4c: Double In room allowed, unknown start rule blocked.');

    // [AI] Liittyjä ei voi vaihtaa aloitussääntöä.
    await assertFails(bobDb.collection('onlineRooms').doc('ROOM-DI').update({
      connectedPlayers: [{ userId: 'alice', name: 'Alice' }, { userId: 'bob', name: 'Bob' }],
      matchState: {
        ...doubleInRoom.matchState,
        startRule: 'straight_in',
        players: [...doubleInRoom.matchState.players, { id: 'bob', name: 'Bob', isGuest: false, avatarColor: '#3b82f6' }],
        playerScores: { alice: 701, bob: 701 },
        ...roomMaps(['alice', 'bob']),
        turnStartScore: { alice: 701, bob: 701 }
      },
      version: 2,
      updatedAt: Date.now()
    }));
    // Sama liittyminen ilman sääntömuutosta onnistuu (hylkäys johtui aloitussäännöstä).
    await assertSucceeds(bobDb.collection('onlineRooms').doc('ROOM-DI').update({
      connectedPlayers: [{ userId: 'alice', name: 'Alice' }, { userId: 'bob', name: 'Bob' }],
      matchState: {
        ...doubleInRoom.matchState,
        players: [...doubleInRoom.matchState.players, { id: 'bob', name: 'Bob', isGuest: false, avatarColor: '#3b82f6' }],
        playerScores: { alice: 701, bob: 701 },
        ...roomMaps(['alice', 'bob']),
        turnStartScore: { alice: 701, bob: 701 }
      },
      version: 2,
      updatedAt: Date.now()
    }));
    // [AI] Isäntä ei voi vaihtaa aloitussääntöä käynnistäessään.
    await assertFails(aliceDb.collection('onlineRooms').doc('ROOM-DI').update({
      status: 'playing',
      'matchState.startRule': 'straight_in'
    }));
    console.log('PASS 4d: Start rule cannot change on join or start.');

    // [AI] Isäntä ei voi aloittaa x01-ottelua yksin (yksin pelattu verkko-ottelu päätyisi tulostauluun).
    await assertSucceeds(aliceDb.collection('onlineRooms').doc('ROOM-SOLO').set({ ...initialRoomData, roomCode: 'ROOM-SOLO' }));
    await assertFails(aliceDb.collection('onlineRooms').doc('ROOM-SOLO').update({ status: 'playing' }));
    console.log('PASS 4e: Host cannot start an online match alone.');

    // 4. Joining room: Tampering attacks blocked
    // Bob attempts to replace Alice with himself
    await assertFails(bobDb.collection('onlineRooms').doc('ROOM-101').update({
      connectedPlayers: [{ userId: 'bob', name: 'Bob' }]
    }));
    console.log('PASS 5: Joining attack overwriting existing players blocked.');

    // Bob attempts to hijack host
    await assertFails(bobDb.collection('onlineRooms').doc('ROOM-101').update({
      hostUserId: 'bob'
    }));
    console.log('PASS 6: Host hijack blocked.');

    // Bob legitimately joins preserving Alice
    await assertSucceeds(bobDb.collection('onlineRooms').doc('ROOM-101').update({
      connectedPlayers: [
        { userId: 'alice', name: 'Alice' },
        { userId: 'bob', name: 'Bob' }
      ],
      matchState: {
        mode: 501,
        finishRule: 'double_out',
        setsToWin: 1,
        legsToWin: 2,
        activePlayerIndex: 0,
        isFinished: false,
        players: [
          { id: 'alice', name: 'Alice', isGuest: false, avatarColor: '#10b981' },
          { id: 'bob', name: 'Bob', isGuest: false, avatarColor: '#3b82f6' }
        ],
        playerScores: { alice: 501, bob: 501 },
        ...roomMaps(['alice', 'bob'])
      },
      version: 2,
      updatedAt: Date.now()
    }));
    console.log('PASS 7: Legitimate player join allowed preserving all players.');

    // 5. Host starting match
    // Bob attempts to start match as non-host -> fails
    await assertFails(bobDb.collection('onlineRooms').doc('ROOM-101').update({
      status: 'playing'
    }));
    console.log('PASS 8: Non-host starting match blocked.');

    // [AI] Host cannot start the match as already finished (forged win)
    await assertFails(aliceDb.collection('onlineRooms').doc('ROOM-101').update({
      status: 'playing',
      'matchState.isFinished': true,
      'matchState.winnerPlayerId': 'alice'
    }));
    console.log('PASS 8b: Host starting match as finished blocked.');

    // Alice (host) starts match -> succeeds
    await assertSucceeds(aliceDb.collection('onlineRooms').doc('ROOM-101').update({
      status: 'playing',
      connectedPlayers: [
        { userId: 'alice', name: 'Alice' },
        { userId: 'bob', name: 'Bob' }
      ],
      matchState: {
        mode: 501,
        finishRule: 'double_out',
        setsToWin: 1,
        legsToWin: 2,
        activePlayerIndex: 0,
        isFinished: false,
        players: [
          { id: 'alice', name: 'Alice', isGuest: false, avatarColor: '#10b981' },
          { id: 'bob', name: 'Bob', isGuest: false, avatarColor: '#3b82f6' }
        ],
        playerScores: { alice: 501, bob: 501 },
        ...roomMaps(['alice', 'bob'])
      }
    }));
    console.log('PASS 9: Host starting match allowed.');

    // 6. Dart throw: Active player vs Inactive player & Opponent score tampering
    // Bob (not active player) tries to submit score -> fails
    await assertFails(bobDb.collection('onlineRooms').doc('ROOM-101').update({
      matchState: {
        mode: 501,
        finishRule: 'double_out',
        setsToWin: 1,
        legsToWin: 2,
        activePlayerIndex: 1,
        isFinished: false,
        players: [
          { id: 'alice', name: 'Alice', isGuest: false, avatarColor: '#10b981' },
          { id: 'bob', name: 'Bob', isGuest: false, avatarColor: '#3b82f6' }
        ],
        playerScores: { alice: 501, bob: 441 }
      },
      version: 3,
      updatedAt: Date.now()
    }));
    console.log('PASS 10: Inactive player submitting throw blocked.');

    // Alice tries to tamper with Bob's score while throwing -> fails
    await assertFails(aliceDb.collection('onlineRooms').doc('ROOM-101').update({
      matchState: {
        mode: 501,
        finishRule: 'double_out',
        setsToWin: 1,
        legsToWin: 2,
        activePlayerIndex: 1,
        isFinished: false,
        players: [
          { id: 'alice', name: 'Alice', isGuest: false, avatarColor: '#10b981' },
          { id: 'bob', name: 'Bob', isGuest: false, avatarColor: '#3b82f6' }
        ],
        playerScores: { alice: 441, bob: 999 } // Bob's score tampered!
      },
      version: 3,
      updatedAt: Date.now()
    }));
    console.log('PASS 11: Active player tampering with opponent score blocked.');

    // 7. Match finishing & Winner integrity
    // [AI] Alice yrittää julistaa itsensä voittajaksi 441 pisteestä (yli yhden tikan muutos) -> fails
    await assertFails(aliceDb.collection('onlineRooms').doc('ROOM-101').update({
      status: 'finished',
      matchState: {
        mode: 501,
        finishRule: 'double_out',
        setsToWin: 1,
        legsToWin: 2,
        activePlayerIndex: 0,
        isFinished: true,
        winnerPlayerId: 'alice',
        players: [
          { id: 'alice', name: 'Alice', isGuest: false, avatarColor: '#10b981' },
          { id: 'bob', name: 'Bob', isGuest: false, avatarColor: '#3b82f6' }
        ],
        playerScores: { alice: 0, bob: 501 },
        completedLegs: [{ legIndex: 1 }]
      },
      version: 4,
      updatedAt: Date.now()
    }));
    console.log('PASS 13: Faked win (own score set to 0) blocked.');

    // [AI] Moottoripohjaiset huonetestit: jokainen heitto lasketaan oikealla pelimoottorilla (processThrow),
    // joten säännöt testataan täsmälleen niitä tilasiirtymiä vastaan, jotka sovellus oikeasti kirjoittaa.
    const clean = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
    const alicePlayer: Player = { id: 'alice', name: 'Alice', isGuest: false, avatarColor: '#10b981' };
    const bobPlayer: Player = { id: 'bob', name: 'Bob', isGuest: false, avatarColor: '#3b82f6' };
    const dbs: Record<string, typeof aliceDb> = { alice: aliceDb, bob: bobDb };

    const seedRoom = async (code: string, match: MatchState) => {
      await testEnv!.withSecurityRulesDisabled(async (ctx) => {
        await ctx.firestore().collection('onlineRooms').doc(code).set({
          roomCode: code,
          hostUserId: 'alice',
          status: 'playing',
          version: 1,
          connectedPlayers: [
            { userId: 'alice', name: 'Alice', avatarColor: '#10b981', isHost: true },
            { userId: 'bob', name: 'Bob', avatarColor: '#3b82f6', isHost: false }
          ],
          matchState: clean(match),
          createdAt: Date.now(),
          updatedAt: Date.now()
        });
      });
    };
    const freshMatch = (mode: 101 | 301 | 501, sets: number, legs: number) =>
      initializeMatch([alicePlayer, bobPlayer], mode, 'double_out', sets, legs, 'online');
    const readRoom = async (code: string) => {
      let data: any;
      await testEnv!.withSecurityRulesDisabled(async (ctx) => {
        data = (await ctx.firestore().collection('onlineRooms').doc(code).get()).data();
      });
      return data;
    };
    // Kuten sovellus: uusi legi tallennetaan tiiviinä, ja heiton mukana tallennetaan tiivis kumoamistila
    // (tai säilytetään summana syötetyn vuoron kumoamistila). raw = tila kirjoitetaan sellaisenaan
    // (hyökkäystesti, joka on jo muokannut tallennusmuotoista tilaa).
    const write = async (uid: string, code: string, next: MatchState, undo?: unknown, raw = false) => {
      const stored = (await readRoom(code)).matchState;
      return dbs[uid].collection('onlineRooms').doc(code).update({
        matchState: raw ? clean(next) : clean(storedAfterThrow(stored, next)),
        undo: undo === undefined ? clean(undoSnapshot(uid, stored)) : undo,
        status: next.isFinished ? 'finished' : 'playing',
        version: 2,
        updatedAt: Date.now()
      });
    };
    const activeUid = (m: MatchState) => m.players[m.activePlayerIndex].id;
    const engineThrow = (m: MatchState, sector: number, mult: Multiplier) =>
      processThrow(m, createDartThrow(sector, mult)).nextState;

    // PASS 12: kokonainen 2 pelaajan ottelu (bust, 3 tikan vuorot, legin, erän ja ottelun voitto) tikka tikalta.
    {
      let state = freshMatch(101, 2, 1);
      await seedRoom('ROOM-301', state);
      const darts: [number, Multiplier][] = [
        [20, 3], [20, 3],            // Alice: T20 (41), T20 -> bust (palaa 101:een)
        [20, 1], [20, 1], [20, 1],   // Bob: kolme singleä (101 -> 41)
        [20, 3], [1, 1], [20, 2],    // Alice: T20, S1, D20 -> legi ja erä Alicelle
        [20, 3], [1, 1], [20, 2],    // Bob aloittaa uuden legin: voittaa legin ja erän
        [20, 3], [1, 1], [20, 2]     // Alice aloittaa: voittaa ottelun
      ];
      for (const [sector, mult] of darts) {
        const uid = activeUid(state);
        state = engineThrow(state, sector, mult);
        await assertSucceeds(write(uid, 'ROOM-301', state));
      }
      if (!state.isFinished || state.winnerPlayerId !== 'alice') throw new Error('Test setup: match should end with Alice winning');
      console.log('PASS 12: Full match (bust, turns, leg, set and match win) accepted dart by dart.');
    }

    // PASS 14: hyökkäykset aktiivisen heittäjän kirjoittamaa tilaa vastaan. Jokaisessa lähtökohta on tuore peli,
    // jossa Alice on vuorossa, ja oikea heitto muokataan hyökkäykseksi.
    {
      const code = 'ROOM-302';
      const base = freshMatch(101, 2, 2);
      await seedRoom(code, base);
      const legit = engineThrow(base, 20, 3); // T20: 101 -> 41, vuoro jatkuu
      const attack = async (label: string, mutate: (m: any) => void, from: MatchState = base, next: MatchState = legit) => {
        const bad: any = clean(next);
        mutate(bad);
        await assertFails(write('alice', code, bad));
        console.log(`  DENIED: ${label}`);
      };

      await attack('vuoron ohitus kesken vuoron (activePlayerIndex 1)', (m) => { m.activePlayerIndex = 1; });
      await attack('vuoron tikat tyhjennetty ilman vuorohistoriaa', (m) => { m.currentTurnDarts = []; });
      await attack('väärennetty vuoro lisätty historiaan kesken vuoron', (m) => {
        m.allTurns.push({ turnIndex: 1, playerId: 'alice', startScore: 101, endScore: 0, darts: [], turnScore: 101, isBust: false, checkoutOpportunity: true, checkoutHit: true });
      });
      await attack('ylimääräinen kenttä ottelun tilassa', (m) => { m.hacked = true; });
      await attack('legi lisätty ilman että legi päättyi', (m) => { m.legsWon.alice = 1; });
      await attack('erä lisätty ilman että erä päättyi', (m) => { m.setsWon.alice = 1; });
      await attack('turnStartScore muutettu kesken vuoron', (m) => { m.turnStartScore.alice = 41; });
      await attack('pistemuutos suurempi kuin yksi tikka (101 -> 21)', (m) => { m.playerScores.alice = 21; });
      await attack('voittaja julistettu ilman voittoa', (m) => { m.winnerPlayerId = 'alice'; });
      await attack('ottelu merkitty päättyneeksi ilman voittoa', (m) => { m.isFinished = true; });

      // Vuoron päättyminen: Alice heittää kaksi tikkaa laillisesti ja kolmannessa yritetään huijata.
      let s2 = legit;
      await assertSucceeds(write('alice', code, s2));
      s2 = engineThrow(s2, 1, 1); // S1 (40), vuoro jatkuu
      await assertSucceeds(write('alice', code, s2));
      const third = engineThrow(s2, 1, 1); // S1 (39), kolmas tikka päättää vuoron
      await attack('kolmannen tikan jälkeen vuoro ei vaihdu (Alice jatkaa)', (m) => { m.activePlayerIndex = 0; }, s2, third);
      await attack('vuoron päättyessä vuorohistoriaan väärä pelaaja', (m) => { m.allTurns[m.allTurns.length - 1].playerId = 'bob'; }, s2, third);
      await attack('vuoron päättyessä vuorohistoria tyhjennetty', (m) => { m.allTurns = []; }, s2, third);
      await attack('vuoron päättyessä vastustajan pisteet muutettu', (m) => { m.playerScores.bob = 1; }, s2, third);
      await assertSucceeds(write('alice', code, third));
      console.log('PASS 14: Attacks on turn order, history, legs, sets and extra fields blocked; legit turn end accepted.');
    }

    // PASS 14b: oman viimeisimmän heiton tai summana syötetyn vuoron kumoaminen
    {
      const code = 'ROOM-UNDO';
      const base = freshMatch(101, 1, 1);
      await seedRoom(code, base);
      const undo = async (uid: string, matchState?: unknown) => {
        const room = await readRoom(code);
        return dbs[uid].collection('onlineRooms').doc(code).update({
          matchState: matchState ?? clean(restoreSnapshot(room.matchState, room.undo)),
          undo: firestoreDeleteField(),
          version: 3,
          updatedAt: Date.now()
        });
      };
      const first = engineThrow(base, 20, 1);
      await assertFails(write('alice', code, first, null)); // heitto ilman kumoamistilaa
      await assertFails(write('alice', code, first, { by: 'alice', matchState: clean(first) })); // keksitty tila
      await assertFails(write('alice', code, first, { by: 'bob', matchState: clean(base) })); // väärä tekijä
      await assertSucceeds(write('alice', code, first));
      await assertFails(undo('bob'));
      await assertFails(undo('alice', { ...clean(base), playerScores: { alice: 1, bob: 101 } }));
      await assertSucceeds(undo('alice'));
      await assertFails(undo('alice', clean(base))); // vain kerran
      // Summana syötetty vuoro: kolme tikkaa, yksi kumoamistila, kumoaminen palauttaa koko vuoron.
      // Vanha, kokonainen kumoamistila (ennen tiivistä muotoa luoduissa huoneissa) toimii edelleen.
      const visitUndo = { by: 'alice', matchState: (await readRoom(code)).matchState };
      let m = base;
      for (let i = 0; i < 3; i++) {
        m = engineThrow(m, 5, 1);
        await assertSucceeds(write('alice', code, m, visitUndo));
      }
      await assertFails(undo('bob'));
      await assertSucceeds(undo('alice'));
      must((await readRoom(code)).matchState.playerScores.alice === 101, 'undo should restore the whole visit');
      // Vastustajan heiton jälkeen omaa heittoa ei voi enää kumota.
      m = base;
      for (let i = 0; i < 3; i++) {
        m = engineThrow(m, 5, 1);
        await assertSucceeds(write('alice', code, m));
      }
      await assertSucceeds(write('bob', code, engineThrow(m, 20, 1)));
      await assertFails(undo('alice'));
      console.log('PASS 14b: Own last throw or visit can be undone; forged, repeated and late undos blocked.');
    }

    // PASS 15: ei-aktiivinen pelaaja ei voi kirjoittaa vaikka tila olisi moottorin mukainen
    {
      const code = 'ROOM-303';
      const base = freshMatch(101, 1, 1);
      await seedRoom(code, base);
      await assertFails(write('bob', code, engineThrow(base, 20, 3)));
      console.log('PASS 15: Non-active player cannot submit even a valid-looking throw.');
    }

    // PASS 16: legin päättäminen vaatii oikeat pisteiden palautukset, aloittajan kierron ja oikeat legit
    {
      const code = 'ROOM-304';
      let m = freshMatch(101, 1, 2);
      await seedRoom(code, m);
      const play = async (sector: number, mult: Multiplier) => {
        const uid = activeUid(m);
        m = engineThrow(m, sector, mult);
        await assertSucceeds(write(uid, code, m));
      };
      // Alice: T20 + kaksi huti (41 jää), Bob: T20 + kaksi huti (41 jää)
      await play(20, 3); await play(0, 0); await play(0, 0);
      await play(20, 3); await play(0, 0); await play(0, 0);
      // Alice: S1 (40) ja sen jälkeen D20 päättää legin (legsToWin 2, ottelu jatkuu)
      await play(1, 1);
      const legWon = engineThrow(m, 20, 2);
      if (legWon.completedLegs.length !== 1 || legWon.isFinished) throw new Error('Test setup: expected a leg win with the match continuing');

      const forged: any = clean(legWon);
      forged.legsWon.alice = 2; // yritys hypätä suoraan eteenpäin
      await assertFails(write('alice', code, forged));
      const noReset: any = clean(legWon);
      noReset.playerScores.bob = 10; // vastustajan pisteet eivät palaudu legin alkuun
      await assertFails(write('alice', code, noReset));
      const wrongStarter: any = clean(legWon);
      wrongStarter.activePlayerIndex = 0; // aloittajan pitäisi kiertää Bobille
      await assertFails(write('alice', code, wrongStarter));
      await assertSucceeds(write('alice', code, legWon));
      console.log('PASS 16: Leg win accepted only with reset scores, rotating starter and correct legs.');
    }

    // PASS 17: [AI] sääntöaukot A1–A3. Ottelu pelataan moottorilla (101, Double Out, 3 legiä voittoon), ja
    // jokaisessa kohdassa oikeaa seuraavaa tilaa muokataan hyökkäykseksi: väärennetty voitto (A1),
    // vastustajan legien, erien tai bust-pisteiden muutos (A2) ja historian muokkaus (A3).
    {
      const code = 'ROOM-305';
      let m = freshMatch(101, 1, 3);
      await seedRoom(code, m);
      const play = async (sector: number, mult: Multiplier) => {
        const uid = activeUid(m);
        m = engineThrow(m, sector, mult);
        await assertSucceeds(write(uid, code, m));
      };
      // Hyökkäys muokkaa tilaa sellaisena kuin se kirjoitettaisiin huoneeseen (vanhat legit mukana),
      // muuten apufunktio korvaisi muokatut vanhat legit huoneen omilla.
      const deny = async (label: string, next: MatchState, mutate: (x: any) => void) => {
        const bad: any = clean(storedAfterThrow((await readRoom(code)).matchState, next));
        mutate(bad);
        await assertFails(write(activeUid(m), code, bad, undefined, true));
        console.log(`  DENIED: ${label}`);
      };
      const lastDart = (x: any) => {
        const turn = x.allTurns[x.allTurns.length - 1];
        return turn.darts[turn.darts.length - 1];
      };

      // Legi 1: Alice jättää 40, Bob heittää T20 ja S1 (40) ja lopettaa D20:lla.
      await play(20, 3); await play(1, 1); await play(0, 0);
      await play(20, 3);
      const bobSecond = engineThrow(m, 1, 1);
      await deny('A3: vuoron aiemman tikan muokkaus', bobSecond, (x) => { x.currentTurnDarts[0].score = 0; });
      await deny('A3: vanhan vuoron muokkaus kesken vuoron', bobSecond, (x) => { x.allTurns[0].turnScore = 0; x.allTurns[0].endScore = 101; });
      await deny('A3: valmis erä lisätty kesken legin', bobSecond, (x) => {
        x.completedSets = [{ setIndex: 1, winnerPlayerId: 'bob', legsWon: { alice: 0, bob: 3 }, completedAt: 1 }];
      });
      await play(1, 1);
      const bobLeg = engineThrow(m, 20, 2);
      must(bobLeg.completedLegs.length === 1 && !bobLeg.isFinished, 'Test setup: Bob should win leg 1');
      await deny('A1: ottelun voitto julistettu jo ensimmäisestä legistä', bobLeg, (x) => {
        x.isFinished = true;
        x.winnerPlayerId = 'bob';
        x.playerScores = { ...clean(m).playerScores, bob: 0 };
        x.turnStartScore = clean(m).turnStartScore;
        x.activePlayerIndex = m.activePlayerIndex;
      });
      await deny('A1: lopettava tikka ei vastaa pisteitä (S20 merkitty 40:ksi)', bobLeg, (x) => {
        Object.assign(lastDart(x), { sector: 20, multiplier: 1, score: 40 });
      });
      await deny('A3: vanhat vuorot järjestetty uudelleen vuoron päättyessä', bobLeg, (x) => {
        [x.allTurns[0], x.allTurns[1]] = [x.allTurns[1], x.allTurns[0]];
      });
      await assertSucceeds(write('bob', code, bobLeg));
      m = bobLeg;

      // Legi 2: Bob aloittaa (kolme huti), Alice heittää T20, S1 ja lopettaa D20:lla.
      await play(0, 0); await play(0, 0); await play(0, 0);
      await play(20, 3); await play(1, 1);
      const aliceLeg = engineThrow(m, 20, 2);
      must(aliceLeg.legsWon.alice === 1 && aliceLeg.legsWon.bob === 1, 'Test setup: legs should be 1-1');
      await deny('A2: vastustajan legien nollaus', aliceLeg, (x) => { x.legsWon.bob = 0; });
      await deny('A2: vastustajan erien muutos', aliceLeg, (x) => { x.setsWon.bob = 1; });
      await deny('A3: aiemman legin voittajan vaihto', aliceLeg, (x) => { x.completedLegs[0].winnerPlayerId = 'alice'; });
      await deny('A3: kaksi legiä lisätty kerralla', aliceLeg, (x) => { x.completedLegs.push({ ...x.completedLegs[1] }); });
      await assertSucceeds(write('alice', code, aliceLeg));
      m = aliceLeg;

      // Legi 3: Alice aloittaa (kolme huti), Bob jättää 20, Alicen vuoron lopussa Bobin bust-pisteitä yritetään muuttaa.
      await play(0, 0); await play(0, 0); await play(0, 0);
      await play(20, 3); await play(1, 1); await play(20, 1);
      await play(0, 0); await play(0, 0);
      const aliceTurnEnd = engineThrow(m, 0, 0);
      must(aliceTurnEnd.turnStartScore.bob === 20, 'Test setup: Bob should start his turn from 20');
      await deny('A2: vastustajan vuoron alun pisteet palautettu 101:een', aliceTurnEnd, (x) => { x.turnStartScore.bob = 101; });
      await deny('A2: oman vuoron alun pisteet muutettu vuoron vaihtuessa', aliceTurnEnd, (x) => { x.turnStartScore.alice = 1; });
      await assertSucceeds(write('alice', code, aliceTurnEnd));
      m = aliceTurnEnd;

      // Bobilla 20 jäljellä: lopetus singlellä ei kelpaa Double Outissa, D10 kelpaa.
      const bobFinish = engineThrow(m, 10, 2);
      must(bobFinish.legsWon.bob === 2 && !bobFinish.isFinished, 'Test setup: Bob should win leg 3');
      await deny('A1: lopetus singlellä Double Outissa', bobFinish, (x) => {
        Object.assign(lastDart(x), { sector: 20, multiplier: 1, score: 20, isDouble: true });
      });
      await deny('A1: pisteet nollaan ilman legin päättymistä', engineThrow(m, 0, 0), (x) => {
        x.playerScores.bob = 0;
      });
      await assertSucceeds(write('bob', code, bobFinish));
      console.log('PASS 17: Forged wins, opponent leg/set/bust tampering and history rewrites blocked (A1-A3).');
    }

    // PASS 17c: [AI] aloittajan kierto erien välillä: 2-0-erän jälkeen uuden erän aloittaa toinen pelaaja.
    {
      const code = 'ROOM-307';
      let m = freshMatch(101, 2, 2);
      await seedRoom(code, m);
      const play = async (sector: number, mult: Multiplier) => {
        const uid = activeUid(m);
        m = engineThrow(m, sector, mult);
        await assertSucceeds(write(uid, code, m));
      };
      const aliceFinish = async () => { await play(20, 3); await play(1, 1); };
      await aliceFinish(); await play(20, 2); // legi 1 Alicelle, Bob aloittaa legin 2
      await play(0, 0); await play(0, 0); await play(0, 0);
      await aliceFinish();
      const setWon = engineThrow(m, 20, 2);
      must(setWon.setsWon.alice === 1 && activeUid(setWon) === 'bob', 'Test setup: Bob should start set 2');
      const oldFormula: any = clean(setWon);
      Object.assign(oldFormula, { activePlayerIndex: 0, legStarterIndex: 0, setStarterIndex: 0 });
      await assertFails(write('alice', code, oldFormula));
      const forgedStarter: any = clean(setWon);
      forgedStarter.setStarterIndex = 0;
      await assertFails(write('alice', code, forgedStarter));
      await assertSucceeds(write('alice', code, setWon));
      m = setWon;
      const midLeg: any = clean(engineThrow(m, 0, 0));
      midLeg.legStarterIndex = 0;
      await assertFails(write('bob', code, midLeg));
      console.log('PASS 17c: Set starter rotates between sets and starter fields cannot be forged.');
    }

    // PASS 17d: tiivis tallennusmuoto. 20 legin ottelu mahtuu huoneeseen (ennen n. 1,2 MiB), heitto ja
    // kumoaminen toimivat, eikä kumoamisella voi lyhentää tai väärentää historiaa.
    {
      const code = 'ROOM-308';
      let m = freshMatch(101, 1, 11);
      for (let leg = 0; leg < 20; leg++) {
        for (let i = 0; i < 60; i++) m = engineThrow(m, 0, 0);
        m = engineThrow(m, 20, 3); m = engineThrow(m, 1, 1); m = engineThrow(m, 20, 2);
      }
      must(m.completedLegs.length === 20 && !m.isFinished, 'Test setup: expected 20 legs');
      await seedRoom(code, compactMatch(m));
      const thrower = activeUid(m);
      const other = thrower === 'alice' ? 'bob' : 'alice';
      const before = (await readRoom(code)).matchState;
      const next = engineThrow(m, 20, 1);
      await assertSucceeds(write(thrower, code, next));
      const room = await readRoom(code);
      const bytes = JSON.stringify(room).length;
      must(bytes < 600_000, `Room document too large: ${bytes}`);
      const restored: any = clean(restoreSnapshot(room.matchState, room.undo));
      must(restored.allTurns.length === before.allTurns.length, 'restore keeps the history');
      const sendUndo = (who: string, matchState: unknown) =>
        dbs[who].collection('onlineRooms').doc(code).update({ matchState, undo: firestoreDeleteField(), version: 3, updatedAt: Date.now() });
      await assertFails(sendUndo(other, restored));
      await assertFails(sendUndo(thrower, { ...restored, allTurns: restored.allTurns.slice(1) }));
      await assertFails(sendUndo(thrower, { ...restored, completedLegs: [] }));
      await assertFails(sendUndo(thrower, { ...restored, playerScores: { alice: 2, bob: 101 } }));
      await assertSucceeds(sendUndo(thrower, restored));
      // Keksitty tiivis kumoamistila (väärä pituus tai muutetut pisteet) hylätään.
      const snap: any = clean(undoSnapshot(thrower, (await readRoom(code)).matchState));
      await assertFails(write(thrower, code, next, { ...snap, turns: 0 }));
      await assertFails(write(thrower, code, next, { ...snap, matchState: { ...snap.matchState, playerScores: { alice: 2, bob: 2 } } }));
      await assertSucceeds(write(thrower, code, next, snap));
      console.log(`PASS 17d: 20-leg match stays small (${Math.round(bytes / 1024)} KiB); compact undo works and cannot be forged.`);
    }

    // PASS 17b: [AI] pitkä historia (yli 600 vuoroa) ei ylitä sääntöjen 1000 lausekkeen laskentarajaa.
    {
      const code = 'ROOM-306';
      let m = freshMatch(501, 1, 2);
      for (let i = 0; i < 1800; i++) m = engineThrow(m, 0, 0);
      must(m.allTurns.length === 600, 'Test setup: expected 600 turns of history');
      await seedRoom(code, m);
      for (const [sector, mult] of [[20, 3], [20, 3], [20, 3]] as [number, Multiplier][]) {
        const uid = activeUid(m);
        m = engineThrow(m, sector, mult);
        await assertSucceeds(write(uid, code, m));
      }
      console.log('PASS 17b: Throws accepted with a long match history (expression limit not reached).');
    }

    // 8. Terminal match deletion lock
    await assertSucceeds(aliceDb.collection('matches').doc('alice_match_finished_101').set({
      id: 'match_finished_101',
      createdBy: 'alice',
      isFinished: true,
      mode: 501,
      finishRule: 'double_out',
      players: [{ id: 'alice', name: 'Alice' }],
      allTurns: []
    }));

    // [AI] Bob yrittää poistaa Alicen ottelun -> fails (omistaja saa poistaa oman kopionsa)
    await assertFails(bobDb.collection('matches').doc('alice_match_finished_101').delete());
    console.log('PASS 18: Another user deleting a match blocked.');

    // Admin can delete for moderation -> succeeds
    await assertSucceeds(adminDb.collection('matches').doc('alice_match_finished_101').delete());
    console.log('PASS 19: Admin deleting finished match allowed.');

    // 9. [AI] Ottelujen näkyvyys ja luonnin tarkistukset
    const aliceMatch = {
      id: 'match_202',
      createdBy: 'alice',
      isFinished: true,
      mode: 501,
      finishRule: 'double_out',
      players: [{ id: 'alice', name: 'Alice' }],
      allTurns: []
    };
    await assertSucceeds(aliceDb.collection('matches').doc('alice_match_202').set(aliceMatch));
    await assertSucceeds(aliceDb.collection('matches').doc('alice_match_202').get());
    await assertSucceeds(aliceDb.collection('matches').where('createdBy', '==', 'alice').get());
    console.log('PASS 20: Player can read and list own matches.');

    await assertFails(bobDb.collection('matches').doc('alice_match_202').get());
    await assertFails(bobDb.collection('matches').where('createdBy', '==', 'alice').get());
    console.log('PASS 21: Outsider cannot read or list another users matches.');

    await assertFails(aliceDb.collection('matches').doc('alice_match_203').set({ ...aliceMatch, id: 'match_203', mode: 999 }));
    console.log('PASS 22: Match with impossible game mode blocked.');

    await assertSucceeds(
      aliceDb.collection('matches').doc('alice_match_205').set({ ...aliceMatch, id: 'match_205', mode: 701, finishRule: 'master_out', startRule: 'double_in' })
    );
    await assertFails(aliceDb.collection('matches').doc('alice_match_206').set({ ...aliceMatch, id: 'match_206', finishRule: 'any_out' }));
    console.log('PASS 22b: 701 Master Out allowed, unknown finish rule blocked.');

    await assertFails(bobDb.collection('matches').doc('alice_match_204').set({ ...aliceMatch, id: 'match_204' }));
    console.log('PASS 23: Creating a match in another users name blocked.');

    // [AI] Bob yrittää lisätä ottelun Alicen historiaan omalla nimellään
    await assertFails(bobDb.collection('matches').doc('alice_match_205').set({ ...aliceMatch, id: 'match_205', createdBy: 'bob' }));
    console.log('PASS 24: Pushing a match into another users history blocked.');

    // -----------------------------------------------------------------------
    // Harjoitushistoria (users/{uid}/trainingSessions): vain omistaja, rakenne ja koot tarkistetaan
    // -----------------------------------------------------------------------
    {
      const tr = (uid: 'alice' | 'bob', id: string) => (uid === 'alice' ? aliceDb : bobDb).collection('users').doc(uid).collection('trainingSessions').doc(id);
      const base = { id: 't1', game: 'atc', playerId: 'alice', playerName: 'Alice', isFinished: true, createdAt: 1, updatedAt: 2, includeBull: false, darts: [true, false] };
      await assertSucceeds(tr('alice', 't1').set(base));
      // Kaikki pelityypit ja niiden kentät
      const games: [string, Record<string, unknown>][] = [
        ['bobs27', { game: 'bobs27', includeBull: true, score: 27, currentDarts: [], rounds: [{ target: 1, darts: [true], hits: 1, delta: 2, scoreAfter: 29 }], completedAllDoubles: false, darts: undefined }],
        ['checkout121', { game: 'checkout121', target: 122, attempts: [{ target: 121, success: true, darts: 3 }], darts: undefined, includeBull: undefined }],
        ['catch40', { game: 'catch40', attempts: [{ target: 61, success: false, darts: 3 }], darts: undefined, includeBull: undefined }],
        ['halveit', { game: 'halveit', score: 40, rounds: [], currentDarts: [], completed: true, online: true, darts: undefined, includeBull: undefined }],
        ['shanghai_practice', { game: 'shanghai_practice', darts: [1, 0, 3], score: 4, completed: false, includeBull: undefined }],
        ['jdc', { game: 'jdc', darts: [0, 0, 1], includeBull: undefined }],
        ['doubles', { game: 'doubles', targets: [16, 8], darts: [true, false], completed: true, includeBull: undefined }]
      ];
      for (const [name, extra] of games) {
        const doc = Object.fromEntries(Object.entries({ ...base, id: `g_${name}`, ...extra }).filter(([, v]) => v !== undefined));
        await assertSucceeds(tr('alice', `g_${name}`).set(doc));
      }
      await assertSucceeds(tr('alice', 't1').get());
      await assertSucceeds(aliceDb.collection('users').doc('alice').collection('trainingSessions').get());
      console.log('PASS 24a: Owner can write all 8 training game types, read and list them.');

      await assertFails(bobDb.collection('users').doc('alice').collection('trainingSessions').doc('t1').get());
      await assertFails(bobDb.collection('users').doc('alice').collection('trainingSessions').get());
      await assertFails(unauthedDb.collection('users').doc('alice').collection('trainingSessions').doc('t1').get());
      await assertFails(bobDb.collection('users').doc('alice').collection('trainingSessions').doc('t2').set({ ...base, id: 't2' }));
      await assertFails(bobDb.collection('users').doc('alice').collection('trainingSessions').doc('t1').delete());
      await assertFails(bobDb.collection('users').doc('alice').collection('trainingSessions').doc('t1').update({ updatedAt: 9 }));
      await assertFails(unauthedDb.collection('users').doc('alice').collection('trainingSessions').doc('t3').set({ ...base, id: 't3' }));
      await assertFails(testEnv.authenticatedContext('admin_testaaja').firestore().collection('users').doc('alice').collection('trainingSessions').doc('t1').get());
      console.log('PASS 24b: Others, guests and admins cannot read, list, write or delete another users training history.');

      const bad = (id: string, doc: Record<string, unknown>) => assertFails(tr('alice', id).set({ ...base, id, ...doc }));
      await bad('b1', { playerId: 'bob' });
      await assertFails(tr('alice', 'b2').set({ ...base, id: 'other_id' }));
      await bad('b3', { isFinished: false });
      await bad('b4', { game: 'darts501' });
      await bad('b5', { extra: 'x' });
      await bad('b6', { createdAt: '1' });
      await bad('b7', { darts: Array.from({ length: 3001 }, () => true) });
      await bad('b8', { rounds: Array.from({ length: 201 }, () => ({})) });
      await bad('b9', { attempts: Array.from({ length: 501 }, () => ({})) });
      await bad('b10', { playerName: 'x'.repeat(101) });
      await bad('b11', { online: 'yes' });
      await bad('b12', { darts: 'abc' });
      const noName: Record<string, unknown> = { ...base, id: 'b13' };
      delete noName.playerName;
      await assertFails(tr('alice', 'b13').set(noName));
      console.log('PASS 24c: Wrong owner, id, unfinished, unknown game, extra/mistyped fields and oversize lists are blocked.');

      await assertSucceeds(tr('alice', 't1').set({ ...base, darts: Array.from({ length: 3000 }, () => true) }));
      await assertSucceeds(tr('alice', 't1').update({ updatedAt: 5 }));
      await assertFails(tr('alice', 't1').update({ playerId: 'bob' }));
      await assertSucceeds(tr('alice', 't1').delete());
      await assertSucceeds(tr('alice', 'g_jdc').delete());
      console.log('PASS 24d: Longest game at the limit accepted; owner can update and delete own sessions.');
    }

    // -----------------------------------------------------------------------
    // [AI] Verkko-Cricket-huoneet (onlineCricketRooms): luonti, liittyminen, käynnistys, tikat ja väärennökset
    // -----------------------------------------------------------------------
    const carolDb = testEnv.authenticatedContext('carol', { email: 'carol@example.com' }).firestore();
    const crPlayer = (id: string): Player => ({ id, name: id, isGuest: false, avatarColor: '#fff' });
    const crDart = (sector: number, multiplier: 1 | 2 | 3 = 1): CricketDart => ({ sector, multiplier });
    // Firestore ei hyväksy undefined-arvoja: poistetaan ne samalla tavalla kuin sovellus tallentaa tilan.
    const strip = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
    const roomDoc = (db: typeof aliceDb, code: string) => db.collection('onlineCricketRooms').doc(code);
    const hostRoom = (state: CricketState, code: string) => ({
      roomCode: code,
      hostUserId: 'alice',
      hostName: 'alice',
      status: 'waiting',
      version: 1,
      connectedPlayers: [{ userId: 'alice', name: 'alice', avatarColor: '#fff', isHost: true }],
      cricket: strip(state),
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
    /** Kirjoittaa Cricket-tilan huoneeseen yhtenä päivityksenä (kuten sovellus tekee). */
    const writeCricket = (db: typeof aliceDb, code: string, state: CricketState, version = 3) =>
      roomDoc(db, code).update({
        cricket: strip(state),
        status: state.isFinished ? 'finished' : 'playing',
        version,
        updatedAt: Date.now()
      });
    /** Luo huoneen, jossa alice (isäntä) ja bob pelaavat ja peli on käynnissä. */
    const startedRoom = async (code: string) => {
      const hostState = createCricket([crPlayer('alice')], 1000, `cr_${code}`);
      await assertSucceeds(roomDoc(aliceDb, code).set(hostRoom(hostState, code)));
      const bothState = createCricket([crPlayer('alice'), crPlayer('bob')], 1000, `cr_${code}`);
      await assertSucceeds(
        roomDoc(bobDb, code).update({
          connectedPlayers: [
            { userId: 'alice', name: 'alice', avatarColor: '#fff', isHost: true },
            { userId: 'bob', name: 'bob', avatarColor: '#fff', isHost: false }
          ],
          cricket: strip(bothState),
          version: 2,
          updatedAt: Date.now()
        })
      );
      await assertSucceeds(
        roomDoc(aliceDb, code).update({ status: 'playing', cricket: strip({ ...bothState, updatedAt: Date.now() }), version: 3, updatedAt: Date.now() })
      );
      return bothState;
    };

    // 25: huoneen luonti. Väärennetyt aloitustilat hylätään.
    const crHostState = createCricket([crPlayer('alice')], 1000, 'cr_a');
    await assertSucceeds(roomDoc(aliceDb, 'CRA').set(hostRoom(crHostState, 'CRA')));
    await assertFails(roomDoc(bobDb, 'CRB').set(hostRoom(crHostState, 'CRB'))); // toisen nimissä
    await assertFails(roomDoc(aliceDb, 'CRC').set({ ...hostRoom(crHostState, 'CRC'), cricket: strip({ ...crHostState, points: { alice: 50 } }) }));
    await assertFails(
      roomDoc(aliceDb, 'CRD').set({
        ...hostRoom(crHostState, 'CRD'),
        cricket: strip({ ...crHostState, marks: { alice: { 15: 0, 16: 0, 17: 0, 18: 0, 19: 0, 20: 3, 25: 0 } } })
      })
    );
    await assertFails(unauthedDb.collection('onlineCricketRooms').doc('CRE').set(hostRoom(crHostState, 'CRE')));
    console.log('PASS 25: Cricket room creation accepted only as the host with a clean starting state.');

    // 26: liittyminen. Liittyjä lisää vain itsensä nollamerkinnöillä.
    const crBoth = createCricket([crPlayer('alice'), crPlayer('bob')], 1000, 'cr_a');
    const joinUpdate = (state: CricketState, players: string[]) => ({
      connectedPlayers: players.map((id) => ({ userId: id, name: id, avatarColor: '#fff', isHost: id === 'alice' })),
      cricket: strip(state),
      version: 2,
      updatedAt: Date.now()
    });
    await assertFails(roomDoc(bobDb, 'CRA').update(joinUpdate({ ...crBoth, marks: { ...crBoth.marks, bob: { ...crBoth.marks.bob, 20: 3 } } }, ['alice', 'bob'])));
    await assertFails(roomDoc(bobDb, 'CRA').update(joinUpdate({ ...crBoth, points: { ...crBoth.points, bob: 100 } }, ['alice', 'bob'])));
    await assertFails(roomDoc(bobDb, 'CRA').update(joinUpdate(createCricket([crPlayer('alice'), crPlayer('carol')], 1000, 'cr_a'), ['alice', 'carol']))); // lisää toisen
    await assertSucceeds(roomDoc(bobDb, 'CRA').update(joinUpdate(crBoth, ['alice', 'bob'])));
    console.log('PASS 26: Joining a Cricket room adds only the joiner with zero marks.');

    // 27: käynnistys. Vain isäntä, vähintään kaksi pelaajaa, peli ei muutu.
    await assertFails(roomDoc(bobDb, 'CRA').update({ status: 'playing', version: 3, updatedAt: Date.now() }));
    await assertFails(roomDoc(aliceDb, 'CRA').update({ status: 'playing', cricket: strip({ ...crBoth, points: { alice: 40, bob: 0 } }), version: 3, updatedAt: Date.now() }));
    await assertSucceeds(roomDoc(aliceDb, 'CRA').update({ status: 'playing', version: 3, updatedAt: Date.now() }));
    await assertSucceeds(roomDoc(aliceDb, 'CRSOLO').set(hostRoom(createCricket([crPlayer('alice')], 1000, 'cr_s'), 'CRSOLO')));
    await assertFails(roomDoc(aliceDb, 'CRSOLO').update({ status: 'playing', version: 2, updatedAt: Date.now() }));
    console.log('PASS 27: Only the host can start, with at least two players and no state changes.');

    // 28: tikat. Vain vuorossa oleva heittää, ja tikka vaikuttaa oikein.
    const t1 = cricketThrow(crBoth, crDart(20, 3), 2000);
    await assertFails(writeCricket(bobDb, 'CRA', t1)); // ei bobin vuoro
    await assertFails(writeCricket(carolDb, 'CRA', t1)); // ulkopuolinen
    await assertSucceeds(writeCricket(aliceDb, 'CRA', t1));
    const t2 = cricketThrow(t1, crDart(20, 3), 2001); // 20 on suljettu, bob ei ole sulkenut: +60
    await assertSucceeds(writeCricket(aliceDb, 'CRA', t2));
    console.log('PASS 28: Active player throws are accepted; others are blocked; extra hits score.');

    // 29: väärennökset aktiivisen heittäjän tilassa
    const cheat = async (mutate: (s: CricketState) => CricketState, base: CricketState = t1) => {
      await assertFails(writeCricket(aliceDb, 'CRA', mutate(strip(cricketThrow(base, crDart(19, 1), 2100)))));
    };
    await cheat((s) => ({ ...s, marks: { ...s.marks, alice: { ...s.marks.alice, 19: 3 } } })); // yhdellä tikalla kolme merkintää
    await cheat((s) => ({ ...s, marks: { ...s.marks, bob: { ...s.marks.bob, 19: 2 } } })); // toisen pelaajan tila
    await cheat((s) => ({ ...s, points: { ...s.points, alice: s.points.alice + 100 } })); // ylimääräiset pisteet
    await cheat((s) => ({ ...s, points: { ...s.points, bob: 50 } })); // toisen pisteet
    await cheat((s) => ({ ...s, events: s.events.slice(0, -1) })); // tapahtumaa ei lisätty
    await cheat((s) => ({ ...s, activePlayerIndex: 1 })); // vuoro vaihtuu kesken vuoron
    await cheat((s) => ({ ...s, players: [...s.players].reverse() })); // pelaajalista muutettu
    await cheat((s) => ({ ...s, isFinished: true, winnerPlayerId: 'alice' })); // väärennetty voitto
    await cheat((s) => ({ ...s, currentTurnDarts: [] })); // vuoron tikat tyhjennetty
    await assertFails(
      roomDoc(aliceDb, 'CRA').update({ cricket: strip({ ...cricketThrow(t1, crDart(19, 1), 2100) }), status: 'finished', version: 9, updatedAt: Date.now() })
    ); // status ei vastaa tilaa
    await assertFails(roomDoc(aliceDb, 'CRA').update({ hostUserId: 'bob', version: 9, updatedAt: Date.now() })); // ylimääräinen kenttä
    // Heitto ohi ei saa tuottaa merkintöjä eikä pisteitä
    await assertFails(writeCricket(aliceDb, 'CRA', { ...strip(cricketThrow(t1, crDart(0, 1), 2100)), marks: { ...t1.marks, alice: { ...t1.marks.alice, 18: 1 } } }));
    console.log('PASS 29: Forged marks, points, turn order, history and wins are blocked.');

    // 30: vuoron vaihto kolmannella tikalla, manuaalinen vuoron päättäminen ja uuden heittäjän vuoro
    const t3 = cricketThrow(t2, crDart(19, 3), 2002); // kolmas tikka: vuoro siirtyy bobille
    await assertSucceeds(writeCricket(aliceDb, 'CRA', t3));
    await assertFails(writeCricket(aliceDb, 'CRA', cricketThrow(t3, crDart(18, 1), 2003))); // alice ei ole enää vuorossa
    const b1 = cricketThrow(t3, crDart(18, 2), 2003);
    await assertSucceeds(writeCricket(bobDb, 'CRA', b1));
    const bEnd = cricketEndTurn(b1, 2004);
    await assertFails(writeCricket(bobDb, 'CRA', { ...strip(bEnd), activePlayerIndex: 1 })); // vuoro ei vaihtunut
    await assertSucceeds(writeCricket(bobDb, 'CRA', bEnd));
    console.log('PASS 30: Turn passes after three darts or an explicit end turn.');

    // 31: täysi voittopeli tikka tikalta ja väärennetty voitto
    let g = await startedRoom('CRWIN');
    const play = async (db: typeof aliceDb, darts: CricketDart[]) => {
      for (const d of darts) {
        g = cricketThrow(g, d, 3000);
        await assertSucceeds(writeCricket(db, 'CRWIN', g));
      }
    };
    await play(aliceDb, [crDart(20, 3), crDart(19, 3), crDart(18, 3)]);
    await play(bobDb, [crDart(0), crDart(0), crDart(0)]);
    await play(aliceDb, [crDart(17, 3), crDart(16, 3), crDart(15, 3)]);
    await play(bobDb, [crDart(0), crDart(0), crDart(0)]);
    // Väärennetty voitto: bull vielä auki
    await assertFails(
      writeCricket(aliceDb, 'CRWIN', {
        ...strip(cricketThrow(g, crDart(25, 1), 3001)),
        isFinished: true,
        winnerPlayerId: 'alice'
      })
    );
    await play(aliceDb, [crDart(25, 2), crDart(25, 1)]);
    if (!(g.isFinished && g.winnerPlayerId === 'alice')) throw new Error('Cricket winner was not detected');
    await assertFails(writeCricket(aliceDb, 'CRWIN', cricketThrow(g, crDart(20, 1), 3002))); // päättynyttä peliä ei voi jatkaa
    console.log('PASS 31: Full Cricket game accepted dart by dart; forged win blocked; finished game locked.');

    // 32: vastustajalla enemmän pisteitä: sulkeminen ei vielä voita
    let h = await startedRoom('CRLEAD');
    const playH = async (db: typeof aliceDb, darts: CricketDart[]) => {
      for (const d of darts) {
        h = cricketThrow(h, d, 4000);
        await assertSucceeds(writeCricket(db, 'CRLEAD', h));
      }
    };
    await playH(aliceDb, [crDart(20, 3), crDart(0), crDart(0)]);
    await playH(bobDb, [crDart(19, 3), crDart(19, 3), crDart(0)]); // bob +57
    await playH(aliceDb, [crDart(19, 3), crDart(18, 3), crDart(17, 3)]);
    await playH(bobDb, [crDart(0), crDart(0), crDart(0)]);
    await playH(aliceDb, [crDart(16, 3), crDart(15, 3), crDart(25, 2)]);
    await playH(bobDb, [crDart(0), crDart(0), crDart(0)]);
    await assertFails(
      writeCricket(aliceDb, 'CRLEAD', {
        ...strip(cricketThrow(h, crDart(25, 1), 4001)),
        isFinished: true,
        winnerPlayerId: 'alice'
      })
    ); // alice on sulkenut kaiken, mutta bob johtaa pisteissä
    await assertSucceeds(writeCricket(aliceDb, 'CRLEAD', cricketThrow(h, crDart(25, 1), 4001)));
    console.log('PASS 32: Closing everything while behind on points does not win.');

    // 33: poisto ja luku
    await assertFails(bobDb.collection('onlineCricketRooms').doc('CRA').delete());
    await assertSucceeds(roomDoc(bobDb, 'CRA').get());
    await assertFails(unauthedDb.collection('onlineCricketRooms').doc('CRA').get());
    await assertFails(aliceDb.collection('onlineCricketRooms').doc('CRA').delete()); // [AI] käynnissä oleva peli
    console.log('PASS 33: Only the host can delete a Cricket room; signed-in users can read it.');

    // 34: julkinen tulostaulu (leaderboardStats)
    const modeStats = { matchesPlayed: 3, matchesWon: 2, threeDartAvg: 61.4, checkoutPercentage: 25, checkoutSuccesses: 3, checkoutAttempts: 12, count180: 1 };
    const lbDoc = (db: typeof aliceDb, id: string) =>
      db.collection('leaderboardStats').doc(id);
    const lbStats = (id: string, extra: Record<string, unknown> = {}) => ({
      id,
      nickname: 'Pelaaja',
      avatarColor: '#10b981',
      updatedAt: Date.now(),
      modes: { '501': modeStats },
      ...extra
    });
    await assertSucceeds(lbDoc(aliceDb, 'alice').set(lbStats('alice')));
    await assertSucceeds(lbDoc(aliceDb, 'alice').set(lbStats('alice', { modes: { '501': modeStats, '301': modeStats } })));
    await assertSucceeds(bobDb.collection('leaderboardStats').get()); // kaikki kirjautuneet voivat listata
    await assertSucceeds(lbDoc(bobDb, 'alice').get());
    await assertFails(unauthedDb.collection('leaderboardStats').doc('alice').get());
    await assertFails(lbDoc(bobDb, 'alice').set(lbStats('alice'))); // toisen tilastoja ei voi kirjoittaa
    await assertFails(lbDoc(bobDb, 'bob').set(lbStats('alice'))); // tunnus ei vastaa omaa
    await assertFails(lbDoc(aliceDb, 'alice').set(lbStats('alice', { modes: { '101': modeStats } }))); // harjoituspelimuoto
    await assertFails(lbDoc(aliceDb, 'alice').set(lbStats('alice', { email: 'alice@example.com' }))); // ylimääräinen kenttä
    await assertFails(lbDoc(aliceDb, 'alice').set(lbStats('alice', { modes: { '501': { ...modeStats, threeDartAvg: 999 } } }))); // mahdoton keskiarvo
    await assertFails(lbDoc(aliceDb, 'alice').set(lbStats('alice', { modes: { '501': { ...modeStats, matchesPlayed: -1 } } })));
    await assertFails(lbDoc(aliceDb, 'alice').set(lbStats('alice', { modes: { '501': { ...modeStats, secret: 1 } } })));
    await assertFails(lbDoc(aliceDb, 'alice').set(lbStats('alice', { nickname: '' })));
    await assertFails(lbDoc(bobDb, 'alice').delete());
    await assertSucceeds(lbDoc(aliceDb, 'alice').delete());
    console.log('PASS 34: Leaderboard stats are readable by signed-in users, writable only by the owner with validated fields.');

    // -----------------------------------------------------------------------
    // 36-38: verkkoharjoitushuoneet (onlinePracticeRooms): Halve-It ja Around the Clock
    // -----------------------------------------------------------------------
    const prDoc = (db: typeof aliceDb, code: string) => db.collection('onlinePracticeRooms').doc(code);
    const prPlayers = (ids: string[]) =>
      ids.map((id, i) => ({ userId: id, name: id, avatarColor: '#fff', isHost: i === 0 }));
    const prRoom = (game: string, code: string, stateOverride: Record<string, unknown> = {}) => ({
      roomCode: code,
      hostUserId: 'alice',
      hostName: 'alice',
      game,
      status: 'waiting',
      version: 1,
      connectedPlayers: prPlayers(['alice']),
      states: { alice: { ...strip(createDuelState(game as DuelGame, 'alice', 'alice', 1000)), ...stateOverride } },
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
    const prJoin = (db: typeof aliceDb, code: string, uid: string, game: DuelGame, stateOverride: Record<string, unknown> = {}) =>
      prDoc(db, code).update({
        connectedPlayers: prPlayers(['alice', uid]),
        [`states.${uid}`]: { ...strip(createDuelState(game, uid, uid, 1000)), ...stateOverride },
        version: 2,
        updatedAt: Date.now()
      });
    const prStart = (db: typeof aliceDb, code: string) =>
      prDoc(db, code).update({ status: 'playing', version: 3, updatedAt: Date.now() });
    const prPut = (db: typeof aliceDb, code: string, uid: string, state: unknown) =>
      prDoc(db, code).update({ [`states.${uid}`]: strip(state), version: 4, updatedAt: Date.now() });

    // 36: huoneen luonti, liittyminen ja käynnistys
    await assertSucceeds(prDoc(aliceDb, 'PHALVE').set(prRoom('halveit', 'PHALVE')));
    await assertFails(prDoc(aliceDb, 'PBAD1').set(prRoom('halveit', 'PBAD1', { score: 100 }))); // väärennetyt alkupisteet
    await assertFails(prDoc(aliceDb, 'PBAD2').set(prRoom('xyz', 'PBAD2'))); // tuntematon peli
    await assertFails(prDoc(bobDb, 'PBAD3').set(prRoom('halveit', 'PBAD3'))); // isäntä ei ole kirjautunut käyttäjä
    await assertFails(prJoin(bobDb, 'PHALVE', 'bob', 'halveit', { score: 100 })); // väärennetty liittyvän tila
    await assertFails(prStart(aliceDb, 'PHALVE')); // yksin ei voi aloittaa
    await assertSucceeds(prJoin(bobDb, 'PHALVE', 'bob', 'halveit'));
    await assertFails(prStart(bobDb, 'PHALVE')); // vain isäntä käynnistää
    await assertFails(prDoc(aliceDb, 'PHALVE').update({ states: { alice: strip(createDuelState('halveit', 'alice', 'alice', 1000)) }, version: 9, updatedAt: Date.now() })); // heittäminen ennen alkua / bobin tilan poisto
    await assertSucceeds(prStart(aliceDb, 'PHALVE'));
    await assertFails(prJoin(carolDb, 'PHALVE', 'carol', 'halveit')); // peli on jo alkanut
    console.log('PASS 36: Practice rooms: clean creation, join and host-only start with two players.');

    // 37: Halve-It-heitot
    let ha = createDuelState('halveit', 'alice', 'alice', 1000) as HalveItState;
    ha = duelThrowHalveIt(ha, 15, 1001);
    await assertSucceeds(prPut(aliceDb, 'PHALVE', 'alice', ha));
    await assertFails(prPut(aliceDb, 'PHALVE', 'bob', createDuelState('halveit', 'bob', 'bob', 1000))); // toisen tilaa ei voi kirjoittaa
    await assertFails(prPut(carolDb, 'PHALVE', 'carol', createDuelState('halveit', 'carol', 'carol', 1000))); // ei osallistuja
    await assertFails(prPut(aliceDb, 'PHALVE', 'alice', { ...ha, currentDarts: [15, 61] })); // mahdoton tikka
    await assertFails(prPut(aliceDb, 'PHALVE', 'alice', { ...ha, currentDarts: [15, 0, 0] })); // kaksi tikkaa kerralla
    await assertFails(prPut(aliceDb, 'PHALVE', 'alice', { ...ha, score: 500, currentDarts: [15, 0] })); // pisteet muuttuvat kesken kierroksen
    ha = duelThrowHalveIt(ha, 0, 1002);
    await assertSucceeds(prPut(aliceDb, 'PHALVE', 'alice', ha));
    const haRound = duelThrowHalveIt(ha, 30, 1003); // kierros 15: 15 + 0 + 30 = 45 -> 85
    await assertFails(
      prPut(aliceDb, 'PHALVE', 'alice', {
        ...haRound,
        score: 185,
        rounds: [{ ...haRound.rounds[0], scoreAfter: 185 }]
      })
    ); // väärennetty summa
    await assertFails(
      prPut(aliceDb, 'PHALVE', 'alice', {
        ...haRound,
        rounds: [{ ...haRound.rounds[0], target: '20' }]
      })
    ); // väärä kohde
    await assertSucceeds(prPut(aliceDb, 'PHALVE', 'alice', haRound));
    // Kolme huti-tikkaa puolittaa; vääristetty puolitus hylätään.
    await assertSucceeds(prPut(aliceDb, 'PHALVE', 'alice', duelThrowHalveIt(haRound, 0, 1004)));
    await assertSucceeds(prPut(aliceDb, 'PHALVE', 'alice', duelThrowHalveIt(duelThrowHalveIt(haRound, 0, 1004), 0, 1005)));
    const halved = duelThrowHalveIt(duelThrowHalveIt(duelThrowHalveIt(haRound, 0, 1004), 0, 1005), 0, 1006);
    await assertFails(
      prPut(aliceDb, 'PHALVE', 'alice', {
        ...halved,
        score: 85,
        rounds: [halved.rounds[0], { ...halved.rounds[1], scoreAfter: 85 }]
      })
    ); // puolitus jätetty tekemättä
    await assertSucceeds(prPut(aliceDb, 'PHALVE', 'alice', halved));
    // Kohteeseen sopimattomat tikat hylätään (kierros 3 = kohde 17).
    await assertFails(prPut(aliceDb, 'PHALVE', 'alice', { ...halved, currentDarts: [60] })); // 60 ei ole 17:n monikerta
    await assertFails(prPut(aliceDb, 'PHALVE', 'alice', { ...halved, currentDarts: [20] })); // 20 ei kuulu kohteeseen 17
    // Loput kierrokset rehellisesti (kierrokset 3-9: 17, 18, 19, 20, tupla, tripla, Bull).
    let walk = halved;
    const walkDart = [17, 18, 19, 20, 40, 60, 50];
    for (let i = 0; i < 7; i++) {
      for (const p of [walkDart[i], 0, 0]) {
        walk = duelThrowHalveIt(walk, p, 1100 + i);
        await assertSucceeds(prPut(aliceDb, 'PHALVE', 'alice', walk));
      }
    }
    must(walk.isFinished && walk.completed === true && walk.rounds.length === 9, 'practice room walk-through did not finish');
    await assertFails(prPut(aliceDb, 'PHALVE', 'alice', { ...walk, currentDarts: [5], isFinished: false })); // valmista peliä ei voi jatkaa
    // Ennen valmistumista isFinished-lippua ei voi väärentää.
    await assertFails(prPut(bobDb, 'PHALVE', 'bob', { ...strip(createDuelState('halveit', 'bob', 'bob', 1000)), isFinished: true, completed: true, score: 999 }));
    console.log('PASS 37: Halve-It darts: one dart per update, own state only, round arithmetic and finishing verified.');

    // 37b: tikan arvon sopivuus kohteeseen (tupla-, tripla- ja Bull-kierrokset) omassa huoneessa
    await assertSucceeds(prDoc(aliceDb, 'PTARGET').set(prRoom('halveit', 'PTARGET')));
    await assertSucceeds(prJoin(bobDb, 'PTARGET', 'bob', 'halveit'));
    await assertSucceeds(prStart(aliceDb, 'PTARGET'));
    // Viedään bob nopeasti kierrokselle 7 (tupla) asettamalla tila suoraan hallinnan ohi.
    const bobD = {
      ...createDuelState('halveit', 'bob', 'bob', 1000),
      score: 0,
      rounds: ['15', '16', '17', '18', '19', '20'].map((t) => ({ target: t, darts: [0, 0, 0], gained: 0, halved: true, scoreAfter: 0 }))
    } as HalveItState;
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection('onlinePracticeRooms').doc('PTARGET').update({ 'states.bob': strip(bobD) });
    });
    await assertFails(prPut(bobDb, 'PTARGET', 'bob', { ...bobD, currentDarts: [3] })); // pariton ei ole tupla
    await assertFails(prPut(bobDb, 'PTARGET', 'bob', { ...bobD, currentDarts: [42] })); // yli D20
    await assertSucceeds(prPut(bobDb, 'PTARGET', 'bob', { ...bobD, currentDarts: [40] })); // D20
    await assertSucceeds(prPut(bobDb, 'PTARGET', 'bob', { ...bobD, currentDarts: [40, 50] })); // Bull (50) on tupla
    console.log('PASS 37b: Halve-It dart values must fit the round target.');

    // 38: Around the Clock
    await assertSucceeds(prDoc(aliceDb, 'PATC').set(prRoom('atc', 'PATC')));
    await assertFails(prJoin(bobDb, 'PATC', 'bob', 'atc', { hits: 5 })); // väärennetty alkutila
    await assertSucceeds(prJoin(bobDb, 'PATC', 'bob', 'atc'));
    await assertSucceeds(prStart(aliceDb, 'PATC'));
    let at = createDuelState('atc', 'alice', 'alice', 1000) as AtcState;
    at = duelThrowAtc(at, true, 1);
    await assertSucceeds(prPut(aliceDb, 'PATC', 'alice', at));
    await assertFails(prPut(aliceDb, 'PATC', 'alice', { ...at, darts: [...at.darts, true], hits: 3 })); // osumalaskuri hyppää
    await assertFails(prPut(aliceDb, 'PATC', 'alice', { ...at, darts: [...at.darts, false], hits: 2 })); // huti ei kasvata osumia
    await assertFails(prPut(aliceDb, 'PATC', 'alice', { ...at, darts: [...at.darts, true, true], hits: 3 })); // kaksi tikkaa kerralla
    await assertFails(prPut(aliceDb, 'PATC', 'alice', { ...at, darts: [...at.darts, true], hits: 2, isFinished: true, completed: true })); // ennenaikainen valmistuminen
    for (let i = 0; i < 19; i++) {
      at = duelThrowAtc(at, true, 10 + i);
      await assertSucceeds(prPut(aliceDb, 'PATC', 'alice', at));
    }
    must(at.isFinished && at.hits === 20 && at.completed === true, 'practice room walk-through did not finish');
    await assertFails(prPut(aliceDb, 'PATC', 'alice', { ...at, darts: [...at.darts, true], hits: 21 })); // valmista peliä ei voi jatkaa
    await assertFails(prPut(bobDb, 'PATC', 'alice', { ...at, darts: [...at.darts, false] })); // toisen tilaa ei voi kirjoittaa
    await assertSucceeds(prDoc(bobDb, 'PATC').get());
    await assertFails(prDoc(unauthedDb, 'PATC').get());
    await assertFails(prDoc(bobDb, 'PATC').delete());
    // Isäntä ei voi poistaa huonetta, kun toisen peli on kesken (muiden tulokset katoaisivat).
    await assertFails(prDoc(aliceDb, 'PATC').delete());
    await assertFails(prDoc(aliceDb, 'PHALVE').delete());
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      for (const code of ['PATC', 'PHALVE']) {
        await ctx.firestore().collection('onlinePracticeRooms').doc(code).update({ 'states.bob.isFinished': true });
      }
    });
    await assertSucceeds(prDoc(aliceDb, 'PATC').delete());
    await assertSucceeds(prDoc(aliceDb, 'PHALVE').delete());
    console.log('PASS 38: Around the Clock: hit counter and finish verified; only the host can delete; non-signed-in blocked.');

    // 38b: Shanghai-harjoitus verkossa: pisteet tarkistetaan tikka kerrallaan, bonus kierroksen kolmannella tikalla.
    await assertFails(prDoc(aliceDb, 'PSHBAD').set(prRoom('shanghai_practice', 'PSHBAD', { score: 5 }))); // väärennetyt alkupisteet
    await assertSucceeds(prDoc(aliceDb, 'PSH').set(prRoom('shanghai_practice', 'PSH')));
    await assertFails(prJoin(bobDb, 'PSH', 'bob', 'shanghai_practice', { darts: [3] })); // väärennetty alkutila
    await assertSucceeds(prJoin(bobDb, 'PSH', 'bob', 'shanghai_practice'));
    await assertSucceeds(prStart(aliceDb, 'PSH'));
    let sh = createDuelState('shanghai_practice', 'alice', 'alice', 1000) as ShanghaiPracticeState;
    sh = duelThrowScoring(sh, 1, 1);
    await assertSucceeds(prPut(aliceDb, 'PSH', 'alice', sh));
    sh = duelThrowScoring(sh, 2, 2);
    await assertSucceeds(prPut(aliceDb, 'PSH', 'alice', sh));
    await assertFails(prPut(aliceDb, 'PSH', 'alice', { ...sh, darts: [...sh.darts, 3], score: 6 })); // bonus puuttuu
    await assertFails(prPut(aliceDb, 'PSH', 'alice', { ...sh, darts: [...sh.darts, 3], score: 206 })); // liikaa pisteitä
    await assertFails(prPut(aliceDb, 'PSH', 'alice', { ...sh, darts: [...sh.darts, 4], score: 7 })); // kerroin yli 3
    await assertFails(prPut(aliceDb, 'PSH', 'alice', { ...sh, darts: [...sh.darts, 1, 1], score: 5 })); // kaksi tikkaa kerralla
    await assertFails(prPut(aliceDb, 'PSH', 'alice', { ...sh, darts: [3, 3, 3], score: 9 })); // aiempien tikkojen muutos
    await assertFails(prPut(aliceDb, 'PSH', 'alice', { ...sh, darts: [...sh.darts, 3], score: 106, isFinished: true, completed: true })); // ennenaikainen loppu
    sh = duelThrowScoring(sh, 3, 3);
    must(sh.score === 106, 'Shanghai bonus missing in engine');
    await assertSucceeds(prPut(aliceDb, 'PSH', 'alice', sh));
    for (let i = 3; i < 60; i++) {
      sh = duelThrowScoring(sh, i % 4, 10 + i);
      await assertSucceeds(prPut(aliceDb, 'PSH', 'alice', sh));
    }
    must(sh.isFinished && sh.completed === true && sh.darts.length === 60, 'Shanghai walk-through did not finish');
    await assertFails(prPut(aliceDb, 'PSH', 'alice', { ...sh, darts: [...sh.darts, 0] })); // valmista peliä ei voi jatkaa
    // Bobin peli on kesken, joten isäntä ei voi poistaa huonetta; ylläpitäjä siivoaa sen.
    await assertFails(prDoc(aliceDb, 'PSH').delete());
    await assertSucceeds(prDoc(adminDb, 'PSH').delete());
    console.log('PASS 38b: Shanghai online: score per dart, Shanghai bonus, values, single darts and finish verified.');

    // 38c: JDC Challenge: osuudet (Shanghai 10-15, tuplat ja Bull, Shanghai 15-20) ja täydellinen peli 3380.
    await assertSucceeds(prDoc(aliceDb, 'PJDC').set(prRoom('jdc', 'PJDC')));
    await assertSucceeds(prJoin(bobDb, 'PJDC', 'bob', 'jdc'));
    await assertSucceeds(prStart(aliceDb, 'PJDC'));
    let jd = createDuelState('jdc', 'alice', 'alice', 1000) as JdcState;
    for (let i = 0; i < 57; i++) {
      const inDoubles = i >= 18 && i < 39;
      if (i === 18) {
        await assertFails(prPut(aliceDb, 'PJDC', 'alice', { ...jd, darts: [...jd.darts, 2], score: jd.score! + 100 })); // tuplassa vain 0 tai 1
        await assertFails(prPut(aliceDb, 'PJDC', 'alice', { ...jd, darts: [...jd.darts, 1], score: jd.score! + 10 })); // tupla 50, ei kohteen arvoa
      }
      if (i === 38) {
        await assertFails(prPut(aliceDb, 'PJDC', 'alice', { ...jd, darts: [...jd.darts, 1], score: jd.score! + 50 })); // Bull on 100
      }
      jd = duelThrowScoring(jd, inDoubles ? 1 : (i % 3) + 1, 10 + i);
      await assertSucceeds(prPut(aliceDb, 'PJDC', 'alice', jd));
    }
    must(jd.isFinished && jd.score === 3380, 'JDC walk-through did not reach 3380');
    // Bobin peli on kesken, joten isäntä ei voi poistaa huonetta; ylläpitäjä siivoaa sen.
    await assertFails(prDoc(aliceDb, 'PJDC').delete());
    await assertSucceeds(prDoc(adminDb, 'PJDC').delete());
    console.log('PASS 38c: JDC Challenge online: sections, doubles, Bull and perfect 3380 verified dart by dart.');

    // 39: poistuminen huoneesta
    const carolPlayers = (ids: string[]) => ids.map((id, i) => ({ userId: id, name: id, avatarColor: '#fff', isHost: i === 0 }));
    await assertSucceeds(prDoc(aliceDb, 'PLEAVE').set(prRoom('atc', 'PLEAVE')));
    await assertSucceeds(prJoin(bobDb, 'PLEAVE', 'bob', 'atc'));
    await assertSucceeds(
      prDoc(carolDb, 'PLEAVE').update({
        connectedPlayers: carolPlayers(['alice', 'bob', 'carol']),
        'states.carol': strip(createDuelState('atc', 'carol', 'carol', 1000)),
        version: 3,
        updatedAt: Date.now()
      })
    );
    // Carol yrittää poistaa bobin pelaajalistalta (omalla tilallaan): hylätään.
    await assertFails(
      prDoc(carolDb, 'PLEAVE').update({ connectedPlayers: carolPlayers(['alice', 'carol']), 'states.carol': firestoreDeleteField(), version: 4, updatedAt: Date.now() })
    );
    // Isäntä ei voi poistua odotustilassa tällä tavalla (hän poistaa huoneen).
    await assertFails(
      prDoc(aliceDb, 'PLEAVE').update({ connectedPlayers: carolPlayers(['bob', 'carol']).map((p) => ({ ...p, isHost: false })), 'states.alice': firestoreDeleteField(), version: 4, updatedAt: Date.now() })
    );
    // Bob poistuu: oma rivi ja oma tila pois, muut ennallaan.
    await assertSucceeds(
      prDoc(bobDb, 'PLEAVE').update({ connectedPlayers: carolPlayers(['alice', 'carol']).map((p, i) => ({ ...p, isHost: i === 0 })), 'states.bob': firestoreDeleteField(), version: 4, updatedAt: Date.now() })
    );
    // Ulkopuinen ei voi poistaa itseään eikä muita.
    await assertFails(
      prDoc(carolDb, 'PLEAVE').update({ connectedPlayers: carolPlayers(['alice']), 'states.carol': firestoreDeleteField(), 'states.alice': firestoreDeleteField(), version: 5, updatedAt: Date.now() })
    );
    // Pelin aikana kuka tahansa voi luovuttaa, myös isäntä.
    await assertSucceeds(prStart(aliceDb, 'PLEAVE'));
    await assertSucceeds(
      prDoc(carolDb, 'PLEAVE').update({ connectedPlayers: carolPlayers(['alice']), 'states.carol': firestoreDeleteField(), version: 5, updatedAt: Date.now() })
    );
    // Viimeinen jäljellä oleva pelaaja saa poistaa huoneen; ulkopuolinen ei.
    await assertFails(prDoc(bobDb, 'PLEAVE').delete());
    await assertSucceeds(prDoc(aliceDb, 'PLEAVE').delete());
    // Muu kuin isäntä voi poistaa huoneen vain jos hän on yksin.
    await assertSucceeds(prDoc(aliceDb, 'PSOLO').set(prRoom('atc', 'PSOLO')));
    await assertFails(prDoc(bobDb, 'PSOLO').delete());
    await assertSucceeds(prDoc(aliceDb, 'PSOLO').delete());
    console.log('PASS 39: Practice rooms: players can leave (own row and state only), last player can delete the room.');

    // PASS 40: [AI] luovutus x01-verkko-ottelussa: itse luovutus, aikakatkaisu (5 min palvelimen kellolla),
    // 3 pelaajan peli jatkuu ilman luovuttajaa ja väärennetyt luovutukset hylätään.
    {
      const ts = (msAgo: number) => firebase.firestore.Timestamp.fromMillis(Date.now() - msAgo);
      const serverNow = () => firebase.firestore.FieldValue.serverTimestamp();
      const carolPl: Player = { id: 'carol', name: 'Carol', isGuest: false, avatarColor: '#f59e0b' };
      const allDbs: Record<string, typeof aliceDb> = { alice: aliceDb, bob: bobDb, carol: carolDb };
      const seedX = async (code: string, match: MatchState, idleMs = 0) => {
        await testEnv!.withSecurityRulesDisabled(async (ctx) => {
          await ctx.firestore().collection('onlineRooms').doc(code).set({
            roomCode: code,
            hostUserId: 'alice',
            status: 'playing',
            version: 1,
            connectedPlayers: match.players.map((p, i) => ({ userId: p.id, name: p.name, avatarColor: p.avatarColor, isHost: i === 0 })),
            matchState: clean(match),
            lastActionAt: ts(idleMs),
            createdAt: Date.now(),
            updatedAt: Date.now()
          });
        });
      };
      // Luovutus poistaa kumoamistilan kuten sovellus (FirestoreService.forfeitRoomPlayer).
      const put = (uid: string, code: string, next: MatchState) =>
        allDbs[uid].collection('onlineRooms').doc(code).update({
          matchState: clean(next),
          undo: firestoreDeleteField(),
          status: next.isFinished ? 'finished' : 'playing',
          version: 2,
          lastActionAt: serverNow(),
          updatedAt: Date.now()
        });
      // Heitto tallentaa kumoamistilan; luovutus (put) ei saa tallentaa sitä.
      const putThrow = async (uid: string, code: string, next: MatchState) => {
        const stored = (await readRoom(code)).matchState;
        return allDbs[uid].collection('onlineRooms').doc(code).update({
          matchState: clean(storedAfterThrow(stored, next)),
          undo: clean(undoSnapshot(uid, stored)),
          status: next.isFinished ? 'finished' : 'playing',
          version: 2,
          lastActionAt: serverNow(),
          updatedAt: Date.now()
        });
      };

      // Kaksinpeli: Bob luovuttaa, Alice voittaa.
      const two = freshMatch(101, 1, 2);
      await seedX('ROOM-F1', two);
      const bobQuits = forfeitX01(two, 'bob');
      must(bobQuits.isFinished && bobQuits.winnerPlayerId === 'alice', 'Test setup: Alice should win by forfeit');
      await assertFails(put('bob', 'ROOM-F1', forfeitX01(two, 'alice'))); // toisen puolesta ilman aikakatkaisua
      await assertFails(put('carol', 'ROOM-F1', bobQuits)); // ulkopuolinen
      await assertFails(put('bob', 'ROOM-F1', { ...bobQuits, winnerPlayerId: 'bob' })); // luovuttaja voittajaksi
      await assertFails(put('bob', 'ROOM-F1', { ...bobQuits, playerScores: { ...bobQuits.playerScores, alice: 0 } })); // pisteet muuttuvat
      await assertFails(
        bobDb.collection('onlineRooms').doc('ROOM-F1').update({
          matchState: clean(bobQuits), status: 'finished', version: 2, lastActionAt: ts(0), updatedAt: Date.now() // sovelluksen oma kello
        })
      );
      await assertSucceeds(put('bob', 'ROOM-F1', bobQuits));
      await assertFails(bobDb.collection('onlineRooms').doc('ROOM-F1').delete()); // isäntä ei luovuttanut
      console.log('  OK: self-forfeit ends a 2-player match; forged forfeits and client timestamps blocked.');

      // Aikakatkaisu: vuorossa olevan Alicen voi merkitä luovuttaneeksi vasta 5 minuutin jälkeen.
      const t = freshMatch(101, 1, 2);
      const aliceTimedOut = forfeitX01(t, 'alice');
      await seedX('ROOM-F2', t, 60 * 1000);
      await assertFails(put('bob', 'ROOM-F2', aliceTimedOut));
      await seedX('ROOM-F2', t, 6 * 60 * 1000);
      await assertSucceeds(put('bob', 'ROOM-F2', aliceTimedOut));
      await assertSucceeds(bobDb.collection('onlineRooms').doc('ROOM-F2').delete()); // luovuttaneen isännän päättynyt huone
      await seedX('ROOM-F3', t, 6 * 60 * 1000);
      await assertFails(put('alice', 'ROOM-F3', forfeitX01(t, 'bob'))); // vain vuorossa olevan voi merkitä
      console.log('  OK: timeout forfeit only after 5 minutes and only for the player on turn.');

      // Kolme pelaajaa: Alice luovuttaa kesken vuoron, peli jatkuu Bobilla ja Carolilla.
      let m3 = initializeMatch([alicePlayer, bobPlayer, carolPl], 101, 'double_out', 1, 2, 'online');
      m3 = engineThrow(m3, 20, 3);
      await seedX('ROOM-F4', m3);
      const aliceQuits = forfeitX01(m3, 'alice');
      must(!aliceQuits.isFinished && aliceQuits.activePlayerIndex === 1 && aliceQuits.currentTurnDarts.length === 0, 'Test setup: turn should pass to Bob');
      await assertFails(put('alice', 'ROOM-F4', { ...aliceQuits, activePlayerIndex: 2 })); // vuoro ohittaisi Bobin
      await assertFails(put('alice', 'ROOM-F4', { ...aliceQuits, isFinished: true, winnerPlayerId: 'bob' })); // kaksi pelaajaa jäljellä
      await assertSucceeds(put('alice', 'ROOM-F4', aliceQuits));
      let s3 = aliceQuits;
      const step = async (sector: number, mult: Multiplier) => {
        const uid = activeUid(s3);
        s3 = engineThrow(s3, sector, mult);
        await assertSucceeds(putThrow(uid, 'ROOM-F4', s3));
      };
      await step(20, 1); await step(20, 1); await step(20, 1); // Bob -> Carol
      must(activeUid(s3) === 'carol', 'Test setup: Carol should be on turn');
      await step(20, 1); await step(20, 1);
      const carolEnd = engineThrow(s3, 20, 1);
      must(activeUid(carolEnd) === 'bob', 'Test setup: forfeited Alice should be skipped');
      await assertFails(
        putThrow('carol', 'ROOM-F4', { ...carolEnd, activePlayerIndex: 0, turnStartScore: { ...s3.turnStartScore, alice: s3.playerScores.alice } })
      ); // vuoro luovuttaneelle
      await assertSucceeds(putThrow('carol', 'ROOM-F4', carolEnd));
      s3 = carolEnd;
      await assertFails(putThrow('alice', 'ROOM-F4', engineThrow(s3, 20, 3))); // luovuttanut ei heitä
      const bobQuits3 = forfeitX01(s3, 'bob');
      must(bobQuits3.isFinished && bobQuits3.winnerPlayerId === 'carol', 'Test setup: Carol should win');
      await assertSucceeds(put('bob', 'ROOM-F4', bobQuits3));
      console.log('PASS 40: x01 forfeits: self, timeout (server clock) and 3-player continuation verified.');

      // PASS 41: luovutus verkko-Cricketissä (3 pelaajaa): kesken jääneet tikat kirjataan vuoroksi,
      // luovuttanut ohitetaan, ja aikakatkaisu toimii vain 5 minuutin jälkeen.
      let c = createCricket([crPlayer('alice'), crPlayer('bob'), crPlayer('carol')], 1000, 'cr_F');
      c = cricketThrow(c, crDart(20, 1));
      const seedC = async (state: CricketState, idleMs = 0) => {
        await testEnv!.withSecurityRulesDisabled(async (ctx) => {
          await ctx.firestore().collection('onlineCricketRooms').doc('CRF').set({
            roomCode: 'CRF',
            hostUserId: 'alice',
            hostName: 'alice',
            status: 'playing',
            version: 1,
            connectedPlayers: ['alice', 'bob', 'carol'].map((id, i) => ({ userId: id, name: id, avatarColor: '#fff', isHost: i === 0 })),
            cricket: strip(state),
            lastActionAt: ts(idleMs),
            createdAt: Date.now(),
            updatedAt: Date.now()
          });
        });
      };
      const crDbs: Record<string, typeof aliceDb> = { alice: aliceDb, bob: bobDb, carol: carolDb };
      const putC = (uid: string, next: CricketState) =>
        roomDoc(crDbs[uid], 'CRF').update({
          cricket: strip(next),
          status: next.isFinished ? 'finished' : 'playing',
          version: 9,
          lastActionAt: serverNow(),
          updatedAt: Date.now()
        });
      await seedC(c);
      const aq = forfeitCricket(c, 'alice');
      must(aq.turns.length === 1 && aq.activePlayerIndex === 1, 'Test setup: Alice turn recorded, Bob on turn');
      await assertFails(putC('alice', { ...aq, turns: c.turns })); // heitetyt tikat hukattu
      await assertFails(putC('bob', aq)); // toisen puolesta ilman aikakatkaisua
      await assertSucceeds(putC('alice', aq));
      c = aq;
      for (let i = 0; i < 3; i++) {
        const uid = c.players[c.activePlayerIndex].id;
        c = cricketThrow(c, crDart(0));
        await assertSucceeds(putC(uid, c));
      }
      must(c.players[c.activePlayerIndex].id === 'carol', 'Test setup: Carol should be on turn');
      const carolEnds = cricketEndTurn(c);
      must(carolEnds.players[carolEnds.activePlayerIndex].id === 'bob', 'Test setup: Alice should be skipped');
      await assertFails(putC('carol', { ...carolEnds, activePlayerIndex: 0 })); // vuoro luovuttaneelle
      await assertSucceeds(putC('carol', carolEnds));
      c = carolEnds;
      const bobTimedOut = forfeitCricket(c, 'bob');
      must(bobTimedOut.isFinished && bobTimedOut.winnerPlayerId === 'carol', 'Test setup: Carol should win');
      await assertFails(putC('carol', bobTimedOut)); // Bob heitti juuri
      await seedC(c, 6 * 60 * 1000);
      await assertFails(putC('carol', { ...bobTimedOut, winnerPlayerId: 'alice' })); // luovuttanut voittajaksi
      await assertSucceeds(putC('carol', bobTimedOut));
      await assertSucceeds(roomDoc(carolDb, 'CRF').delete()); // luovuttaneen isännän päättynyt huone
      console.log('PASS 41: Cricket forfeits: turn recorded, forfeited player skipped, timeout and winner verified.');
    }

    // PASS 42: [AI] käynnissä olevaa huonetta isäntä ei voi poistaa (K6); liittynyt voi poistua aulasta (K7).
    {
      const seed = (collection: string, code: string, data: object) =>
        testEnv!.withSecurityRulesDisabled(async (ctx) => {
          await ctx.firestore().collection(collection).doc(code).set(JSON.parse(JSON.stringify(data)));
        });
      const ids = ['alice', 'bob', 'carol'];
      const connected = (list: string[]) => list.map((id) => ({ userId: id, name: id, avatarColor: '#fff', isHost: id === 'alice' }));
      const players: Player[] = ids.map((id) => ({ id, name: id, isGuest: false, avatarColor: '#fff' }));
      const without = <T,>(map: Record<string, T>, id: string) => Object.fromEntries(Object.entries(map).filter(([k]) => k !== id));

      const match = JSON.parse(JSON.stringify(initializeMatch(players, 501, 'double_out', 1, 2, 'online')));
      const x01 = { roomCode: 'LOBBY1', hostUserId: 'alice', status: 'waiting', connectedPlayers: connected(ids), matchState: match, version: 3 };
      const x01Without = (id: string) => ({
        connectedPlayers: connected(ids.filter((i) => i !== id)),
        'matchState.players': match.players.filter((p: Player) => p.id !== id),
        'matchState.playerScores': without(match.playerScores, id),
        'matchState.turnStartScore': without(match.turnStartScore, id),
        'matchState.legsWon': without(match.legsWon, id),
        'matchState.setsWon': without(match.setsWon, id),
        version: 4,
        updatedAt: Date.now()
      });

      const cricket = JSON.parse(JSON.stringify(createCricket(players)));
      const cr = { roomCode: 'LOBBY2', hostUserId: 'alice', status: 'waiting', connectedPlayers: connected(ids), cricket, version: 3 };
      const crWithout = (id: string) => ({
        connectedPlayers: connected(ids.filter((i) => i !== id)),
        'cricket.players': cricket.players.filter((p: Player) => p.id !== id),
        'cricket.marks': without(cricket.marks, id),
        'cricket.points': without(cricket.points, id),
        version: 4,
        updatedAt: Date.now()
      });

      for (const [collection, code, room, leave] of [
        ['onlineRooms', 'LOBBY1', x01, x01Without],
        ['onlineCricketRooms', 'LOBBY2', cr, crWithout]
      ] as const) {
        const ref = (db: typeof aliceDb) => db.collection(collection).doc(code);
        // bob (keskimmäinen) ja carol (viimeinen) voivat poistua; toisen poistaminen ja isännän poistuminen estetään.
        for (const [db, id] of [[bobDb, 'bob'], [testEnv.authenticatedContext('carol').firestore(), 'carol']] as const) {
          await seed(collection, code, room);
          await assertFails(ref(db).update(leave(id === 'bob' ? 'carol' : 'bob')));
          await assertSucceeds(ref(db).update(leave(id)));
        }
        await seed(collection, code, room);
        await assertFails(ref(aliceDb).update(leave('alice')));
        await seed(collection, code, { ...room, status: 'playing' });
        await assertFails(ref(bobDb).update(leave('bob')));
        await assertFails(ref(aliceDb).delete());
        await seed(collection, code, { ...room, status: 'finished' });
        await assertSucceeds(ref(aliceDb).delete());
      }
      console.log('PASS 42: Host cannot delete a running room; a joined player can leave the lobby (x01, Cricket).');
    }

    // PASS 43: [AI] harjoitushuone ei jää tietokantaan (P4): isäntä voi poistua pelin aikana, ja viimeinen poistaa.
    {
      const ref = (db: typeof aliceDb) => db.collection('onlinePracticeRooms').doc('PGONE');
      const connected = (list: string[]) => list.map((id) => ({ userId: id, name: id, avatarColor: '#fff', isHost: id === 'alice' }));
      const state = (id: string, isFinished: boolean) => ({ ...JSON.parse(JSON.stringify(createDuelState('atc', id, id, 1000))), isFinished });
      const seed = (states: Record<string, object>, extra: object = {}) =>
        testEnv!.withSecurityRulesDisabled(async (ctx) => {
          await ctx.firestore().collection('onlinePracticeRooms').doc('PGONE').set({
            roomCode: 'PGONE', hostUserId: 'alice', game: 'atc', status: 'playing',
            connectedPlayers: connected(Object.keys(states)), states, version: 3, ...extra
          });
        });
      const mark = (db: typeof aliceDb, leftIds: string[]) => ref(db).update({ leftIds, version: 4, updatedAt: Date.now() });

      await seed({ alice: state('alice', false), bob: state('bob', false) });
      await assertSucceeds(
        ref(aliceDb).update({ connectedPlayers: connected(['bob']), 'states.alice': firestoreDeleteField(), version: 4, updatedAt: Date.now() })
      );
      await seed({ alice: state('alice', true), bob: state('bob', false) });
      await assertFails(mark(bobDb, ['bob'])); // kesken oleva ei voi merkitä itseään
      await assertFails(mark(aliceDb, ['bob'])); // toista ei voi merkitä
      await assertFails(ref(bobDb).delete());
      await assertSucceeds(mark(aliceDb, ['alice']));
      await assertSucceeds(ref(bobDb).delete());
      console.log('PASS 43: Practice rooms: host can leave a running room and the last player deletes it.');
    }

    // PASS 44: [AI] harjoitushuoneen aikakatkaisu: 5 min hiljaisuuden jälkeen kesken oleva pelaaja voidaan poistaa.
    {
      const ref = (db: typeof aliceDb) => db.collection('onlinePracticeRooms').doc('PIDLE');
      const connected = (list: string[]) => list.map((id) => ({ userId: id, name: id, avatarColor: '#fff', isHost: id === 'alice' }));
      const state = (id: string, isFinished: boolean) => ({ ...JSON.parse(JSON.stringify(createDuelState('atc', id, id, 1000))), isFinished });
      const seed = (states: Record<string, object>, msAgo: number | null) =>
        testEnv!.withSecurityRulesDisabled(async (ctx) => {
          await ctx.firestore().collection('onlinePracticeRooms').doc('PIDLE').set({
            roomCode: 'PIDLE', hostUserId: 'alice', game: 'atc', status: 'playing',
            connectedPlayers: connected(Object.keys(states)), states, version: 3,
            ...(msAgo === null ? {} : { lastActionAt: firebase.firestore.Timestamp.fromMillis(Date.now() - msAgo) })
          });
        });
      const remove = (db: typeof aliceDb, id: string, rest: string[]) =>
        ref(db).update({ connectedPlayers: connected(rest), [`states.${id}`]: firestoreDeleteField(), version: 4, updatedAt: Date.now() });

      await seed({ alice: state('alice', true), bob: state('bob', false) }, 60 * 1000);
      await assertFails(remove(aliceDb, 'bob', ['alice'])); // vasta minuutti
      await seed({ alice: state('alice', true), bob: state('bob', false) }, 6 * 60 * 1000);
      await assertSucceeds(remove(aliceDb, 'bob', ['alice']));
      await seed({ alice: state('alice', true), bob: state('bob', true) }, 6 * 60 * 1000);
      await assertFails(remove(aliceDb, 'bob', ['alice'])); // valmista tulosta ei poisteta
      // Kuuden pelaajan huone: viimeinen kesken oleva poistetaan (kaikki rivit käydään läpi sääntöjen ilmaisurajan sisällä).
      const six = ['alice', 'bob', 'carol', 'dave', 'erin', 'frank'];
      await seed(Object.fromEntries(six.map((id) => [id, state(id, id !== 'frank')])), 6 * 60 * 1000);
      await assertSucceeds(remove(aliceDb, 'frank', six.slice(0, 5)));
      await seed({ alice: state('alice', true), bob: state('bob', false) }, null);
      await assertFails(remove(aliceDb, 'bob', ['alice'])); // ei aikaleimaa
      console.log('PASS 44: Practice rooms: idle players can be removed only after 5 minutes of silence.');
    }

    // PASS 45: uusintaottelu. Isäntä palauttaa päättyneen huoneen odotustilaan samoilla asetuksilla ainoana pelaajana.
    {
      const seed = (collection: string, code: string, data: object) =>
        testEnv!.withSecurityRulesDisabled(async (ctx) => {
          await ctx.firestore().collection(collection).doc(code).set(JSON.parse(JSON.stringify(data)));
        });
      const ids = ['alice', 'bob'];
      const connected = (list: string[]) => list.map((id) => ({ userId: id, name: id, avatarColor: '#fff', isHost: id === 'alice' }));
      const players: Player[] = ids.map((id) => ({ id, name: id, isGuest: false, avatarColor: '#fff' }));
      const host: Player[] = [players[0]];
      const plain = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

      // x01
      const x01Ref = (db: typeof aliceDb) => db.collection('onlineRooms').doc('REMATCH1');
      const finishedMatch = { ...plain(initializeMatch(players, 501, 'double_out', 1, 2, 'online', 'double_in')), isFinished: true, winnerPlayerId: 'bob' };
      const x01Finished = { roomCode: 'REMATCH1', hostUserId: 'alice', status: 'finished', connectedPlayers: connected(ids), matchState: finishedMatch, version: 9 };
      const x01Reset = (m: object, rows = connected(['alice'])) =>
        ({ status: 'waiting', connectedPlayers: rows, matchState: m, undo: firestoreDeleteField(), version: 10, updatedAt: Date.now() });
      const freshX01 = plain(initializeMatch(host, 501, 'double_out', 1, 2, 'online', 'double_in'));

      await seed('onlineRooms', 'REMATCH1', x01Finished);
      await assertFails(x01Ref(bobDb).update(x01Reset(freshX01))); // vain isäntä
      await assertFails(x01Ref(aliceDb).update(x01Reset(plain(initializeMatch(host, 301, 'double_out', 1, 2, 'online', 'double_in'))))); // eri pelimuoto
      await assertFails(x01Ref(aliceDb).update(x01Reset(plain(initializeMatch(host, 501, 'double_out', 1, 2, 'online'))))); // eri aloitussääntö
      await assertFails(x01Ref(aliceDb).update(x01Reset(freshX01, connected(ids)))); // muut eivät jää huoneeseen
      await assertFails(x01Ref(aliceDb).update(x01Reset({ ...freshX01, playerScores: { alice: 40 } }))); // ei valmiiksi muokattuja pisteitä
      await seed('onlineRooms', 'REMATCH1', { ...x01Finished, status: 'playing', matchState: { ...finishedMatch, isFinished: false } });
      await assertFails(x01Ref(aliceDb).update(x01Reset(freshX01))); // kesken olevaa ei voi nollata
      await seed('onlineRooms', 'REMATCH1', { ...x01Finished, matchState: { ...finishedMatch, forfeitedPlayerIds: ['alice'] } });
      await assertFails(x01Ref(aliceDb).update(x01Reset(freshX01))); // luovuttanut isäntä
      await seed('onlineRooms', 'REMATCH1', x01Finished);
      // Säilytettävä tulos ei saa poiketa päättyneestä ottelusta.
      await assertFails(x01Ref(aliceDb).update({ ...x01Reset(freshX01), previousMatch: { ...finishedMatch, winnerPlayerId: 'alice' } }));
      await assertSucceeds(x01Ref(aliceDb).update({ ...x01Reset(freshX01), previousMatch: finishedMatch }));
      // Muut liittyvät takaisin tavallisella liittymisellä.
      await assertSucceeds(x01Ref(bobDb).update({
        connectedPlayers: connected(ids),
        'matchState.players': players,
        'matchState.playerScores.bob': 501,
        'matchState.turnStartScore.bob': 501,
        'matchState.legsWon.bob': 0,
        'matchState.setsWon.bob': 0,
        version: 11,
        updatedAt: Date.now()
      }));

      // Uutta huonetta ei voi luoda valmiilla "edellisellä ottelulla".
      await assertFails(aliceDb.collection('onlineRooms').doc('REMATCH4').set({
        roomCode: 'REMATCH4', hostUserId: 'alice', status: 'waiting', connectedPlayers: connected(['alice']),
        matchState: freshX01, previousMatch: finishedMatch, version: 1
      }));
      // Uuden ottelun käynnistys poistaa säilytetyn tuloksen.
      const start = (extra: object) => x01Ref(aliceDb).update({
        status: 'playing', lastActionAt: firebase.firestore.FieldValue.serverTimestamp(), updatedAt: Date.now(), ...extra
      });
      await assertSucceeds(start({ previousMatch: firestoreDeleteField() }));

      // Cricket (Cut-Throat säilyy)
      const crRef = (db: typeof aliceDb) => db.collection('onlineCricketRooms').doc('REMATCH2');
      const crFinished = {
        roomCode: 'REMATCH2', hostUserId: 'alice', status: 'finished', connectedPlayers: connected(ids),
        cricket: { ...plain(createCricket(players, 1000, undefined, 'cut_throat')), isFinished: true, winnerPlayerId: 'bob' }, version: 9
      };
      const crReset = (c: object) => ({ status: 'waiting', connectedPlayers: connected(['alice']), cricket: c, version: 10, updatedAt: Date.now() });
      await seed('onlineCricketRooms', 'REMATCH2', crFinished);
      await assertFails(crRef(bobDb).update(crReset(plain(createCricket([players[1]], 2000, undefined, 'cut_throat')))));
      await assertFails(crRef(aliceDb).update(crReset(plain(createCricket(host, 2000))))); // muunnelma vaihtuisi
      const freshCr = plain(createCricket(host, 2000, undefined, 'cut_throat'));
      await assertFails(crRef(aliceDb).update({ ...crReset(freshCr), previousCricket: { ...crFinished.cricket, winnerPlayerId: 'alice' } }));
      await assertSucceeds(crRef(aliceDb).update({ ...crReset(freshCr), previousCricket: crFinished.cricket }));
      await assertSucceeds(crRef(bobDb).update({
        connectedPlayers: connected(ids), 'cricket.players': players, 'cricket.marks.bob': freshCr.marks.alice,
        'cricket.points.bob': 0, version: 11, updatedAt: Date.now()
      }));
      const crStart = (extra: object) => crRef(aliceDb).update({
        status: 'playing', lastActionAt: firebase.firestore.FieldValue.serverTimestamp(), updatedAt: Date.now(), version: 12, ...extra
      });
      await assertSucceeds(crStart({ previousCricket: firestoreDeleteField() }));

      // Harjoitushuone: vasta kun kaikki ovat valmiita.
      const prRef = (db: typeof aliceDb) => db.collection('onlinePracticeRooms').doc('REMATCH3');
      const st = (id: string, isFinished: boolean) => ({ ...plain(createDuelState('atc', id, id, 1000)), isFinished });
      const prSeed = (bobDone: boolean) => seed('onlinePracticeRooms', 'REMATCH3', {
        roomCode: 'REMATCH3', hostUserId: 'alice', game: 'atc', status: 'playing', connectedPlayers: connected(ids),
        states: { alice: st('alice', true), bob: st('bob', bobDone) }, leftIds: ['bob'], version: 9
      });
      const prReset = (game: DuelGame = 'atc') => ({
        status: 'waiting', connectedPlayers: connected(['alice']), states: { alice: plain(createDuelState(game, 'alice', 'alice', 2000)) },
        leftIds: firestoreDeleteField(), version: 10, updatedAt: Date.now()
      });
      await prSeed(false);
      await assertFails(prRef(aliceDb).update(prReset())); // bob pelaa vielä
      await prSeed(true);
      await assertFails(prRef(bobDb).update(prReset()));
      await assertFails(prRef(aliceDb).update({ ...prReset(), states: { alice: { ...plain(createDuelState('atc', 'alice', 'alice', 2000)), hits: 5 } } }));
      await assertSucceeds(prRef(aliceDb).update(prReset()));
      console.log('PASS 45: Rematch: only the host resets a finished room to the lobby with the same settings (x01, Cricket, practice).');
    }

    // PASS 46: katsojatila. Ulkopuolinen kirjautunut käyttäjä (Carol) voi lukea käynnissä olevan huoneen,
    // mutta ei voi liittyä siihen, muuttaa sitä, merkitä aikakatkaisua eikä poistaa sitä.
    {
      const sixMinAgo = firebase.firestore.Timestamp.fromMillis(Date.now() - 6 * 60 * 1000);
      const connected = [
        { userId: 'alice', name: 'alice', avatarColor: '#fff', isHost: true },
        { userId: 'bob', name: 'bob', avatarColor: '#fff', isHost: false }
      ];
      const withCarol = [...connected, { userId: 'carol', name: 'carol', avatarColor: '#fff', isHost: false }];
      const base = (code: string) => ({
        roomCode: code, hostUserId: 'alice', hostName: 'alice', status: 'playing', version: 2,
        connectedPlayers: connected, lastActionAt: sixMinAgo, createdAt: Date.now(), updatedAt: Date.now()
      });
      const x01 = freshMatch(501, 1, 2);
      const cricket = createCricket([crPlayer('alice'), crPlayer('bob')]);
      const states = {
        alice: clean(createDuelState('atc', 'alice', 'alice', 1000)),
        bob: clean(createDuelState('atc', 'bob', 'bob', 1000))
      };
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await ctx.firestore().collection('onlineRooms').doc('WATCH1').set({ ...base('WATCH1'), matchState: clean(x01) });
        await ctx.firestore().collection('onlineCricketRooms').doc('WATCH2').set({ ...base('WATCH2'), cricket: strip(cricket) });
        await ctx.firestore().collection('onlinePracticeRooms').doc('WATCH3').set({ ...base('WATCH3'), game: 'atc', states });
      });
      const x01Ref = carolDb.collection('onlineRooms').doc('WATCH1');
      const crRef = carolDb.collection('onlineCricketRooms').doc('WATCH2');
      const prRef = carolDb.collection('onlinePracticeRooms').doc('WATCH3');
      const now = () => firebase.firestore.FieldValue.serverTimestamp();

      await assertSucceeds(x01Ref.get());
      await assertSucceeds(crRef.get());
      await assertSucceeds(prRef.get());
      await assertFails(testEnv.unauthenticatedContext().firestore().collection('onlineRooms').doc('WATCH1').get());

      // Liittyminen käynnissä olevaan peliin ja kenttien muokkaus hylätään.
      await assertFails(x01Ref.update({ connectedPlayers: withCarol, version: 3, updatedAt: Date.now() }));
      await assertFails(crRef.update({ connectedPlayers: withCarol, version: 3, updatedAt: Date.now() }));
      await assertFails(prRef.update({ connectedPlayers: withCarol, version: 3, updatedAt: Date.now() }));
      await assertFails(x01Ref.update({ status: 'finished', version: 3, updatedAt: Date.now() }));

      // Vuorossa oleva Alice on ollut hiljaa 6 minuuttia, mutta katsoja ei voi merkitä häntä luovuttaneeksi.
      const timedOut = forfeitX01(x01, 'alice');
      await assertFails(x01Ref.update({
        matchState: clean(timedOut), undo: firestoreDeleteField(), status: timedOut.isFinished ? 'finished' : 'playing',
        version: 3, lastActionAt: now(), updatedAt: Date.now()
      }));
      const crTimedOut = forfeitCricket(cricket, 'alice');
      await assertFails(crRef.update({
        cricket: strip(crTimedOut), status: crTimedOut.isFinished ? 'finished' : 'playing',
        version: 3, lastActionAt: now(), updatedAt: Date.now()
      }));
      await assertFails(prRef.update({ connectedPlayers: [connected[1]], 'states.alice': firestoreDeleteField(), version: 3, updatedAt: Date.now() }));

      await assertFails(x01Ref.delete());
      await assertFails(crRef.delete());
      await assertFails(prRef.delete());
      console.log('PASS 46: Spectators can read running rooms but cannot join, change, time out players or delete them.');
    }

    // PASS 47: bugikierroksen 14.12. huijausaukot. Pelitoiminto ilman palvelimen aikaleimaa hylätään (muuten
    // vastustajan voisi merkitä heti toimettomaksi), samaan huoneeseen ei voi liittyä kahdesti, Cricketin
    // aiempia vuoroja ei voi muuttaa eikä uuden vuoron kirjausta väärentää.
    {
      const sixMinAgo = firebase.firestore.Timestamp.fromMillis(Date.now() - 6 * 60 * 1000);
      const twoPlayers = [
        { userId: 'alice', name: 'Alice', avatarColor: '#10b981', isHost: true },
        { userId: 'bob', name: 'Bob', avatarColor: '#3b82f6', isHost: false }
      ];
      const seedRaw = (collection: string, code: string, data: Record<string, unknown>) =>
        testEnv!.withSecurityRulesDisabled(async (ctx) => {
          await ctx.firestore().collection(collection).doc(code).set(data);
        });

      // x01: tuplaliittyminen. Bob on jo huoneessa; uusi rivi hänelle hylätään, Carolin liittyminen onnistuu.
      const lobby = initializeMatch([alicePlayer, bobPlayer], 501, 'double_out', 1, 1, 'online');
      await seedRaw('onlineRooms', 'ROOM-DUP', {
        roomCode: 'ROOM-DUP', hostUserId: 'alice', status: 'waiting', version: 2,
        connectedPlayers: twoPlayers, matchState: clean(lobby), createdAt: Date.now(), updatedAt: Date.now()
      });
      const joinX01 = (db: typeof aliceDb, p: Player) =>
        db.collection('onlineRooms').doc('ROOM-DUP').update({
          connectedPlayers: [...twoPlayers, { userId: p.id, name: p.name, avatarColor: p.avatarColor, isHost: false }],
          matchState: clean({
            ...lobby,
            players: [...lobby.players, p],
            playerScores: { ...lobby.playerScores, [p.id]: 501 },
            turnStartScore: { ...lobby.turnStartScore, [p.id]: 501 },
            legsWon: { ...lobby.legsWon, [p.id]: 0 },
            setsWon: { ...lobby.setsWon, [p.id]: 0 }
          }),
          version: 3,
          updatedAt: Date.now()
        });
      const carolPlayer: Player = { id: 'carol', name: 'Carol', isGuest: false, avatarColor: '#f59e0b' };
      await assertFails(joinX01(bobDb, bobPlayer));
      await assertFails(joinX01(aliceDb, alicePlayer));
      await assertSucceeds(joinX01(carolDb, carolPlayer));

      // x01: käynnistys ilman aikaleimaa hylätään.
      const startX01 = (extra: Record<string, unknown>) =>
        aliceDb.collection('onlineRooms').doc('ROOM-DUP').update({ status: 'playing', version: 4, updatedAt: Date.now(), ...extra });
      await assertFails(startX01({ [NO_STAMP]: true }));
      await assertFails(startX01({ lastActionAt: sixMinAgo }));
      await assertSucceeds(startX01({}));

      // x01: väärennetty aikakatkaisu. Huoneen edellinen toiminto oli 6 minuuttia sitten. Alice heittää ilman
      // aikaleimaa (hylätään), heittää oikein, ja yrittää sitten merkitä juuri vuoroon tulleen Bobin toimettomaksi.
      let m = freshMatch(501, 1, 1);
      await seedRaw('onlineRooms', 'ROOM-IDLE', {
        roomCode: 'ROOM-IDLE', hostUserId: 'alice', status: 'playing', version: 1, connectedPlayers: twoPlayers,
        matchState: clean(m), lastActionAt: sixMinAgo, createdAt: Date.now(), updatedAt: Date.now()
      });
      const unstampedThrow = async (next: MatchState) => {
        const stored = (await readRoom('ROOM-IDLE')).matchState;
        return aliceDb.collection('onlineRooms').doc('ROOM-IDLE').update({
          matchState: clean(storedAfterThrow(stored, next)),
          undo: clean(undoSnapshot('alice', stored)),
          status: 'playing',
          version: 2,
          updatedAt: Date.now(),
          [NO_STAMP]: true
        });
      };
      await assertFails(unstampedThrow(engineThrow(m, 20, 1)));
      for (let i = 0; i < 3; i++) {
        m = engineThrow(m, 20, 1);
        await assertSucceeds(write('alice', 'ROOM-IDLE', m));
      }
      must(activeUid(m) === 'bob', 'Test setup: Bob should be next');
      await assertFails(
        aliceDb.collection('onlineRooms').doc('ROOM-IDLE').update({
          matchState: clean(forfeitX01(m, 'bob')), undo: firestoreDeleteField(), status: 'finished', version: 3, updatedAt: Date.now()
        })
      );

      // Cricket: heitto ilman aikaleimaa hylätään.
      let c = await startedRoom('CRSTAMP');
      c = cricketThrow(c, crDart(20, 1), 4000);
      await assertFails(
        roomDoc(aliceDb, 'CRSTAMP').update({ cricket: strip(c), status: 'playing', version: 4, updatedAt: Date.now(), [NO_STAMP]: true })
      );
      await assertSucceeds(writeCricket(aliceDb, 'CRSTAMP', c));

      // Cricket: aiempia vuoroja, kesken olevan vuoron tikkoja ja uuden vuoron kirjausta ei voi väärentää.
      c = cricketThrow(c, crDart(19, 1), 4001);
      await assertSucceeds(writeCricket(aliceDb, 'CRSTAMP', c));
      c = cricketThrow(c, crDart(18, 1), 4002); // Alicen vuoro kirjataan
      await assertSucceeds(writeCricket(aliceDb, 'CRSTAMP', c));
      c = cricketThrow(c, crDart(20, 1), 4003);
      const forgedCurrent = { ...strip(c), currentTurnDarts: [crDart(25, 2)] };
      await assertFails(writeCricket(bobDb, 'CRSTAMP', forgedCurrent));
      await assertSucceeds(writeCricket(bobDb, 'CRSTAMP', c));
      c = cricketThrow(c, crDart(20, 1), 4004);
      await assertSucceeds(writeCricket(bobDb, 'CRSTAMP', c));
      const bobTurn = cricketThrow(c, crDart(20, 1), 4005); // Bobin vuoro kirjataan
      const own = bobTurn.turns.length - 1;
      const withTurn = (i: number, patch: object) => ({
        ...strip(bobTurn),
        turns: bobTurn.turns.map((t, k) => (k === i ? { ...t, ...patch } : t))
      });
      await assertFails(writeCricket(bobDb, 'CRSTAMP', withTurn(0, { marks: 0, points: 0, darts: [] }))); // toisen vanha vuoro
      await assertFails(writeCricket(bobDb, 'CRSTAMP', withTurn(own, { marks: 9 }))); // liikaa merkintöjä
      await assertFails(writeCricket(bobDb, 'CRSTAMP', withTurn(own, { points: 500 }))); // liikaa pisteitä
      await assertFails(writeCricket(bobDb, 'CRSTAMP', withTurn(own, { darts: [crDart(20, 3), crDart(20, 3), crDart(20, 3)] }))); // väärät tikat
      await assertSucceeds(writeCricket(bobDb, 'CRSTAMP', bobTurn));

      // Harjoitushuone: käynnistys ja tikka ilman aikaleimaa hylätään.
      await assertSucceeds(prDoc(aliceDb, 'PSTAMP').set(prRoom('atc', 'PSTAMP')));
      await assertSucceeds(prJoin(bobDb, 'PSTAMP', 'bob', 'atc'));
      await assertFails(prDoc(aliceDb, 'PSTAMP').update({ status: 'playing', version: 3, updatedAt: Date.now(), [NO_STAMP]: true }));
      await assertSucceeds(prStart(aliceDb, 'PSTAMP'));
      const atcDart = duelThrowAtc(createDuelState('atc', 'alice', 'alice', 1000) as AtcState, true);
      await assertFails(
        prDoc(aliceDb, 'PSTAMP').update({ 'states.alice': strip(atcDart), version: 4, updatedAt: Date.now(), [NO_STAMP]: true })
      );
      await assertSucceeds(prPut(aliceDb, 'PSTAMP', 'alice', atcDart));
      console.log('PASS 47: Game actions need the server timestamp; double joins and Cricket history rewrites are blocked.');
    }

    // PASS 48-51: verkkoseurapelit (onlinePartyRooms, Killer ja Shanghai).
    {
      const all = ['alice', 'bob', 'carol', 'dave', 'erin', 'frank'];
      const dbs = Object.fromEntries(all.map((id) => [id, testEnv!.authenticatedContext(id).firestore()]));
      const ref = (uid: string, code: string) => dbs[uid].collection('onlinePartyRooms').doc(code);
      const now = () => firebase.firestore.FieldValue.serverTimestamp();
      const rows = (ids: string[]) => ids.map((id) => ({ userId: id, name: id, avatarColor: '#fff', isHost: id === ids[0] }));
      const lobby = (code: string, game: PartyKind, ids: string[] = ['alice']) => ({
        roomCode: code, hostUserId: ids[0], hostName: ids[0], game, gameId: 'party_1', status: 'waiting', version: 1,
        connectedPlayers: rows(ids), memberIds: ids, createdAt: Date.now(), updatedAt: Date.now()
      });
      const seed = (code: string, data: object) =>
        testEnv!.withSecurityRulesDisabled(async (ctx) => {
          await ctx.firestore().collection('onlinePartyRooms').doc(code).set(data);
        });
      const read = async (code: string) => {
        let data: any;
        await testEnv!.withSecurityRulesDisabled(async (ctx) => {
          data = (await ctx.firestore().collection('onlinePartyRooms').doc(code).get()).data();
        });
        return data;
      };
      const join = (uid: string, code: string, before: string[]) =>
        ref(uid, code).update({
          connectedPlayers: rows([...before, uid]), memberIds: [...before, uid], version: before.length + 1, updatedAt: Date.now()
        });
      const start = (uid: string, code: string, party: object, extra: object = {}) =>
        ref(uid, code).update({
          status: 'playing', party, startedAt: now(), lastActionAt: now(), version: 7, updatedAt: Date.now(), ...extra
        });
      // Kirjoitus kuten sovelluksessa (submitPartyState / forfeitPartyPlayer).
      const put = (uid: string, code: string, party: OnlinePartyState, extra: object = {}) =>
        ref(uid, code).update({
          party, status: party.winnerIds.length ? 'finished' : 'playing', version: 8, lastActionAt: now(),
          updatedAt: Date.now(), ...extra
        });
      const running = (code: string, party: OnlinePartyState, msAgo = 0, extra: object = {}) =>
        seed(code, {
          ...lobby(code, party.game, party.order),
          status: party.winnerIds.length ? 'finished' : 'playing',
          party,
          startedAt: firebase.firestore.Timestamp.fromMillis(Date.now() - msAgo),
          lastActionAt: firebase.firestore.Timestamp.fromMillis(Date.now() - msAgo),
          ...extra
        });
      const killer = (ids: string[]) => createOnlineParty('killer', ids) as OnlineKiller;
      const shanghai = (ids: string[]) => createOnlineParty('shanghai', ids) as OnlineShanghai;
      const K = (s: OnlineKiller, ...targets: string[]) => targets.reduce(onlineKillerThrow, s);
      const S = (s: OnlineShanghai, ...hits: ShanghaiHit[]) => hits.reduce(onlineShanghaiThrow, s);

      // PASS 48: aula. Luonti, liittyminen, poistuminen ja käynnistys puhtaalla taululla.
      {
        await assertFails(ref('bob', 'PA1').set(lobby('PA1', 'killer'))); // toisen nimissä
        await assertFails(ref('alice', 'PA1').set(lobby('PA1', 'killer', ['alice', 'bob'])));
        await assertFails(ref('alice', 'PA1').set({ ...lobby('PA1', 'killer'), status: 'playing' }));
        await assertFails(ref('alice', 'PA1').set({ ...lobby('PA1', 'killer'), party: killer(['alice']) }));
        await assertFails(ref('alice', 'PA1').set({ ...lobby('PA1', 'killer'), game: 'golf' }));
        await assertSucceeds(ref('alice', 'PA1').set(lobby('PA1', 'killer')));
        await assertFails(dbs.alice.collection('onlinePartyRooms').get());
        await assertFails(testEnv!.unauthenticatedContext().firestore().collection('onlinePartyRooms').doc('PA1').get());
        await assertFails(start('alice', 'PA1', killer(['alice']))); // yksin ei voi pelata
        await assertFails(join('bob', 'PA1', [])); // isäntä syrjäytettäisiin
        await assertSucceeds(join('bob', 'PA1', ['alice']));
        await assertFails(join('bob', 'PA1', ['alice', 'bob'])); // tuplaliittyminen
        await assertFails(ref('carol', 'PA1').update({
          connectedPlayers: rows(['alice', 'bob', 'dave']), memberIds: ['alice', 'bob', 'dave'], version: 3
        }));
        await assertSucceeds(join('carol', 'PA1', ['alice', 'bob']));
        const without = (id: string) => {
          const ids = ['alice', 'bob', 'carol'].filter((x) => x !== id);
          return { connectedPlayers: rows(ids), memberIds: ids, version: 4, updatedAt: Date.now() };
        };
        await assertFails(ref('carol', 'PA1').update(without('bob'))); // toisen poistaminen
        await assertFails(ref('alice', 'PA1').update(without('alice'))); // isäntä poistaa huoneen, ei itseään
        await assertSucceeds(ref('carol', 'PA1').update(without('carol')));

        const fresh = killer(['alice', 'bob']);
        await assertFails(start('bob', 'PA1', fresh));
        await assertFails(start('alice', 'PA1', { ...fresh, livesLeft: { alice: 3, bob: 1 } }));
        await assertFails(start('alice', 'PA1', { ...fresh, killers: ['alice'] }));
        await assertFails(start('alice', 'PA1', { ...fresh, lives: 9 }));
        await assertFails(start('alice', 'PA1', killer(['bob', 'alice']))); // vuorojärjestys
        await assertFails(start('alice', 'PA1', shanghai(['alice', 'bob']))); // eri peli
        await assertFails(start('alice', 'PA1', fresh, { startedAt: firebase.firestore.Timestamp.fromMillis(1) })); // numerot valittaisiin
        await assertFails(start('alice', 'PA1', fresh, { lastActionAt: firebase.firestore.Timestamp.fromMillis(1) }));
        await assertFails(start('alice', 'PA1', fresh, { hostName: 'x' }));
        await assertSucceeds(start('alice', 'PA1', fresh));
        await assertFails(join('carol', 'PA1', ['alice', 'bob'])); // peli on alkanut
        await assertFails(ref('alice', 'PA1').delete()); // käynnissä olevaa ei voi poistaa

        await assertSucceeds(ref('alice', 'PA2').set(lobby('PA2', 'shanghai')));
        await assertSucceeds(join('bob', 'PA2', ['alice']));
        const sh = shanghai(['alice', 'bob']);
        await assertFails(start('alice', 'PA2', { ...sh, scores: { alice: 100, bob: 0 } }));
        await assertFails(start('alice', 'PA2', { ...sh, round: 7 }));
        await assertFails(start('alice', 'PA2', { ...sh, rounds: 1 }));
        await assertSucceeds(start('alice', 'PA2', sh));
        await seed('PA3', lobby('PA3', 'killer', ['alice', 'bob']));
        await assertFails(ref('bob', 'PA3').delete());
        await assertSucceeds(ref('alice', 'PA3').delete());
        console.log('PASS 48: Party rooms: join, leave and start only with a clean table and a server timestamp.');
      }

      // PASS 49: tikat. Kokonaiset pelit menevät läpi (myös 6 pelaajaa), väärennökset hylätään.
      {
        let random = 11;
        const rand = (n: number) => (random = (random * 48271) % 2147483647) % n;
        for (const [code, ids] of [['KG2', all.slice(0, 2)], ['KG6', all]] as const) {
          let s = killer(ids);
          await running(code, s);
          for (let i = 0; i < 300 && !s.winnerIds.length; i++) {
            const alive = ids.filter((id) => !s.out.includes(id));
            const me = s.order[s.activePlayerIndex];
            // Painotetaan omaa ja elossa olevien tuplia, jotta peli etenee loppuun.
            const target = !s.killers.includes(me) && rand(2) ? me : ['', ...alive][rand(alive.length + 1)];
            s = K(s, target);
            await assertSucceeds(put(me, code, s));
          }
          must(s.winnerIds.length === 1, 'Test setup: killer game should finish');
        }
        for (const [code, ids] of [['SG2', all.slice(0, 2)], ['SG6', all]] as const) {
          let s = shanghai(ids);
          await running(code, s);
          while (!s.winnerIds.length) {
            const me = s.order[s.activePlayerIndex];
            s = S(s, ([0, 1, 3] as const)[rand(3)] === 3 && s.turnDarts.length === 2 ? 0 : (rand(3) as ShanghaiHit));
            if (s.shanghaiBy) break;
            await assertSucceeds(put(me, code, s));
          }
        }
        // Tasapeli viimeisen kierroksen päätteeksi ja Shanghai-voitto.
        const tie: OnlineShanghai = { ...shanghai(['alice', 'bob', 'carol']), round: 7, activePlayerIndex: 2, turnDarts: [0, 0], lastDart: 0, scores: { alice: 9, bob: 9, carol: 2 } };
        await running('TIE', tie);
        const tied = S(tie, 0);
        must(tied.winnerIds.join() === 'alice,bob', 'Test setup: tie expected');
        await assertFails(put('carol', 'TIE', { ...tied, winnerIds: ['alice'] })); // toinen voittaja pois
        await assertFails(put('carol', 'TIE', { ...tied, winnerIds: ['alice', 'bob', 'carol'] }));
        await assertFails(put('carol', 'TIE', { ...tied, winnerIds: [] })); // peli jäisi auki
        await assertFails(put('carol', 'TIE', { ...tied, winnerIds: [], round: 8 }));
        await assertSucceeds(put('carol', 'TIE', tied));
        await assertFails(put('alice', 'TIE', { ...tied, winnerIds: ['alice'] })); // päättynyttä ei voi muuttaa

        const two = S(shanghai(['alice', 'bob']), 1, 2);
        await running('SHG', two);
        const won = S(two, 3);
        must(won.shanghaiBy === 'alice', 'Test setup: shanghai expected');
        await assertFails(put('bob', 'SHG', won)); // ei bobin vuoro
        await assertFails(put('alice', 'SHG', won, { status: 'playing' }));
        await assertSucceeds(put('alice', 'SHG', won));

        const s0 = shanghai(['alice', 'bob']);
        await running('SHC', s0);
        const s1 = S(s0, 2);
        await assertFails(put('bob', 'SHC', s1));
        await assertFails(put('alice', 'SHC', s1, { lastActionAt: firebase.firestore.Timestamp.fromMillis(1) }));
        await assertFails(ref('alice', 'SHC').update({ party: s1, status: 'playing', version: 8, updatedAt: Date.now(), [NO_STAMP]: true }));
        await assertFails(put('alice', 'SHC', { ...s1, scores: { alice: 21, bob: 0 } }));
        await assertFails(put('alice', 'SHC', { ...s1, scores: { ...s1.scores, bob: -5 } }));
        await assertFails(put('alice', 'SHC', { ...s1, lastDart: 4 as ShanghaiHit, turnDarts: [4 as ShanghaiHit], scores: { alice: 4, bob: 0 } }));
        await assertFails(put('alice', 'SHC', { ...s1, round: 2 }));
        await assertFails(put('alice', 'SHC', { ...s1, winnerIds: ['alice'] }, { status: 'finished' }));
        await assertFails(put('alice', 'SHC', { ...s1, shanghaiBy: 'alice', winnerIds: ['alice'] }, { status: 'finished' }));
        await assertFails(put('alice', 'SHC', { ...s1, activePlayerIndex: 1, turnDarts: [] })); // vuoro kesken
        await assertFails(put('alice', 'SHC', S(s0, 2, 3))); // kaksi tikkaa kerralla
        await assertFails(put('alice', 'SHC', { ...s1, out: ['bob'], forfeitedPlayerIds: ['bob'] }));
        await assertFails(put('alice', 'SHC', s1, { startedAt: now() })); // numerot vaihtuisivat
        await assertSucceeds(put('alice', 'SHC', s1));
        const s3 = S(s1, 0, 0);
        await assertSucceeds(put('alice', 'SHC', S(s1, 0)));
        await assertFails(put('alice', 'SHC', { ...s3, activePlayerIndex: 0 })); // oma vuoro ei jatku
        await assertSucceeds(put('alice', 'SHC', s3));
        await assertFails(put('alice', 'SHC', S(s3, 1)));

        const k0 = killer(['alice', 'bob', 'carol']);
        await running('KC', k0);
        const early = K(k0, 'bob');
        await assertFails(put('alice', 'KC', { ...early, livesLeft: { ...early.livesLeft, bob: 2 } })); // ei vielä tappaja
        await assertFails(put('alice', 'KC', { ...early, killers: ['alice'] }));
        await assertFails(put('alice', 'KC', { ...early, lastDart: 'mallory' }));
        await assertSucceeds(put('alice', 'KC', early));
        const armed: OnlineKiller = { ...k0, killers: ['alice'], livesLeft: { alice: 3, bob: 1, carol: 3 } };
        await running('KD', armed);
        const kill = K(armed, 'bob');
        await assertFails(put('alice', 'KD', { ...kill, out: [] })); // pudonnut jäisi vuoroon
        await assertFails(put('alice', 'KD', { ...kill, livesLeft: { alice: 3, bob: 0, carol: 1 } }));
        await assertFails(put('alice', 'KD', { ...kill, livesLeft: { alice: 3, bob: -1, carol: 3 } }));
        await assertFails(put('alice', 'KD', { ...kill, winnerIds: ['alice'] }, { status: 'finished' })); // carol on vielä mukana
        await assertSucceeds(put('alice', 'KD', kill));
        await assertFails(put('alice', 'KD', K(kill, 'bob'))); // pudonneeseen ei voi osua
        await assertFails(put('alice', 'KD', { ...K(kill, ''), lastDart: 'bob', turnDarts: ['bob', 'bob'] }));
        // Raskaimmat sallitut kirjoitukset: kuusi pelaajaa viimeisellä vuorolla, kaikki tasoissa tai luovutus.
        const six: OnlineShanghai = { ...shanghai(all), round: 7, activePlayerIndex: 5, turnDarts: [1, 1], lastDart: 1, scores: Object.fromEntries(all.map((id) => [id, id === 'frank' ? 2 : 2])) };
        await running('SIX', six);
        const allTied = S(six, 0);
        must(allTied.winnerIds.length === 6, 'Test setup: six-way tie expected');
        await assertSucceeds(put('frank', 'SIX', allTied));
        await running('SIXF', six, 6 * 60 * 1000);
        await assertSucceeds(put('alice', 'SIXF', forfeitParty(six, 'frank')));

        console.log('PASS 49: Party darts: full games pass; forged scores, lives, turns and winners are blocked.');
      }

      // PASS 50: luovutus, aikakatkaisu ja pudonneen poistuminen.
      {
        const k0 = killer(['alice', 'bob', 'carol']);
        await running('KF', k0);
        await assertFails(put('bob', 'KF', forfeitParty(k0, 'alice'))); // ei aikakatkaisua
        await assertFails(put('bob', 'KF', forfeitParty(k0, 'carol'))); // toisen puolesta
        await assertFails(put('dave', 'KF', forfeitParty(k0, 'alice'))); // ulkopuolinen
        await assertFails(put('bob', 'KF', { ...forfeitParty(k0, 'bob'), winnerIds: ['alice'] }, { status: 'finished' }));
        const bobGone = forfeitParty(k0, 'bob') as OnlineKiller;
        await assertFails(put('bob', 'KF', { ...bobGone, livesLeft: { alice: 1, bob: 0, carol: 3 } }));
        await assertFails(put('bob', 'KF', { ...bobGone, activePlayerIndex: 2 }));
        await assertSucceeds(put('bob', 'KF', bobGone));
        await assertFails(put('bob', 'KF', forfeitParty(bobGone, 'bob'))); // kahdesti
        const carolQuits = forfeitParty(bobGone, 'carol');
        await assertFails(put('carol', 'KF', { ...carolQuits, winnerIds: ['bob'] })); // luovuttanut voittajaksi
        await assertSucceeds(put('carol', 'KF', carolQuits));

        await running('KT', k0, 6 * 60 * 1000);
        await assertFails(put('bob', 'KT', forfeitParty(k0, 'carol'))); // ei vuorossa
        await assertFails(put('dave', 'KT', forfeitParty(k0, 'alice')));
        await assertSucceeds(put('bob', 'KT', forfeitParty(k0, 'alice')));

        // Shanghai: vuorossa oleva luovuttaa viimeisen kierroksen viimeisellä vuorolla.
        const last: OnlineShanghai = { ...shanghai(['alice', 'bob', 'carol']), round: 7, activePlayerIndex: 2, scores: { alice: 10, bob: 12, carol: 50 } };
        await running('SF', last);
        const ended = forfeitParty(last, 'carol');
        await assertFails(put('carol', 'SF', { ...ended, winnerIds: ['carol'] }));
        await assertFails(put('carol', 'SF', { ...ended, winnerIds: ['alice'] }));
        await assertFails(put('carol', 'SF', { ...ended, winnerIds: [] }, { status: 'playing' }));
        await assertSucceeds(put('carol', 'SF', ended));
        const mid = shanghai(['alice', 'bob', 'carol']);
        await running('SM', mid, 6 * 60 * 1000);
        await assertFails(put('alice', 'SM', { ...(forfeitParty(mid, 'alice') as OnlineShanghai), scores: { alice: 99, bob: 0, carol: 0 } }));
        await assertSucceeds(put('bob', 'SM', forfeitParty(mid, 'alice')));

        // Pudonnut pelaaja: ei voi luovuttaa eikä tulla merkityksi, mutta voi merkitä itsensä lähteneeksi.
        const dead = K({ ...k0, killers: ['alice'], livesLeft: { alice: 3, bob: 1, carol: 3 } }, 'bob');
        await running('KE', dead);
        await assertFails(put('bob', 'KE', { ...dead, forfeitedPlayerIds: ['bob'] }));
        const gone = (uid: string, ids: string[]) => ref(uid, 'KE').update({ leftIds: ids, updatedAt: Date.now() });
        await assertFails(gone('alice', ['alice'])); // elossa oleva ei voi vain lähteä
        await assertFails(gone('carol', ['bob']));
        await assertSucceeds(gone('bob', ['bob']));
        console.log('PASS 50: Party forfeits: self or 5 minute timeout only; eliminated players can leave quietly.');
      }

      // PASS 51: uusinta ja huoneen poisto.
      {
        const done = forfeitParty(killer(['alice', 'bob']), 'bob');
        await running('KR', done);
        const reset = (uid: string, extra: object = {}) =>
          ref(uid, 'KR').update({
            status: 'waiting', gameId: 'party_2', connectedPlayers: rows(['alice']), memberIds: ['alice'],
            party: firestoreDeleteField(), startedAt: firestoreDeleteField(), version: 9, updatedAt: Date.now(), ...extra
          });
        await assertFails(reset('bob'));
        await assertFails(reset('alice', { gameId: 'party_1' }));
        await assertFails(reset('alice', { game: 'shanghai' }));
        await assertFails(reset('alice', { party: done }));
        await assertFails(reset('alice', { memberIds: ['alice', 'bob'], connectedPlayers: rows(['alice', 'bob']) }));
        await assertFails(ref('bob', 'KR').delete()); // isäntä on paikalla
        await assertSucceeds(reset('alice'));
        await assertSucceeds(join('bob', 'KR', ['alice']));
        await assertSucceeds(start('alice', 'KR', killer(['alice', 'bob'])));
        await assertFails(reset('alice')); // käynnissä

        const hostQuit = forfeitParty(killer(['alice', 'bob']), 'alice');
        await running('KH', hostQuit);
        await assertFails(ref('alice', 'KH').update({
          status: 'waiting', gameId: 'party_2', connectedPlayers: rows(['alice']), memberIds: ['alice'],
          party: firestoreDeleteField(), startedAt: firestoreDeleteField(), version: 9, updatedAt: Date.now()
        }));
        await assertFails(ref('carol', 'KH').delete());
        await assertSucceeds(ref('bob', 'KH').delete());
        await running('KL', done, 0, { leftIds: ['alice'] });
        await assertSucceeds(ref('bob', 'KL').delete());
        console.log('PASS 51: Party rematch only by the host; rooms are cleaned up when the host has left.');
      }
    }

    console.log('--- ALL FIREBASE EMULATOR TESTS PASSED ---');
  } catch (error) {
    console.error('Firebase Emulator Test Execution Error:', error);
    // Ilman tätä CI näkisi epäonnistuneenkin ajon onnistuneena.
    process.exitCode = 1;
  } finally {
    if (testEnv) {
      await testEnv.cleanup();
    }
  }
}

if (process.argv[1]?.includes('firestore-rules.spec.ts')) {
  runEmulatorRulesTests();
}
