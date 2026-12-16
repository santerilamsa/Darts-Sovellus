/** @file Verkkoseurapelihuone (Killer tai Shanghai): odotushuone ja synkronoitu peli. */

import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, LogOut, Play, ShieldAlert } from 'lucide-react';
import { FirestoreService, OnlinePartyRoom as RoomData } from '../../firebase/service';
import {
  isPartyFinished,
  onlineKillerThrow,
  onlineShanghaiThrow,
  OnlinePartyState,
  partyActiveId
} from '../../engine/onlineParty';
import { shouldJoinRematch } from '../../engine/rematch';
import { OnlinePartyBoard, partyPlayers } from './OnlinePartyBoard';
import { ForfeitBar, ForfeitConfirm } from './ForfeitControls';
import { RematchControls } from './RematchControls';
import { InviteLinkButton } from './InviteLinkButton';
import { useLeaveLobbyOnClose } from './useLeaveLobbyOnClose';

interface OnlinePartyRoomProps {
  initialRoom: RoomData;
  userId: string;
  language?: 'fi' | 'en';
  // Poistutaan huoneesta takaisin verkkopelin valikkoon (message = ilmoitus, esim. isäntä sulki huoneen).
  onExit: (message?: string) => void;
}

const rematchView = (r: RoomData) => ({ status: r.status, gameId: r.gameId, memberIds: r.memberIds });

/** Onko isäntä lähtenyt kesken pelin (luovuttanut tai pudottuaan poistunut): silloin uusintaa ei tule. */
const hostGone = (r: RoomData) =>
  !!r.party?.forfeitedPlayerIds.includes(r.hostUserId) || !!r.leftIds?.includes(r.hostUserId);

