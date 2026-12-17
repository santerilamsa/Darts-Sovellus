/** @file Yksi sisäänkäynti kaikkiin Firestore-toimintoihin. Toteutus on jaettu aihekohtaisiin tiedostoihin:
 * userData (profiilit, ottelut, tulostaulu), trainingData (harjoituspelit), x01Rooms, cricketRooms, practiceRooms ja partyRooms (verkkohuoneet) sekä spectateRooms (katsojatila). */

import { userData } from './userData';
import { x01Rooms } from './x01Rooms';
import { cricketRooms } from './cricketRooms';
import { practiceRooms } from './practiceRooms';
import { spectateRooms } from './spectateRooms';
import { partyRooms } from './partyRooms';
import { trainingData } from './trainingData';

export type { SpectatedRoom } from './spectateRooms';
export type { OnlineRoomData, OnlineCricketRoom, OnlinePracticeRoom, OnlinePartyRoom, RoomJoiner } from './roomTypes';

export const FirestoreService = { ...userData, ...trainingData, ...x01Rooms, ...cricketRooms, ...practiceRooms, ...partyRooms, ...spectateRooms };
