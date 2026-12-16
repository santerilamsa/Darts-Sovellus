/** @file x01-verkkohuoneet (kokoelma onlineRooms): luonti, liittyminen, heitot, kumoaminen ja luovutus. Kutsutaan FirestoreService-julkisivun kautta (service.ts). */

import {
  doc,
  setDoc,
  getDoc,
  onSnapshot,
  updateDoc,
  deleteDoc,
  deleteField,
  runTransaction,
  serverTimestamp
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { MatchState, UserProfile, DartThrow } from '../types/darts';
import { initializeMatch, processThrow } from '../engine/scoring';
import {
  hydrateMatch,
  restoreSnapshot,
  storedAfterThrow,
  undoSnapshot
} from '../engine/matchCompact';
import { forfeitX01 } from '../engine/forfeit';
import type { OnlineRoomData, RoomJoiner } from './roomTypes';

/** Huoneen tila sovelluksen käyttöön: legien vuorot palautetaan tiiviistä muodosta. */
const withTurns = (room: OnlineRoomData): OnlineRoomData => {
  if (!room.matchState) return room;
  const hydrated = { ...room, matchState: hydrateMatch(room.matchState) };
  return room.previousMatch ? { ...hydrated, previousMatch: hydrateMatch(room.previousMatch) } : hydrated;
};

export const x01Rooms = {
  /**
   * Creates an online multiplayer room
    @remarks Code provenance requires author verification. */
  async createRoom(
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
  },

  /**
   * [AI] Tarkistaa, onko huonekoodi vapaa (huonetta ei ole vielä olemassa).
   */
  async isRoomCodeFree(roomCode: string): Promise<boolean> {
    const roomPath = `onlineRooms/${roomCode}`;
    try {
      const snap = await getDoc(doc(db, 'onlineRooms', roomCode));
      if (snap.exists()) return false;
      // [AI] Koodi ei saa olla käytössä myöskään Cricket-huoneena, jotta liittyminen koodilla on yksiselitteinen.
      const cricketSnap = await getDoc(doc(db, 'onlineCricketRooms', roomCode));
      if (cricketSnap.exists()) return false;
      const practiceSnap = await getDoc(doc(db, 'onlinePracticeRooms', roomCode));
      if (practiceSnap.exists()) return false;
      const partySnap = await getDoc(doc(db, 'onlinePartyRooms', roomCode));
      return !partySnap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, roomPath);
    }
  },

  /**
   * [AI] Poistaa huoneen (säännöt sallivat vain isännälle tai ylläpitäjälle).
   */
  async deleteRoom(roomCode: string): Promise<void> {
    const roomPath = `onlineRooms/${roomCode}`;
    try {
      await deleteDoc(doc(db, 'onlineRooms', roomCode));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, roomPath);
    }
  },

  /**
   * Joins an existing room
    @remarks Code provenance requires author verification. */
  async joinRoom(roomCode: string, user: RoomJoiner): Promise<OnlineRoomData | null> {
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
  },

  /**
   * [AI] Liittynyt pelaaja poistuu odottavasta x01-huoneesta, jottei ottelua voi aloittaa häntä vastaan.
   * Palauttaa false, jos ottelu ehti alkaa (pelaaja on yhä mukana).
   */
  async leaveRoom(roomCode: string, userId: string): Promise<boolean> {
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
  },

  /**
   * Real-time room listener
    @remarks Code provenance requires author verification. */
  subscribeToRoom(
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
  },

  /**
   * Submits a dart throw inside an online room using a Firestore Transaction.
   * Prevents unauthorized scoring updates, race conditions, and duplicate throws.
    @remarks Code provenance requires author verification. */
  async submitDartToRoom(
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
  },

  /**
   * Kumoaa oman viimeisimmän heiton (tai summana syötetyn vuoron), jos kukaan muu ei ole heittänyt tai
   * luovuttanut sen jälkeen. Säännöt sallivat vain tallennetun tilan palauttamisen ja vain kerran.
   */
  async undoRoomThrow(roomCode: string, userId: string): Promise<void> {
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
  },

  /**
   * Updates match state inside an online room (e.g. host starts match)
    @remarks Code provenance requires author verification. */
  async updateRoomMatch(roomCode: string, matchState: MatchState): Promise<void> {
    const roomPath = `onlineRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlineRooms', roomCode);
      await updateDoc(roomRef, {
        matchState,
        status: matchState.isFinished ? 'finished' : 'playing',
        previousMatch: deleteField(),
        lastActionAt: serverTimestamp(),
        updatedAt: Date.now()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  },

  /**
   * Isäntä aloittaa päättyneen ottelun jälkeen uusinnan: huone palaa odotustilaan samoilla asetuksilla
   * isäntä ainoana pelaajana. Huoneessa vielä olevat pelaajat liittyvät takaisin automaattisesti (MultiplayerView).
   */
  async rematchRoom(roomCode: string, hostUserId: string): Promise<void> {
    const roomPath = `onlineRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlineRooms', roomCode);
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Huonetta ei löytynyt');
        const data = snap.data() as OnlineRoomData;
        // Toinen napautus tai jo aloitettu uusinta: ei tehdä mitään.
        if (data.status !== 'finished' || data.hostUserId !== hostUserId) return;
        const m = data.matchState;
        const host = m.players.find((p) => p.id === hostUserId);
        const hostRow = data.connectedPlayers.find((p) => p.userId === hostUserId);
        if (!host || !hostRow) throw new Error('Isäntä ei ole ottelussa');
        const fresh = initializeMatch(
          [{ id: host.id, name: host.name, isGuest: false, avatarColor: host.avatarColor }],
          m.mode,
          m.finishRule,
          m.setsToWin,
          m.legsToWin,
          'online',
          m.startRule
        );
        transaction.update(roomRef, {
          status: 'waiting',
          connectedPlayers: [hostRow],
          matchState: fresh,
          previousMatch: m,
          undo: deleteField(),
          version: (data.version || 1) + 1,
          updatedAt: Date.now()
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  },

  /**
   * [AI] Luovutus x01-verkko-ottelussa: pelaaja luovuttaa itse, tai vuorossa oleva pelaaja merkitään
   * luovuttaneeksi, kun hän ei ole heittänyt 5 minuuttiin (säännöt tarkistavat ajan palvelimen kellosta).
   * Palauttaa ottelun uuden tilan.
   */
  async forfeitRoomPlayer(roomCode: string, playerId: string): Promise<MatchState> {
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
  },
};
