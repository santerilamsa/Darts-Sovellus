/** @file Verkkoharjoitushuone (Halve-It, Around the Clock, Shanghai, JDC Challenge): odotushuone ja kaksintaistelu, jossa kaikki pelaavat samaa peliä omassa tahdissaan. */

import React, { useEffect, useRef, useState } from 'react';
import { Check, Clock, Copy, Play, ShieldAlert, Trophy } from 'lucide-react';
import { AtcState, HalveItState } from '../../types/darts';
import type { ScoringPracticeState } from '../../engine/shanghaiJdc';
import { practiceProgress } from '../../engine/shanghaiJdc';
import { FirestoreService, OnlinePracticeRoom as RoomData } from '../../firebase/service';
import { DuelPlayerState, duelGameName, duelResult, duelStandings } from '../../engine/practiceDuel';
import { atcProgress } from '../../engine/atc';
import { FORFEIT_TIMEOUT_MS } from '../../engine/forfeit';
import { HalveItGame } from '../training/HalveItViews';
import { AtcGame } from '../training/AtcCatch40Views';
import { ScoringPracticeGame } from '../training/ShanghaiJdcViews';
import { useWakeLock } from '../../hooks/useWakeLock';
import { useLeaveLobbyOnClose } from './useLeaveLobbyOnClose';
import { RematchControls } from './RematchControls';
import { InviteLinkButton } from './InviteLinkButton';

interface OnlinePracticeRoomProps {
  initialRoom: RoomData;
  userId: string;
  language?: 'fi' | 'en';
  // Poistutaan huoneesta takaisin verkkopelin valikkoon (message = ilmoitus, esim. isäntä sulki huoneen).
  onExit: (message?: string) => void;
  // Oma päättynyt peli tallennetaan harjoitushistoriaan täsmälleen kerran.
  onFinished: (state: DuelPlayerState) => void;
}


