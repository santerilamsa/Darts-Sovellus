import React, { useState } from 'react';
import { GameMode, FinishRule, Player, GameType } from '../../types/darts';
import { initializeMatch } from '../../engine/scoring';
import {
  Users,
  Target,
  Plus,
  Trash2,
  Play,
  X,
  Settings2
} from 'lucide-react';

interface NewGameModalProps {
  onStartMatch: (newMatch: ReturnType<typeof initializeMatch>) => void;
  onClose: () => void;
  defaultPlayers: Player[];
  language?: 'fi' | 'en';
}

const AVATAR_COLORS = [
  '#10b981', // Emerald
  '#3b82f6', // Blue
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#8b5cf6', // Purple
  '#06b6d4'  // Cyan
];

export const NewGameModal: React.FC<NewGameModalProps> = ({
  onStartMatch,
  onClose,
  defaultPlayers,
  language = 'fi'
}) => {
  const [mode, setMode] = useState<GameMode>(501);
  const [finishRule, setFinishRule] = useState<FinishRule>('double_out');
  const [gameType, setGameType] = useState<GameType>('local');
  const [setsToWin, setSetsToWin] = useState<number>(1);
  const [legsToWin, setLegsToWin] = useState<number>(2);

  const [players, setPlayers] = useState<Player[]>(
    defaultPlayers.length > 0
      ? defaultPlayers
      : [
          {
            id: 'player_1',
            name: 'Testaaja',
            isGuest: false,
            avatarColor: AVATAR_COLORS[0]
          }
        ]
  );
  const [newPlayerName, setNewPlayerName] = useState('');

  const isFi = language === 'fi';

  const handleAddPlayer = () => {
    const trimmed = newPlayerName.trim();
    if (!trimmed) return;
    if (players.length >= 6) return;

    const newPlayer: Player = {
      id: `player_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      name: trimmed,
      isGuest: true,
      avatarColor: AVATAR_COLORS[players.length % AVATAR_COLORS.length]
    };

    setPlayers([...players, newPlayer]);
    setNewPlayerName('');
  };

  const handleRemovePlayer = (id: string) => {
    if (players.length <= 1) return;
    setPlayers(players.filter((p) => p.id !== id));
  };

  const handleStart = () => {
    if (players.length === 0) return;
    const match = initializeMatch(
      players,
      mode,
      finishRule,
      setsToWin,
      legsToWin,
      players.length === 1 ? 'solo' : gameType
    );
    onStartMatch(match);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-xl w-full p-6 shadow-2xl my-8">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">
                {isFi ? 'Uusi darts-ottelu' : 'New Darts Match'}
              </h2>
              <p className="text-xs text-zinc-400">
                {isFi ? 'Valitse pelimuoto, säännöt ja pelaajat' : 'Configure mode, rules & players'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-4 space-y-5">
          {/* Game Mode: 501 / 301 / 101 */}
          <div>
            <label className="text-xs font-bold text-zinc-300 uppercase tracking-wider block mb-2">
              {isFi ? '1. Pelimuoto' : '1. Game Mode'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([501, 301, 101] as GameMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`py-3 rounded-2xl font-black text-lg transition-all ${
                    mode === m
                      ? 'bg-emerald-500 text-zinc-950 ring-2 ring-emerald-300 shadow-lg'
                      : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700/80'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Finish Rule: Double Out vs Straight Out */}
          <div>
            <label className="text-xs font-bold text-zinc-300 uppercase tracking-wider block mb-2">
              {isFi ? '2. Lopetussääntö' : '2. Finish Rule'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFinishRule('double_out')}
                className={`p-3 rounded-2xl text-left border transition-all ${
                  finishRule === 'double_out'
                    ? 'bg-emerald-950/40 border-emerald-500/60 ring-1 ring-emerald-500/40 text-emerald-300'
                    : 'bg-zinc-800/80 border-zinc-700/50 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                <div className="font-bold text-sm">Double Out</div>
                <div className="text-[11px] opacity-75 mt-0.5">
                  {isFi ? 'Virallinen: lopetus tuplalla tai Bullilla' : 'Official: finish on double or bull'}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setFinishRule('straight_out')}
                className={`p-3 rounded-2xl text-left border transition-all ${
                  finishRule === 'straight_out'
                    ? 'bg-emerald-950/40 border-emerald-500/60 ring-1 ring-emerald-500/40 text-emerald-300'
                    : 'bg-zinc-800/80 border-zinc-700/50 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                <div className="font-bold text-sm">Straight Out</div>
                <div className="text-[11px] opacity-75 mt-0.5">
                  {isFi ? 'Vapaa: mikä tahansa osuma nollaan' : 'Free: any hit to zero wins'}
                </div>
              </button>
            </div>
          </div>

          {/* Sets and Legs */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-zinc-300 uppercase tracking-wider block mb-1.5">
                {isFi ? 'Erät voittoon (Sets)' : 'Sets to Win'}
              </label>
              <select
                value={setsToWin}
                onChange={(e) => setSetsToWin(Number(e.target.value))}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-emerald-500"
              >
                {[1, 2, 3, 5].map((num) => (
                  <option key={num} value={num}>
                    {num} {isFi ? (num === 1 ? 'erä' : 'erää') : (num === 1 ? 'set' : 'sets')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-zinc-300 uppercase tracking-wider block mb-1.5">
                {isFi ? 'Legit erävoittoon' : 'Legs to Win Set'}
              </label>
              <select
                value={legsToWin}
                onChange={(e) => setLegsToWin(Number(e.target.value))}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-emerald-500"
              >
                {[1, 2, 3, 4, 5].map((num) => (
                  <option key={num} value={num}>
                    {num} {isFi ? (num === 1 ? 'legi' : 'legiä') : (num === 1 ? 'leg' : 'legs')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Players Management */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-zinc-300 uppercase tracking-wider">
                {isFi ? 'Pelaajat (1-6)' : 'Players (1-6)'}
              </label>
              <span className="text-xs text-zinc-400">
                {players.length} / 6
              </span>
            </div>

            {/* Existing Players List */}
            <div className="space-y-2 mb-3 max-h-40 overflow-y-auto">
              {players.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between bg-zinc-800/80 px-3 py-2 rounded-xl border border-zinc-700/60"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-3.5 h-3.5 rounded-full ring-2 ring-white/20"
                      style={{ backgroundColor: p.avatarColor }}
                    />
                    <span className="text-sm font-bold text-zinc-200">
                      {p.name}
                    </span>
                    <span className="text-[10px] text-zinc-400 font-mono">
                      #{idx + 1}
                    </span>
                  </div>
                  {players.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemovePlayer(p.id)}
                      className="text-zinc-500 hover:text-red-400 p-1 transition-colors"
                      title={isFi ? 'Poista' : 'Remove'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Add Player Input */}
            {players.length < 6 && (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPlayer();
                    }
                  }}
                  placeholder={isFi ? 'Lisää vieraspelaaja...' : 'Add guest player...'}
                  className="flex-1 bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleAddPlayer}
                  disabled={!newPlayerName.trim()}
                  className="px-3 py-2 rounded-xl bg-zinc-700 hover:bg-zinc-600 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 transition-all"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {isFi ? 'Lisää' : 'Add'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Start Game Action */}
        <div className="pt-4 border-t border-zinc-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm font-bold text-zinc-400 hover:text-white transition-colors"
          >
            {isFi ? 'Peruuta' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={handleStart}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 active:scale-98 transition-all shadow-lg shadow-emerald-500/20"
          >
            <Play className="w-4 h-4 fill-zinc-950" />
            {isFi ? 'Aloita peli' : 'Start Match'}
          </button>
        </div>
      </div>
    </div>
  );
};
