/** @file Katsojatila: käynnissä olevan verkkopelin (x01, Cricket, harjoitus tai seurapeli) seuraaminen reaaliajassa pelaamatta.
 * Näkymä vain kuuntelee huonetta: katsoja ei näy pelaajalistassa eikä kirjoita huoneeseen mitään. */

import React, { useEffect, useRef, useState } from 'react';
import { Eye, Trophy } from 'lucide-react';
import { FirestoreService, SpectatedRoom } from '../../firebase/service';
import { finishRuleLabel, startRuleLabel } from '../../engine/scoring';
import { bestOfText } from '../../engine/matchStats';
import { duelGameName, duelResult } from '../../engine/practiceDuel';
import { ActiveGameView } from '../game/ActiveGameView';
import { CricketGameView } from '../game/CricketGameView';
import { Standings } from './OnlinePracticeRoom';
import { OnlinePartyBoard } from './OnlinePartyBoard';

interface SpectatorViewProps {
  initial: SpectatedRoom;
  language?: 'fi' | 'en';
  // Katselu päättyy (message = ilmoitus, esim. huone suljettiin).
  onExit: (message?: string) => void;
}

const noop = () => {};

/** Pelaajalista ja säännöt ennen pelin alkua (myös uusinnan odotus). */
const WaitingPanel: React.FC<{
  roomCode: string;
  title: string;
  rules?: string;
  players: { userId: string; name: string; avatarColor: string; isHost: boolean }[];
  isFi: boolean;
  onExit: () => void;
}> = ({ roomCode, title, rules, players, isFi, onExit }) => (
  <div className="w-full max-w-3xl mx-auto bg-panel border border-line rounded-xl p-6 space-y-5" data-testid="spectator-waiting">
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-line">
      <div>
        <span className="text-xs font-medium text-stone-400 uppercase tracking-wider block">{title}</span>
        <span className="text-3xl font-display font-bold tracking-wider text-chalk">{roomCode}</span>
        {rules && <p className="text-xs text-stone-400 mt-2">{rules}</p>}
      </div>
      <button
        type="button"
        onClick={onExit}
        className="px-4 py-2.5 rounded-lg text-xs font-medium bg-raised text-stone-400 hover:text-chalk min-h-[44px]"
      >
        {isFi ? 'Lopeta katselu' : 'Stop watching'}
      </button>
    </div>
    <div>
      <h4 className="eyebrow mb-3">
        {isFi ? 'Pelaajat' : 'Players'} ({players.length})
      </h4>
      <ul className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        {players.map((p) => (
          <li key={p.userId} className="bg-sunk border border-line p-3.5 rounded-lg flex items-center gap-2.5">
            <span className="w-3.5 h-3.5 rounded-full ring-2 ring-white/20" style={{ backgroundColor: p.avatarColor }} />
            <span className="text-sm font-medium text-chalk">{p.name}</span>
          </li>
        ))}
      </ul>
    </div>
    <p className="text-center text-xs font-medium text-stone-400">
      {isFi ? 'Peli ei ole vielä alkanut. Näet sen täällä heti, kun isäntä käynnistää sen.' : 'The game has not started yet. It appears here as soon as the host starts it.'}
    </p>
  </div>
);

