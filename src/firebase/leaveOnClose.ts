/**
 * @file Huoneesta poistuminen ilman Poistu-painiketta: sivunvaihto, välilehden sulkeminen tai uudelleenlataus.
 *
 * Firestore-kirjastoa ei voi käyttää sivun sulkeutuessa: sen transaktio vaatii edestakaisen haun, ja selain katkaisee
 * keskeneräiset pyynnöt. Siksi kirjoitus tehdään Firestoren REST-rajapinnalla `fetch(..., { keepalive: true })`
 * -pyyntönä, jonka selain lähettää loppuun sivun sulkeuduttuakin. Muutos lasketaan huoneen viimeisimmästä
 * tunnetusta tilasta; samat Firestore-säännöt kuin tavallisessa poistumisessa hylkäävät sen, jos tila on vanhentunut.
 */

import type { OnlineCricketRoom, OnlinePartyRoom, OnlinePracticeRoom, OnlineRoomData } from './roomTypes';

export type LobbyRoom =
  | { kind: 'x01'; room: OnlineRoomData }
  | { kind: 'cricket'; room: OnlineCricketRoom }
  | { kind: 'practice'; room: OnlinePracticeRoom }
  | { kind: 'party'; room: OnlinePartyRoom };

const COLLECTIONS = {
  x01: 'onlineRooms',
  cricket: 'onlineCricketRooms',
  practice: 'onlinePracticeRooms',
  party: 'onlinePartyRooms'
} as const;

/** Poistetaan koko huone tai päivitetään vain omaa osuutta. */
export type LobbyExit =
  | { type: 'delete'; collection: string; roomCode: string }
  | { type: 'update'; collection: string; roomCode: string; data: Record<string, unknown>; deletes: string[][] };

/**
 * Laskee huomaamattoman poistumisen muutoksen. Aulassa isäntä poistaa huoneen ja muut vain itsensä. Päättyneen
 * pelin huoneen isäntä poistaa, ja harjoituksessa oman pelinsä päättänyt merkitään poistuneeksi.
 * Palauttaa null, jos oma peli on kesken (poistuminen olisi luovutus) tai käyttäjä ei ole huoneessa.
 * `data` on päivitettävien kenttien polku pisteillä erotettuna, `deletes` poistettavien karttojen avainten polut.
 */
export function lobbyExit(target: LobbyRoom, userId: string, now = Date.now()): LobbyExit | null {
  const { room } = target;
  if (!room.connectedPlayers.some((p) => p.userId === userId)) return null;
  const collection = COLLECTIONS[target.kind];
  const roomCode = room.roomCode;
  const isHost = room.hostUserId === userId;

  if (room.status !== 'waiting') {
    if (target.kind === 'party' && room.status === 'playing') {
      // Pudonneen Killer-pelaajan poistuminen ei ole luovutus: hänet vain merkitään lähteneeksi.
      const { party, leftIds = [] } = target.room;
      if (!party?.out.includes(userId) || party.forfeitedPlayerIds.includes(userId) || leftIds.includes(userId)) return null;
      return { type: 'update', collection, roomCode, data: { leftIds: [...leftIds, userId], updatedAt: now }, deletes: [] };
    }
    if (target.kind !== 'practice') {
      return isHost && room.status === 'finished' ? { type: 'delete', collection, roomCode } : null;
    }
    const { states, leftIds = [], connectedPlayers } = target.room;
    if (!states[userId]?.isFinished) return null;
    const othersGone = connectedPlayers.every((p) => p.userId === userId || leftIds.includes(p.userId));
    if (othersGone || (isHost && connectedPlayers.every((p) => states[p.userId]?.isFinished))) {
      return { type: 'delete', collection, roomCode };
    }
    if (leftIds.includes(userId)) return null;
    const data = { leftIds: [...leftIds, userId], version: (room.version || 1) + 1, updatedAt: now };
    return { type: 'update', collection, roomCode, data, deletes: [] };
  }
  if (isHost) return { type: 'delete', collection, roomCode };

  const common = {
    connectedPlayers: room.connectedPlayers.filter((p) => p.userId !== userId),
    version: (room.version || 1) + 1,
    updatedAt: now
  };
  switch (target.kind) {
    case 'x01':
      return {
        type: 'update',
        collection,
        roomCode,
        data: { ...common, 'matchState.players': target.room.matchState.players.filter((p) => p.id !== userId) },
        deletes: ['playerScores', 'turnStartScore', 'legsWon', 'setsWon'].map((field) => ['matchState', field, userId])
      };
    case 'cricket':
      return {
        type: 'update',
        collection,
        roomCode,
        data: {
          ...common,
          'cricket.players': target.room.cricket.players.filter((p) => p.id !== userId),
          'cricket.updatedAt': now
        },
        deletes: [['cricket', 'marks', userId], ['cricket', 'points', userId]]
      };
    case 'practice':
      return { type: 'update', collection, roomCode, data: common, deletes: [['states', userId]] };
    case 'party': {
      const memberIds = target.room.memberIds.filter((id) => id !== userId);
      return { type: 'update', collection, roomCode, data: { ...common, memberIds }, deletes: [] };
    }
  }
}