export const OnlinePartyRoom: React.FC<OnlinePartyRoomProps> = ({ initialRoom, userId, language = 'fi', onExit }) => {
  const isFi = language === 'fi';
  const [room, setRoom] = useState<RoomData>(initialRoom);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmForfeit, setConfirmForfeit] = useState(false);
  const [isForfeiting, setIsForfeiting] = useState(false);

  // Ref pitää uusimman tilan kuuntelijan ja nopeiden peräkkäisten tikkojen käyttöön.
  const roomRef = useRef(room);
  roomRef.current = room;
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;
  // Huoneesta on jo poistuttu: näkymän sulkeutuessa ei tehdä poistumista toiseen kertaan.
  const exitedRef = useRef(false);
  const exit = (message?: string) => {
    exitedRef.current = true;
    onExitRef.current(message);
  };

  const isHost = room.hostUserId === userId;
  const gameName = room.game === 'killer' ? 'Killer' : 'Shanghai';

  useEffect(() => {
    const unsubscribe = FirestoreService.subscribeToPartyRoom(
      initialRoom.roomCode,
      (updated) => {
        if (exitedRef.current) return;
        const previous = roomRef.current;
        roomRef.current = updated;
        setRoom(updated);
        // Isäntä aloitti uusinnan: tulosnäkymässä vielä oleva pelaaja liittyy takaisin omilla tiedoillaan.
        const myRow = previous.connectedPlayers.find((p) => p.userId === userId);
        if (myRow && shouldJoinRematch(rematchView(previous), rematchView(updated), userId)) {
          FirestoreService.joinPartyRoom(updated.roomCode, {
            id: userId,
            nickname: myRow.name,
            firstName: myRow.name,
            avatarColor: myRow.avatarColor
          }).catch((err) => {
            console.warn('Uusintaan liittyminen epäonnistui:', err);
            exit(isFi ? 'Uusintaan liittyminen epäonnistui.' : 'Could not join the rematch.');
          });
        }
      },
      () => {
        if (exitedRef.current) return;
        // Huone poistui: isäntä poistui tai poisti huoneen.
        const finished = roomRef.current.status === 'finished';
        const iAmHost = roomRef.current.hostUserId === userId;
        exit(!finished && !iAmHost ? (isFi ? 'Isäntä sulki huoneen.' : 'The host closed the room.') : undefined);
      },
      () => exit(isFi ? 'Yhteys huoneeseen katkesi.' : 'Lost connection to the room.')
    );
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRoom.roomCode, userId]);

  // Sivunvaihto tai välilehden sulkeminen: poistutaan aulasta, ja isännän huone poistetaan.
  useLeaveLobbyOnClose(() => (exitedRef.current ? null : { kind: 'party', room: roomRef.current }), userId);

  const amPlaying = (r: RoomData) =>
    r.status === 'playing' && !!r.party && r.party.order.includes(userId) && !r.party.out.includes(userId);

  const handleLeave = async () => {
    const current = roomRef.current;
    const { party, roomCode } = current;
    // Kesken olevasta pelistä poistuminen on luovutus, joten se vahvistetaan ensin.
    if (amPlaying(current)) {
      setConfirmForfeit(true);
      return;
    }
    try {
      // Liittynyt pelaaja poistetaan odottavasta huoneesta. Jos peli ehti alkaa, jäädään näkymään.
      if (current.status === 'waiting' && !isHost) {
        if (!(await FirestoreService.leavePartyRoom(roomCode, userId))) return;
      } else if (current.status === 'playing') {
        // Pudonnut Killer-pelaaja: ei luovutusta, mutta merkitään lähteneeksi huoneen siivousta varten.
        if (party?.out.includes(userId) && !party.forfeitedPlayerIds.includes(userId) && !current.leftIds?.includes(userId)) {
          await FirestoreService.markLeftPartyRoom(roomCode, userId);
        }
      } else if (isHost || (current.status === 'finished' && hostGone(current) && current.memberIds.includes(userId))) {
        // Isäntä poistaa odottavan tai päättyneen huoneen; lähteneen isännän huoneen voi poistaa kuka tahansa pelaaja.
        exitedRef.current = true;
        await FirestoreService.deletePartyRoom(roomCode);
      }
    } catch (err) {
      console.warn('Huoneesta poistuminen epäonnistui:', err);
    }
    exit();
  };

  const handleForfeitAndLeave = async () => {
    setIsForfeiting(true);
    try {
      await FirestoreService.forfeitPartyPlayer(roomRef.current.roomCode, userId);
      exit();
    } catch (err) {
      console.error(err);
      setError(isFi ? 'Luovutus epäonnistui. Yritä uudelleen.' : 'Forfeit failed. Please try again.');
    } finally {
      setConfirmForfeit(false);
      setIsForfeiting(false);
    }
  };

  /** Oma tikka näkyy heti; palvelin vahvistaa sen kuuntelijan kautta. */
  const submit = (next: OnlinePartyState) => {
    const current = roomRef.current;
    if (next === current.party) return;
    const updated: RoomData = {
      ...current,
      party: next,
      status: isPartyFinished(next) ? 'finished' : 'playing',
      version: current.version + 1
    };
    roomRef.current = updated;
    setRoom(updated);
    setError(null);
    FirestoreService.submitPartyState(current.roomCode, next, updated.version).catch((err) => {
      console.warn('Seurapelin synkronointi epäonnistui:', err);
      setError(isFi ? 'Heiton synkronointi epäonnistui.' : 'Failed to sync the throw.');
    });
  };

  const handleStart = async () => {
    setError(null);
    try {
      await FirestoreService.startPartyRoom(room.roomCode);
    } catch (err) {
      console.error(err);
      setError(isFi ? 'Pelin käynnistys epäonnistui.' : 'Failed to start game.');
    }
  };

  const copyCode = () => {
    navigator.clipboard.writeText(room.roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const errorBox = error && (
    <div className="max-w-3xl mx-auto bg-red-500/20 border border-red-500/50 text-red-200 px-4 py-3 rounded-lg text-xs font-medium flex items-center gap-2">
      <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
      <span>{error}</span>
    </div>
  );

  const { party } = room;
  if (room.status !== 'waiting' && party) {
    const players = partyPlayers(room);
    const activeId = partyActiveId(party);
    const activeName = players.find((p) => p.id === activeId)?.name ?? '';
    const waitingText =
      activeId === userId && !party.out.includes(userId)
        ? undefined
        : isFi
          ? `Odotetaan pelaajaa ${activeName}...`
          : `Waiting for ${activeName}...`;

    return (
      <div className="space-y-3">
        {errorBox}
        <ForfeitBar
          players={players}
          forfeitedPlayerIds={party.forfeitedPlayerIds}
          activePlayerId={activeId}
          myId={userId}
          lastActionAt={room.lastActionAt}
          isPlaying={room.status === 'playing'}
          onClaimTimeout={async () => {
            if (activeId) await FirestoreService.forfeitPartyPlayer(room.roomCode, activeId);
          }}
          language={language}
        />
        <ForfeitConfirm
          open={confirmForfeit && amPlaying(room)}
          othersContinue={party.order.length - party.out.length > 2}
          busy={isForfeiting}
          onConfirm={handleForfeitAndLeave}
          onCancel={() => setConfirmForfeit(false)}
          language={language}
        />
        <OnlinePartyBoard
          room={room}
          isFi={isFi}
          waitingText={waitingText}
          headerAction={
            <button
              type="button"
              onClick={handleLeave}
              className="px-3 py-2.5 rounded-lg border border-line bg-raised text-stone-300 hover:text-chalk min-h-[44px] flex items-center gap-1.5 text-xs font-medium"
            >
              <LogOut className="w-4 h-4" />
              {isFi ? 'Poistu' : 'Leave'}
            </button>
          }
          resultActions={
            party.order.includes(userId) && !hostGone(room) ? (
              <RematchControls
                isHost={isHost}
                onRematch={() => FirestoreService.rematchPartyRoom(room.roomCode, userId)}
                language={language}
              />
            ) : undefined
          }
          onKillerThrow={(target) => {
            const state = roomRef.current.party;
            if (state?.game === 'killer' && partyActiveId(state) === userId) submit(onlineKillerThrow(state, target ?? ''));
          }}
          onShanghaiThrow={(hit) => {
            const state = roomRef.current.party;
            if (state?.game === 'shanghai' && partyActiveId(state) === userId) submit(onlineShanghaiThrow(state, hit));
          }}
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl mx-auto space-y-4">
      <div className="bg-panel border border-line rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-line">
          <div>
            <span className="text-xs font-medium text-stone-400 uppercase tracking-wider block">
              {gameName} · {isFi ? 'Pelihuone' : 'Match Lobby'}
            </span>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-3xl font-display font-bold tracking-wider text-chalk">{room.roomCode}</span>
              <button
                type="button"
                onClick={copyCode}
                className="p-2.5 rounded-lg bg-raised hover:bg-raised-2 text-stone-300 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
                title={isFi ? 'Kopioi koodi' : 'Copy code'}
              >
                {copied ? <Check className="w-4 h-4 text-stone-500" /> : <Copy className="w-4 h-4" />}
              </button>
              <InviteLinkButton roomCode={room.roomCode} language={language} />
            </div>
          </div>
          <button
            type="button"
            onClick={handleLeave}
            className="px-4 py-2.5 rounded-lg text-xs font-medium bg-raised text-stone-400 hover:text-chalk min-h-[44px]"
          >
            {isFi ? 'Poistu' : 'Exit'}
          </button>
        </div>

        {errorBox}

        <div>
          <h4 className="eyebrow mb-3">
            {isFi ? 'Liittyneet pelaajat' : 'Connected Players'} ({room.connectedPlayers.length})
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {room.connectedPlayers.map((p) => (
              <div key={p.userId} className="bg-sunk border border-line p-3.5 rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-3.5 h-3.5 rounded-full ring-2 ring-white/20" style={{ backgroundColor: p.avatarColor }} />
                  <span className="text-sm font-medium text-chalk">{p.name}</span>
                </div>
                {p.isHost && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-accent/20 text-accent border border-accent/30">
                    Host
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {isHost ? (
          <div className="pt-4 border-t border-line flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={handleStart}
              disabled={room.connectedPlayers.length < 2}
              className="flex items-center gap-2 px-7 py-3.5 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi disabled:opacity-40 text-ink transition-all min-h-[48px]"
            >
              <Play className="w-4 h-4 fill-ink" />
              {isFi ? 'Aloita peli' : 'Start Match'}
            </button>
            {room.connectedPlayers.length < 2 && (
              <span className="text-[11px] text-stone-500">
                {isFi ? 'Tarvitaan vähintään kaksi pelaajaa.' : 'At least two players are needed.'}
              </span>
            )}
          </div>
        ) : (
          <div className="text-center py-4 text-xs font-medium text-stone-400">
            {isFi ? 'Odotetaan huoneen ylläpitäjän käynnistystä...' : 'Waiting for host to start match...'}
          </div>
        )}
      </div>
    </div>
  );
};
