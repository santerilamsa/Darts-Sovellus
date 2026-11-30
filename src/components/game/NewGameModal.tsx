/** @file Collects players and rules before creating a match. Code provenance requires author verification. */

import React, { useState } from 'react';
import { GameMode, FinishRule, Player, GameType } from '../../types/darts';
import { initializeMatch } from '../../engine/scoring';
import {
  Target,
  Plus,
  Trash2,
  Play,
  X,
  Dumbbell
} from 'lucide-react';
import { BoardIcon } from '../navigation/BrandMark';

interface NewGameModalProps {
  onStartMatch: (newMatch: ReturnType<typeof initializeMatch>) => void;
  onClose: () => void;
  // [AI] Avaa harjoituspelit (esim. Bob's 27) ottelun sijaan.
  onOpenTraining?: () => void;
  defaultPlayers: Player[];
  language?: 'fi' | 'en';
  // [AI] Asetuksissa valittu suosikkitupla, joka on valmiiksi valittuna uudessa pelissä.
  defaultPreferredDouble?: number | null;
  // [AI] Asetuksissa valitut oletukset uuden pelin alkuarvoiksi.
  defaultMode?: GameMode;
  defaultFinishRule?: FinishRule;
  defaultSetsToWin?: number;
  defaultLegsToWin?: number;
}

const AVATAR_COLORS = [
  '#5DB283', // Emerald
  '#3b82f6', // Blue
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#8b5cf6', // Purple
  '#06b6d4'  // Cyan
];

