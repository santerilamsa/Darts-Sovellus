import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { UserProfile, MatchState, GameMode, FinishRule } from '../../types/darts';
import { FirestoreService, OnlineRoomData } from '../../firebase/service';
import { loginWithGoogle } from '../../firebase/config';
import { initializeMatch } from '../../engine/scoring';
import { ActiveGameView } from '../game/ActiveGameView';
import {
  Globe,
  Users,
  Copy,
  Check,
  Play,
  LogIn,
  Plus,
  ArrowRight,
  ShieldAlert,
  Loader2,
  Share2
} from 'lucide-react';

interface MultiplayerViewProps {
  currentUser: User | null;
  profile: UserProfile;
  onFinishMatch: (match: MatchState) => void;
  language?: 'fi' | 'en';
}

export const MultiplayerView: React.FC<MultiplayerViewProps> = ({
  currentUser,
  profile,
  onFinishMatch,
  language = 'fi'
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
  const [setsToWin, setSetsToWin] = useState(1);
  const [legsToWin, setLegsToWin] = useState(2);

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
      const initialMatch = initializeMatch(
        [
          {
            id: currentUser.uid,
            name: profile.nickname || profile.firstName,
            isGuest: false,
            avatarColor: profile.avatarColor
          }
        ],
        mode,
        finishRule,
        setsToWin,
        legsToWin,
        'online'
      );

      await FirestoreService.createRoom(code, profile, initialMatch);

      setCurrentRoom({
        roomCode: code,
        hostUserId: currentUser.uid,
        hostName: profile.nickname || profile.firstName,
        matchState: initialMatch,
        status: 'waiting',
        connectedPlayers: [
          {
            userId: currentUser.uid,
            name: profile.nickname || profile.firstName,
            avatarColor: profile.avatarColor,
            isHost: true
          }
        ],
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
    } catch (err) {
      setErrorMsg(isFi ? 'Huoneen luonti epäonnistui' : 'Failed to create room');
      console.error(err);
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinRoom = async () => {
    const code = roomCodeInput.trim().toUpperCase();
    if (!code || !currentUser) return;
    setErrorMsg(null);
    setIsJoining(true);

    try {
      const room = await FirestoreService.joinRoom(code, profile);
      if (!room) {
        setErrorMsg(isFi ? 'Huonetta ei löytynyt koodilla' : 'Room not found with this code');
        setIsJoining(false);
        return;
      }
      setCurrentRoom(room);
    } catch (err) {
      setErrorMsg(isFi ? 'Huoneeseen liittyminen epäonnistui' : 'Failed to join room');
      console.error(err);
    } finally {
      setIsJoining(false);
    }
  };

  const handleStartRoomMatch = async () => {
    if (!currentRoom) return;
    try {
      const updatedMatch: MatchState = {
        ...currentRoom.matchState,
        playerScores: currentRoom.connectedPlayers.reduce(
          (acc, p) => ({ ...acc, [p.userId]: currentRoom.matchState.mode }),
          {}
        ),
        turnStartScore: currentRoom.connectedPlayers.reduce(
          (acc, p) => ({ ...acc, [p.userId]: currentRoom.matchState.mode }),
          {}
        ),
        legsWon: currentRoom.connectedPlayers.reduce((acc, p) => ({ ...acc, [p.userId]: 0 }), {}),
        setsWon: currentRoom.connectedPlayers.reduce((acc, p) => ({ ...acc, [p.userId]: 0 }), {})
      };
      await FirestoreService.updateRoomMatch(currentRoom.roomCode, updatedMatch);
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateOnlineMatch = async (updated: MatchState) => {
    if (!currentRoom) return;
    await FirestoreService.updateRoomMatch(currentRoom.roomCode, updated);
  };

  const copyRoomCode = () => {
    if (!currentRoom) return;
    navigator.clipboard.writeText(currentRoom.roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // If in active playing game
  if (currentRoom && currentRoom.status === 'playing') {
    return (
      <div className="space-y-4">
        <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-2xl p-3 flex items-center justify-between text-xs font-bold text-emerald-300">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
            <span>{isFi ? 'Live-ottelu:' : 'Live Match:'} {currentRoom.roomCode}</span>
          </div>
          <button
            type="button"
            onClick={() => setCurrentRoom(null)}
            className="px-3 py-1 rounded-lg bg-zinc-800 text-zinc-300 hover:text-white"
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
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Globe className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-black uppercase tracking-wider text-emerald-400">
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
            onClick={loginWithGoogle}
            className="flex items-center gap-2 px-5 py-2.5 rounded-2xl font-bold text-xs bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition-all shadow-lg"
          >
            <LogIn className="w-4 h-4" />
            {isFi ? 'Kirjaudu Googlella' : 'Sign in with Google'}
          </button>
        ) : (
          <div className="flex items-center gap-2 bg-zinc-800/80 px-3.5 py-1.5 rounded-xl border border-zinc-700">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            <span className="text-xs font-bold text-white">{currentUser.displayName || currentUser.email}</span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="bg-red-500/20 border border-red-500/50 text-red-200 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-red-400" />
          {errorMsg}
        </div>
      )}

      {!currentUser ? (
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-10 text-center shadow-xl space-y-4">
          <Globe className="w-12 h-12 mx-auto text-emerald-400/60" />
          <h3 className="text-lg font-black text-white">
            {isFi ? 'Kirjaudu sisään pelataksesi verkossa' : 'Sign in to play online'}
          </h3>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            {isFi
              ? 'Verkkomoninpeli ja pilvipohjainen tilastojen synkronointi edellyttävät Google-kirjautumista.'
              : 'Multiplayer matches and cloud synchronization require signing in.'}
          </p>
          <button
            type="button"
            onClick={loginWithGoogle}
            className="px-6 py-3 rounded-xl font-bold text-sm bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition-all shadow-md inline-flex items-center gap-2"
          >
            <LogIn className="w-4 h-4" />
            {isFi ? 'Kirjaudu Google-tilillä' : 'Sign in with Google'}
          </button>
        </div>
      ) : currentRoom ? (
        /* Room Lobby */
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 shadow-xl space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
            <div>
              <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider block">
                {isFi ? 'Pelihuone' : 'Match Lobby'}
              </span>
              <div className="flex items-center gap-3 mt-1">
                <span className="text-3xl font-black font-mono tracking-wider text-emerald-400">
                  {currentRoom.roomCode}
                </span>
                <button
                  type="button"
                  onClick={copyRoomCode}
                  className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors"
                  title={isFi ? 'Kopioi koodi' : 'Copy code'}
                >
                  {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCurrentRoom(null)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-zinc-800 text-zinc-400 hover:text-white"
            >
              {isFi ? 'Poistu' : 'Exit'}
            </button>
          </div>

          {/* Connected Players */}
          <div>
            <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-3">
              {isFi ? 'Liittyneet pelaajat' : 'Connected Players'} ({currentRoom.connectedPlayers.length})
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {currentRoom.connectedPlayers.map((p) => (
                <div
                  key={p.userId}
                  className="bg-zinc-950/60 border border-zinc-800 p-3.5 rounded-2xl flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-3.5 h-3.5 rounded-full ring-2 ring-white/20"
                      style={{ backgroundColor: p.avatarColor }}
                    />
                    <span className="text-sm font-bold text-white">{p.name}</span>
                  </div>
                  {p.isHost && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      Host
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Host Start Button */}
          {currentRoom.hostUserId === currentUser.uid ? (
            <div className="pt-4 border-t border-zinc-800 flex justify-end">
              <button
                type="button"
                onClick={handleStartRoomMatch}
                className="flex items-center gap-2 px-6 py-3 rounded-2xl font-black bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition-all shadow-lg shadow-emerald-500/20"
              >
                <Play className="w-4 h-4 fill-zinc-950" />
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
          <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <Plus className="w-4 h-4 text-emerald-400" />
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
                      className={`py-2 rounded-xl text-xs font-bold transition-all ${
                        mode === m
                          ? 'bg-emerald-500 text-zinc-950 shadow-md'
                          : 'bg-zinc-800 text-zinc-400 hover:text-white'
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
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-emerald-500"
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
              className="w-full py-3 rounded-2xl font-black bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 transition-all shadow-md flex items-center justify-center gap-2 text-xs mt-2"
            >
              {isCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-zinc-950" />}
              {isFi ? 'Luo pelihuone' : 'Generate Room'}
            </button>
          </div>

          {/* Join Room */}
          <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <LogIn className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-black text-white uppercase tracking-wider">
                  {isFi ? 'Liity koodilla' : 'Join with Code'}
                </h3>
              </div>
              <p className="text-xs text-zinc-400 mb-4">
                {isFi
                  ? 'Syötä ystävältäsi saatu 8-merkkinen koodi liittyäksesi otteluun.'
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
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-3 text-sm font-mono font-bold text-white uppercase placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={!roomCodeInput.trim() || isJoining}
              onClick={handleJoinRoom}
              className="w-full py-3 rounded-2xl font-black bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-white transition-all shadow-md flex items-center justify-center gap-2 text-xs mt-4"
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
