/** @file Applies darts rules and advances matches (player statistics: playerStats.ts). Code provenance requires author verification. */

import { nextActiveIndex } from './forfeit';
import {
  DartThrow,
  FinishRule,
  GameMode,
  MatchState,
  Multiplier,
  Player,
  TurnRecord,
  LegRecord,
  SetRecord,
  PlayerStats,
  StartRule
} from '../types/darts';

// [AI] Lopetusmahdollisuus: pistemäärä, josta voi lopettaa jäljellä olevilla kolmella tikalla.
// Lasketaan kaikista tikkojen yhdistelmistä, joten esim. double outissa 169 tai yli 170 ei ole mahdollisuus.
const DART_VALUES: number[] = [
  ...Array.from({ length: 20 }, (_, i) => i + 1),
  ...Array.from({ length: 20 }, (_, i) => (i + 1) * 2),
  ...Array.from({ length: 20 }, (_, i) => (i + 1) * 3),
  25,
  50
];
const FINISHING_DOUBLES: number[] = [...Array.from({ length: 20 }, (_, i) => (i + 1) * 2), 50];

function sumsOfUpTo(maxDarts: number): Set<number> {
  let current = new Set<number>([0]);
  const all = new Set<number>([0]);
  for (let n = 0; n < maxDarts; n++) {
    const next = new Set<number>();
    current.forEach((sum) => DART_VALUES.forEach((v) => next.add(sum + v)));
    next.forEach((sum) => all.add(sum));
    current = next;
  }
  return all;
}

const SETUP_SUMS = sumsOfUpTo(2);
const DOUBLE_OUT_FINISHES = new Set<number>();
SETUP_SUMS.forEach((setup) => FINISHING_DOUBLES.forEach((d) => DOUBLE_OUT_FINISHES.add(setup + d)));
const MASTER_FINISHERS: number[] = [...FINISHING_DOUBLES, ...Array.from({ length: 20 }, (_, i) => (i + 1) * 3)];
const MASTER_OUT_FINISHES = new Set<number>();
SETUP_SUMS.forEach((setup) => MASTER_FINISHERS.forEach((f) => MASTER_OUT_FINISHES.add(setup + f)));
const STRAIGHT_OUT_FINISHES = sumsOfUpTo(3);
STRAIGHT_OUT_FINISHES.delete(0);

/** [AI] Kertoo, voiko pelaaja lopettaa vuoron alun pistemäärästä (enintään kolmella tikalla). */
export function isCheckoutOpportunity(startScore: number, finishRule: FinishRule): boolean {
  if (finishRule === 'double_out') return DOUBLE_OUT_FINISHES.has(startScore);
  if (finishRule === 'master_out') return MASTER_OUT_FINISHES.has(startScore);
  return STRAIGHT_OUT_FINISHES.has(startScore);
}

/** Lopetussäännön nimi näytölle. */
export function finishRuleLabel(rule: FinishRule): string {
  if (rule === 'double_out') return 'Double Out';
  if (rule === 'master_out') return 'Master Out';
  return 'Straight Out';
}

/** Aloitussäännön nimi näytölle. */
export function startRuleLabel(rule: StartRule | undefined): string {
  if (rule === 'double_in') return 'Double In';
  if (rule === 'master_in') return 'Master In';
  return 'Straight In';
}

/** Double/Master In -ottelussa pelaaja ei ole vielä avannut legiä, kun pisteet ovat aloituspisteet. */
export function awaitsDoubleIn(match: Pick<MatchState, 'startRule' | 'mode' | 'playerScores'>, playerId: string): boolean {
  return (match.startRule === 'double_in' || match.startRule === 'master_in') && match.playerScores[playerId] === match.mode;
}

/** Avaako tikka legin: Double In = tupla tai Bull, Master In = tupla, tripla tai Bull. */
export function opensLeg(startRule: StartRule | undefined, dart: Pick<DartThrow, 'isDouble' | 'isTriple' | 'isBullseye'>): boolean {
  if (dart.isDouble || dart.isBullseye) return true;
  return startRule === 'master_in' && dart.isTriple;
}

/**
 * Creates a DartThrow object with proper flags and score calculation
  @remarks Code provenance requires author verification. */