/** Collects players and rules before creating a match.  @remarks Code provenance requires author verification. */
export const NewGameModal: React.FC<NewGameModalProps> = ({
  onStartMatch,
  onClose,
  onOpenTraining,
  defaultPlayers,
  language = 'fi',
  defaultPreferredDouble = null,
  defaultMode = 501,
  defaultFinishRule = 'double_out',
  defaultSetsToWin = 1,
  defaultLegsToWin = 2
}) => {
  const [mode, setMode] = useState<GameMode>(defaultMode);
  const [finishRule, setFinishRule] = useState<FinishRule>(defaultFinishRule);
  const [gameType] = useState<GameType>('local');
  const [setsToWin, setSetsToWin] = useState<number>(defaultSetsToWin);
  const [legsToWin, setLegsToWin] = useState<number>(defaultLegsToWin);
  // [AI] Suosikkitupla tälle pelille (vain Double Out).
  const [preferredDouble, setPreferredDouble] = useState<number | null>(defaultPreferredDouble);

  const [players, setPlayers] = useState<Player[]>(
    defaultPlayers.length > 0
      ? defaultPlayers
      : [
          {
            id: 'player_1',
            name: language === 'fi' ? 'Pelaaja 1' : 'Player 1',
            isGuest: false,
            avatarColor: AVATAR_COLORS[0]
          }
        ]
  );
  const [newPlayerName, setNewPlayerName] = useState('');

  const isFi = language === 'fi';

  /** Adds the entered player to the match setup.  @remarks Code provenance requires author verification. */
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

  /** Removes the selected player from the match setup.  @remarks Code provenance requires author verification. */
  const handleRemovePlayer = (id: string) => {
    if (players.length <= 1) return;
    setPlayers(players.filter((p) => p.id !== id));
  };

  /** Builds a match using the selected players and rules.  @remarks Code provenance requires author verification. */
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
    // [AI] Suosikkitupla tallennetaan otteluun, jolloin checkout-ehdotukset päättyvät siihen.
    onStartMatch({ ...match, preferredDouble: finishRule === 'double_out' ? preferredDouble : null });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-panel border border-line rounded-xl max-w-xl w-full p-6 sm:p-7 my-8">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-line">
          <div className="flex items-center gap-2.5">
            <BoardIcon className="w-10 h-10" />
            <div>
              <h2 className="text-lg font-semibold text-chalk">
                {isFi ? 'Uusi darts-ottelu' : 'New Darts Match'}
              </h2>
              <p className="text-xs text-stone-400">
                {isFi ? 'Valitse pelimuoto, säännöt ja pelaajat' : 'Configure mode, rules & players'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2.5 rounded-lg bg-raised text-stone-400 hover:text-chalk transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label={isFi ? 'Sulje' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-4 space-y-5">
          {/* [AI] Harjoituspelit omassa näkymässään */}
          {onOpenTraining && (
            <button
              type="button"
              onClick={onOpenTraining}
              className="w-full flex items-center justify-between gap-3 p-3.5 rounded-lg bg-raised border border-line-strong text-left hover:bg-raised-2 transition-colors min-h-[54px]"
            >
              <span className="flex items-center gap-2.5">
                <Dumbbell className="w-4 h-4 text-accent" />
                <span>
                  <span className="block text-sm font-semibold text-chalk">
                    {isFi ? 'Harjoituspeli: Bob’s 27' : 'Practice game: Bob’s 27'}
                  </span>
                  <span className="block text-[11px] text-stone-400">
                    {isFi ? 'Tuplaharjoitus yksin, ei vaikuta ottelutilastoihin' : 'Solo doubles practice, not counted in match stats'}
                  </span>
                </span>
              </span>
              <Play className="w-4 h-4 text-stone-400" />
            </button>
          )}

          {/* Game Mode: 501 / 301 / 101 */}
          <div>
            <label className="eyebrow block mb-2">
              {isFi ? '1. Pelimuoto' : '1. Game Mode'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([501, 301, 101] as GameMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`py-3.5 rounded-lg font-semibold text-lg transition-all min-h-[48px] ${
                    mode === m
                      ? 'bg-chalk text-ink'
                      : 'bg-raised text-stone-300 hover:bg-raised-2'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Finish Rule: Double Out vs Straight Out */}
          <div>
            <label className="eyebrow block mb-2">
              {isFi ? '2. Lopetussääntö' : '2. Finish Rule'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFinishRule('double_out')}
                className={`p-3.5 rounded-lg text-left border transition-all min-h-[54px] ${
                  finishRule === 'double_out'
                    ? 'bg-raised-2 border-chalk/70 text-chalk'
                    : 'bg-raised border-line-strong text-stone-300 hover:bg-raised-2'
                }`}
              >
                <div className="font-semibold text-sm">Double Out</div>
                <div className="text-[11px] opacity-75 mt-0.5">
                  {isFi ? 'Virallinen: lopetus tuplalla tai Bullilla' : 'Official: finish on double or bull'}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setFinishRule('straight_out')}
                className={`p-3.5 rounded-lg text-left border transition-all min-h-[54px] ${
                  finishRule === 'straight_out'
                    ? 'bg-raised-2 border-chalk/70 text-chalk'
                    : 'bg-raised border-line-strong text-stone-300 hover:bg-raised-2'
                }`}
              >
                <div className="font-semibold text-sm">Straight Out</div>
                <div className="text-[11px] opacity-75 mt-0.5">
                  {isFi ? 'Vapaa: mikä tahansa osuma nollaan' : 'Free: any hit to zero wins'}
                </div>
              </button>
            </div>

            {/* [AI] Suosikkitupla ennen pelin alkua (vain Double Out) */}
            {finishRule === 'double_out' && (
              <div className="mt-3">
                <label htmlFor="new-game-preferred-double" className="eyebrow block mb-1.5">
                  {isFi ? 'Suosikkitupla' : 'Preferred double'}
                </label>
                <select
                  id="new-game-preferred-double"
                  value={preferredDouble ?? ''}
                  onChange={(e) => setPreferredDouble(e.target.value === '' ? null : Number(e.target.value))}
                  className="w-full bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-sm font-medium text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
                >
                  <option value="">{isFi ? 'Ei suosikkia' : 'No preference'}</option>
                  {Array.from({ length: 20 }, (_, i) => i + 1).map((double) => (
                    <option key={double} value={double}>
                      D{double} ({double * 2})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-stone-400 mt-1">
                  {isFi
                    ? 'Lopetusehdotukset päättyvät tähän tuplaan, kun se on mahdollista.'
                    : 'Checkout suggestions end on this double when possible.'}
                </p>
              </div>
            )}
          </div>

          {/* Sets and Legs */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="eyebrow block mb-1.5">
                {isFi ? 'Erät voittoon (Sets)' : 'Sets to Win'}
              </label>
              <select
                value={setsToWin}
                onChange={(e) => setSetsToWin(Number(e.target.value))}
                className="w-full bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-sm font-medium text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
              >
                {[1, 2, 3, 5].map((num) => (
                  <option key={num} value={num}>
                    {num} {isFi ? (num === 1 ? 'erä' : 'erää') : (num === 1 ? 'set' : 'sets')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="eyebrow block mb-1.5">
                {isFi ? 'Legit erävoittoon' : 'Legs to Win Set'}
              </label>
              <select
                value={legsToWin}
                onChange={(e) => setLegsToWin(Number(e.target.value))}
                className="w-full bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-sm font-medium text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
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
              <label className="eyebrow">
                {isFi ? 'Pelaajat (1-6)' : 'Players (1-6)'}
              </label>
              <span className="text-xs text-stone-400 font-mono">
                {players.length} / 6
              </span>
            </div>

            {/* Existing Players List */}
            <div className="space-y-2 mb-3 max-h-40 overflow-y-auto">
              {players.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between bg-raised px-3.5 py-2.5 rounded-lg border border-line-strong"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-3.5 h-3.5 rounded-full ring-2 ring-white/20"
                      style={{ backgroundColor: p.avatarColor }}
                    />
                    <span className="text-sm font-medium text-stone-200">
                      {p.name}
                    </span>
                    <span className="text-[10px] text-stone-400 font-mono">
                      #{idx + 1}
                    </span>
                  </div>
                  {players.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemovePlayer(p.id)}
                      className="text-stone-500 hover:text-red-400 p-2 min-h-[38px] min-w-[38px] flex items-center justify-center transition-colors"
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
                  className="flex-1 bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-sm text-chalk placeholder-stone-500 focus:outline-none focus:border-stone-400 min-h-[44px]"
                />
                <button
                  type="button"
                  onClick={handleAddPlayer}
                  disabled={!newPlayerName.trim()}
                  className="px-4 py-2.5 rounded-lg bg-raised-2 hover:bg-line-strong disabled:opacity-50 text-chalk font-semibold text-xs flex items-center gap-1.5 transition-all min-h-[44px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {isFi ? 'Lisää' : 'Add'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Start Game Action */}
        <div className="pt-4 border-t border-line flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-3 rounded-lg text-sm font-medium text-stone-400 hover:text-chalk transition-colors min-h-[44px]"
          >
            {isFi ? 'Peruuta' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={handleStart}
            className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink active:scale-98 transition-all min-h-[44px]"
          >
            <Play className="w-4 h-4 fill-ink" />
            {isFi ? 'Aloita peli' : 'Start Match'}
          </button>
        </div>
      </div>
    </div>
  );
};
