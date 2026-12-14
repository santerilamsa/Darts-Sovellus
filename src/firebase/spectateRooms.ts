/** @file Katsojatila: huoneen haku koodilla kaikista kolmesta huonekokoelmasta. Katsoja vain lukee, eikä mitään kirjoiteta. */

import { doc, getDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { hydrateMatch } from '../engine/matchCompact';
import type { OnlineCricketRoom, OnlinePracticeRoom, OnlineRoomData } from './roomTypes';

/** Katsottava huone ja sen tyyppi. */
export type SpectatedRoom =
  | { kind: 'x01'; room: OnlineRoomData }
  | { kind: 'cricket'; room: OnlineCricketRoom }
  | { kind: 'practice'; room: OnlinePracticeRoom };

export const spectateRooms = {
  /** Etsii huoneen koodilla. Palauttaa null, jos huonetta ei ole missään kokoelmassa. */
  async findRoomToSpectate(roomCode: string): Promise<SpectatedRoom | null> {
    try {
      const [x01, cricket, practice] = await Promise.all([
        getDoc(doc(db, 'onlineRooms', roomCode)),
        getDoc(doc(db, 'onlineCricketRooms', roomCode)),
        getDoc(doc(db, 'onlinePracticeRooms', roomCode))
      ]);
      if (x01.exists()) {
        const room = x01.data() as OnlineRoomData;
        return { kind: 'x01', room: room.matchState ? { ...room, matchState: hydrateMatch(room.matchState) } : room };
      }
      if (cricket.exists()) return { kind: 'cricket', room: cricket.data() as OnlineCricketRoom };
      if (practice.exists()) return { kind: 'practice', room: practice.data() as OnlinePracticeRoom };
      return null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `rooms/${roomCode}`);
    }
  }
};
