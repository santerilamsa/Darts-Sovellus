/** @file Simulates access-rule decisions without connecting to the Firestore emulator. Code provenance requires author verification. */

/**
 * Firestore Security Rules Logic Simulation & Validation Tests
 * Verifies that all constraints in firestore.rules are logically enforced.
  @remarks Code provenance requires author verification. */

export interface SecurityTestCase {
  id: string;
  description: string;
  category: 'Join Gate' | 'Turn Enforcement' | 'PII Protection' | 'Terminal Locking' | 'Privilege Escalation' | 'User Settings' | 'Match Integrity'; // [A] lisätty 'User Settings', [AI] 'Match Integrity'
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

    // [AI] Liittyjä saa lisätä karttoihin vain oman avaimensa alkuarvolla (peilaa onlyOwnKeyAdded-sääntöä).
    const ownKeyOnly = (field: string, startValue: number): boolean => {
      const before = ((existing.matchState as Record<string, unknown>)[field] ?? {}) as Record<string, number>;
      const after = ((incoming.matchState as Record<string, unknown>)[field] ?? {}) as Record<string, number>;
      const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
      const changed = [...keys].filter((k) => before[k] !== after[k]);
      return changed.every((k) => k === authUid) && (after[authUid] ?? startValue) === startValue;
    };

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
      incoming.matchState.players[existing.matchState.players.length]?.id === authUid &&
      ownKeyOnly('playerScores', existing.matchState.mode) &&
      ownKeyOnly('turnStartScore', existing.matchState.mode) &&
      ownKeyOnly('legsWon', 0) &&
      ownKeyOnly('setsWon', 0)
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

  // [AI] Liittyjä yrittää muuttaa isännän pisteitä tai antaa itselleen etumatkaa
  const joinWithScores = (scores: Record<string, number>) => ({
    ...validIncomingJoin,
    matchState: { ...validIncomingJoin.matchState, playerScores: scores }
  });
  const roomWithScores = { ...baseRoom, matchState: { ...baseRoom.matchState, playerScores: { host_user_1: 501 } } };
  record('JOIN-05', 'Joining player adds only own starting score', 'Join Gate',
    simulateJoin(roomWithScores, joinWithScores({ host_user_1: 501, player_2_uid: 501 }), 'player_2_uid'), true);
  record('JOIN-06', 'Attack: Joining player changes the hosts score', 'Join Gate',
    simulateJoin(roomWithScores, joinWithScores({ host_user_1: 0, player_2_uid: 501 }), 'player_2_uid'), false,
    'Blocked: only the joiners own key may change');
  record('JOIN-07', 'Attack: Joining player starts with a lower score (head start)', 'Join Gate',
    simulateJoin(roomWithScores, joinWithScores({ host_user_1: 501, player_2_uid: 100 }), 'player_2_uid'), false,
    'Blocked: joiner must start from the game mode score');