/** Pelaajien tilanne reaaliajassa: järjestys pelin säännön mukaan, oma rivi korostettuna. */
export const Standings: React.FC<{ room: RoomData; userId: string; isFi: boolean }> = ({ room, userId, isFi }) => {
  const states = room.connectedPlayers.map((p) => room.states[p.userId]).filter(Boolean);
  const rows = duelStandings(room.game, states);
  // Näkyy vain käynnissä olevassa huoneessa, sekä pelaajalle (myös omaa vuoroa odottavalle) että katsojalle.
  useWakeLock(!duelResult(room.game, states).done);
  return (
    <div className="bg-panel border border-line rounded-xl p-4" data-testid="practice-standings">
      <h4 className="eyebrow mb-2">{isFi ? 'Tilanne' : 'Standings'}</h4>
      <ul className="divide-y divide-line">
        {rows.map((r, i) => (
          <li
            key={r.playerId}
            className={`flex items-center justify-between py-2 text-sm ${r.playerId === userId ? 'text-chalk' : 'text-stone-300'}`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="w-5 shrink-0 text-xs font-mono text-stone-500">#{i + 1}</span>
              <span className={`truncate ${r.playerId === userId ? 'font-semibold' : ''}`}>
                {r.playerName}
                {r.playerId === userId ? (isFi ? ' (sinä)' : ' (you)') : ''}
              </span>
            </span>
            <span className="flex items-center gap-3 text-xs font-mono shrink-0 pl-2">
              {room.game !== 'atc' ? (
                <>
                  <span className="text-stone-400">
                    {room.game === 'halveit' ? (isFi ? 'Kierros' : 'Round') : isFi ? 'Kohde' : 'Target'}{' '}
                    {Math.min(r.done + (r.finished ? 0 : 1), r.total)}/{r.total}
                  </span>
                  <strong className="text-chalk">{r.score} {isFi ? 'p' : 'pts'}</strong>
                </>
              ) : (
                <>
                  <span className="text-stone-400">
                    {r.done}/{r.total}
                  </span>
                  <strong className="text-chalk">{r.darts} {isFi ? 'tikkaa' : 'darts'}</strong>
                </>
              )}
              {r.finished && <Check className="w-4 h-4 text-accent" aria-label={isFi ? 'Valmis' : 'Done'} />}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Aikakatkaisu: kun kukaan ei ole heittänyt 5 minuuttiin, kesken olevat pelaajat voi poistaa huoneesta. */
const IdleBar: React.FC<{ room: RoomData; userId: string; isFi: boolean; onRemove: (id: string) => Promise<void> }> = ({
  room,
  userId,
  isFi,
  onRemove
}) => {
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const lastMs = room.lastActionAt?.toMillis?.();
  if (room.status !== 'playing' || !lastMs || now - lastMs < FORFEIT_TIMEOUT_MS) return null;
  const idle = room.connectedPlayers.filter((p) => p.userId !== userId && room.states[p.userId] && !room.states[p.userId].isFinished);
  if (idle.length === 0) return null;
  const remove = async (id: string) => {
    setBusy(true);
    try {
      await onRemove(id);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="max-w-3xl mx-auto px-3 py-2 rounded-lg bg-panel border border-line text-xs space-y-2" data-testid="practice-idle-bar">
      <div className="flex items-center gap-2 text-stone-300">
        <Clock className="w-3.5 h-3.5 text-stone-500 shrink-0" />
        <span>{isFi ? 'Kukaan ei ole heittänyt 5 minuuttiin.' : 'Nobody has thrown for 5 minutes.'}</span>
      </div>
      {idle.map((p) => (
        <div key={p.userId} className="flex items-center justify-between gap-2">
          <span className="text-chalk">{p.name}</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => remove(p.userId)}
            className="px-3 py-2 rounded-lg font-medium bg-raised text-chalk hover:bg-raised-2 disabled:opacity-50 min-h-[40px]"
          >
            {isFi ? 'Poista huoneesta' : 'Remove from room'}
          </button>
        </div>
      ))}
    </div>
  );
};

/** Verkkoharjoitushuone: odotushuone ja rinnakkainen kaksintaistelu. */
export const OnlinePracticeRoom: React.FC<OnlinePracticeRoomProps> = ({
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

  // Refit pitävät uusimman tilan kuuntelijan käytössä (kuuntelija luodaan kerran per huone).
  const roomRef = useRef(room);
  roomRef.current = room;
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;
  const savedRef = useRef<Set<string>>(new Set());
  // Poistuminen on aloitettu: omaa poistumista ei tulkita muiden tekemäksi eikä uusintaan liitytä enää.
  const exitedRef = useRef(false);
  const exit = (message?: string) => {
    exitedRef.current = true;
    onExitRef.current(message);
  };

  const isHost = room.hostUserId === userId;
  const myState = room.states[userId];

  useEffect(() => {
    const unsubscribe = FirestoreService.subscribeToPracticeRoom(
      initialRoom.roomCode,
      (updated) => {
        if (exitedRef.current) return;
        const previous = roomRef.current;
        roomRef.current = updated;
        setRoom(updated);
        // Isäntä aloitti uusinnan: tulosnäkymässä vielä oleva pelaaja liittyy takaisin omilla tiedoillaan.
        const myRow = previous.connectedPlayers.find((p) => p.userId === userId);
        if (
          previous.status === 'playing' &&
          updated.status === 'waiting' &&
          myRow &&
          !updated.connectedPlayers.some((p) => p.userId === userId)
        ) {
          FirestoreService.joinPracticeRoom(updated.roomCode, {
            id: userId,
            nickname: myRow.name,
            firstName: myRow.name,
            avatarColor: myRow.avatarColor
          }).catch((err) => {
            console.warn('Uusintaan liittyminen epäonnistui:', err);
            exit(isFi ? 'Uusintaan liittyminen epäonnistui.' : 'Could not join the rematch.');
          });
          return;
        }
        if (updated.status === 'playing' && !updated.connectedPlayers.some((p) => p.userId === userId)) {
          // Toinen pelaaja poisti minut aikakatkaisun vuoksi.
          exit(isFi ? 'Sinut poistettiin huoneesta, koska et heittänyt 5 minuuttiin.' : 'You were removed from the room for being idle for 5 minutes.');
          return;
        }
        const mine = updated.states[userId];
        if (mine?.isFinished && !savedRef.current.has(mine.id)) {
          savedRef.current.add(mine.id);
          onFinishedRef.current(mine);
        }
      },
      () => {
        // Huone poistui: isäntä poistui tai poisti huoneen.
        if (exitedRef.current) return;
        const iAmHost = roomRef.current.hostUserId === userId;
        const states = roomRef.current.connectedPlayers.map((p) => roomRef.current.states[p.userId]).filter(Boolean);
        const allDone = duelResult(roomRef.current.game, states).done;
        exit(!iAmHost && !allDone ? (isFi ? 'Isäntä sulki huoneen.' : 'The host closed the room.') : undefined);
      },
      () => {
        // [AI] Huoneen kuuntelu katkesi virheeseen: poistutaan aulaan eikä jäädä jumiin.
        exit(isFi ? 'Yhteys huoneeseen katkesi.' : 'Lost connection to the room.');
      }
    );
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRoom.roomCode, userId]);

  // Sivunvaihto tai välilehden sulkeminen: poistutaan aulasta tai suljetaan päättynyt oma peli.
  useLeaveLobbyOnClose(() => (exitedRef.current ? null : { kind: 'practice', room: roomRef.current }), userId);

  const handleLeave = async () => {
    const current = roomRef.current;
    // Odotustilassa isäntä poistaa huoneen (muut saavat ilmoituksen). Muulloin poistuva pelaaja poistetaan huoneesta,
    // jolloin jäljelle jäävät pelaajat voivat pelata loppuun eikä luovuttaja jää odotettavaksi; viimeinen poistuja poistaa huoneen.
    // [AI] Oman pelinsä päättänyt pelaaja ei luovuta: hänen tuloksensa jää huoneeseen muiden tulostaulukkoon.
    // Kun kaikki ovat valmiita, isäntä poistaa huoneen; muuten viimeinen näkymän sulkeva pelaaja poistaa sen.
    const states = current.connectedPlayers.map((p) => current.states[p.userId]).filter(Boolean);
    const myFinished = !!current.states[userId]?.isFinished;
    exitedRef.current = true;
    try {
      if (current.hostUserId === userId && current.status === 'waiting') {
        await FirestoreService.deletePracticeRoom(current.roomCode);
      } else if (myFinished) {
        if (current.hostUserId === userId && duelResult(current.game, states).done) {
          await FirestoreService.deletePracticeRoom(current.roomCode);
        } else {
          await FirestoreService.exitFinishedPracticeRoom(current.roomCode, userId);
        }
      } else {
        await FirestoreService.leavePracticeRoom(current.roomCode, userId);
      }
    } catch (err) {
      console.warn('Huoneesta poistuminen epäonnistui:', err);
    }
    onExit();
  };

  const handleStart = async () => {
    setError(null);
    try {
      await FirestoreService.startPracticeRoom(room.roomCode);
    } catch (err) {
      console.error(err);
      setError(isFi ? 'Pelin käynnistys epäonnistui.' : 'Failed to start game.');
    }
  };

  const handleUpdate = (next: DuelPlayerState) => {
    // Näytetään oma heitto heti; palvelin vahvistaa sen kuuntelijan kautta.
    setRoom((prev) => ({ ...prev, states: { ...prev.states, [userId]: next } }));
    FirestoreService.submitPracticeState(room.roomCode, userId, next).catch((err) => {
      console.warn('Practice sync warning:', err);
      setError(isFi ? 'Heiton synkronointi epäonnistui.' : 'Failed to sync the throw.');
    });
  };

  const handleRemoveIdle = async (victimId: string) => {
    setError(null);
    try {
      await FirestoreService.removeIdlePracticePlayer(room.roomCode, victimId);
    } catch (err) {
      console.warn('Pelaajan poisto epäonnistui:', err);
      setError(isFi ? 'Poisto epäonnistui. Yritä hetken päästä uudelleen.' : 'Could not remove the player. Try again shortly.');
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

  if (room.status === 'playing') {
    const states = room.connectedPlayers.map((p) => room.states[p.userId]).filter(Boolean);
    const result = duelResult(room.game, states);
    const standings = <Standings room={room} userId={userId} isFi={isFi} />;

    // Oma peli on valmis: tulokset ja odotus muita.
    if (!myState || myState.isFinished) {
      const iWon = result.done && result.winnerIds.includes(userId);
      const winnerNames = result.winnerIds
        .map((id) => room.states[id]?.playerName)
        .filter(Boolean)
        .join(', ');
      return (
        <div className="w-full max-w-3xl mx-auto space-y-3">
          {errorBox}
          <IdleBar room={room} userId={userId} isFi={isFi} onRemove={handleRemoveIdle} />
          <div className="bg-panel border border-line rounded-2xl p-6 text-center space-y-3">
            <div className="eyebrow">
              {duelGameName(room.game)} · {isFi ? 'Kaksintaistelu' : 'Duel'}
            </div>
            {result.done ? (
              <>
                <div className="text-2xl font-display font-bold text-chalk flex items-center justify-center gap-2" data-testid="practice-result">
                  <Trophy className="w-6 h-6 text-amber-400" />
                  {result.winnerIds.length > 1
                    ? isFi
                      ? `Tasapeli: ${winnerNames}`
                      : `Tie: ${winnerNames}`
                    : isFi
                      ? `${winnerNames} voitti`
                      : `${winnerNames} wins`}
                </div>
                {iWon && <p className="text-sm text-accent">{isFi ? 'Hyvin pelattu!' : 'Well played!'}</p>}
                {room.connectedPlayers.some((p) => p.userId === room.hostUserId) && !room.leftIds?.includes(room.hostUserId) && (
                  <div className="max-w-sm mx-auto pt-2">
                    <RematchControls
                      isHost={isHost}
                      onRematch={() => FirestoreService.rematchPracticeRoom(room.roomCode, userId)}
                      language={language}
                    />
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-stone-300">
                {isFi ? 'Sinun pelisi on valmis. Odotetaan muita pelaajia...' : 'Your game is done. Waiting for the other players...'}
              </p>
            )}
          </div>
          {standings}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleLeave}
              className="px-6 py-3 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink min-h-[48px]"
            >
              {isFi ? 'Poistu' : 'Leave'}
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {errorBox}
        <IdleBar room={room} userId={userId} isFi={isFi} onRemove={handleRemoveIdle} />
        {room.game === 'halveit' ? (
          <HalveItGame
            key={myState.id}
            state={myState as HalveItState}
            isFi={isFi}
            inputBlocked={false}
            online
            extra={standings}
            onUpdate={handleUpdate}
            onAbandon={handleLeave}
          />
        ) : room.game === 'atc' ? (
          <AtcGame
            key={myState.id}
            state={myState as AtcState}
            isFi={isFi}
            inputBlocked={false}
            online
            extra={standings}
            onUpdate={(next) => handleUpdate({ ...next, hits: atcProgress(next) })}
            onAbandon={handleLeave}
          />
        ) : (
          <ScoringPracticeGame
            key={myState.id}
            state={myState as ScoringPracticeState}
            isFi={isFi}
            inputBlocked={false}
            online
            extra={standings}
            onUpdate={(next) => handleUpdate({ ...next, score: practiceProgress(next).score })}
            onAbandon={handleLeave}
          />
        )}
        <div className="max-w-3xl mx-auto flex justify-end">
          <button
            type="button"
            onClick={handleLeave}
            className="px-4 py-2.5 rounded-lg text-xs font-medium bg-raised text-stone-400 hover:text-chalk min-h-[44px]"
          >
            {isFi ? 'Poistu huoneesta' : 'Leave room'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl mx-auto space-y-4">
      <div className="bg-panel border border-line rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-line">
          <div>
            <span className="text-xs font-medium text-stone-400 uppercase tracking-wider block">
              {duelGameName(room.game)} · {isFi ? 'Pelihuone' : 'Match Lobby'}
            </span>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-3xl font-display font-bold tracking-wider text-chalk" data-testid="practice-room-code">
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

        {errorBox}

        <p className="text-xs text-stone-400">
          {isFi
            ? 'Kaikki pelaavat samaa peliä omassa tahdissaan, ja toistensa tilanne näkyy reaaliajassa. Tulokset eivät näy tilastoissa eivätkä tulostaulussa.'
            : 'Everyone plays the same game at their own pace and sees each other’s progress live. Results are not included in statistics or the leaderboard.'}
        </p>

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