export function createDartThrow(sector: number, multiplier: Multiplier): DartThrow {
  const id = `throw_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  let score = sector * multiplier;
  let isDouble = multiplier === 2 && sector > 0;
  let isTriple = multiplier === 3 && sector > 0;
  let isBullseye = sector === 25 && multiplier === 2; // 50 pts
  let isOuterBull = sector === 25 && multiplier === 1; // 25 pts

  if (isBullseye) {
    score = 50;
    isDouble = true; // Bullseye counts as Double Bull in official Double-Out darts rules!
  } else if (isOuterBull) {
    score = 25;
    isDouble = false;
  } else if (multiplier === 0 || sector === 0) {
    score = 0;
    isDouble = false;
    isTriple = false;
  }

  return {
    id,
    sector,
    multiplier,
    score,
    isDouble,
    isTriple,
    isBullseye,
    isOuterBull,
    isBust: false,
    timestamp: Date.now()
  };
}

/**
 * Formats a dart throw into standard darts notation (e.g. "T20", "D16", "S5", "Bull", "Miss")
  @remarks Code provenance requires author verification. */
export function formatDartThrow(dart: DartThrow): string {
  if ((dart.score === 0 && !dart.notCounted) || dart.multiplier === 0 || dart.sector === 0) {
    return 'Huti';
  }
  if (dart.isBullseye) return 'BULL';
  if (dart.isOuterBull) return '25';
  if (dart.multiplier === 3) return `T${dart.sector}`;
  if (dart.multiplier === 2) return `D${dart.sector}`;
  return `S${dart.sector}`;
}

/** Formats a dart label using English names for misses and bull hits.  @remarks Code provenance requires author verification. */
export function formatDartThrowEn(dart: DartThrow): string {
  if ((dart.score === 0 && !dart.notCounted) || dart.multiplier === 0 || dart.sector === 0) {
    return 'Miss';
  }
  if (dart.isBullseye) return 'BULL';
  if (dart.isOuterBull) return '25';
  if (dart.multiplier === 3) return `T${dart.sector}`;
  if (dart.multiplier === 2) return `D${dart.sector}`;
  return `S${dart.sector}`;
}

/**
 * Evaluates whether a throw results in Bust or Leg Win under specified finish rules
  @remarks Code provenance requires author verification. */
export function evaluateThrow(
  currentScore: number,
  dart: DartThrow,
  finishRule: FinishRule
): { newScore: number; isBust: boolean; isLegWin: boolean } {
  const dartScore = dart.score;
  const remaining = currentScore - dartScore;

  if (finishRule === 'master_out') {
    // Ykköstä ei voi lopettaa, ja nollaan pitää päästä tuplalla, triplalla tai Bullilla.
    if (remaining < 0 || remaining === 1) {
      return { newScore: currentScore, isBust: true, isLegWin: false };
    }
    if (remaining === 0) {
      return dart.isDouble || dart.isTriple || dart.isBullseye
        ? { newScore: 0, isBust: false, isLegWin: true }
        : { newScore: currentScore, isBust: true, isLegWin: false };
    }
    return { newScore: remaining, isBust: false, isLegWin: false };
  }

  if (finishRule === 'double_out') {
    if (remaining < 0) {
      return { newScore: currentScore, isBust: true, isLegWin: false };
    }
    if (remaining === 1) {
      // Cannot check out 1 on a double
      return { newScore: currentScore, isBust: true, isLegWin: false };
    }
    if (remaining === 0) {
      if (dart.isDouble || dart.isBullseye) {
        return { newScore: 0, isBust: false, isLegWin: true };
      } else {
        // Reached 0 without a double: BUST
        return { newScore: currentScore, isBust: true, isLegWin: false };
      }
    }
    return { newScore: remaining, isBust: false, isLegWin: false };
  } else {
    // straight_out
    if (remaining < 0) {
      return { newScore: currentScore, isBust: true, isLegWin: false };
    }
    if (remaining === 0) {
      return { newScore: 0, isBust: false, isLegWin: true };
    }
    return { newScore: remaining, isBust: false, isLegWin: false };
  }
}

/** Viralliset ottelumuodot, joilla on omat tilastonsa. */
export const OFFICIAL_MODES: GameMode[] = [301, 501, 701, 1001];

/** [AI] Kuuluuko ottelu tilastoihin: vain viralliset 301/501/701/1001-ottelut, ei harjoitusotteluita (myös virallisilla pisteillä pelatut). Tulostaulu rajaa lisäksi 301:een ja 501:een. */
export function countsTowardStats(match: Pick<MatchState, 'mode' | 'practice'>): boolean {
  return !match.practice && OFFICIAL_MODES.includes(match.mode as GameMode);
}

/**
 * Initializes a new match
  @remarks Code provenance requires author verification. */
export function initializeMatch(
  players: Player[],
  mode: number = 501,
  finishRule: FinishRule = 'double_out',
  setsToWin: number = 1,
  legsToWin: number = 2,
  gameType: 'solo' | 'local' | 'online' = 'local',
  startRule: StartRule = 'straight_in'
): MatchState {
  const playerScores: Record<string, number> = {};
  const legsWon: Record<string, number> = {};
  const setsWon: Record<string, number> = {};
  const turnStartScore: Record<string, number> = {};

  players.forEach((p) => {
    playerScores[p.id] = mode;
    legsWon[p.id] = 0;
    setsWon[p.id] = 0;
    turnStartScore[p.id] = mode;
  });

  return {
    id: `match_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    type: gameType,
    mode,
    finishRule,
    startRule,
    setsToWin,
    legsToWin,
    players,
    activePlayerIndex: 0,
    playerScores,
    legsWon,
    setsWon,
    currentTurnDarts: [],
    turnStartScore,
    allTurns: [],
    completedLegs: [],
    completedSets: [],
    isFinished: false,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

/**
 * [AI] Palauttaa käynnissä olevan legin vuorot. Vuorot erotellaan turnIndexin perusteella:
 * legin viimeinen vuoro on aina legin lopettanut vuoro, joten sitä myöhemmät kuuluvat nykyiseen legiin.
 */
/**
 * [AI] Palauttaa legin omat vuorot. Vanhoissa tallennetuissa peleissä LegRecord.turns voi sisältää
 * myös aiempien legien vuoroja, joten ne rajataan edellisen legin viimeisen vuoron jälkeisiin.
 */
export function getLegOwnTurns(legs: LegRecord[], legIdx: number): TurnRecord[] {
  const prev = legs[legIdx - 1];
  const prevEnd = prev ? prev.turns[prev.turns.length - 1]?.turnIndex ?? 0 : 0;
  return legs[legIdx].turns.filter((t) => t.turnIndex > prevEnd);
}

function getCurrentLegTurns(state: MatchState): TurnRecord[] {
  const lastLeg = state.completedLegs[state.completedLegs.length - 1];
  const lastTurnIndex = lastLeg?.turns[lastLeg.turns.length - 1]?.turnIndex ?? 0;
  return state.allTurns.filter((t) => t.turnIndex > lastTurnIndex);
}

/**
 * Processes a single dart throw and returns an updated MatchState
  @remarks Code provenance requires author verification. */
export function processThrow(state: MatchState, dart: DartThrow): {
  nextState: MatchState;
  isBust: boolean;
  isLegWin: boolean;
  isSetWin: boolean;
  isMatchWin: boolean;
  turnCompleted: boolean;
} {
  if (state.isFinished) {
    return {
      nextState: state,
      isBust: false,
      isLegWin: false,
      isSetWin: false,
      isMatchWin: false,
      turnCompleted: false
    };
  }

  const activePlayer = state.players[state.activePlayerIndex];
  const currentScore = state.playerScores[activePlayer.id];
  // Double/Master In: ennen avaavaa tikkaa heitetyt tikat eivät vähennä pisteitä.
  const counted =
    awaitsDoubleIn(state, activePlayer.id) && !opensLeg(state.startRule, dart)
      ? { ...dart, score: 0, notCounted: true }
      : dart;
  const evalResult = evaluateThrow(currentScore, counted, state.finishRule);

  const dartRecord: DartThrow = {
    ...counted,
    isBust: evalResult.isBust
  };

  const updatedTurnDarts = [...state.currentTurnDarts, dartRecord];

  // If bust occurs:
  if (evalResult.isBust) {
    const startScore = state.turnStartScore[activePlayer.id];
    const turnRecord: TurnRecord = {
      turnIndex: state.allTurns.length + 1,
      playerId: activePlayer.id,
      startScore,
      endScore: startScore, // Reset back to turn start
      darts: updatedTurnDarts,
      turnScore: 0,
      isBust: true,
      checkoutOpportunity: isCheckoutOpportunity(startScore, state.finishRule), // [AI]
      checkoutHit: false
    };

    // Move to next player
    const nextPlayerIndex = nextActiveIndex(state.players, state.forfeitedPlayerIds, state.activePlayerIndex);
    const nextPlayer = state.players[nextPlayerIndex];

    const restoredScores = {
      ...state.playerScores,
      [activePlayer.id]: startScore // restored
    };

    const nextState: MatchState = {
      ...state,
      playerScores: restoredScores,
      currentTurnDarts: [],
      allTurns: [...state.allTurns, turnRecord],
      activePlayerIndex: nextPlayerIndex,
      // [AI] Seuraavan pelaajan aloituspisteet päivitetyistä pisteistä (soolopelissä seuraava pelaaja on sama).
      turnStartScore: {
        ...state.turnStartScore,
        [nextPlayer.id]: restoredScores[nextPlayer.id]
      },
      updatedAt: Date.now()
    };

    return {
      nextState,
      isBust: true,
      isLegWin: false,
      isSetWin: false,
      isMatchWin: false,
      turnCompleted: true
    };
  }

  // If leg is won:
  if (evalResult.isLegWin) {
    const startScore = state.turnStartScore[activePlayer.id];
    const turnScore = startScore; // scored remaining points
    const turnRecord: TurnRecord = {
      turnIndex: state.allTurns.length + 1,
      playerId: activePlayer.id,
      startScore,
      endScore: 0,
      darts: updatedTurnDarts,
      turnScore,
      isBust: false,
      checkoutOpportunity: true,
      checkoutHit: true
    };

    const newLegsWon = {
      ...state.legsWon,
      [activePlayer.id]: (state.legsWon[activePlayer.id] || 0) + 1
    };

    const legDartsCount: Record<string, number> = {};
    state.players.forEach((p) => {
      // [AI] Vain tämän legin vuorot (aiemmin laskettiin koko ottelun tikat).
      const playerTurns = [...getCurrentLegTurns(state), turnRecord].filter((t) => t.playerId === p.id);
      const count = playerTurns.reduce((acc, t) => acc + t.darts.length, 0);
      legDartsCount[p.id] = count;
    });

    const legRecord: LegRecord = {
      legIndex: state.completedLegs.length + 1,
      setIndex: state.completedSets.length + 1,
      startingScore: state.mode,
      winnerPlayerId: activePlayer.id,
      // [AI] Vuorot erotellaan turnIndexin perusteella; olio-vertailu (includes) ei toimi ladatulla datalla.
      turns: [...getCurrentLegTurns(state), turnRecord],
      completedAt: Date.now(),
      dartsCount: legDartsCount
    };

    const isSetWon = newLegsWon[activePlayer.id] >= state.legsToWin;
    let isMatchWon = false;
    let newSetsWon = { ...state.setsWon };
    const completedSets = [...state.completedSets];

    if (isSetWon) {
      newSetsWon = {
        ...state.setsWon,
        [activePlayer.id]: (state.setsWon[activePlayer.id] || 0) + 1
      };
      completedSets.push({
        setIndex: state.completedSets.length + 1,
        winnerPlayerId: activePlayer.id,
        legsWon: newLegsWon,
        completedAt: Date.now()
      });
      isMatchWon = newSetsWon[activePlayer.id] >= state.setsToWin;
    }

    if (isMatchWon) {
      const nextState: MatchState = {
        ...state,
        playerScores: {
          ...state.playerScores,
          [activePlayer.id]: 0
        },
        legsWon: newLegsWon,
        setsWon: newSetsWon,
        currentTurnDarts: [],
        allTurns: [...state.allTurns, turnRecord],
        completedLegs: [...state.completedLegs, legRecord],
        completedSets,
        isFinished: true,
        winnerPlayerId: activePlayer.id,
        updatedAt: Date.now()
      };

      return {
        nextState,
        isBust: false,
        isLegWin: true,
        isSetWin: isSetWon,
        isMatchWin: true,
        turnCompleted: true
      };
    }

    // Reset scores for next leg
    const resetScores: Record<string, number> = {};
    const resetTurnStartScores: Record<string, number> = {};
    const nextLegsWon: Record<string, number> = isSetWon
      ? state.players.reduce((acc, p) => ({ ...acc, [p.id]: 0 }), {})
      : newLegsWon;

    state.players.forEach((p) => {
      resetScores[p.id] = state.mode;
      resetTurnStartScores[p.id] = state.mode;
    });

    // Rotate starting player for the next leg
    // [AI] Erän sisällä aloittaja kiertää edellisen legin aloittajasta, uudessa erässä edellisen erän
    // aloittajasta (muuten 2-0-erien jälkeen sama pelaaja aloittaisi joka erän). Luovuttaneet ohitetaan.
    // Kentät puuttuvat ensimmäisessä legissä ja vanhoissa keskeneräisissä peleissä.
    const legStarter = state.legStarterIndex ?? state.completedLegs.length % state.players.length;
    const setStarter = state.setStarterIndex ?? 0;
    const nextLegStartingPlayerIndex = nextActiveIndex(state.players, state.forfeitedPlayerIds, isSetWon ? setStarter : legStarter);

    const nextState: MatchState = {
      ...state,
      playerScores: resetScores,
      turnStartScore: resetTurnStartScores,
      legsWon: nextLegsWon,
      setsWon: newSetsWon,
      currentTurnDarts: [],
      allTurns: [...state.allTurns, turnRecord],
      completedLegs: [...state.completedLegs, legRecord],
      completedSets,
      activePlayerIndex: nextLegStartingPlayerIndex,
      legStarterIndex: nextLegStartingPlayerIndex,
      setStarterIndex: isSetWon ? nextLegStartingPlayerIndex : setStarter,
      updatedAt: Date.now()
    };

    return {
      nextState,
      isBust: false,
      isLegWin: true,
      isSetWin: isSetWon,
      isMatchWin: false,
      turnCompleted: true
    };
  }

  // Normal valid throw (not bust, not leg win)
  const newScore = evalResult.newScore;
  const turnDartsCount = updatedTurnDarts.length;

  if (turnDartsCount === 3) {
    // 3 darts thrown: turn completes
    const startScore = state.turnStartScore[activePlayer.id];
    const turnScore = updatedTurnDarts.reduce((acc, d) => acc + d.score, 0);

    const turnRecord: TurnRecord = {
      turnIndex: state.allTurns.length + 1,
      playerId: activePlayer.id,
      startScore,
      endScore: newScore,
      darts: updatedTurnDarts,
      turnScore,
      isBust: false,
      checkoutOpportunity: isCheckoutOpportunity(startScore, state.finishRule), // [AI]
      checkoutHit: false
    };

    const nextPlayerIndex = nextActiveIndex(state.players, state.forfeitedPlayerIds, state.activePlayerIndex);
    const nextPlayer = state.players[nextPlayerIndex];

    const updatedScores = {
      ...state.playerScores,
      [activePlayer.id]: newScore
    };

    const nextState: MatchState = {
      ...state,
      playerScores: updatedScores,
      currentTurnDarts: [],
      allTurns: [...state.allTurns, turnRecord],
      activePlayerIndex: nextPlayerIndex,
      // [AI] Seuraavan pelaajan aloituspisteet päivitetyistä pisteistä (soolopelissä seuraava pelaaja on sama).
      turnStartScore: {
        ...state.turnStartScore,
        [nextPlayer.id]: updatedScores[nextPlayer.id]
      },
      updatedAt: Date.now()
    };

    return {
      nextState,
      isBust: false,
      isLegWin: false,
      isSetWin: false,
      isMatchWin: false,
      turnCompleted: true
    };
  }

  // Dart 1 or Dart 2 thrown, turn continues for current player
  const nextState: MatchState = {
    ...state,
    playerScores: {
      ...state.playerScores,
      [activePlayer.id]: newScore
    },
    currentTurnDarts: updatedTurnDarts,
    updatedAt: Date.now()
  };

  return {
    nextState,
    isBust: false,
    isLegWin: false,
    isSetWin: false,
    isMatchWin: false,
    turnCompleted: false
  };
}

/**
 * Reverts the last throw from MatchState history
  @remarks Code provenance requires author verification. */
export function undoLastThrow(state: MatchState, historyStack: MatchState[]): MatchState {
  if (historyStack.length === 0) return state;
  const previousState = historyStack[historyStack.length - 1];
  return previousState;
}