/** Muuntaa JavaScript-arvon Firestoren REST-muotoon. Kokonaisluvut tallentuvat kokonaislukuina kuten kirjastossa. */
export function toFirestoreValue(value: unknown): Record<string, unknown> {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (typeof value === 'string') return { stringValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } };
  const fields: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (item !== undefined) fields[key] = toFirestoreValue(item);
  }
  return { mapValue: { fields } };
}

/** Kenttäpolku REST-muodossa. Jokainen osa lainataan, koska käyttäjätunnus voi alkaa numerolla. */
const fieldPath = (segments: string[]) => segments.map((s) => '`' + s.replace(/[`\\]/g, '\\$&') + '`').join('.');

/** Muodostaa REST-pyynnön osoitteen ja sisällön. */
export function lobbyExitRequest(
  exit: LobbyExit,
  base: string
): { url: string; method: 'DELETE' | 'PATCH'; body?: string } {
  const docUrl = `${base}/${exit.collection}/${encodeURIComponent(exit.roomCode)}`;
  if (exit.type === 'delete') return { url: docUrl, method: 'DELETE' };

  // Pisteillä erotettu avain (esim. 'matchState.players') on sisäkkäinen kenttä.
  const fields: Record<string, Record<string, unknown>> = {};
  const paths: string[] = [];
  for (const [key, value] of Object.entries(exit.data)) {
    const segments = key.split('.');
    paths.push(fieldPath(segments));
    let target = fields;
    for (const segment of segments.slice(0, -1)) {
      target[segment] ??= { mapValue: { fields: {} } };
      target = (target[segment].mapValue as { fields: Record<string, Record<string, unknown>> }).fields;
    }
    target[segments[segments.length - 1]] = toFirestoreValue(value);
  }
  // Polku, joka on päivityslistassa mutta puuttuu sisällöstä, poistetaan.
  paths.push(...exit.deletes.map(fieldPath));
  const query = [...paths.map((p) => `updateMask.fieldPaths=${encodeURIComponent(p)}`), 'currentDocument.exists=true'].join('&');
  return { url: `${docUrl}?${query}`, method: 'PATCH', body: JSON.stringify({ fields }) };
}

/** Lähettää poistumisen pyyntönä, jonka selain vie loppuun sivun sulkeuduttuakin. Ei odota vastausta. */
export function sendLobbyExit(exit: LobbyExit, base: string, idToken: string): void {
  const request = lobbyExitRequest(exit, base);
  void fetch(request.url, {
    method: request.method,
    keepalive: true,
    headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
    body: request.body
  }).catch(() => {});
}
