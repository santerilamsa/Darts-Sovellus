/** @file Verkkoharjoitushuoneet (Halve-It, Around the Clock; kokoelma onlinePracticeRooms). Kutsutaan FirestoreService-julkisivun kautta (service.ts). */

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
import { UserProfile } from '../types/darts';
import { createDuelState, DuelGame, DuelPlayerState } from '../engine/practiceDuel';
import type { OnlinePracticeRoom, RoomJoiner } from './roomTypes';

/** [AI] Onko jokainen muu pelaaja jo sulkenut näkymän (tai huoneessa ei ole muita)? */
const othersGone = (room: OnlinePracticeRoom, userId: string) =>
  room.connectedPlayers.every((p) => p.userId === userId || !!room.leftIds?.includes(p.userId));

export const practiceRooms = {
  // ---------------------------------------------------------------------------
  // [AI] Verkkoharjoitus (Halve-It, Around the Clock): oma kokoelma onlinePracticeRooms.
  // Kaikki pelaajat heittävät samaa peliä omassa tahdissaan; jokainen kirjoittaa vain oman tilansa.
  // ---------------------------------------------------------------------------

  /** Luo harjoitushuoneen isännälle. */
  async createPracticeRoom(roomCode: string, hostUser: UserProfile, game: DuelGame): Promise<OnlinePracticeRoom> {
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
  },

  /** Liittyy harjoitushuoneeseen. Palauttaa null, jos huonetta ei ole. */
  async joinPracticeRoom(roomCode: string, user: RoomJoiner): Promise<OnlinePracticeRoom | null> {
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
  },

  /** Kuuntelee harjoitushuonetta reaaliajassa. */
  subscribeToPracticeRoom(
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
  },

  /** Isäntä käynnistää pelin (vähintään kaksi pelaajaa). */
  async startPracticeRoom(roomCode: string): Promise<void> {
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
  },

  /** Lähettää pelaajan oman uuden tilan (yksi tikka kerrallaan). Muiden pelaajien tilat eivät muutu. */
  async submitPracticeState(roomCode: string, userId: string, state: DuelPlayerState): Promise<void> {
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
  },

  /**
   * Pelaaja poistuu harjoitushuoneesta: hänet poistetaan pelaajalistasta ja hänen tilansa poistetaan.
   * Jos muita ei ole enää paikalla, huone poistetaan kokonaan. Odotustilassa isäntä ei poistu tällä tavalla vaan poistaa huoneen.
   */
  async leavePracticeRoom(roomCode: string, userId: string): Promise<void> {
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
  },

  /** [AI] Aikakatkaisu: poistaa kesken olevan pelaajan huoneesta, kun kukaan ei ole heittänyt 5 minuuttiin (säännöt valvovat). */
  async removeIdlePracticePlayer(roomCode: string, victimId: string): Promise<void> {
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
  },

  /**
   * [AI] Loppuun pelannut pelaaja sulkee näkymän: tulos jää muiden tulostaulukkoon. Viimeinen poistuja poistaa huoneen.
   */
  async exitFinishedPracticeRoom(roomCode: string, userId: string): Promise<void> {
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
  },

  /**
   * Uusinta, kun kaikki huoneessa olevat ovat pelanneet loppuun: huone palaa odotustilaan samalla pelillä
   * isäntä ainoana pelaajana. Näkymän jo sulkeneet (leftIds) eivät palaa; muut liittyvät automaattisesti.
   */
  async rematchPracticeRoom(roomCode: string, hostUserId: string): Promise<void> {
    const roomPath = `onlinePracticeRooms/${roomCode}`;
    try {
      const roomRef = doc(db, 'onlinePracticeRooms', roomCode);
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Huonetta ei löytynyt');
        const data = snap.data() as OnlinePracticeRoom;
        if (data.status !== 'playing' || data.hostUserId !== hostUserId) return;
        const hostRow = data.connectedPlayers.find((p) => p.userId === hostUserId);
        if (!hostRow) throw new Error('Isäntä ei ole huoneessa');
        if (!data.connectedPlayers.every((p) => data.states[p.userId]?.isFinished)) {
          throw new Error('Kaikki eivät ole vielä pelanneet loppuun');
        }
        const states = { [hostUserId]: createDuelState(data.game, hostUserId, hostRow.name) };
        transaction.update(roomRef, {
          status: 'waiting',
          connectedPlayers: [hostRow],
          states: JSON.parse(JSON.stringify(states)),
          leftIds: deleteField(),
          version: (data.version || 1) + 1,
          updatedAt: Date.now()
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  },

  /** Poistaa harjoitushuoneen (isäntä tai ylläpitäjä). */
  async deletePracticeRoom(roomCode: string): Promise<void> {
    const roomPath = `onlinePracticeRooms/${roomCode}`;
    try {
      await deleteDoc(doc(db, 'onlinePracticeRooms', roomCode));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, roomPath);
    }
  },
};
