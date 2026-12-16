/** @file Verkkohuoneiden dokumenttien tyypit. */

import { Timestamp } from 'firebase/firestore';
import { MatchState, CricketState, UserProfile } from '../types/darts';
import { UndoSnapshot } from '../engine/matchCompact';
import { DuelGame, DuelPlayerState } from '../engine/practiceDuel';
import type { OnlinePartyState, PartyKind } from '../engine/onlineParty';

/** Liittyjän tiedot huoneeseen: uusinnassa ne otetaan pelaajan omalta riviltä, joten koko profiilia ei tarvita. */
export type RoomJoiner = Pick<UserProfile, 'id' | 'nickname' | 'firstName' | 'avatarColor'>;

export interface OnlineRoomData {
  // Tila ennen viimeisintä heittoa. Vain heittäjä (by) voi palauttaa sen, kunnes seuraava heitto tai luovutus
  // korvaa sen. Summana syötetyssä vuorossa tila on vuoron alusta, joten koko vuoro kumoutuu kerralla.
  undo?: UndoSnapshot;
  roomCode: string;
  hostUserId: string;
  hostName: string;
  matchState: MatchState;
  // Uusinnan aulassa säilytetään päättynyt ottelu, jotta myös sen päättymisen päivityksen ohittanut pelaaja saa
  // sen historiaansa. Poistetaan, kun uusi ottelu käynnistetään.
  previousMatch?: MatchState;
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

/** [AI] Verkko-Cricket-huone (oma kokoelma onlineCricketRooms, omat säännöt). */
export interface OnlineCricketRoom {
  roomCode: string;
  hostUserId: string;
  hostName: string;
  cricket: CricketState;
  // Kuten OnlineRoomData.previousMatch.
  previousCricket?: CricketState;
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

/** Verkkoseurapelihuone (Killer tai Shanghai, kokoelma onlinePartyRooms). */
export interface OnlinePartyRoom {
  roomCode: string;
  hostUserId: string;
  hostName: string;
  game: PartyKind;
  // Vaihtuu uusinnassa.
  gameId: string;
  status: 'waiting' | 'playing' | 'finished';
  version: number;
  connectedPlayers: {
    userId: string;
    name: string;
    avatarColor: string;
    isHost: boolean;
  }[];
  // Pelaajien tunnukset liittymisjärjestyksessä (sama järjestys kuin connectedPlayers): pelin vuorojärjestys.
  memberIds: string[];
  // Puuttuu aulassa.
  party?: OnlinePartyState;
  // Palvelimen aika pelin alusta; Killerin numerot lasketaan tästä.
  startedAt?: Timestamp | null;
  // Palvelimen aika viimeisimmästä pelitoiminnosta (ks. OnlineRoomData.lastActionAt).
  lastActionAt?: Timestamp | null;
  // Pelistä pudonneet, jotka ovat sulkeneet näkymän.
  leftIds?: string[];
  createdAt: number;
  updatedAt: number;
}
