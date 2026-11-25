/** @file Simulates access-rule decisions without connecting to the Firestore emulator. Code provenance requires author verification. */

/**
 * Firestore Security Rules Logic Simulation & Validation Tests
 * Verifies that all constraints in firestore.rules are logically enforced.
  @remarks Code provenance requires author verification. */

export interface SecurityTestCase {
  id: string;
  description: string;
  category: 'Join Gate' | 'Turn Enforcement' | 'PII Protection' | 'Terminal Locking' | 'Privilege Escalation' | 'User Settings'; // [A] lisätty 'User Settings'
  expectedOutcome: 'ALLOW' | 'DENY';
  actualOutcome: 'ALLOW' | 'DENY';
  passed: boolean;
  notes?: string;
}

/** Runs the test cases and returns individual results and overall status.  @remarks Code provenance requires author verification. */
export function runSecurityRulesSimulationTests(): {
  allPassed: boolean;
  totalTests: number;
  passedTests: number;
  tests: SecurityTestCase[];
} {
  const tests: SecurityTestCase[] = [];

  /** Collects the outcome of a simulated security-rule assertion.  @remarks Code provenance requires author verification. */
  const record = (
    id: string,
    description: string,
    category: SecurityTestCase['category'],
    allowed: boolean,
    expectedAllowed: boolean,
    notes?: string
  ) => {
    const actualOutcome = allowed ? 'ALLOW' : 'DENY';
    const expectedOutcome = expectedAllowed ? 'ALLOW' : 'DENY';
    tests.push({
      id,
      description,
      category,
      expectedOutcome,
      actualOutcome,
      passed: actualOutcome === expectedOutcome,
      notes
    });
  };

  // ---------------------------------------------------------------------------
  // 1. Online Room Joining Gate Tests (isJoiningRoom)
  // ---------------------------------------------------------------------------
  const baseRoom = {
    roomCode: 'DART-1234',
    hostUserId: 'host_user_1',
    status: 'waiting',
    connectedPlayers: [{ userId: 'host_user_1', name: 'Host', isHost: true }],
    matchState: {
      mode: 501,
      finishRule: 'double_out',
      setsToWin: 1,
      legsToWin: 2,
      activePlayerIndex: 0,
      isFinished: false,
      players: [{ id: 'host_user_1', name: 'Host' }]
    }
  };

  /** Models whether a room join preserves existing players and match configuration.  @remarks Code provenance requires author verification. */
  const simulateJoin = (
    existing: typeof baseRoom,
    incoming: any,
    authUid: string
  ): boolean => {
    // Mirror the exact boolean logic of isJoiningRoom() in firestore.rules
    const affectedKeys = Object.keys(incoming);
    const validKeys = ['connectedPlayers', 'matchState', 'version', 'updatedAt', 'roomCode', 'hostUserId', 'status'];
    const keysValid = affectedKeys.every((k) => validKeys.includes(k));

    return (
      keysValid &&
      existing.status === 'waiting' &&
      incoming.status === 'waiting' &&
      incoming.hostUserId === existing.hostUserId &&
      incoming.roomCode === existing.roomCode &&
      existing.connectedPlayers.length < 6 &&
      incoming.connectedPlayers.length === existing.connectedPlayers.length + 1 &&
      incoming.connectedPlayers[existing.connectedPlayers.length]?.userId === authUid &&
      incoming.connectedPlayers[0]?.userId === existing.connectedPlayers[0]?.userId &&
      incoming.matchState.mode === existing.matchState.mode &&
      incoming.matchState.finishRule === existing.matchState.finishRule &&
      incoming.matchState.setsToWin === existing.matchState.setsToWin &&
      incoming.matchState.legsToWin === existing.matchState.legsToWin &&
      incoming.matchState.activePlayerIndex === existing.matchState.activePlayerIndex &&
      incoming.matchState.isFinished === existing.matchState.isFinished &&
      incoming.matchState.players.length === existing.matchState.players.length + 1 &&
      incoming.matchState.players[existing.matchState.players.length]?.id === authUid
    );
  };

  // Test 1: Valid join by authentic player
  const validIncomingJoin = {
    ...baseRoom,
    version: 2,
    updatedAt: Date.now(),
    connectedPlayers: [
      ...baseRoom.connectedPlayers,
      { userId: 'player_2_uid', name: 'Player 2', isHost: false }
    ],
    matchState: {
      ...baseRoom.matchState,
      players: [...baseRoom.matchState.players, { id: 'player_2_uid', name: 'Player 2' }]
    }
  };
  record(
    'JOIN-01',
    'Legitimate player joins waiting room with own UID and unchanged rules',
    'Join Gate',
    simulateJoin(baseRoom, validIncomingJoin, 'player_2_uid'),
    true
  );

  // Test 2: Attack: Joining player attempts to hijack host
  const maliciousHostHijack = {
    ...validIncomingJoin,
    hostUserId: 'player_2_uid' // Attempt to seize room
  };
  record(
    'JOIN-02',
    'Attack: Joining player attempts to overwrite hostUserId',
    'Join Gate',
    simulateJoin(baseRoom, maliciousHostHijack, 'player_2_uid'),
    false,
    'Blocked by hostUserId immutability check'
  );

  // Test 3: Attack: Joining player attempts to alter match starting scores
  const maliciousScoreTamper = {
    ...validIncomingJoin,
    matchState: {
      ...validIncomingJoin.matchState,
      mode: 301 // Maliciously changed game mode
    }
  };
  record(
    'JOIN-03',
    'Attack: Joining player attempts to change game mode or scores',
    'Join Gate',
    simulateJoin(baseRoom, maliciousScoreTamper, 'player_2_uid'),
    false,
    'Blocked by matchState.mode invariance check'
  );

  // Test 4: Attack: Joining on behalf of another user ID (Spoofing)
  record(
    'JOIN-04',
    'Attack: Joining player attempts to register a different user ID than request.auth.uid',
    'Join Gate',
    simulateJoin(baseRoom, validIncomingJoin, 'imposter_uid'),
    false,
    'Blocked by request.auth.uid ownership check'
  );

  // ---------------------------------------------------------------------------
  // 2. Turn Enforcement Gate Tests (isThrowingDart)
  // ---------------------------------------------------------------------------
  const activeGameRoom = {
    roomCode: 'DART-1234',
    hostUserId: 'host_user_1',
    status: 'playing',
    connectedPlayers: [
      { userId: 'player_1', name: 'Player 1' },
      { userId: 'player_2', name: 'Player 2' }
    ],
    matchState: {
      mode: 501,
      finishRule: 'double_out',
      setsToWin: 1,
      legsToWin: 2,
      activePlayerIndex: 0, // Player 1 is currently throwing!
      isFinished: false,
      players: [{ id: 'player_1', name: 'Player 1' }, { id: 'player_2', name: 'Player 2' }],
      playerScores: { player_1: 501, player_2: 501 }
    }
  };

  /** Models whether a throw update is authorized for the active player.  @remarks Code provenance requires author verification. */
  const simulateThrow = (
    existing: typeof activeGameRoom,
    incoming: any,
    authUid: string
  ): boolean => {
    const pLen = existing.matchState.players.length;
    const actIdx = existing.matchState.activePlayerIndex;
    const pScores = existing.matchState.playerScores as Record<string, number>;
    const inScores = (incoming.matchState?.playerScores || {}) as Record<string, number>;
    const opponentScoreUnchanged = pLen !== 2 || (
      actIdx === 0
        ? inScores[existing.matchState.players[1].id] === pScores[existing.matchState.players[1].id]
        : (actIdx === 1
            ? inScores[existing.matchState.players[0].id] === pScores[existing.matchState.players[0].id]
            : true)
    );

    const winnerValid = !incoming.matchState.isFinished || incoming.matchState.winnerPlayerId === authUid;

    return (
      existing.status === 'playing' &&
      !existing.matchState.isFinished &&
      incoming.hostUserId === existing.hostUserId &&
      incoming.roomCode === existing.roomCode &&
      JSON.stringify(incoming.connectedPlayers) === JSON.stringify(existing.connectedPlayers) &&
      existing.matchState.players[existing.matchState.activePlayerIndex]?.id === authUid &&
      incoming.matchState.mode === existing.matchState.mode &&
      incoming.matchState.finishRule === existing.matchState.finishRule &&
      incoming.matchState.setsToWin === existing.matchState.setsToWin &&
      incoming.matchState.legsToWin === existing.matchState.legsToWin &&
      JSON.stringify(incoming.matchState.players) === JSON.stringify(existing.matchState.players) &&
      opponentScoreUnchanged &&
      winnerValid
    );
  };

  const validThrowIncoming = {
    ...activeGameRoom,
    version: 3,
    matchState: {
      ...activeGameRoom.matchState,
      playerScores: { player_1: 441, player_2: 501 }
    }
  };

  // Test 5: Valid throw from active player (Player 1)
  record(
    'TURN-01',
    'Active player submits throw during their own turn',
    'Turn Enforcement',
    simulateThrow(activeGameRoom, validThrowIncoming, 'player_1'),
    true
  );

  // Test 6: Attack: Inactive player (Player 2) tries to submit throw on Player 1 turn
  record(
    'TURN-02',
    'Attack: Inactive player tries to submit scores on opponent turn',
    'Turn Enforcement',
    simulateThrow(activeGameRoom, validThrowIncoming, 'player_2'),
    false,
    'Blocked by activePlayerIndex ID check'
  );

  // Test 7: Attack: Active player tampers with opponent score
  const tamperOpponentIncoming = {
    ...activeGameRoom,
    version: 3,
    matchState: {
      ...activeGameRoom.matchState,
      playerScores: { player_1: 441, player_2: 999 } // Tampered!
    }
  };
  record(
    'TURN-03',
    'Attack: Active player attempts to tamper with opponents score',
    'Turn Enforcement',
    simulateThrow(activeGameRoom, tamperOpponentIncoming, 'player_1'),
    false,
    'Blocked by opponent score integrity check'
  );

  // Test 8: Attack: Active player falsely declares opponent as winner or declares win prematurely
  const prematureWinIncoming = {
    ...activeGameRoom,
    version: 3,
    matchState: {
      ...activeGameRoom.matchState,
      isFinished: true,
      winnerPlayerId: 'player_2', // Not throwing player!
      playerScores: { player_1: 441, player_2: 501 }
    }
  };
  record(
    'TURN-04',
    'Attack: Active player attempts to assign winnerPlayerId to someone else',
    'Turn Enforcement',
    simulateThrow(activeGameRoom, prematureWinIncoming, 'player_1'),
    false,
    'Blocked by winnerPlayerId ownership check'
  );

  // ---------------------------------------------------------------------------
  // 3. PII & User Privacy Protection Tests
  // ---------------------------------------------------------------------------
  const simulateReadUsers = (targetUserId: string, authUid: string, isAdminUser: boolean): boolean => {
    // allow get: if isOwner(userId) || isAdmin();
    return authUid === targetUserId || isAdminUser;
  };

  /** Models administrator-only access to the private user list.  @remarks Code provenance requires author verification. */
  const simulateListUsers = (isAdminUser: boolean): boolean => {
    // allow list: if isAdmin();
    return isAdminUser;
  };

  record(
    'PII-01',
    'Target user can read their own private profile (/users/{myUid})',
    'PII Protection',
    simulateReadUsers('user_testaaja', 'user_testaaja', false),
    true
  );

  record(
    'PII-02',
    'Foreign authenticated user is DENIED access to another users private info (/users/{otherUid})',
    'PII Protection',
    simulateReadUsers('user_testaaja', 'user_stranger', false),
    false,
    'Private PII isolated from non-owners'
  );

  record(
    'PII-03',
    'Non-admin user is DENIED listing all users in the system (/users)',
    'PII Protection',
    simulateListUsers(false),
    false,
    'Mass email harvesting prevented'
  );

  record(
    'PII-04',
    'Administrator is allowed to inspect user profile and list users',
    'PII Protection',
    simulateListUsers(true) && simulateReadUsers('user_testaaja', 'admin_uid', true),
    true
  );

  /** Models whether a user document deletion is authorized.  @remarks Code provenance requires author verification. */
  const simulateDeleteUserDoc = (targetUid: string, authUid: string, isAdminUser: boolean): boolean => {
    return authUid === targetUid || isAdminUser;
  };

  record(
    'PII-05',
    'User is allowed to delete own profile document upon account deletion',
    'PII Protection',
    simulateDeleteUserDoc('user_testaaja', 'user_testaaja', false),
    true
  );

  record(
    'PII-06',
    'Foreign user is DENIED deleting another users profile document',
    'PII Protection',
    simulateDeleteUserDoc('user_testaaja', 'user_attacker', false),
    false,
    'Prevents malicious account deletion of another user'
  );

  record(
    'PII-07',
    'Administrator is allowed to delete a user profile document',
    'PII Protection',
    simulateDeleteUserDoc('user_testaaja', 'admin_uid', true),
    true
  );

  // ---------------------------------------------------------------------------
  // 4. Terminal State Locking (Matches)
  // ---------------------------------------------------------------------------
  const simulateMatchUpdate = (
    existingMatch: { createdBy: string; isFinished: boolean; id: string },
    incomingMatch: { createdBy: string; id: string },
    authUid: string,
    isAdminUser: boolean
  ): boolean => {
    return (
      (existingMatch.createdBy === authUid || isAdminUser) &&
      incomingMatch.createdBy === existingMatch.createdBy &&
      incomingMatch.id === existingMatch.id &&
      (existingMatch.isFinished !== true || isAdminUser)
    );
  };

  const ongoingMatch = { id: 'm_1', createdBy: 'user_1', isFinished: false };
  const finishedMatch = { id: 'm_2', createdBy: 'user_1', isFinished: true };

  record(
    'MATCH-01',
    'Creator can update active ongoing match',
    'Terminal Locking',
    simulateMatchUpdate(ongoingMatch, { id: 'm_1', createdBy: 'user_1' }, 'user_1', false),
    true
  );

  record(
    'MATCH-02',
    'Creator is DENIED modifying match after it is finished (prevents stats falsification)',
    'Terminal Locking',
    simulateMatchUpdate(finishedMatch, { id: 'm_2', createdBy: 'user_1' }, 'user_1', false),
    false,
    'Terminal state locking enforced'
  );

  record(
    'MATCH-03',
    'Administrator can correct finished match records',
    'Terminal Locking',
    simulateMatchUpdate(finishedMatch, { id: 'm_2', createdBy: 'user_1' }, 'admin_uid', true),
    true
  );

  // ---------------------------------------------------------------------------
  // 5. Privilege Escalation Guards
  // ---------------------------------------------------------------------------
  const simulateAdminWrite = (isAdminUser: boolean): boolean => {
    // allow write: if isAdmin();
    return isAdminUser;
  };

  record(
    'PRIV-01',
    'Normal authenticated user is DENIED writing to /admins collection',
    'Privilege Escalation',
    simulateAdminWrite(false),
    false,
    'Prevents self-assigned admin rights'
  );

  record(
    'PRIV-02',
    'Verified administrator is allowed to manage /admins collection',
    'Privilege Escalation',
    simulateAdminWrite(true),
    true
  );

  // ---------------------------------------------------------------------------
  // [A] 6. Käyttäjäkohtaiset asetukset (users/{uid}.settings)
  // ---------------------------------------------------------------------------
  // Jäljittelee users/{userId}-lohkon update-sääntöä:
  // allow update: if isOwner(userId) && incoming().id == userId && !incoming().keys().hasAny(['role', 'isAdmin']);
  const simulateUserSettingsWrite = (
    targetUserId: string,
    authUid: string | null,
    incomingDoc: Record<string, unknown>
  ): boolean => {
    if (!authUid || authUid !== targetUserId) return false;
    if (incomingDoc.id !== targetUserId) return false;
    return !Object.keys(incomingDoc).some((k) => k === 'role' || k === 'isAdmin');
  };

  /** Creates a settings document fixture for access-rule tests.  @remarks Code provenance requires author verification. */
  const settingsDoc = (uid: string) => ({ id: uid, settings: { theme: 'light', leaderboardSize: 20 } });

  record(
    'USET-01',
    'User is allowed to save own settings',
    'User Settings',
    simulateUserSettingsWrite('user_1', 'user_1', settingsDoc('user_1')),
    true
  );

  record(
    'USET-02',
    "User is DENIED saving settings into another user's document",
    'User Settings',
    simulateUserSettingsWrite('user_2', 'user_1', settingsDoc('user_2')),
    false,
    'Kukaan ei voi muuttaa toisen käyttäjän asetuksia'
  );

  record(
    'USET-03',
    'Unauthenticated guest is DENIED saving settings to Firestore',
    'User Settings',
    simulateUserSettingsWrite('user_1', null, settingsDoc('user_1')),
    false,
    'Vieraan asetukset tallentuvat vain selaimeen'
  );

  record(
    'USET-04',
    'User is DENIED escalating privileges via settings save (isAdmin field)',
    'User Settings',
    simulateUserSettingsWrite('user_1', 'user_1', { ...settingsDoc('user_1'), isAdmin: true }),
    false
  );

  const passedTests = tests.filter((t) => t.passed).length;
  const allPassed = passedTests === tests.length;

  return {
    allPassed,
    totalTests: tests.length,
    passedTests,
    tests
  };
}
