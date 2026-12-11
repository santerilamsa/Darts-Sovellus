/** @file Stores profiles and matches and synchronizes online game rooms. Code provenance requires author verification. */

import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  query,
  where,
  onSnapshot,
  updateDoc,
  deleteDoc,
  deleteField,
  runTransaction,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './config';
import { MatchState, UserProfile, DartThrow, CricketState } from '../types/darts';
import { processThrow } from '../engine/scoring';
import {
  compactMatch,
  hydrateMatch,
  restoreSnapshot,
  storedAfterThrow,
  undoSnapshot,
  UndoSnapshot
} from '../engine/matchCompact';
import { forfeitCricket, forfeitX01 } from '../engine/forfeit';
import type { LeaderboardEntry } from '../engine/leaderboard';
import { createDuelState, DuelGame, DuelPlayerState } from '../engine/practiceDuel';

export interface OnlineRoomData {
  // Tila ennen viimeisintä heittoa. Vain heittäjä (by) voi palauttaa sen, kunnes seuraava heitto tai luovutus
  // korvaa sen. Summana syötetyssä vuorossa tila on vuoron alusta, joten koko vuoro kumoutuu kerralla.
  undo?: UndoSnapshot;
  roomCode: string;
  hostUserId: string;
  hostName: string;
  matchState: MatchState;
  status: 'waiting' | 'playing' | 'finished';
  version?: number;
  // [AI] Palvelimen aika viimeisimmästä pelitoiminnosta (käynnistys, heitto, luovutus). Firestore-säännöt
  // sallivat vuorossa olevan pelaajan merkitsemisen luovuttaneeksi, kun tästä on kulunut 5 minuuttia.
  lastActionAt?: Timestamp | null;
  connectedPlayers: {
    userId: string;
    name: string;
    avatarColor: string;
    isHost: boolean;
  }[];
  createdAt: number;
  updatedAt: number;
}

/** Huoneen tila sovelluksen käyttöön: legien vuorot palautetaan tiiviistä muodosta. */
const withTurns = (room: OnlineRoomData): OnlineRoomData =>
  room.matchState ? { ...room, matchState: hydrateMatch(room.matchState) } : room;

/** [AI] Verkko-Cricket-huone (oma kokoelma onlineCricketRooms, omat säännöt). */
export interface OnlineCricketRoom {
  roomCode: string;
  hostUserId: string;
  hostName: string;
  cricket: CricketState;
  status: 'waiting' | 'playing' | 'finished';
  version?: number;
  // [AI] Palvelimen aika viimeisimmästä pelitoiminnosta (ks. OnlineRoomData.lastActionAt).
  lastActionAt?: Timestamp | null;
  connectedPlayers: {
    userId: string;
    name: string;
    avatarColor: string;
    isHost: boolean;
  }[];
  createdAt: number;
  updatedAt: number;
}

/** [AI] Onko jokainen muu pelaaja jo sulkenut näkymän (tai huoneessa ei ole muita)? */
const othersGone = (room: OnlinePracticeRoom, userId: string) =>
  room.connectedPlayers.every((p) => p.userId === userId || !!room.leftIds?.includes(p.userId));

/** [AI] Verkkoharjoitushuone (Halve-It tai Around the Clock): jokainen pelaa omaa peliään, tilat ovat states-kentässä. */
export interface OnlinePracticeRoom {
  roomCode: string;
  hostUserId: string;
  hostName: string;
  game: DuelGame;
  status: 'waiting' | 'playing';
  version?: number;
  connectedPlayers: {
    userId: string;
    name: string;
    avatarColor: string;
    isHost: boolean;
  }[];
  states: Record<string, DuelPlayerState>;
  // [AI] Palvelimen aika viimeisimmästä heitosta (tai pelin alusta); aikakatkaisu 5 min.
  lastActionAt?: Timestamp | null;
  // [AI] Loppuun pelanneet, jotka ovat sulkeneet näkymän (viimeinen poistuja poistaa huoneen).
  leftIds?: string[];
  createdAt: number;
  updatedAt: number;
}

