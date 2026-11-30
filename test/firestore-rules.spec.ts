/** @file Verifies Firestore access permissions against the Firebase emulator. Code provenance requires author verification. */

/**
 * Official Firebase Emulator Rules Unit Tests for Darts Pro (old-project)
 * Uses @firebase/rules-unit-testing to assert ALLOW / DENY permissions.
 *
 * Local execution instructions (requires Java 11+ and Firebase Emulator):
 *   npm install -g firebase-tools
 *   npx firebase emulators:exec --project old-project "npx tsx test/firestore-rules.spec.ts"
  @remarks Code provenance requires author verification. */

import { initializeTestEnvironment, assertFails, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import * as fs from 'fs';
import * as path from 'path';

const PROJECT_ID = 'old-project';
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

    // Alice throws legitimately (updates her own score, Bob's unchanged)
    await assertSucceeds(aliceDb.collection('onlineRooms').doc('ROOM-101').update({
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
        playerScores: { alice: 441, bob: 501 }
      },
      version: 3,
      updatedAt: Date.now()
    }));
    console.log('PASS 12: Active player submitting throw allowed.');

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

    // [AI] Valmistellaan huone, jossa Alicella on 40 jäljellä ja vuoro (säännöt ohitetaan alustuksessa)
    const nearFinishState = (legsToWin: number) => ({
      roomCode: 'ROOM-202',
      hostUserId: 'alice',
      status: 'playing',
      version: 10,
      connectedPlayers: [
        { userId: 'alice', name: 'Alice' },
        { userId: 'bob', name: 'Bob' }
      ],
      matchState: {
        mode: 501,
        finishRule: 'double_out',
        setsToWin: 1,
        legsToWin,
        activePlayerIndex: 0,
        isFinished: false,
        players: [
          { id: 'alice', name: 'Alice', isGuest: false, avatarColor: '#10b981' },
          { id: 'bob', name: 'Bob', isGuest: false, avatarColor: '#3b82f6' }
        ],
        playerScores: { alice: 40, bob: 300 },
        turnStartScore: { alice: 100, bob: 300 },
        completedLegs: []
      }
    });
    const resetRoom = async (legsToWin: number) => {
      await testEnv!.withSecurityRulesDisabled(async (ctx) => {
        await ctx.firestore().collection('onlineRooms').doc('ROOM-202').set(nearFinishState(legsToWin));
      });
    };

    // [AI] Oma pistemäärä negatiiviseksi -> fails
    await resetRoom(2);
    await assertFails(aliceDb.collection('onlineRooms').doc('ROOM-202').update({
      'matchState.playerScores.alice': -10,
      version: 11,
      updatedAt: Date.now()
    }));
    console.log('PASS 14: Negative own score blocked.');

    // [AI] Bust palauttaa vuoron alun pisteet (100) -> succeeds; nousu yli vuoron alun -> fails
    await assertFails(aliceDb.collection('onlineRooms').doc('ROOM-202').update({
      'matchState.playerScores.alice': 501,
      version: 11,
      updatedAt: Date.now()
    }));
    await assertSucceeds(aliceDb.collection('onlineRooms').doc('ROOM-202').update({
      'matchState.playerScores.alice': 100,
      version: 11,
      updatedAt: Date.now()
    }));
    console.log('PASS 15: Bust restore allowed, raising score above turn start blocked.');

    // [AI] Legi päättyy, ottelu jatkuu: kaikkien pisteet palautuvat 501:een -> succeeds
    await resetRoom(2);
    await assertSucceeds(aliceDb.collection('onlineRooms').doc('ROOM-202').update({
      'matchState.playerScores': { alice: 501, bob: 501 },
      'matchState.completedLegs': [{ legIndex: 1, winnerPlayerId: 'alice' }],
      version: 11,
      updatedAt: Date.now()
    }));
    console.log('PASS 16: Leg reset in a multi-leg match allowed.');

    // [AI] Ottelun voitto yhdellä tikalla 40:stä -> succeeds
    await resetRoom(1);
    await assertSucceeds(aliceDb.collection('onlineRooms').doc('ROOM-202').update({
      status: 'finished',
      'matchState.playerScores.alice': 0,
      'matchState.isFinished': true,
      'matchState.winnerPlayerId': 'alice',
      'matchState.completedLegs': [{ legIndex: 1, winnerPlayerId: 'alice' }],
      version: 11,
      updatedAt: Date.now()
    }));
    console.log('PASS 17: Legitimate match finishing allowed with winning active player.');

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

    await assertFails(bobDb.collection('matches').doc('alice_match_204').set({ ...aliceMatch, id: 'match_204' }));
    console.log('PASS 23: Creating a match in another users name blocked.');

    // [AI] Bob yrittää lisätä ottelun Alicen historiaan omalla nimellään
    await assertFails(bobDb.collection('matches').doc('alice_match_205').set({ ...aliceMatch, id: 'match_205', createdBy: 'bob' }));
    console.log('PASS 24: Pushing a match into another users history blocked.');

    console.log('--- ALL 24 FIREBASE EMULATOR TESTS PASSED ---');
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
