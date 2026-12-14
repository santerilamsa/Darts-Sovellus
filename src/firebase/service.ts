/** @file Yksi sisäänkäynti kaikkiin Firestore-toimintoihin. Toteutus on jaettu aihekohtaisiin tiedostoihin:
 * userData (profiilit, ottelut, tulostaulu), x01Rooms, cricketRooms ja practiceRooms (verkkohuoneet) sekä spectateRooms (katsojatila). */

import { userData } from './userData';
import { x01Rooms } from './x01Rooms';
import { cricketRooms } from './cricketRooms';
import { practiceRooms } from './practiceRooms';
import { spectateRooms } from './spectateRooms';

export type { SpectatedRoom } from './spectateRooms';
export type { OnlineRoomData, OnlineCricketRoom, OnlinePracticeRoom, RoomJoiner } from './roomTypes';

export const FirestoreService = { ...userData, ...x01Rooms, ...cricketRooms, ...practiceRooms, ...spectateRooms };
