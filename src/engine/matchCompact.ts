/**
 * Tiivis tallennusmuoto otteluille.
 *
 * Pelimoottori pitää jokaisen legin vuorot sekä ottelun allTurns-listassa että legin turns-listassa, joten
 * historia on muistissa kahteen kertaan. Tallennettaessa legiin jätetään vain sen viimeisen vuoron numero
 * (lastTurnIndex), ja vuorot palautetaan luettaessa allTurns-listasta. Näin pitkä verkko-ottelu pysyy
 * Firestoren 1 MiB:n dokumenttirajan alla ja selaimen muistiin mahtuu enemmän historiaa.
 *
 * Vanhat tallenteet, joissa legeillä on vuorot mukana, luetaan sellaisenaan.
 */
import { LegRecord, MatchState, TurnRecord } from '../types/darts';

/** Tallennettu legi: joko vanha muoto (turns) tai tiivis muoto (lastTurnIndex). */
type StoredLeg = Omit<LegRecord, 'turns'> & { turns?: TurnRecord[]; lastTurnIndex?: number };

/**
 * Verkkohuoneen kumoamistila. Tiiviissä muodossa matchState on tila ennen heittoa ilman historialistoja,
 * ja turns/legs kertovat, kuinka pitkät listat silloin olivat. Historia palautetaan nykyisen tilan alusta,
 * koska heitto vain lisää listojen loppuun. Ilman turns-kenttää kyse on vanhasta, kokonaisesta tilasta.
 */
export interface UndoSnapshot {
  by: string;
  matchState: MatchState;
  turns?: number;
  legs?: number;
}

/** Poistaa legistä vuorot ja jättää viimeisen vuoron numeron. */
export function compactLeg(leg: LegRecord): LegRecord {
  const { turns, ...rest } = leg as StoredLeg;
  if (!turns?.length) return leg;
  return { ...rest, lastTurnIndex: turns[turns.length - 1].turnIndex } as unknown as LegRecord;
}

/** Ottelu tallennusmuotoon: legit ilman toistettuja vuoroja. */
export function compactMatch(match: MatchState): MatchState {
  return { ...match, completedLegs: (match.completedLegs ?? []).map(compactLeg) };
}

/** Palauttaa legien vuorot allTurns-listasta. Jos kaikilla legeillä on jo vuorot, ottelu palautetaan sellaisenaan. */
export function hydrateMatch(match: MatchState): MatchState {
  const legs = (match.completedLegs ?? []) as StoredLeg[];
  if (legs.every((leg) => leg.turns)) return match;
  let previousEnd = 0;
  const completedLegs = legs.map((leg) => {
    const { lastTurnIndex, ...rest } = leg;
    // Legin vuorot ovat edellisen legin viimeisen vuoron ja tämän legin viimeisen vuoron välissä
    // (sama jako kuin pelimoottorin getCurrentLegTurns).
    const turns =
      leg.turns ?? (match.allTurns ?? []).filter((t) => t.turnIndex > previousEnd && t.turnIndex <= (lastTurnIndex ?? 0));
    previousEnd = turns[turns.length - 1]?.turnIndex ?? previousEnd;
    return { ...rest, turns } as LegRecord;
  });
  return { ...match, completedLegs };
}

/**
 * Heiton jälkeen huoneeseen kirjoitettava tila. Aiemmat legit kirjoitetaan täsmälleen sellaisina kuin ne
 * huoneessa olivat (säännöt vaativat, että vanha historia ei muutu), ja vain uusi legi tiivistetään.
 */
export function storedAfterThrow(stored: MatchState, next: MatchState): MatchState {
  const before = stored.completedLegs ?? [];
  return {
    ...next,
    completedLegs: [...before, ...next.completedLegs.slice(before.length).map(compactLeg)]
  };
}

/** Kumoamistila huoneen tallennetusta tilasta: historialistoista vain pituudet. */
export function undoSnapshot(by: string, stored: MatchState): UndoSnapshot {
  const { allTurns, completedLegs, ...rest } = stored;
  return { by, matchState: rest as MatchState, turns: allTurns.length, legs: completedLegs.length };
}

/** Palauttaa kumoamistilan: tila ennen heittoa ja nykyisen historian alku tallennettuihin pituuksiin asti. */
export function restoreSnapshot(current: MatchState, undo: UndoSnapshot): MatchState {
  if (undo.turns === undefined) return undo.matchState;
  return {
    ...undo.matchState,
    allTurns: current.allTurns.slice(0, undo.turns),
    completedLegs: current.completedLegs.slice(0, undo.legs)
  };
}