/** Katsojatila: kuuntelee huonetta ja näyttää pelin sen tyypin mukaisella näkymällä. */
export const SpectatorView: React.FC<SpectatorViewProps> = ({ initial, language = 'fi', onExit }) => {
  const isFi = language === 'fi';
  const [current, setCurrent] = useState<SpectatedRoom>(initial);
  const currentRef = useRef(current);
  currentRef.current = current;
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;

  useEffect(() => {
    const code = initial.room.roomCode;
    const closed = () => {
      // Päättyneen pelin huoneen poisto on tavallista siivousta, joten siitä ei näytetä virhettä.
      const c = currentRef.current;
      const finished =
        c.kind === 'practice'
          ? duelResult(c.room.game, c.room.connectedPlayers.map((p) => c.room.states[p.userId]).filter(Boolean)).done
          : c.room.status === 'finished';
      onExitRef.current(finished ? undefined : isFi ? 'Huone suljettiin.' : 'The room was closed.');
    };
    const failed = () => onExitRef.current(isFi ? 'Yhteys huoneeseen katkesi.' : 'Lost connection to the room.');
    if (initial.kind === 'x01') {
      return FirestoreService.subscribeToRoom(code, (room) => setCurrent({ kind: 'x01', room }), closed, failed);
    }
    if (initial.kind === 'cricket') {
      return FirestoreService.subscribeToCricketRoom(code, (room) => setCurrent({ kind: 'cricket', room }), closed, failed);
    }
    if (initial.kind === 'party') {
      return FirestoreService.subscribeToPartyRoom(code, (room) => setCurrent({ kind: 'party', room }), closed, failed);
    }
    return FirestoreService.subscribeToPracticeRoom(code, (room) => setCurrent({ kind: 'practice', room }), closed, failed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial.kind, initial.room.roomCode]);

  const leave = () => onExit();
  const banner = (
    <div
      className="max-w-4xl mx-auto mb-3 flex items-center justify-between px-3 py-1.5 rounded-lg bg-panel border border-line text-xs"
      data-testid="spectator-banner"
    >
      <span className="flex items-center gap-2 font-medium text-chalk">
        <Eye className="w-3.5 h-3.5 text-stone-500" />
        {isFi ? 'Katsojana' : 'Spectating'}: {current.room.roomCode}
      </span>
      <button type="button" onClick={leave} className="text-stone-400 hover:text-chalk font-medium">
        {isFi ? 'Lopeta katselu' : 'Stop watching'}
      </button>
    </div>
  );

  if (current.kind === 'x01') {
    const { room } = current;
    if (room.status === 'waiting' || !room.matchState) {
      const m = room.matchState;
      return (
        <WaitingPanel
          roomCode={room.roomCode}
          title={isFi ? 'Pelihuone' : 'Match Lobby'}
          rules={
            m
              ? [String(m.mode), finishRuleLabel(m.finishRule), startRuleLabel(m.startRule), bestOfText(m.setsToWin, m.legsToWin, isFi)].join(' · ')
              : undefined
          }
          players={room.connectedPlayers}
          isFi={isFi}
          onExit={leave}
        />
      );
    }
    return (
      <div className="w-full">
        {banner}
        <ActiveGameView
          match={room.matchState}
          onUpdateMatch={noop}
          onFinishMatch={noop}
          onExit={leave}
          isOnlineGame
          spectator
          language={language}
        />
      </div>
    );
  }

  if (current.kind === 'cricket') {
    const { room } = current;
    if (room.status === 'waiting') {
      return (
        <WaitingPanel
          roomCode={room.roomCode}
          title={`Cricket · ${isFi ? 'Pelihuone' : 'Match Lobby'}`}
          players={room.connectedPlayers}
          isFi={isFi}
          onExit={leave}
        />
      );
    }
    return (
      <div className="space-y-3">
        {banner}
        <CricketGameView
          key={room.cricket.id}
          state={room.cricket}
          language={language}
          myPlayerId=""
          spectator
          onUpdate={noop}
          onFinish={leave}
          onRematch={leave}
          onAbandon={leave}
        />
      </div>
    );
  }

  if (current.kind === 'party') {
    const { room } = current;
    if (room.status === 'waiting' || !room.party) {
      return (
        <WaitingPanel
          roomCode={room.roomCode}
          title={`${room.game === 'killer' ? 'Killer' : 'Shanghai'} · ${isFi ? 'Pelihuone' : 'Match Lobby'}`}
          players={room.connectedPlayers}
          isFi={isFi}
          onExit={leave}
        />
      );
    }
    return (
      <div className="space-y-3">
        {banner}
        <OnlinePartyBoard
          room={room}
          isFi={isFi}
          waitingText={isFi ? 'Seuraat peliä katsojana.' : 'You are watching this game.'}
        />
      </div>
    );
  }

  const { room } = current;
  if (room.status === 'waiting') {
    return (
      <WaitingPanel
        roomCode={room.roomCode}
        title={`${duelGameName(room.game)} · ${isFi ? 'Pelihuone' : 'Match Lobby'}`}
        players={room.connectedPlayers}
        isFi={isFi}
        onExit={leave}
      />
    );
  }
  const result = duelResult(room.game, room.connectedPlayers.map((p) => room.states[p.userId]).filter(Boolean));
  const winnerNames = result.winnerIds.map((id) => room.states[id]?.playerName).filter(Boolean).join(', ');
  return (
    <div className="w-full max-w-3xl mx-auto space-y-3">
      {banner}
      <div className="bg-panel border border-line rounded-2xl p-6 text-center space-y-2">
        <div className="eyebrow">
          {duelGameName(room.game)} · {isFi ? 'Kaksintaistelu' : 'Duel'}
        </div>
        {result.done ? (
          <div className="text-2xl font-display font-bold text-chalk flex items-center justify-center gap-2" data-testid="spectator-result">
            <Trophy className="w-6 h-6 text-amber-400" />
            {result.winnerIds.length > 1
              ? isFi ? `Tasapeli: ${winnerNames}` : `Tie: ${winnerNames}`
              : isFi ? `${winnerNames} voitti` : `${winnerNames} wins`}
          </div>
        ) : (
          <p className="text-sm text-stone-300">
            {isFi ? 'Kaikki pelaavat omassa tahdissaan. Tilanne päivittyy reaaliajassa.' : 'Everyone plays at their own pace. Standings update live.'}
          </p>
        )}
      </div>
      <Standings room={room} userId="" isFi={isFi} />
    </div>
  );
};