  // [AI] Huoneen luonti (peilaa isValidNewRoom-sääntöä)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const simulateRoomCreate = (code: string, room: any, authUid: string): boolean => {
    const m = room.matchState;
    const onlyOwn = (map: Record<string, number>, value: number) =>
      Object.keys(map ?? {}).length === 1 && map[authUid] === value;
    return room.hostUserId === authUid && room.roomCode === code && room.status === 'waiting' &&
      room.connectedPlayers.length === 1 && room.connectedPlayers[0].userId === authUid &&
      [101, 301, 501, 701, 1001].includes(m.mode) && ['double_out', 'master_out', 'straight_out'].includes(m.finishRule) &&
      Number.isInteger(m.setsToWin) && m.setsToWin >= 1 && m.setsToWin <= 11 &&
      Number.isInteger(m.legsToWin) && m.legsToWin >= 1 && m.legsToWin <= 11 &&
      m.isFinished === false && m.activePlayerIndex === 0 &&
      m.players.length === 1 && m.players[0].id === authUid &&
      onlyOwn(m.playerScores, m.mode) && onlyOwn(m.turnStartScore, m.mode) &&
      onlyOwn(m.legsWon, 0) && onlyOwn(m.setsWon, 0) &&
      m.allTurns.length === 0 && m.completedLegs.length === 0 && m.currentTurnDarts.length === 0;
  };
  const newRoom = (patch: Record<string, unknown> = {}) => ({
    roomCode: 'DART-ABC234', hostUserId: 'host_user_1', status: 'waiting',
    connectedPlayers: [{ userId: 'host_user_1', name: 'Host', isHost: true }],
    matchState: {
      mode: 501, finishRule: 'double_out', setsToWin: 1, legsToWin: 2, isFinished: false, activePlayerIndex: 0,
      players: [{ id: 'host_user_1', name: 'Host' }],
      playerScores: { host_user_1: 501 }, turnStartScore: { host_user_1: 501 },
      legsWon: { host_user_1: 0 }, setsWon: { host_user_1: 0 },
      allTurns: [], completedLegs: [], currentTurnDarts: [],
      ...patch
    }
  });
  record('ROOM-01', 'Host creates a clean new room', 'Join Gate', simulateRoomCreate('DART-ABC234', newRoom(), 'host_user_1'), true);
  record('ROOM-02', 'Attack: Host creates a room with a pre-lowered own score', 'Join Gate',
    simulateRoomCreate('DART-ABC234', newRoom({ playerScores: { host_user_1: 40 } }), 'host_user_1'), false,
    'Blocked: starting score must equal the game mode');
  record('ROOM-03', 'Attack: Host creates a room with legs already won', 'Join Gate',
    simulateRoomCreate('DART-ABC234', newRoom({ legsWon: { host_user_1: 1 } }), 'host_user_1'), false);
  record('ROOM-04', 'Attack: Room created in another users name', 'Join Gate',
    simulateRoomCreate('DART-ABC234', newRoom(), 'player_2_uid'), false);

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
    // [AI] Peilaa firestore.rules-tiedoston isThrowingDart-säännön (polut A ja B).
    const ex = existing.matchState as any;
    const inc = (incoming.matchState || {}) as any;
    const pList = existing.matchState.players;
    const actIdx = existing.matchState.activePlayerIndex;
    const pScores = ex.playerScores as Record<string, number>;
    const inScores = (inc.playerScores || {}) as Record<string, number>;
    const exLegs = (ex.completedLegs ?? []).length;
    const inLegs = (inc.completedLegs ?? []).length;
    const indexes = [0, 1, 2, 3, 4, 5];
    const untouched = (i: number) => i >= pList.length || i === actIdx || inScores[pList[i].id] === pScores[pList[i].id];
    const reset = (i: number) => i >= pList.length || inScores[pList[i].id] === ex.mode;
    const before = pScores[authUid];
    const after = inScores[authUid];
    const turnStart = (ex.turnStartScore ?? {})[authUid] ?? before;
    const ownValid = after >= 0 && before - after <= 60 && after <= turnStart;
    const pathA =
      ((inLegs === exLegs && inc.isFinished !== true) || (inc.isFinished === true && inLegs === exLegs + 1)) &&
      indexes.every(untouched) &&
      ownValid;
    const pathB = inc.isFinished !== true && inLegs === exLegs + 1 && before <= 60 && indexes.every(reset);
    const opponentScoreUnchanged = pathA || pathB;

    const winnerValid = !inc.isFinished || (inc.winnerPlayerId === authUid && after === 0);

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

  // [AI] Omien pisteiden huijausyritykset ja legin vaihtuminen
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const withState = (patch: Record<string, unknown>): any => ({
    ...activeGameRoom,
    matchState: { ...activeGameRoom.matchState, ...patch }
  });
  const nearFinish = withState({ playerScores: { player_1: 40, player_2: 300 }, turnStartScore: { player_1: 100 }, completedLegs: [] });

  record('TURN-05', 'Attack: Active player sets own score to 0 and declares a win from 501', 'Turn Enforcement',
    simulateThrow(activeGameRoom, withState({ playerScores: { player_1: 0, player_2: 501 }, isFinished: true, winnerPlayerId: 'player_1', completedLegs: [{}] }), 'player_1'),
    false, 'Blocked: one dart can lower the score by at most 60');
  record('TURN-06', 'Attack: Active player lowers own score by more than one dart (501 -> 300)', 'Turn Enforcement',
    simulateThrow(activeGameRoom, withState({ playerScores: { player_1: 300, player_2: 501 } }), 'player_1'),
    false, 'Blocked: score change larger than 60');
  record('TURN-07', 'Attack: Active player sets own score negative', 'Turn Enforcement',
    simulateThrow(nearFinish, withState({ playerScores: { player_1: -10, player_2: 300 }, completedLegs: [] }), 'player_1'),
    false, 'Blocked: score cannot be negative');
  record('TURN-08', 'Bust restores the score to the start of the turn', 'Turn Enforcement',
    simulateThrow(nearFinish, withState({ playerScores: { player_1: 100, player_2: 300 }, completedLegs: [] }), 'player_1'),
    true);
  record('TURN-09', 'Attack: Active player raises own score above the turn start', 'Turn Enforcement',
    simulateThrow(nearFinish, withState({ playerScores: { player_1: 501, player_2: 300 }, completedLegs: [] }), 'player_1'),
    false, 'Blocked: score cannot exceed the turn start score');
  record('TURN-10', 'Leg won, match continues: all scores reset to 501', 'Turn Enforcement',
    simulateThrow(nearFinish, withState({ playerScores: { player_1: 501, player_2: 501 }, completedLegs: [{}] }), 'player_1'),
    true, 'Previously blocked by the opponent score check, which broke multi-leg online games');
  record('TURN-11', 'Attack: Leg reset claimed when the score could not be finished (300)', 'Turn Enforcement',
    simulateThrow(withState({ playerScores: { player_1: 300, player_2: 40 }, completedLegs: [] }), withState({ playerScores: { player_1: 501, player_2: 501 }, completedLegs: [{}] }), 'player_1'),
    false, 'Blocked: finishing player must have at most 60 left');
  record('TURN-12', 'Match won legitimately from 40 with one dart', 'Turn Enforcement',
    simulateThrow(nearFinish, withState({ playerScores: { player_1: 0, player_2: 300 }, isFinished: true, winnerPlayerId: 'player_1', completedLegs: [{}] }), 'player_1'),
    true);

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

  // [AI] Ottelujen luku ja luonti (peilaa firestore.rules: omat kopiot <uid>_<ottelu> ja isValidNewMatch)
  const simulateMatchRead = (stored: { createdBy: string }, authUid: string, isAdminUser: boolean): boolean =>
    stored.createdBy === authUid || isAdminUser;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const simulateMatchCreate = (docId: string, incomingMatch: any, authUid: string): boolean =>
    incomingMatch.createdBy === authUid &&
    typeof incomingMatch.id === 'string' &&
    docId === `${authUid}_${incomingMatch.id}` &&
    [101, 301, 501, 701, 1001].includes(incomingMatch.mode) &&
    ['double_out', 'master_out', 'straight_out'].includes(incomingMatch.finishRule) &&
    Array.isArray(incomingMatch.players) && incomingMatch.players.length >= 1 && incomingMatch.players.length <= 6 &&
    Array.isArray(incomingMatch.allTurns) && incomingMatch.allTurns.length <= 2000;

  record('MATCH-04', 'Owner can read own match copy', 'Match Integrity', simulateMatchRead({ createdBy: 'user_1' }, 'user_1', false), true);
  record('MATCH-05', 'Another player is DENIED reading someone elses copy', 'Match Integrity',
    simulateMatchRead({ createdBy: 'user_1' }, 'user_2', false), false, 'Each player has an own copy');
  record('MATCH-06', 'Administrator can read any match', 'Match Integrity', simulateMatchRead({ createdBy: 'user_1' }, 'admin_uid', true), true);

  const validNewMatch = {
    id: 'match_1', createdBy: 'user_1', mode: 501, finishRule: 'double_out',
    players: [{ id: 'user_1' }, { id: 'user_2' }], allTurns: []
  };
  record('MATCH-07', 'Valid new match copy can be created', 'Match Integrity',
    simulateMatchCreate('user_1_match_1', validNewMatch, 'user_1'), true);
  record('MATCH-08', 'Attack: match with an impossible game mode (999) is DENIED', 'Match Integrity',
    simulateMatchCreate('user_1_match_1', { ...validNewMatch, mode: 999 }, 'user_1'), false);
  record('MATCH-08b', 'Valid 1001 Master Out match copy can be created', 'Match Integrity',
    simulateMatchCreate('user_1_match_1', { ...validNewMatch, mode: 1001, finishRule: 'master_out' }, 'user_1'), true);
  record('MATCH-08c', 'Attack: match with an unknown finish rule is DENIED', 'Match Integrity',
    simulateMatchCreate('user_1_match_1', { ...validNewMatch, finishRule: 'any_out' }, 'user_1'), false);
  record('MATCH-09', 'Attack: match with 7 players is DENIED', 'Match Integrity',
    simulateMatchCreate('user_1_match_1', { ...validNewMatch, players: Array(7).fill({ id: 'x' }) }, 'user_1'), false);
  record('MATCH-10', 'Attack: match created in another users name is DENIED', 'Match Integrity',
    simulateMatchCreate('user_1_match_1', validNewMatch, 'user_2'), false);
  record('MATCH-11', 'Attack: pushing a match into another users history is DENIED', 'Match Integrity',
    simulateMatchCreate('user_2_match_1', validNewMatch, 'user_1'), false, 'Document id must start with the creators uid');

  // [AI] Ottelun poisto: omistaja voi poistaa oman kopionsa (tilin poisto), muut eivät
  const simulateMatchDelete = (stored: { createdBy: string }, authUid: string, isAdminUser: boolean): boolean =>
    isAdminUser || stored.createdBy === authUid;
  record('MATCH-12', 'Owner can delete own finished match copy (account deletion)', 'Match Integrity',
    simulateMatchDelete({ createdBy: 'user_1' }, 'user_1', false), true);
  record('MATCH-13', 'Attack: another user is DENIED deleting someone elses match', 'Match Integrity',
    simulateMatchDelete({ createdBy: 'user_1' }, 'user_2', false), false);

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
