// Yksikkötestit aulasta poistumiselle välilehden sulkeutuessa (ajetaan npm test -komennolla).
import { lobbyExit, lobbyExitRequest, toFirestoreValue } from './leaveOnClose';
import type { OnlineCricketRoom, OnlinePartyRoom, OnlinePracticeRoom, OnlineRoomData } from './roomTypes';

export function runLeaveOnCloseTests() {
  const results: { name: string; passed: boolean }[] = [];
  const check = (name: string, passed: boolean) => results.push({ name, passed });
  const player = (userId: string, isHost = false) => ({ userId, name: userId, avatarColor: '#fff', isHost });
  const base = 'https://firestore.test/documents';

  const x01 = {
    roomCode: 'DART-ABC',
    hostUserId: 'host',
    hostName: 'host',
    status: 'waiting',
    version: 3,
    connectedPlayers: [player('host', true), player('7guest')],
    matchState: {
      players: [{ id: 'host', name: 'host', isGuest: false, avatarColor: '#fff' }, { id: '7guest', name: '7guest', isGuest: false, avatarColor: '#fff' }],
      playerScores: { host: 501, '7guest': 501 }
    },
    createdAt: 1,
    updatedAt: 1
  } as unknown as OnlineRoomData;

  const exit = lobbyExit({ kind: 'x01', room: x01 }, '7guest', 1000);
  check('liittynyt pelaaja poistaa itsensä', exit?.type === 'update' && exit.collection === 'onlineRooms');
  if (exit?.type === 'update') {
    const players = exit.data.connectedPlayers as { userId: string }[];
    check('pelaajalistasta puuttuu vain poistuja', players.length === 1 && players[0].userId === 'host');
    check('versio kasvaa', exit.data.version === 4 && exit.data.updatedAt === 1000);
    check('omat pisteet poistetaan', exit.deletes.some((d) => d.join('.') === 'matchState.playerScores.7guest'));
    const req = lobbyExitRequest(exit, base);
    const paths = req.url.split('?')[1].split('&').map((p) => decodeURIComponent(p.replace('updateMask.fieldPaths=', '')));
    check('PATCH huoneen osoitteeseen', req.method === 'PATCH' && req.url.startsWith(`${base}/onlineRooms/DART-ABC?`));
    check('kenttäpolut lainataan (numerolla alkava tunnus)', paths.includes('`matchState`.`playerScores`.`7guest`'));
    check('dokumentin on oltava olemassa', paths.includes('currentDocument.exists=true'));
    const body = JSON.parse(req.body!);
    check(
      'sisäkkäinen pelaajalista sisällössä',
      body.fields.matchState.mapValue.fields.players.arrayValue.values.length === 1 && !('playerScores' in body.fields.matchState.mapValue.fields)
    );
  }

  check('isäntä poistaa odottavan huoneen', lobbyExit({ kind: 'x01', room: x01 }, 'host')?.type === 'delete');
  check('alkanut peli ei muutu', lobbyExit({ kind: 'x01', room: { ...x01, status: 'playing' } }, '7guest') === null);
  check('huoneen ulkopuolinen ei muuta mitään', lobbyExit({ kind: 'x01', room: x01 }, 'muu') === null);

  const cricket = {
    roomCode: 'CR-1', hostUserId: 'host', hostName: 'host', status: 'waiting', version: 1,
    connectedPlayers: [player('host', true), player('b')],
    cricket: { players: [{ id: 'host' }, { id: 'b' }], marks: {}, points: {} },
    createdAt: 1, updatedAt: 1
  } as unknown as OnlineCricketRoom;
  const crExit = lobbyExit({ kind: 'cricket', room: cricket }, 'b', 5);
  check(
    'Cricket: pelaaja, merkit ja pisteet poistuvat',
    crExit?.type === 'update' &&
      (crExit.data['cricket.players'] as unknown[]).length === 1 &&
      crExit.data['cricket.updatedAt'] === 5 &&
      crExit.deletes.length === 2
  );

  const practice = {
    roomCode: 'PR-1', hostUserId: 'host', hostName: 'host', game: 'atc', status: 'waiting',
    connectedPlayers: [player('host', true), player('b')], states: {}, createdAt: 1, updatedAt: 1
  } as unknown as OnlinePracticeRoom;
  const prExit = lobbyExit({ kind: 'practice', room: practice }, 'b');
  check('Harjoitus: oma tila poistetaan', prExit?.type === 'update' && prExit.deletes[0].join('.') === 'states.b');
  check('Harjoitus: isäntä poistaa huoneen', lobbyExit({ kind: 'practice', room: practice }, 'host')?.type === 'delete');

  const finished = { ...x01, status: 'finished' as const };
  check('isäntä poistaa päättyneen huoneen', lobbyExit({ kind: 'x01', room: finished }, 'host')?.type === 'delete');
  check('muut eivät muuta päättynyttä huonetta', lobbyExit({ kind: 'x01', room: finished }, '7guest') === null);

  const playing = (hostDone: boolean, bDone: boolean, leftIds: string[] = []) =>
    ({
      ...practice,
      status: 'playing',
      version: 4,
      states: { host: { isFinished: hostDone }, b: { isFinished: bDone } },
      leftIds
    }) as unknown as OnlinePracticeRoom;
  const prLeave = (room: OnlinePracticeRoom, userId: string) => lobbyExit({ kind: 'practice', room }, userId, 7);
  check('Harjoitus: kesken oleva oma peli ei muutu', prLeave(playing(false, true), 'host') === null);
  const gone = prLeave(playing(true, false), 'host');
  check(
    'Harjoitus: valmis isäntä merkitään poistuneeksi, kun muut pelaavat',
    gone?.type === 'update' && (gone.data.leftIds as string[]).join() === 'host' && gone.data.version === 5 && gone.deletes.length === 0
  );
  check('Harjoitus: kaikkien valmistuttua isäntä poistaa huoneen', prLeave(playing(true, true), 'host')?.type === 'delete');
  check('Harjoitus: viimeinen poistuja poistaa huoneen', prLeave(playing(true, true, ['host']), 'b')?.type === 'delete');
  check('Harjoitus: poistuneeksi merkittyä ei merkitä uudelleen', prLeave(playing(true, false, ['host']), 'host') === null);

  const party = {
    roomCode: 'PA-1', hostUserId: 'host', game: 'killer', status: 'waiting', version: 2,
    connectedPlayers: [player('host', true), player('b')], memberIds: ['host', 'b']
  } as unknown as OnlinePartyRoom;
  const paExit = lobbyExit({ kind: 'party', room: party }, 'b', 9);
  check(
    'Seurapeli: pelaaja ja tunnus poistuvat aulasta',
    paExit?.type === 'update' && paExit.collection === 'onlinePartyRooms' &&
      (paExit.data.memberIds as string[]).join() === 'host' && (paExit.data.connectedPlayers as unknown[]).length === 1
  );
  const running = (out: string[], forfeitedPlayerIds: string[] = [], leftIds?: string[]) =>
    ({ ...party, status: 'playing', party: { out, forfeitedPlayerIds }, leftIds }) as unknown as OnlinePartyRoom;
  const paLeave = (room: OnlinePartyRoom) => lobbyExit({ kind: 'party', room }, 'b', 9);
  const paGone = paLeave(running(['b']));
  check('Seurapeli: pudonnut merkitään lähteneeksi', paGone?.type === 'update' && (paGone.data.leftIds as string[]).join() === 'b');
  check('Seurapeli: mukana oleva peli ei muutu', paLeave(running([])) === null);
  check('Seurapeli: luovuttanutta tai jo lähtenyttä ei merkitä', paLeave(running(['b'], ['b'])) === null && paLeave(running(['b'], [], ['b'])) === null);

  check('kokonaisluku', JSON.stringify(toFirestoreValue(5)) === '{"integerValue":"5"}');
  check('desimaaliluku', JSON.stringify(toFirestoreValue(1.5)) === '{"doubleValue":1.5}');
  check('undefined jätetään pois', JSON.stringify(toFirestoreValue({ a: undefined, b: true })) === '{"mapValue":{"fields":{"b":{"booleanValue":true}}}}');

  return { allPassed: results.every((r) => r.passed), results };
}
