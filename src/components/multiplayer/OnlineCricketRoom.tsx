/** @file Verkko-Cricket-huone: odotushuone ja synkronoitu peli kaveria vastaan. */

import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Play, ShieldAlert } from 'lucide-react';
import { CricketState } from '../../types/darts';
import { FirestoreService, OnlineCricketRoom as RoomData } from '../../firebase/service';
import { CricketGameView } from '../game/CricketGameView';
import { ForfeitBar } from './ForfeitControls';
import { useLeaveLobbyOnClose } from './useLeaveLobbyOnClose';
import { RematchControls } from './RematchControls';
import { InviteLinkButton } from './InviteLinkButton';
import { forfeiterRecord, hasForfeited } from '../../engine/forfeit';
import { missedResult, shouldJoinRematch } from '../../engine/rematch';

interface OnlineCricketRoomProps {
  initialRoom: RoomData;
  userId: string;
  language?: 'fi' | 'en';
  // Poistutaan huoneesta takaisin verkkopelin valikkoon (message = ilmoitus, esim. isäntä sulki huoneen).
  onExit: (message?: string) => void;
  // Päättynyt peli tallennetaan jokaiselle pelaajalle täsmälleen kerran (tilastoihin).
  onFinished: (game: CricketState) => void;
}

/** Verkko-Cricket-huone: odotushuone ja synkronoitu peli. */
export const OnlineCricketRoom: React.FC<OnlineCricketRoomProps> = ({
  initialRoom,
  userId,
  language = 'fi',
  onExit,
  onFinished
}) => {
  const isFi = language === 'fi';
  const [room, setRoom] = useState<RoomData>(initialRoom);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ref pitää uusimman tilan kuuntelijan käyttöön (kuuntelija luodaan kerran per huone).
  const roomRef = useRef(room);
  roomRef.current = room;
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;
  const savedRef = useRef<Set<string>>(new Set());
  // Huoneesta on jo poistuttu: näkymän sulkeutuessa ei tehdä poistumista toiseen kertaan.
  const exitedRef = useRef(false);
  const exit = (message?: string) => {
    exitedRef.current = true;
    onExitRef.current(message);
  };

  const isHost = room.hostUserId === userId;

  useEffect(() => {
    const unsubscribe = FirestoreService.subscribeToCricketRoom(
      initialRoom.roomCode,
      (updated) => {
        const previous = roomRef.current;
        roomRef.current = updated;
        setRoom(updated);
        const save = (game: CricketState) => {
          if (savedRef.current.has(game.id)) return;
          savedRef.current.add(game.id);
          onFinishedRef.current(game);
        };
        // Päättymisen päivitys voi jäädä välistä: uusinta on säilyttänyt päättyneen pelin.
        const missed = missedResult(previous.cricket.id, updated.cricket.id, updated.previousCricket, userId);
        if (missed) save(missed);
        // Isäntä aloitti uusinnan: tulosnäkymässä vielä oleva pelaaja liittyy takaisin omilla tiedoillaan.
        const myRow = previous.connectedPlayers.find((p) => p.userId === userId);
        const view = (r: RoomData) => ({
          status: r.status,
          gameId: r.cricket.id,
          memberIds: r.connectedPlayers.map((p) => p.userId)
        });
        if (myRow && shouldJoinRematch(view(previous), view(updated), userId)) {
          FirestoreService.joinCricketRoom(updated.roomCode, {
            id: userId,
            nickname: myRow.name,
            firstName: myRow.name,
            avatarColor: myRow.avatarColor
          }).catch((err) => {
            console.warn('Uusintaan liittyminen epäonnistui:', err);
            exit(isFi ? 'Uusintaan liittyminen epäonnistui.' : 'Could not join the rematch.');
          });
        }
        if (updated.cricket.isFinished) save(updated.cricket);
      },
      () => {
        // Huone poistui: isäntä poistui tai poisti huoneen.
        const finished = roomRef.current.status === 'finished';
        const iAmHost = roomRef.current.hostUserId === userId;
        exit(!finished && !iAmHost ? (isFi ? 'Isäntä sulki huoneen.' : 'The host closed the room.') : undefined);
      },
      () => {
        // [AI] Huoneen kuuntelu katkesi virheeseen: poistutaan aulaan eikä jäädä jumiin.
        exit(isFi ? 'Yhteys huoneeseen katkesi.' : 'Lost connection to the room.');
      }
    );
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRoom.roomCode, userId]);

  // Sivunvaihto tai välilehden sulkeminen: poistutaan aulasta, ja isännän huone poistetaan.
  useLeaveLobbyOnClose(() => (exitedRef.current ? null : { kind: 'cricket', room: roomRef.current }), userId);

  const handleLeave = async () => {
    const current = roomRef.current;
    const game = current.cricket;
    // [AI] Liittynyt pelaaja poistetaan odottavasta huoneesta. Jos peli ehti alkaa, jäädään näkymään.
    if (current.status === 'waiting' && current.hostUserId !== userId) {
      try {
        if (!(await FirestoreService.leaveCricketRoom(current.roomCode, userId))) return;
      } catch (err) {
        console.warn('Huoneesta poistuminen epäonnistui:', err);
      }
      exit();
      return;
    }
    // [AI] Kesken olevasta pelistä poistuminen on luovutus (CricketGameView on jo kysynyt vahvistuksen).
    // Jos peli päättyy, luovuttaja saa sen tappiona; jos se jatkuu muilla, hänelle tallennetaan oma kopio ilman voittoa.
    if (current.status === 'playing' && !game.isFinished && game.players.some((p) => p.id === userId) && !hasForfeited(game, userId)) {
      try {
        const next = await FirestoreService.forfeitCricketPlayer(current.roomCode, userId);
        if (!savedRef.current.has(next.id)) {
          savedRef.current.add(next.id);
          onFinishedRef.current(next.isFinished ? next : forfeiterRecord(next));
        }
      } catch (err) {
        console.error(err);
        setError(isFi ? 'Luovutus epäonnistui. Yritä uudelleen.' : 'Forfeit failed. Please try again.');
        return;
      }
      exit();
      return;
    }
    // Isäntä poistaa odottavan tai päättyneen huoneen, jottei vanhoja huoneita jää tietokantaan.
    // Luovuttaneen isännän päättyneen huoneen voi poistaa kuka tahansa pelaaja.
    const hostLeft = hasForfeited(game, current.hostUserId);
    if (
      (current.hostUserId === userId && (current.status === 'waiting' || current.status === 'finished')) ||
      (current.status === 'finished' && hostLeft)
    ) {
      try {
        await FirestoreService.deleteCricketRoom(current.roomCode);
      } catch (err) {
        console.warn('Huoneen poisto epäonnistui:', err);
      }
    }
    exit();
  };

  const handleStart = async () => {
    setError(null);
    try {
      await FirestoreService.startCricketRoom(room.roomCode);
    } catch (err) {
      console.error(err);
      setError(isFi ? 'Pelin käynnistys epäonnistui.' : 'Failed to start game.');
    }
  };

  const handleUpdate = (next: CricketState) => {
    // Näytetään oma heitto heti; palvelin vahvistaa sen kuuntelijan kautta.
    setRoom((prev) => ({ ...prev, cricket: next, status: next.isFinished ? 'finished' : 'playing' }));
    FirestoreService.submitCricketState(room.roomCode, next).catch((err) => {
      console.warn('Cricket sync warning:', err);
      setError(isFi ? 'Heiton synkronointi epäonnistui.' : 'Failed to sync the throw.');
    });
  };

  const copyCode = () => {
    navigator.clipboard.writeText(room.roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (room.status === 'playing' || room.status === 'finished') {
    return (
      <div className="space-y-3">
        {error && (
          <div className="max-w-3xl mx-auto bg-red-500/20 border border-red-500/50 text-red-200 px-4 py-3 rounded-lg text-xs font-medium flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        <ForfeitBar
          players={room.cricket.players}
          forfeitedPlayerIds={room.cricket.forfeitedPlayerIds}
          activePlayerId={room.cricket.players[room.cricket.activePlayerIndex]?.id}
          myId={userId}
          lastActionAt={room.lastActionAt}
          isPlaying={room.status === 'playing' && !room.cricket.isFinished}
          onClaimTimeout={async () => {
            const active = room.cricket.players[room.cricket.activePlayerIndex];
            if (active) await FirestoreService.forfeitCricketPlayer(room.roomCode, active.id);
          }}
          language={language}
        />
        <CricketGameView
          key={room.cricket.id}
          state={room.cricket}
          language={language}
          myPlayerId={userId}
          onUpdate={handleUpdate}
          onFinish={handleLeave}
          onRematch={handleLeave}
          onAbandon={handleLeave}
          resultExtra={
            room.cricket.players.some((p) => p.id === userId) && !hasForfeited(room.cricket, room.hostUserId) ? (
              <RematchControls
                isHost={isHost}
                onRematch={() => FirestoreService.rematchCricketRoom(room.roomCode, userId)}
                language={language}
              />
            ) : undefined
          }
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
              Cricket · {isFi ? 'Pelihuone' : 'Match Lobby'}
            </span>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-3xl font-display font-bold tracking-wider text-chalk" data-testid="cricket-room-code">
                {room.roomCode}
              </span>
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

        {error && (
          <div className="bg-red-500/20 border border-red-500/50 text-red-200 px-4 py-3 rounded-lg text-xs font-medium flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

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
