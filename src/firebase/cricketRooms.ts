/** @file Verkko-Cricket-huoneet (kokoelma onlineCricketRooms). Kutsutaan FirestoreService-julkisivun kautta (service.ts). */

import {
  doc,
  setDoc,
  onSnapshot,
  updateDoc,
  deleteDoc,
  deleteField,
  runTransaction,
  serverTimestamp
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { UserProfile, CricketState } from '../types/darts';
import { createCricket } from '../engine/cricket';
import { forfeitCricket } from '../engine/forfeit';
import type { OnlineCricketRoom, RoomJoiner } from './roomTypes';

export const cricketRooms = {
  // ---------------------------------------------------------------------------
  // [AI] Verkko-Cricket: huoneet tallennetaan omaan kokoelmaansa (onlineCricketRooms).
  // ---------------------------------------------------------------------------

  /** Luo Cricket-huoneen isännälle (huoneessa on aluksi vain isäntä). */
  async createCricketRoom(roomCode: string, hostUser: UserProfile, initial: CricketState): Promise<void> {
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
  },

  /** Liittyy Cricket-huoneeseen. Palauttaa null, jos huonetta ei ole. */
  async joinCricketRoom(roomCode: string, user: RoomJoiner): Promise<OnlineCricketRoom | null> {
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
  },

  /** [AI] Poistuminen odottavasta Cricket-huoneesta (ks. leaveRoom). */
  async leaveCricketRoom(roomCode: string, userId: string): Promise<boolean> {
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
  },

  /** Uusinta päättyneen pelin jälkeen (ks. rematchRoom): huone palaa odotustilaan samalla Cricket-muunnelmalla. */
  async rematchCricketRoom(roomCode: string, hostUserId: string): Promise<void> {
    const roomPath = `onlineCricketRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlineCricketRooms', roomCode);
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Huonetta ei löytynyt');
        const data = snap.data() as OnlineCricketRoom;
        if (data.status !== 'finished' || data.hostUserId !== hostUserId) return;
        const host = data.cricket.players.find((p) => p.id === hostUserId);
        const hostRow = data.connectedPlayers.find((p) => p.userId === hostUserId);
        if (!host || !hostRow) throw new Error('Isäntä ei ole pelissä');
        const fresh = createCricket(
          [{ id: host.id, name: host.name, isGuest: false, avatarColor: host.avatarColor }],
          Date.now(),
          undefined,
          data.cricket.variant
        );
        transaction.update(roomRef, {
          status: 'waiting',
          connectedPlayers: [hostRow],
          // Firestore ei hyväksy undefined-arvoja.
          cricket: JSON.parse(JSON.stringify(fresh)),
          previousCricket: data.cricket,
          version: (data.version || 1) + 1,
          updatedAt: Date.now()
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  },

  /** Kuuntelee Cricket-huonetta reaaliajassa. */
  subscribeToCricketRoom(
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
  },

  /** Isäntä käynnistää Cricket-pelin (vähintään kaksi pelaajaa). */
  async startCricketRoom(roomCode: string): Promise<void> {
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
          previousCricket: deleteField(),
          version: (data.version || 1) + 1,
          lastActionAt: serverTimestamp(),
          updatedAt: Date.now()
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  },

  /** Lähettää uuden Cricket-tilan (yksi tikka tai vuoron päättäminen kerrallaan). */
  async submitCricketState(roomCode: string, cricket: CricketState): Promise<void> {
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
  },

  /** [AI] Luovutus verkko-Cricketissä (ks. forfeitRoomPlayer). Palauttaa pelin uuden tilan. */
  async forfeitCricketPlayer(roomCode: string, playerId: string): Promise<CricketState> {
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
  },

  /** Poistaa Cricket-huoneen (isäntä tai ylläpitäjä). */
  async deleteCricketRoom(roomCode: string): Promise<void> {
    const roomPath = `onlineCricketRooms/${roomCode}`;
    try {
      await deleteDoc(doc(db, 'onlineCricketRooms', roomCode));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, roomPath);
    }
  },
};
