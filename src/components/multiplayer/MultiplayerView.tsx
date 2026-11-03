import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { UserProfile, MatchState, GameMode, FinishRule } from '../../types/darts';
import { FirestoreService, OnlineRoomData } from '../../firebase/service';
import { loginWithGoogle } from '../../firebase/config';
import { initializeMatch } from '../../engine/scoring';
import { ActiveGameView } from '../game/ActiveGameView';
import {
  Globe,
  Copy,
  Check,
  Play,
  LogIn,
  Plus,
  ArrowRight,
  ShieldAlert,
  Loader2
} from 'lucide-react';

interface MultiplayerViewProps {
  currentUser: User | null;
  profile: UserProfile;
  onFinishMatch: (match: MatchState) => void;
  language?: 'fi' | 'en';
  onLogin?: () => void;
}

export const MultiplayerView: React.FC<MultiplayerViewProps> = ({
  currentUser,
  profile,
  onFinishMatch,
  language = 'fi',
  onLogin
}) => {
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [currentRoom, setCurrentRoom] = useState<OnlineRoomData | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Match configuration for new room
  const [mode, setMode] = useState<GameMode>(501);
  const [finishRule, setFinishRule] = useState<FinishRule>('double_out');
  const [setsToWin] = useState(1);
  const [legsToWin] = useState(2);

  const isFi = language === 'fi';

  // Listen to room updates
  useEffect(() => {
    if (!currentRoom?.roomCode) return;

    const unsubscribe = FirestoreService.subscribeToRoom(
      currentRoom.roomCode,
      (updatedRoom) => {
        setCurrentRoom(updatedRoom);
      }
    );

    return () => unsubscribe();
  }, [currentRoom?.roomCode]);

  const handleCreateRoom = async () => {
    if (!currentUser) return;
    setErrorMsg(null);
    setIsCreating(true);

    try {
      const code = `DART-${Math.floor(1000 + Math.random() * 9000)}`;
      const hostUser: UserProfile = {
        ...profile,
        id: currentUser.uid
      };
      const initialMatch = initializeMatch(
        [
          {
            id: currentUser.uid,
            name: profile.nickname || profile.firstName,
            isGuest: false,
            avatarColor: profile.avatarColor || '#00C896'
          }
        ],
        mode,
        finishRule,
        setsToWin,
        legsToWin,
        'online'
      );

      await FirestoreService.createRoom(code, hostUser, initialMatch);

      setCurrentRoom({
        roomCode: code,
        hostUserId: currentUser.uid,
        hostName: profile.nickname || profile.firstName,
        matchState: initialMatch,
        status: 'waiting',
        version: 1,
        connectedPlayers: [
          {
            userId: currentUser.uid,
            name: profile.nickname || profile.firstName,
            avatarColor: profile.avatarColor || '#00C896',
            isHost: true
          }
        ],
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
    } catch (err) {
      console.error(err);
      setErrorMsg(
        isFi
          ? 'Virhe huoneen luonnissa. Tarkista verkkoyhteys.'
          : 'Failed to create room. Please check connection.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinRoom = async () => {
    if (!currentUser) return;
    const cleanCode = roomCodeInput.trim().toUpperCase();
    if (!cleanCode) return;

    setErrorMsg(null);
    setIsJoining(true);

    try {
      const userToJoin: UserProfile = {
        ...profile,
        id: currentUser.uid
      };
      const room = await FirestoreService.joinRoom(cleanCode, userToJoin);
      if (room) {
        setCurrentRoom(room);
      } else {
        setErrorMsg(isFi ? 'Huonetta ei löytynyt.' : 'Room not found.');
      }
    } catch (err: unknown) {
      console.error(err);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isFi
          ? 'Huonetta ei löytynyt tai liittyminen epäonnistui.'
          : 'Room not found or join failed.'
      );
    } finally {
      setIsJoining(false);
    }
  };

  const handleStartRoomMatch = async () => {
    if (!currentRoom || !currentUser) return;
    if (currentRoom.hostUserId !== currentUser.uid) return;

    try {
      await FirestoreService.updateRoomMatch(currentRoom.roomCode, {
        ...currentRoom.matchState,
        updatedAt: Date.now()
      });
    } catch (err) {
      console.error(err);
      setErrorMsg(isFi ? 'Pelin käynnistys epäonnistui.' : 'Failed to start game.');
    }
  };

  const handleUpdateOnlineMatch = async (updated: MatchState) => {
    if (!currentRoom) return;
    try {
      await FirestoreService.updateRoomMatch(currentRoom.roomCode, updated);
    } catch (err) {
      console.warn('Sync throw warning:', err);
    }
  };

  const copyRoomCode = () => {
    if (!currentRoom) return;
    navigator.clipboard.writeText(currentRoom.roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // If in active online match
  if (currentRoom && currentRoom.status === 'playing' && currentRoom.matchState) {
    return (
      <div className="w-full">
        {/* Banner with Room info */}
        <div className="max-w-4xl mx-auto mb-3 flex items-center justify-between px-3 py-1.5 rounded-xl bg-[#111622] border border-[#1C263A] text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#00C896] animate-ping" />
            <span className="font-bold text-white">Online: {currentRoom.roomCode}</span>
          </div>
          <button
            type="button"
            onClick={() => setCurrentRoom(null)}
            className="text-zinc-400 hover:text-white font-bold"
          >
            {isFi ? 'Poistu huoneesta' : 'Leave Room'}
          </button>
        </div>

        <ActiveGameView
          match={currentRoom.matchState}
          onUpdateMatch={handleUpdateOnlineMatch}
          onFinishMatch={(completed) => {
            handleUpdateOnlineMatch(completed);
            onFinishMatch(completed);
          }}
          onExit={() => setCurrentRoom(null)}
          currentUserId={currentUser?.uid}
          isOnlineGame={true}
          onOnlineThrow={async (dart) => {
            if (!currentUser) return;
            const res = await FirestoreService.submitDartToRoom(
              currentRoom.roomCode,
              dart,
              currentUser.uid
            );
            if (res.isFinished) {
              onFinishMatch(res.matchState);
            }
          }}
          language={language}
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 pb-16">
      {/* Header */}
      <div className="bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Globe className="w-4 h-4 text-[#00C896]" />
            <span className="text-xs font-black uppercase tracking-wider text-[#00C896]">
              {isFi ? 'Verkkomoninpeli' : 'Online Multiplayer'}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-white">
            {isFi ? 'Darts Pro Online' : 'Darts Pro Online'}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            {isFi
              ? 'Pelaa ystäviä vastaan reaaliajassa huonekoodilla tai liity käynnissä olevaan peliin.'
              : 'Play friends in real time with invite room codes or join an ongoing lobby.'}
          </p>
        </div>

        {!currentUser ? (
          <button
            type="button"
            onClick={onLogin ?? loginWithGoogle}
            className="flex items-center gap-2 px-6 py-3 rounded-2xl font-black text-xs bg-[#00C896] hover:bg-[#00DFAB] text-[#090B0F] transition-all shadow-lg min-h-[44px]"
          >
            <LogIn className="w-4 h-4" />
            {isFi ? 'Kirjaudu sisään' : 'Sign in'}
          </button>
        ) : (
          <div className="flex items-center gap-2 bg-[#182030] px-4 py-2.5 rounded-xl border border-[#222E44]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#00C896]" />
            <span className="text-xs font-bold text-white">{currentUser.displayName || currentUser.email}</span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="bg-red-500/20 border border-red-500/50 text-red-200 px-4 py-3 rounded-2xl text-xs font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!currentUser ? (
        <div className="bg-[#111622] border border-[#1C263A] rounded-3xl p-10 text-center shadow-xl space-y-4">
          <Globe className="w-12 h-12 mx-auto text-[#00C896]/70" />
          <h3 className="text-lg font-black text-white">
            {isFi ? 'Kirjaudu sisään pelataksesi verkossa' : 'Sign in to play online'}
          </h3>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            {isFi
              ? 'Verkkomoninpeli ja pilvipohjainen tilastojen synkronointi edellyttävät kirjautumista.'
              : 'Multiplayer matches and cloud synchronization require signing in.'}
          </p>
          <button
            type="button"
            onClick={onLogin ?? loginWithGoogle}
            className="px-6 py-3.5 rounded-2xl font-black text-sm bg-[#00C896] hover:bg-[#00DFAB] text-[#090B0F] transition-all shadow-md inline-flex items-center gap-2 min-h-[48px]"
          >
            <LogIn className="w-4 h-4" />
            {isFi ? 'Kirjaudu sisään' : 'Sign in'}
          </button>
        </div>
      ) : currentRoom ? (
        /* Room Lobby */
        <div className="bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#1C263A]">
            <div>
              <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider block">
                {isFi ? 'Pelihuone' : 'Match Lobby'}
              </span>
              <div className="flex items-center gap-3 mt-1">
                <span className="text-3xl font-black font-mono tracking-wider text-[#00C896]">
                  {currentRoom.roomCode}
                </span>
                <button
                  type="button"
                  onClick={copyRoomCode}
                  className="p-2.5 rounded-xl bg-[#182030] hover:bg-[#202B40] text-zinc-300 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
                  title={isFi ? 'Kopioi koodi' : 'Copy code'}
                >
                  {copiedCode ? <Check className="w-4 h-4 text-[#00C896]" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCurrentRoom(null)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#182030] text-zinc-400 hover:text-white min-h-[44px]"
            >
              {isFi ? 'Poistu' : 'Exit'}
            </button>
          </div>

          {/* Connected Players */}
          <div>
            <h4 className="text-xs font-black text-zinc-400 uppercase tracking-wider mb-3">
              {isFi ? 'Liittyneet pelaajat' : 'Connected Players'} ({currentRoom.connectedPlayers.length})
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {currentRoom.connectedPlayers.map((p) => (
                <div
                  key={p.userId}
                  className="bg-[#0D121B] border border-[#1A2335] p-3.5 rounded-2xl flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-3.5 h-3.5 rounded-full ring-2 ring-white/20"
                      style={{ backgroundColor: p.avatarColor }}
                    />
                    <span className="text-sm font-bold text-white">{p.name}</span>
                  </div>
                  {p.isHost && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-[#00C896]/20 text-[#00C896] border border-[#00C896]/30">
                      Host
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Host Start Button */}
          {currentRoom.hostUserId === currentUser.uid ? (
            <div className="pt-4 border-t border-[#1C263A] flex justify-end">
              <button
                type="button"
                onClick={handleStartRoomMatch}
                className="flex items-center gap-2 px-7 py-3.5 rounded-2xl font-black bg-[#00C896] hover:bg-[#00DFAB] text-[#090B0F] transition-all shadow-lg shadow-[#00C896]/20 min-h-[48px]"
              >
                <Play className="w-4 h-4 fill-[#090B0F]" />
                {isFi ? 'Aloita peli' : 'Start Match'}
              </button>
            </div>
          ) : (
            <div className="text-center py-4 text-xs font-bold text-zinc-400 animate-pulse">
              {isFi ? 'Odotetaan huoneen ylläpitäjän käynnistystä...' : 'Waiting for host to start match...'}
            </div>
          )}
        </div>
      ) : (
        /* Create / Join Cards */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Create Room */}
          <div className="bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <Plus className="w-4 h-4 text-[#00C896]" />
              <h3 className="text-sm font-black text-white uppercase tracking-wider">
                {isFi ? 'Luo uusi huone' : 'Create New Room'}
              </h3>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-zinc-400 block mb-1">
                  {isFi ? 'Pelimuoto' : 'Mode'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {([501, 301, 101] as GameMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`py-2.5 rounded-xl text-xs font-black transition-all min-h-[44px] ${
                        mode === m
                          ? 'bg-[#00C896] text-[#090B0F] shadow-md ring-2 ring-[#00C896]'
                          : 'bg-[#182030] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-zinc-400 block mb-1">
                  {isFi ? 'Lopetussääntö' : 'Finish Rule'}
                </label>
                <select
                  value={finishRule}
                  onChange={(e) => setFinishRule(e.target.value as FinishRule)}
                  className="w-full bg-[#182030] border border-[#222E44] rounded-xl px-3 py-2.5 text-xs font-bold text-white focus:outline-none focus:border-[#00C896] min-h-[44px]"
                >
                  <option value="double_out">Double Out (Virallinen)</option>
                  <option value="straight_out">Straight Out</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              disabled={isCreating}
              onClick={handleCreateRoom}
              className="w-full py-3.5 rounded-2xl font-black bg-[#00C896] hover:bg-[#00DFAB] disabled:opacity-50 text-[#090B0F] transition-all shadow-md flex items-center justify-center gap-2 text-xs mt-2 min-h-[48px]"
            >
              {isCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-[#090B0F]" />}
              {isFi ? 'Luo pelihuone' : 'Generate Room'}
            </button>
          </div>

          {/* Join Room */}
          <div className="bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <LogIn className="w-4 h-4 text-[#00C896]" />
                <h3 className="text-sm font-black text-white uppercase tracking-wider">
                  {isFi ? 'Liity koodilla' : 'Join with Code'}
                </h3>
              </div>
              <p className="text-xs text-zinc-400 mb-4">
                {isFi
                  ? 'Syötä ystävältäsi saatu koodi liittyäksesi otteluun.'
                  : 'Enter the invite code from your friend to join the match lobby.'}
              </p>

              <div>
                <label className="text-xs font-bold text-zinc-400 block mb-1.5">
                  {isFi ? 'Huonekoodi' : 'Room Code'}
                </label>
                <input
                  type="text"
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value)}
                  placeholder="esim. DART-4821"
                  className="w-full bg-[#182030] border border-[#222E44] rounded-xl px-4 py-3 text-sm font-mono font-bold text-white uppercase placeholder-zinc-500 focus:outline-none focus:border-[#00C896] min-h-[44px]"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={!roomCodeInput.trim() || isJoining}
              onClick={handleJoinRoom}
              className="w-full py-3.5 rounded-2xl font-black bg-[#182030] hover:bg-[#202B40] disabled:opacity-50 text-white transition-all shadow-md flex items-center justify-center gap-2 text-xs mt-4 min-h-[48px]"
            >
              {isJoining ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              {isFi ? 'Liity otteluun' : 'Join Match'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};