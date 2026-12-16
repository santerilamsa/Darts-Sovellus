/** @file Verkkoseurapelihuoneet (Killer ja Shanghai, kokoelma onlinePartyRooms). Kutsutaan FirestoreService-julkisivun
 * kautta (service.ts). */

import {
  arrayUnion,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { UserProfile } from '../types/darts';
import { createOnlineParty, forfeitParty, isPartyFinished, OnlinePartyState, PartyKind } from '../engine/onlineParty';
import type { OnlinePartyRoom, RoomJoiner } from './roomTypes';

const COLLECTION = 'onlinePartyRooms';

// Pelin tunnus vaihtuu jokaisessa uusinnassa, joten siitä muut pelaajat tunnistavat uusinnan.
const newGameId = () => `party_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

export const partyRooms = {
  /** Luo seurapelihuoneen isännälle. */
  async createPartyRoom(roomCode: string, hostUser: UserProfile, game: PartyKind): Promise<OnlinePartyRoom> {
    const roomPath = `${COLLECTION}/${roomCode}`;
    try {
      const name = hostUser.nickname || hostUser.firstName;
      const room: OnlinePartyRoom = {
        roomCode,
        hostUserId: hostUser.id,
        hostName: name,
        game,
        gameId: newGameId(),
        status: 'waiting',
        version: 1,
        connectedPlayers: [{ userId: hostUser.id, name, avatarColor: hostUser.avatarColor || '#00C896', isHost: true }],
        memberIds: [hostUser.id],
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      await setDoc(doc(db, COLLECTION, roomCode), room);
      return room;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, roomPath);
    }
  },

  /** Liittyy seurapelihuoneeseen. Palauttaa null, jos huonetta ei ole. */
  async joinPartyRoom(roomCode: string, user: RoomJoiner): Promise<OnlinePartyRoom | null> {
    const roomPath = `${COLLECTION}/${roomCode}`;
    try {
      const roomRef = doc(db, COLLECTION, roomCode);
      return await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return null;
        const data = snap.data() as OnlinePartyRoom;
        if (data.memberIds.includes(user.id)) return data;
        if (data.status !== 'waiting') {
          throw new Error('Peli on jo alkanut, huoneeseen ei voi enää liittyä. / The game has already started.');
        }
        if (data.memberIds.length >= 6) {
          throw new Error('Room is full (maximum 6 players).');
        }
        const update = {
          connectedPlayers: [
            ...data.connectedPlayers,
            { userId: user.id, name: user.nickname || user.firstName, avatarColor: user.avatarColor || '#00C896', isHost: false }
          ],
          memberIds: [...data.memberIds, user.id],
          version: data.version + 1,
          updatedAt: Date.now()
        };
        transaction.update(roomRef, update);
        return { ...data, ...update };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  },

  /** Poistuminen odottavasta huoneesta. Palauttaa false, jos peli ehti alkaa. */
  async leavePartyRoom(roomCode: string, userId: string): Promise<boolean> {
    const roomPath = `${COLLECTION}/${roomCode}`;
    try {
      const roomRef = doc(db, COLLECTION, roomCode);
      return await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) return true;
        const data = snap.data() as OnlinePartyRoom;
        if (!data.memberIds.includes(userId)) return true;
        if (data.status !== 'waiting') return false;
        transaction.update(roomRef, {
          connectedPlayers: data.connectedPlayers.filter((p) => p.userId !== userId),
          memberIds: data.memberIds.filter((id) => id !== userId),
          version: data.version + 1,
          updatedAt: Date.now()
        });
        return true;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  },

  /** Isäntä käynnistää pelin (vähintään kaksi pelaajaa). startedAt on palvelimen aika (Killer-numerot). */
  async startPartyRoom(roomCode: string): Promise<void> {
    const roomPath = `${COLLECTION}/${roomCode}`;
    try {
      await runTransaction(db, async (transaction) => {
        const ref = doc(db, COLLECTION, roomCode);
        const snap = await transaction.get(ref);
        if (!snap.exists()) throw new Error('Huonetta ei löytynyt');
        const data = snap.data() as OnlinePartyRoom;
        transaction.update(ref, {
          status: 'playing',
          party: createOnlineParty(data.game, data.memberIds),
          startedAt: serverTimestamp(),
          lastActionAt: serverTimestamp(),
          version: data.version + 1,
          updatedAt: Date.now()
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  },

  /**
   * Lähettää yhden tikan jälkeisen pelitaulun. Ei transaktiota: oma tikka näkyy heti, ja säännöt hylkäävät
   * vanhentuneesta tilasta lasketun taulun.
   */
  async submitPartyState(roomCode: string, party: OnlinePartyState, version: number): Promise<void> {
    const roomPath = `${COLLECTION}/${roomCode}`;
    try {
      await updateDoc(doc(db, COLLECTION, roomCode), {
        party,
        status: isPartyFinished(party) ? 'finished' : 'playing',
        version,
        lastActionAt: serverTimestamp(),
        updatedAt: Date.now()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  },

  /** Luovutus: pelaaja itse, tai 5 minuuttia heittämättä ollut vuorossa oleva pelaaja toisen merkitsemänä. */
  async forfeitPartyPlayer(roomCode: string, playerId: string): Promise<void> {
    const roomPath = `${COLLECTION}/${roomCode}`;
    try {
      const roomRef = doc(db, COLLECTION, roomCode);
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Huonetta ei löytynyt');
        const data = snap.data() as OnlinePartyRoom;
        if (data.status !== 'playing' || !data.party) return;
        const next = forfeitParty(data.party, playerId);
        if (next === data.party) return;
        transaction.update(roomRef, {
          party: next,
          status: isPartyFinished(next) ? 'finished' : 'playing',
          version: data.version + 1,
          lastActionAt: serverTimestamp(),
          updatedAt: Date.now()
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  },

  /**
   * Pelistä pudonnut pelaaja sulkee näkymän. Tämä ei ole luovutus: merkintää tarvitaan vain, jotta muut voivat
   * siivota huoneen, jos isäntä on lähtenyt ennen pelin päättymistä.
   */
  async markLeftPartyRoom(roomCode: string, userId: string): Promise<void> {
    const roomPath = `${COLLECTION}/${roomCode}`;
    try {
      await updateDoc(doc(db, COLLECTION, roomCode), { leftIds: arrayUnion(userId), updatedAt: Date.now() });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  },

  /** Uusinta päättyneen pelin jälkeen: huone palaa odotustilaan samalla pelillä. */
  async rematchPartyRoom(roomCode: string, hostUserId: string): Promise<void> {
    const roomPath = `${COLLECTION}/${roomCode}`;
    try {
      const roomRef = doc(db, COLLECTION, roomCode);
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(roomRef);
        if (!snap.exists()) throw new Error('Huonetta ei löytynyt');
        const data = snap.data() as OnlinePartyRoom;
        if (data.status !== 'finished' || data.hostUserId !== hostUserId) return;
        const hostRow = data.connectedPlayers.find((p) => p.userId === hostUserId);
        if (!hostRow) throw new Error('Isäntä ei ole pelissä');
        transaction.update(roomRef, {
          status: 'waiting',
          gameId: newGameId(),
          connectedPlayers: [hostRow],
          memberIds: [hostUserId],
          party: deleteField(),
          startedAt: deleteField(),
          leftIds: deleteField(),
          version: data.version + 1,
          updatedAt: Date.now()
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, roomPath);
    }
  },

  /** Kuuntelee seurapelihuonetta reaaliajassa. */
  subscribeToPartyRoom(
    roomCode: string,
    onUpdate: (room: OnlinePartyRoom) => void,
    onDeleted?: () => void,
    onError?: (error: Error) => void
  ): () => void {
    const roomPath = `${COLLECTION}/${roomCode}`;
    return onSnapshot(
      doc(db, COLLECTION, roomCode),
      (docSnap) => {
        if (docSnap.exists()) {
          // 'estimate': oman kirjoituksen aikaleima näkyy heti eikä välillä puutu (Killer-numerot ja aikakatkaisu).
          onUpdate(docSnap.data({ serverTimestamps: 'estimate' }) as OnlinePartyRoom);
        } else {
          onDeleted?.();
        }
      },
      (error) => {
        // Kuuntelijan virhe ei saa heittää poikkeusta (näkymä jäätyisi): kirjataan ja ilmoitetaan UI:lle.
        try {
          handleFirestoreError(error, OperationType.GET, roomPath);
        } catch (e) {
          onError?.(e instanceof Error ? e : new Error(String(e)));
        }
      }
    );
  },

  /** Poistaa huoneen (isäntä tai ylläpitäjä; lähteneen isännän päättyneen huoneen kuka tahansa pelaaja). */
  async deletePartyRoom(roomCode: string): Promise<void> {
    const roomPath = `${COLLECTION}/${roomCode}`;
    try {
      await deleteDoc(doc(db, COLLECTION, roomCode));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, roomPath);
    }
  }
};