export class FirestoreService {
  /**
   * Syncs user profile with Firestore users collection
    @remarks Code provenance requires author verification. */
  static async syncUserProfile(user: User, currentProfile?: Partial<UserProfile>): Promise<UserProfile> {
    const userPath = `users/${user.uid}`;
    // Varanimi, jos käyttäjällä ei ole nimeä: sähköpostin alkuosa (ei kenenkään oikeaa nimeä).
    const emailName = user.email?.split('@')[0] || 'Pelaaja';
    try {
      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);

      if (snap.exists()) {
        const data = snap.data();
        return {
          id: user.uid,
          firstName: data.firstName || currentProfile?.firstName || user.displayName?.split(' ')[0] || emailName,
          lastName: data.lastName || currentProfile?.lastName || user.displayName?.split(' ').slice(1).join(' ') || '',
          // [AI] Lempinimi ei saa olla Googlen koko nimi: se päätyisi julkiseen profiiliin. Varana sähköpostin alkuosa.
          nickname: data.nickname || currentProfile?.nickname || emailName,
          email: user.email || '',
          avatarColor: data.avatarColor || currentProfile?.avatarColor || '#10b981',
          joinedAt: data.createdAt ? new Date(data.createdAt).getTime() : Date.now()
        };
      }

      // Create new profile record
      const newProfile: UserProfile = {
        id: user.uid,
        firstName: currentProfile?.firstName || user.displayName?.split(' ')[0] || emailName,
        lastName: currentProfile?.lastName || user.displayName?.split(' ').slice(1).join(' ') || '',
        nickname: currentProfile?.nickname || emailName,
        email: user.email || '',
        avatarColor: currentProfile?.avatarColor || '#10b981',
        joinedAt: Date.now()
      };

      await setDoc(userRef, {
        id: newProfile.id,
        firstName: newProfile.firstName,
        lastName: newProfile.lastName,
        nickname: newProfile.nickname,
        email: newProfile.email,
        avatarColor: newProfile.avatarColor,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      // Synchronize sanitized public profile (No email, no real names)
      const publicRef = doc(db, 'publicProfiles', user.uid);
      await setDoc(publicRef, {
        id: newProfile.id,
        nickname: newProfile.nickname,
        avatarColor: newProfile.avatarColor,
        joinedAt: newProfile.joinedAt
      });

      return newProfile;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  }

  /**
   * [AI] Tallentaa muokatun profiilin (nimet, nimimerkki, väri) pilveen.
   * Yksityinen users-dokumentti ja julkinen publicProfiles-dokumentti (ei sähköpostia eikä oikeita nimiä) päivitetään erikseen.
   */
  static async updateUserProfile(userId: string, profile: UserProfile): Promise<void> {
    const userPath = `users/${userId}`;
    try {
      const now = new Date().toISOString();
      await setDoc(
        doc(db, 'users', userId),
        {
          id: userId,
          firstName: profile.firstName,
          lastName: profile.lastName,
          nickname: profile.nickname,
          avatarColor: profile.avatarColor,
          updatedAt: now
        },
        { merge: true }
      );
      await setDoc(
        doc(db, 'publicProfiles', userId),
        {
          id: userId,
          nickname: profile.nickname,
          avatarColor: profile.avatarColor,
          joinedAt: profile.joinedAt
        },
        { merge: true }
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  }

  /**
   * Fetches public sanitized profile without exposing private PII
    @remarks Code provenance requires author verification. */
  static async getPublicProfile(userId: string) {
    try {
      const snap = await getDoc(doc(db, 'publicProfiles', userId));
      if (snap.exists()) return snap.data();
    } catch {
      // fallback
    }
    return null;
  }

  /**
   * Saves completed match to Firestore
    @remarks Code provenance requires author verification. */
  static async saveMatch(match: MatchState, userId: string): Promise<void> {
    const matchPath = `matches/${userId}_${match.id}`;
    try {
      // [AI] Jokainen pelaaja tallentaa oman kopionsa (<uid>_<ottelu>), joten verkkopelin kaikki
      // pelaajat saavat ottelun pilveen eikä kukaan voi kirjoittaa toisen historiaan.
      const matchRef = doc(db, 'matches', `${userId}_${match.id}`);
      // Tiivis muoto: legien vuorot ovat jo allTurns-listassa (ks. matchCompact).
      await setDoc(matchRef, {
        ...compactMatch(match),
        createdBy: userId,
        updatedAt: Date.now()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, matchPath);
    }
  }

  /**
   * [AI] Lähetysjonon tallennus. Päättynyttä ottelua ei saa kirjoittaa uudelleen (säännöt estävät),
   * joten jos aiempi yritys ehti perille ilman kuittausta, olemassa oleva kopio tulkitaan onnistumiseksi.
   */
  static async uploadMatch(match: MatchState, userId: string): Promise<void> {
    try {
      await FirestoreService.saveMatch(match, userId);
    } catch (error) {
      const existing = await getDocFromServer(doc(db, 'matches', `${userId}_${match.id}`)).catch(() => null);
      if (!existing?.exists()) throw error;
    }
  }

  /** [AI] Päivittää pelaajan julkisen tulostaulu-yhteenvedon (vain lasketut luvut). */
  static async saveLeaderboardEntry(entry: LeaderboardEntry): Promise<void> {
    const path = `leaderboardStats/${entry.id}`;
    try {
      await setDoc(doc(db, 'leaderboardStats', entry.id), entry);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  /** [AI] Hakee kaikkien pelaajien tulostaulu-yhteenvedot (vaatii kirjautumisen). */
  static async getLeaderboardEntries(): Promise<LeaderboardEntry[]> {
    const path = 'leaderboardStats';
    try {
      const snap = await getDocs(collection(db, path));
      return snap.docs.map((d) => d.data() as LeaderboardEntry);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  /**
   * [AI] Poistaa kaikki käyttäjän omat ottelukopiot pilvestä ("Tyhjennä historia").
   * Muiden pelaajien kopiot eivät muutu, koska jokaisella on oma dokumenttinsa.
   */
  static async deleteAllMatches(userId: string): Promise<void> {
    const matchesPath = 'matches';
    try {
      const own = await getDocs(query(collection(db, matchesPath), where('createdBy', '==', userId)));
      await Promise.all(own.docs.map((docSnap) => deleteDoc(docSnap.ref)));
      // Tulostaulu-yhteenveto perustuu poistettuun historiaan, joten se poistetaan myös.
      await deleteDoc(doc(db, 'leaderboardStats', userId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, matchesPath);
    }
  }

  /**
   * Loads matches from Firestore
    @remarks Code provenance requires author verification. */
  static async getMatches(userId: string): Promise<MatchState[]> {
    const matchesPath = 'matches';
    try {
      // [AI] Vain käyttäjän omat kopiot. Kaikki haetaan (ei limit-rajaa), jotta uusimmat eivät jää pois;
      // järjestys tehdään tässä, koska orderBy toisella kentällä vaatisi erillisen indeksin.
      // [AI] Palvelimelta: ilman verkkoa getDocs voi palauttaa tyhjän välimuistin ilman virhettä,
      // jolloin vajaa historia näyttäisi täydeltä.
      const own = await getDocsFromServer(query(collection(db, matchesPath), where('createdBy', '==', userId)));
      const byId = new Map<string, MatchState>();
      own.docs.forEach((docSnap) => {
        const match = hydrateMatch(docSnap.data() as MatchState);
        byId.set(match.id, match);
      });
      return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, matchesPath);
    }
  }


  /**
   * Creates an online multiplayer room
    @remarks Code provenance requires author verification. */
  static async createRoom(
    roomCode: string,
    hostUser: UserProfile,
    initialMatch: MatchState
  ): Promise<void> {
    const roomPath = `onlineRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlineRooms', roomCode);
      const roomData: OnlineRoomData = {
        roomCode,
        hostUserId: hostUser.id,
        hostName: hostUser.nickname || hostUser.firstName,
        matchState: initialMatch,
        status: 'waiting',
        version: 1,
        connectedPlayers: [
          {
            userId: hostUser.id,
            name: hostUser.nickname || hostUser.firstName,
            avatarColor: hostUser.avatarColor,
            isHost: true
          }
        ],
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      await setDoc(roomRef, roomData);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, roomPath);
    }
  }

  /**
   * [AI] Tarkistaa, onko huonekoodi vapaa (huonetta ei ole vielä olemassa).
   */
  static async isRoomCodeFree(roomCode: string): Promise<boolean> {
    const roomPath = `onlineRooms/${roomCode}`;
    try {
      const snap = await getDoc(doc(db, 'onlineRooms', roomCode));
      if (snap.exists()) return false;
      // [AI] Koodi ei saa olla käytössä myöskään Cricket-huoneena, jotta liittyminen koodilla on yksiselitteinen.
      const cricketSnap = await getDoc(doc(db, 'onlineCricketRooms', roomCode));
      if (cricketSnap.exists()) return false;
      const practiceSnap = await getDoc(doc(db, 'onlinePracticeRooms', roomCode));
      return !practiceSnap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, roomPath);
    }
  }

  /**
   * [AI] Poistaa huoneen (säännöt sallivat vain isännälle tai ylläpitäjälle).
   */
  static async deleteRoom(roomCode: string): Promise<void> {
    const roomPath = `onlineRooms/${roomCode}`;
    try {
      await deleteDoc(doc(db, 'onlineRooms', roomCode));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, roomPath);
    }
  }

  /**
   * Joins an existing room
    @remarks Code provenance requires author verification. */
  static async joinRoom(roomCode: string, user: UserProfile): Promise<OnlineRoomData | null> {
    const roomPath = `onlineRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlineRooms', roomCode);
      // [AI] Luku ja kirjoitus samassa transaktiossa: kaksi samaan aikaan liittyvää pelaajaa ei voi
      // enää ylikirjoittaa toistensa liittymistä, ja täyteen tai jo käynnistyneeseen huoneeseen ei päästä.
      return await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return null;

        const data = snap.data() as OnlineRoomData;
        const alreadyIn = data.connectedPlayers.some((p) => p.userId === user.id);
        if (alreadyIn) return withTurns(data);

        if (data.status !== 'waiting') {
          throw new Error('Peli on jo alkanut, huoneeseen ei voi enää liittyä. / The game has already started.');
        }
        if (data.connectedPlayers.length >= 6) {
          throw new Error('Room is full (maximum 6 players).');
        }

        const updatedPlayers = [
          ...data.connectedPlayers,
          {
            userId: user.id,
            name: user.nickname || user.firstName,
            avatarColor: user.avatarColor,
            isHost: false
          }
        ];

        // Also add to match players list
        const updatedMatchPlayers = [
          ...data.matchState.players,
          {
            id: user.id,
            name: user.nickname || user.firstName,
            isGuest: false,
            avatarColor: user.avatarColor
          }
        ];

        // [A] Uusi pelaaja tarvitsee alkupisteet kaikkiin pelaajakohtaisiin kenttiin,
        // muuten pistelaskenta tuottaa undefined-arvoja, joita Firestore ei hyväksy.
        const startScore = data.matchState.mode;
        transaction.update(roomRef, {
          connectedPlayers: updatedPlayers,
          'matchState.players': updatedMatchPlayers,
          [`matchState.playerScores.${user.id}`]: startScore,
          [`matchState.turnStartScore.${user.id}`]: startScore,
          [`matchState.legsWon.${user.id}`]: 0,
          [`matchState.setsWon.${user.id}`]: 0,
          version: (data.version || 1) + 1,
          updatedAt: Date.now()
        });

        data.connectedPlayers = updatedPlayers;
        data.matchState.players = updatedMatchPlayers;
        data.matchState.playerScores = { ...data.matchState.playerScores, [user.id]: startScore };
        data.matchState.turnStartScore = { ...data.matchState.turnStartScore, [user.id]: startScore };
        data.matchState.legsWon = { ...data.matchState.legsWon, [user.id]: 0 };
        data.matchState.setsWon = { ...data.matchState.setsWon, [user.id]: 0 };
        return data;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /**
   * [AI] Liittynyt pelaaja poistuu odottavasta x01-huoneesta, jottei ottelua voi aloittaa häntä vastaan.
   * Palauttaa false, jos ottelu ehti alkaa (pelaaja on yhä mukana).
   */
  static async leaveRoom(roomCode: string, userId: string): Promise<boolean> {
    const roomPath = `onlineRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlineRooms', roomCode);
      return await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return true;
        const data = snap.data() as OnlineRoomData;
        if (!data.connectedPlayers.some((p) => p.userId === userId)) return true;
        if (data.status !== 'waiting') return false;
        transaction.update(roomRef, {
          connectedPlayers: data.connectedPlayers.filter((p) => p.userId !== userId),
          'matchState.players': data.matchState.players.filter((p) => p.id !== userId),
          [`matchState.playerScores.${userId}`]: deleteField(),
          [`matchState.turnStartScore.${userId}`]: deleteField(),
          [`matchState.legsWon.${userId}`]: deleteField(),
          [`matchState.setsWon.${userId}`]: deleteField(),
          version: (data.version || 1) + 1,
          updatedAt: Date.now()
        });
        return true;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /**
   * Real-time room listener
    @remarks Code provenance requires author verification. */
  static subscribeToRoom(
    roomCode: string,
    onUpdate: (room: OnlineRoomData) => void,
    onDeleted?: () => void, // [AI] kutsutaan, kun huone poistetaan (esim. isäntä poistuu)
    onError?: (error: Error) => void
  ): () => void {
    const roomPath = `onlineRooms/${roomCode}`;
    const roomRef = doc(db, 'onlineRooms', roomCode);

    return onSnapshot(
      roomRef,
      (docSnap) => {
        if (docSnap.exists()) {
          onUpdate(withTurns(docSnap.data() as OnlineRoomData));
        } else {
          onDeleted?.();
        }
      },
      (error) => {
        // [AI] Kuuntelijan virhe ei saa heittää poikkeusta (näkymä jäätyisi): kirjataan ja ilmoitetaan UI:lle.
        try {
          handleFirestoreError(error, OperationType.GET, roomPath);
        } catch (e) {
          onError?.(e instanceof Error ? e : new Error(String(e)));
        }
      }
    );
  }

  /**
   * Submits a dart throw inside an online room using a Firestore Transaction.
   * Prevents unauthorized scoring updates, race conditions, and duplicate throws.
    @remarks Code provenance requires author verification. */
  static async submitDartToRoom(
    roomCode: string,
    dart: DartThrow,
    userId: string,
    // true = summana syötetyn vuoron 2. tai 3. tikka: kumoamistila säilyy vuoron alussa.
    continuesVisit = false
  ): Promise<{ matchState: MatchState; isFinished: boolean }> {
    const roomPath = `onlineRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlineRooms', roomCode);

      return await runTransaction(db, async (transaction) => {
        const roomDoc = await transaction.get(roomRef);
        if (!roomDoc.exists()) {
          throw new Error('Huonetta ei löytynyt');
        }

        const roomData = roomDoc.data() as OnlineRoomData;
        if (roomData.status !== 'playing') {
          throw new Error('Peli ei ole käynnissä');
        }

        // Huoneessa legit ovat tiiviissä muodossa; moottori laskee täydellä tilalla.
        const storedMatch = roomData.matchState;
        const currentMatch = hydrateMatch(storedMatch);
        const activePlayer = currentMatch.players[currentMatch.activePlayerIndex];

        // [AI] Vain vuorossa oleva pelaaja voi heittää (sama ehto kuin Firestore-säännöissä).
        if (activePlayer.id !== userId) {
          throw new Error('Ei ole sinun vuorosi heittää!');
        }

        // Process throw in scoring engine
        const result = processThrow(currentMatch, dart);
        const nextMatch = result.nextState;

        // Atomically write updated match state
        const keepUndo = continuesVisit && roomData.undo?.by === userId && currentMatch.currentTurnDarts.length > 0;
        transaction.update(roomRef, {
          matchState: storedAfterThrow(storedMatch, nextMatch),
          // Kumoamistila ilman historialistoja: muuten koko historia olisi huoneessa kahdesti.
          undo: keepUndo ? roomData.undo : undoSnapshot(userId, storedMatch),
          status: nextMatch.isFinished ? 'finished' : 'playing',
          version: (roomData.version || 1) + 1,
          lastActionAt: serverTimestamp(),
          updatedAt: Date.now()
        });

        return {
          matchState: nextMatch,
          isFinished: nextMatch.isFinished
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /**
   * Kumoaa oman viimeisimmän heiton (tai summana syötetyn vuoron), jos kukaan muu ei ole heittänyt tai
   * luovuttanut sen jälkeen. Säännöt sallivat vain tallennetun tilan palauttamisen ja vain kerran.
   */
  static async undoRoomThrow(roomCode: string, userId: string): Promise<void> {
    const roomPath = `onlineRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlineRooms', roomCode);
      await runTransaction(db, async (transaction) => {
        const roomData = (await transaction.get(roomRef)).data() as OnlineRoomData | undefined;
        if (!roomData || roomData.status !== 'playing' || roomData.undo?.by !== userId) {
          throw new Error('Heittoa ei voi enää kumota / The throw can no longer be undone');
        }
        transaction.update(roomRef, {
          matchState: restoreSnapshot(roomData.matchState, roomData.undo),
          undo: deleteField(),
          version: (roomData.version || 1) + 1,
          lastActionAt: serverTimestamp(),
          updatedAt: Date.now()
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /**
   * Updates match state inside an online room (e.g. host starts match)
    @remarks Code provenance requires author verification. */
  static async updateRoomMatch(roomCode: string, matchState: MatchState): Promise<void> {
    const roomPath = `onlineRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlineRooms', roomCode);
      await updateDoc(roomRef, {
        matchState,
        status: matchState.isFinished ? 'finished' : 'playing',
        lastActionAt: serverTimestamp(),
        updatedAt: Date.now()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /**
   * [AI] Luovutus x01-verkko-ottelussa: pelaaja luovuttaa itse, tai vuorossa oleva pelaaja merkitään
   * luovuttaneeksi, kun hän ei ole heittänyt 5 minuuttiin (säännöt tarkistavat ajan palvelimen kellosta).
   * Palauttaa ottelun uuden tilan.
   */
  static async forfeitRoomPlayer(roomCode: string, playerId: string): Promise<MatchState> {
    const roomPath = `onlineRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlineRooms', roomCode);
      return await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Huonetta ei löytynyt');
        const data = snap.data() as OnlineRoomData;
        const current = hydrateMatch(data.matchState);
        if (data.status !== 'playing') return current;
        const next = forfeitX01(current, playerId);
        if (next === current) return next;
        transaction.update(roomRef, {
          matchState: storedAfterThrow(data.matchState, next),
          // Luovutuksen jälkeen kumoaminen palauttaisi luovuttaneen pelaajan peliin, joten tila poistetaan.
          undo: deleteField(),
          status: next.isFinished ? 'finished' : 'playing',
          version: (data.version || 1) + 1,
          lastActionAt: serverTimestamp(),
          updatedAt: Date.now()
        });
        return next;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  // ---------------------------------------------------------------------------
  // [AI] Verkko-Cricket: huoneet tallennetaan omaan kokoelmaansa (onlineCricketRooms).
  // ---------------------------------------------------------------------------

  /** Luo Cricket-huoneen isännälle (huoneessa on aluksi vain isäntä). */
  static async createCricketRoom(roomCode: string, hostUser: UserProfile, initial: CricketState): Promise<void> {
    const roomPath = `onlineCricketRooms/${roomCode}`;
    try {
      const name = hostUser.nickname || hostUser.firstName;
      const roomData: OnlineCricketRoom = {
        roomCode,
        hostUserId: hostUser.id,
        hostName: name,
        cricket: initial,
        status: 'waiting',
        version: 1,
        connectedPlayers: [{ userId: hostUser.id, name, avatarColor: hostUser.avatarColor || '#00C896', isHost: true }],
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      // Firestore ei hyväksy undefined-arvoja.
      await setDoc(doc(db, 'onlineCricketRooms', roomCode), JSON.parse(JSON.stringify(roomData)));
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, roomPath);
    }
  }

  /** Liittyy Cricket-huoneeseen. Palauttaa null, jos huonetta ei ole. */
  static async joinCricketRoom(roomCode: string, user: UserProfile): Promise<OnlineCricketRoom | null> {
    const roomPath = `onlineCricketRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlineCricketRooms', roomCode);
      return await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return null;
        const data = snap.data() as OnlineCricketRoom;
        if (data.connectedPlayers.some((p) => p.userId === user.id)) return data;
        if (data.status !== 'waiting') {
          throw new Error('Peli on jo alkanut, huoneeseen ei voi enää liittyä. / The game has already started.');
        }
        if (data.connectedPlayers.length >= 6) {
          throw new Error('Room is full (maximum 6 players).');
        }

        const name = user.nickname || user.firstName;
        const avatarColor = user.avatarColor || '#00C896';
        const connectedPlayers = [...data.connectedPlayers, { userId: user.id, name, avatarColor, isHost: false }];
        const cricket: CricketState = {
          ...data.cricket,
          players: [...data.cricket.players, { id: user.id, name, isGuest: false, avatarColor }],
          marks: { ...data.cricket.marks, [user.id]: { 15: 0, 16: 0, 17: 0, 18: 0, 19: 0, 20: 0, 25: 0 } },
          points: { ...data.cricket.points, [user.id]: 0 },
          updatedAt: Date.now()
        };
        transaction.update(roomRef, {
          connectedPlayers,
          cricket,
          version: (data.version || 1) + 1,
          updatedAt: Date.now()
        });
        return { ...data, connectedPlayers, cricket };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /** [AI] Poistuminen odottavasta Cricket-huoneesta (ks. leaveRoom). */
  static async leaveCricketRoom(roomCode: string, userId: string): Promise<boolean> {
    const roomPath = `onlineCricketRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlineCricketRooms', roomCode);
      return await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return true;
        const data = snap.data() as OnlineCricketRoom;
        if (!data.connectedPlayers.some((p) => p.userId === userId)) return true;
        if (data.status !== 'waiting') return false;
        transaction.update(roomRef, {
          connectedPlayers: data.connectedPlayers.filter((p) => p.userId !== userId),
          'cricket.players': data.cricket.players.filter((p) => p.id !== userId),
          [`cricket.marks.${userId}`]: deleteField(),
          [`cricket.points.${userId}`]: deleteField(),
          'cricket.updatedAt': Date.now(),
          version: (data.version || 1) + 1,
          updatedAt: Date.now()
        });
        return true;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /** Kuuntelee Cricket-huonetta reaaliajassa. */
  static subscribeToCricketRoom(
    roomCode: string,
    onUpdate: (room: OnlineCricketRoom) => void,
    onDeleted?: () => void,
    onError?: (error: Error) => void
  ): () => void {
    const roomPath = `onlineCricketRooms/${roomCode}`;
    return onSnapshot(
      doc(db, 'onlineCricketRooms', roomCode),
      (docSnap) => {
        if (docSnap.exists()) {
          onUpdate(docSnap.data() as OnlineCricketRoom);
        } else {
          onDeleted?.();
        }
      },
      (error) => {
        // [AI] Kuuntelijan virhe ei saa heittää poikkeusta (näkymä jäätyisi): kirjataan ja ilmoitetaan UI:lle.
        try {
          handleFirestoreError(error, OperationType.GET, roomPath);
        } catch (e) {
          onError?.(e instanceof Error ? e : new Error(String(e)));
        }
      }
    );
  }

  /** Isäntä käynnistää Cricket-pelin (vähintään kaksi pelaajaa). */
  static async startCricketRoom(roomCode: string): Promise<void> {
    const roomPath = `onlineCricketRooms/${roomCode}`;
    try {
      await runTransaction(db, async (transaction) => {
        const ref = doc(db, 'onlineCricketRooms', roomCode);
        const snap = await transaction.get(ref);
        if (!snap.exists()) throw new Error('Huonetta ei löytynyt');
        const data = snap.data() as OnlineCricketRoom;
        transaction.update(ref, {
          status: 'playing',
          cricket: { ...data.cricket, updatedAt: Date.now() },
          version: (data.version || 1) + 1,
          lastActionAt: serverTimestamp(),
          updatedAt: Date.now()
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /** Lähettää uuden Cricket-tilan (yksi tikka tai vuoron päättäminen kerrallaan). */
  static async submitCricketState(roomCode: string, cricket: CricketState): Promise<void> {
    const roomPath = `onlineCricketRooms/${roomCode}`;
    try {
      await updateDoc(doc(db, 'onlineCricketRooms', roomCode), {
        cricket: JSON.parse(JSON.stringify(cricket)),
        status: cricket.isFinished ? 'finished' : 'playing',
        version: cricket.events.length + 3,
        lastActionAt: serverTimestamp(),
        updatedAt: Date.now()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /** [AI] Luovutus verkko-Cricketissä (ks. forfeitRoomPlayer). Palauttaa pelin uuden tilan. */
  static async forfeitCricketPlayer(roomCode: string, playerId: string): Promise<CricketState> {
    const roomPath = `onlineCricketRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlineCricketRooms', roomCode);
      return await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Huonetta ei löytynyt');
        const data = snap.data() as OnlineCricketRoom;
        if (data.status !== 'playing') return data.cricket;
        const next = forfeitCricket(data.cricket, playerId);
        if (next === data.cricket) return next;
        transaction.update(roomRef, {
          cricket: JSON.parse(JSON.stringify(next)),
          status: next.isFinished ? 'finished' : 'playing',
          version: (data.version || 1) + 1,
          lastActionAt: serverTimestamp(),
          updatedAt: Date.now()
        });
        return next;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /** Poistaa Cricket-huoneen (isäntä tai ylläpitäjä). */
  static async deleteCricketRoom(roomCode: string): Promise<void> {
    const roomPath = `onlineCricketRooms/${roomCode}`;
    try {
      await deleteDoc(doc(db, 'onlineCricketRooms', roomCode));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, roomPath);
    }
  }

  // ---------------------------------------------------------------------------
  // [AI] Verkkoharjoitus (Halve-It, Around the Clock): oma kokoelma onlinePracticeRooms.
  // Kaikki pelaajat heittävät samaa peliä omassa tahdissaan; jokainen kirjoittaa vain oman tilansa.
  // ---------------------------------------------------------------------------

  /** Luo harjoitushuoneen isännälle. */
  static async createPracticeRoom(roomCode: string, hostUser: UserProfile, game: DuelGame): Promise<OnlinePracticeRoom> {
    const roomPath = `onlinePracticeRooms/${roomCode}`;
    try {
      const name = hostUser.nickname || hostUser.firstName;
      const room: OnlinePracticeRoom = {
        roomCode,
        hostUserId: hostUser.id,
        hostName: name,
        game,
        status: 'waiting',
        version: 1,
        connectedPlayers: [{ userId: hostUser.id, name, avatarColor: hostUser.avatarColor || '#00C896', isHost: true }],
        states: { [hostUser.id]: createDuelState(game, hostUser.id, name) },
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      await setDoc(doc(db, 'onlinePracticeRooms', roomCode), JSON.parse(JSON.stringify(room)));
      return room;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, roomPath);
    }
  }

  /** Liittyy harjoitushuoneeseen. Palauttaa null, jos huonetta ei ole. */
  static async joinPracticeRoom(roomCode: string, user: UserProfile): Promise<OnlinePracticeRoom | null> {
    const roomPath = `onlinePracticeRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlinePracticeRooms', roomCode);
      return await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return null;
        const data = snap.data() as OnlinePracticeRoom;
        if (data.connectedPlayers.some((p) => p.userId === user.id)) return data;
        if (data.status !== 'waiting') {
          throw new Error('Peli on jo alkanut, huoneeseen ei voi enää liittyä. / The game has already started.');
        }
        if (data.connectedPlayers.length >= 6) {
          throw new Error('Room is full (maximum 6 players).');
        }
        const name = user.nickname || user.firstName;
        const avatarColor = user.avatarColor || '#00C896';
        const connectedPlayers = [...data.connectedPlayers, { userId: user.id, name, avatarColor, isHost: false }];
        const states = { ...data.states, [user.id]: createDuelState(data.game, user.id, name) };
        transaction.update(roomRef, {
          connectedPlayers,
          states: JSON.parse(JSON.stringify(states)),
          version: (data.version || 1) + 1,
          updatedAt: Date.now()
        });
        return { ...data, connectedPlayers, states };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /** Kuuntelee harjoitushuonetta reaaliajassa. */
  static subscribeToPracticeRoom(
    roomCode: string,
    onUpdate: (room: OnlinePracticeRoom) => void,
    onDeleted?: () => void,
    onError?: (error: Error) => void
  ): () => void {
    const roomPath = `onlinePracticeRooms/${roomCode}`;
    return onSnapshot(
      doc(db, 'onlinePracticeRooms', roomCode),
      (docSnap) => {
        if (docSnap.exists()) {
          onUpdate(docSnap.data() as OnlinePracticeRoom);
        } else {
          onDeleted?.();
        }
      },
      (error) => {
        // [AI] Kuuntelijan virhe ei saa heittää poikkeusta (näkymä jäätyisi): kirjataan ja ilmoitetaan UI:lle.
        try {
          handleFirestoreError(error, OperationType.GET, roomPath);
        } catch (e) {
          onError?.(e instanceof Error ? e : new Error(String(e)));
        }
      }
    );
  }

  /** Isäntä käynnistää pelin (vähintään kaksi pelaajaa). */
  static async startPracticeRoom(roomCode: string): Promise<void> {
    const roomPath = `onlinePracticeRooms/${roomCode}`;
    try {
      await runTransaction(db, async (transaction) => {
        const ref = doc(db, 'onlinePracticeRooms', roomCode);
        const snap = await transaction.get(ref);
        if (!snap.exists()) throw new Error('Huonetta ei löytynyt');
        const data = snap.data() as OnlinePracticeRoom;
        transaction.update(ref, {
          status: 'playing',
          version: (data.version || 1) + 1,
          updatedAt: Date.now(),
          lastActionAt: serverTimestamp()
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /** Lähettää pelaajan oman uuden tilan (yksi tikka kerrallaan). Muiden pelaajien tilat eivät muutu. */
  static async submitPracticeState(roomCode: string, userId: string, state: DuelPlayerState): Promise<void> {
    const roomPath = `onlinePracticeRooms/${roomCode}`;
    try {
      const darts = state.game === 'halveit' ? state.rounds.length * 3 + state.currentDarts.length : state.darts.length;
      await updateDoc(doc(db, 'onlinePracticeRooms', roomCode), {
        [`states.${userId}`]: JSON.parse(JSON.stringify(state)),
        version: darts + 3,
        updatedAt: Date.now(),
        lastActionAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /**
   * Pelaaja poistuu harjoitushuoneesta: hänet poistetaan pelaajalistasta ja hänen tilansa poistetaan.
   * Jos muita ei ole enää paikalla, huone poistetaan kokonaan. Odotustilassa isäntä ei poistu tällä tavalla vaan poistaa huoneen.
   */
  static async leavePracticeRoom(roomCode: string, userId: string): Promise<void> {
    const roomPath = `onlinePracticeRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlinePracticeRooms', roomCode);
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return;
        const data = snap.data() as OnlinePracticeRoom;
        if (!data.connectedPlayers.some((p) => p.userId === userId)) return;
        if (othersGone(data, userId)) {
          transaction.delete(roomRef);
          return;
        }
        transaction.update(roomRef, {
          connectedPlayers: data.connectedPlayers.filter((p) => p.userId !== userId),
          [`states.${userId}`]: deleteField(),
          version: (data.version || 1) + 1,
          updatedAt: Date.now()
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /** [AI] Aikakatkaisu: poistaa kesken olevan pelaajan huoneesta, kun kukaan ei ole heittänyt 5 minuuttiin (säännöt valvovat). */
  static async removeIdlePracticePlayer(roomCode: string, victimId: string): Promise<void> {
    const roomPath = `onlinePracticeRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlinePracticeRooms', roomCode);
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return;
        const data = snap.data() as OnlinePracticeRoom;
        if (!data.connectedPlayers.some((p) => p.userId === victimId) || data.states[victimId]?.isFinished) return;
        transaction.update(roomRef, {
          connectedPlayers: data.connectedPlayers.filter((p) => p.userId !== victimId),
          [`states.${victimId}`]: deleteField(),
          version: (data.version || 1) + 1,
          updatedAt: Date.now()
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /**
   * [AI] Loppuun pelannut pelaaja sulkee näkymän: tulos jää muiden tulostaulukkoon. Viimeinen poistuja poistaa huoneen.
   */
  static async exitFinishedPracticeRoom(roomCode: string, userId: string): Promise<void> {
    const roomPath = `onlinePracticeRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlinePracticeRooms', roomCode);
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return;
        const data = snap.data() as OnlinePracticeRoom;
        if (!data.connectedPlayers.some((p) => p.userId === userId)) return;
        if (othersGone(data, userId)) {
          transaction.delete(roomRef);
          return;
        }
        if (data.leftIds?.includes(userId)) return;
        transaction.update(roomRef, {
          leftIds: [...(data.leftIds ?? []), userId],
          version: (data.version || 1) + 1,
          updatedAt: Date.now()
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  }

  /** Poistaa harjoitushuoneen (isäntä tai ylläpitäjä). */
  static async deletePracticeRoom(roomCode: string): Promise<void> {
    const roomPath = `onlinePracticeRooms/${roomCode}`;
    try {
      await deleteDoc(doc(db, 'onlinePracticeRooms', roomCode));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, roomPath);
    }
  }
}
