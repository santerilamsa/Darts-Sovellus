/** @file Collects players and rules before creating a match. Code provenance requires author verification. */

import React, { useState } from 'react';
import { CricketVariant, GameMode, FinishRule, Player, GameType, StartRule } from '../../types/darts';
import { initializeMatch } from '../../engine/scoring';
import {
  Target,
  Plus,
  Trash2,
  Play,
  X
} from 'lucide-react';
import { BoardIcon } from '../navigation/BrandMark';
import { PreferredDoublesPicker } from '../settings/PreferredDoublesPicker';

interface NewGameModalProps {
  onStartMatch: (newMatch: ReturnType<typeof initializeMatch>) => void;
  // [AI] Cricket on oma ottelumuotonsa: aloitetaan valituilla pelaajilla.
  onStartCricket?: (players: Player[], variant: CricketVariant) => void;
  onClose: () => void;
  defaultPlayers: Player[];
  language?: 'fi' | 'en';
  // Asetuksissa valitut suosikkituplat, jotka ovat valmiiksi valittuina uudessa pelissä.
  defaultPreferredDoubles?: number[];
  // [AI] Asetuksissa valitut oletukset uuden pelin alkuarvoiksi.
  defaultMode?: GameMode;
  defaultFinishRule?: FinishRule;
  defaultSetsToWin?: number;
  defaultLegsToWin?: number;
}

/** Uusi ottelu -ikkunan pelimuodot: 301, 501, 701, 1001 tai Cricket. */
type GameKind = 301 | 501 | 701 | 1001 | 'cricket';

const GAME_KINDS: GameKind[] = [501, 301, 701, 1001, 'cricket'];

/** Valintanapin tyyli (valittu tai ei). */
const choiceClass = (selected: boolean) =>
  `p-3 rounded-lg text-left border transition-all min-h-[54px] ${
    selected ? 'bg-raised-2 border-chalk/70 text-chalk' : 'bg-raised border-line-strong text-stone-300 hover:bg-raised-2'
  }`;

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
  onStartCricket,
  onClose,
  defaultPlayers,
  language = 'fi',
  defaultPreferredDoubles = [],
  defaultMode = 501,
  defaultFinishRule = 'double_out',
  defaultSetsToWin = 1,
  defaultLegsToWin = 2
}) => {
  // [AI] 101 on siirretty Harjoitteluun; asetuksissa vanhana oletuksena ollut 101 muutetaan 501:ksi.
  const [gameKind, setGameKind] = useState<GameKind>(defaultMode === 101 ? 501 : defaultMode);
  const isCricket = gameKind === 'cricket';
  const [finishRule, setFinishRule] = useState<FinishRule>(defaultFinishRule);
  const [startRule, setStartRule] = useState<StartRule>('straight_in');
  const [cricketVariant, setCricketVariant] = useState<CricketVariant>('standard');
  const [gameType] = useState<GameType>('local');
  const [setsToWin, setSetsToWin] = useState<number>(defaultSetsToWin);
  const [legsToWin, setLegsToWin] = useState<number>(defaultLegsToWin);
  // Suosikkituplat tälle pelille (vain Double Out).
  const [preferredDoubles, setPreferredDoubles] = useState<number[]>(defaultPreferredDoubles);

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
    if (gameKind === 'cricket') {
      onStartCricket?.(players, cricketVariant);
      return;
    }
    const match = initializeMatch(
      players,
      gameKind,
      finishRule,
      setsToWin,
      legsToWin,
      players.length === 1 ? 'solo' : gameType,
      startRule
    );
    // Suosikkituplat tallennetaan otteluun, jolloin checkout-ehdotukset päättyvät niihin.
    onStartMatch({ ...match, preferredDoubles: finishRule !== 'straight_out' ? preferredDoubles : [] });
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
          {/* Pelimuoto: 501 / 301 / 701 / 1001 / Cricket (muut pistemäärät ovat harjoittelussa) */}
          <div>
            <label className="eyebrow block mb-2">
              {isFi ? '1. Pelimuoto' : '1. Game Mode'}
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {GAME_KINDS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setGameKind(m)}
                  aria-pressed={gameKind === m}
                  className={`py-3.5 rounded-lg font-semibold text-lg transition-all min-h-[48px] ${
                    gameKind === m
                      ? 'bg-chalk text-ink'
                      : 'bg-raised text-stone-300 hover:bg-raised-2'
                  }`}
                >
                  {m === 'cricket' ? 'Cricket' : m}
                </button>
              ))}
            </div>
          </div>

          {!isCricket && (
          <>
          {/* Aloitussääntö: Straight In tai Double In */}
          <div>
            <label className="eyebrow block mb-2">{isFi ? '2. Aloitussääntö' : '2. Start Rule'}</label>
            <div className="grid grid-cols-2 gap-2">
              {([
                ['straight_in', 'Straight In', isFi ? 'Pisteet laskevat heti' : 'Every dart scores'],
                ['double_in', 'Double In', isFi ? 'Pisteet laskevat tuplasta tai Bullista alkaen' : 'Scoring starts with a double or bull']
              ] as const).map(([rule, label, help]) => (
                <button
                  key={rule}
                  type="button"
                  onClick={() => setStartRule(rule)}
                  aria-pressed={startRule === rule}
                  className={choiceClass(startRule === rule)}
                >
                  <div className="font-semibold text-sm">{label}</div>
                  <div className="text-[11px] opacity-75 mt-0.5">{help}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Lopetussääntö: Double Out, Master Out tai Straight Out */}
          <div>
            <label className="eyebrow block mb-2">
              {isFi ? '3. Lopetussääntö' : '3. Finish Rule'}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {([
                ['double_out', 'Double Out', isFi ? 'Virallinen: lopetus tuplalla tai Bullilla' : 'Official: finish on double or bull'],
                ['master_out', 'Master Out', isFi ? 'Lopetus tuplalla, triplalla tai Bullilla' : 'Finish on double, triple or bull'],
                ['straight_out', 'Straight Out', isFi ? 'Vapaa: mikä tahansa osuma nollaan' : 'Free: any hit to zero wins']
              ] as const).map(([rule, label, help]) => (
                <button
                  key={rule}
                  type="button"
                  onClick={() => setFinishRule(rule)}
                  aria-pressed={finishRule === rule}
                  className={choiceClass(finishRule === rule)}
                >
                  <div className="font-semibold text-sm">{label}</div>
                  <div className="text-[11px] opacity-75 mt-0.5">{help}</div>
                </button>
              ))}
            </div>

            {/* Suosikkituplat ennen pelin alkua (Double Out ja Master Out) */}
            {finishRule !== 'straight_out' && (
              <div className="mt-3">
                <span id="new-game-preferred-doubles-label" className="eyebrow block mb-1.5">
                  {isFi ? 'Suosikkituplat' : 'Preferred doubles'}
                </span>
                <PreferredDoublesPicker
                  labelledBy="new-game-preferred-doubles-label"
                  value={preferredDoubles}
                  onChange={setPreferredDoubles}
                  isFi={isFi}
                />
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

          </>
          )}

          {isCricket && (
            <div>
              <label className="eyebrow block mb-2">{isFi ? '2. Muunnelma' : '2. Variant'}</label>
              <div className="grid grid-cols-2 gap-2">
                {([
                  ['standard', 'Standard', isFi ? 'Ylimääräiset osumat ovat omia pisteitä' : 'Extra hits score for you'],
                  ['cut_throat', 'Cut-Throat', isFi ? 'Ylimääräiset osumat ovat vastustajien pisteitä' : 'Extra hits score for opponents']
                ] as const).map(([variant, label, help]) => (
                  <button
                    key={variant}
                    type="button"
                    onClick={() => setCricketVariant(variant)}
                    aria-pressed={cricketVariant === variant}
                    className={choiceClass(cricketVariant === variant)}
                  >
                    <div className="font-semibold text-sm">{label}</div>
                    <div className="text-[11px] opacity-75 mt-0.5">{help}</div>
                  </button>
                ))}
              </div>
              <p className="text-xs text-stone-400 bg-raised rounded-lg p-3 mt-3">
                {cricketVariant === 'cut_throat'
                  ? isFi
                    ? 'Cut-Throat: numerot 15–20 ja Bull. Kolme merkintää sulkee numeron, ja ylimääräiset osumat antavat pisteitä jokaiselle vastustajalle, jolla numero on auki. Voittaja sulkee kaikki numerot, ja hänellä on vähiten pisteitä. Cricketillä on omat tilastonsa.'
                    : 'Cut-Throat: numbers 15–20 and Bull. Three marks close a number, and extra hits give points to every opponent who has the number open. Win by closing every number with the fewest points. Cricket has its own statistics.'
                  : isFi
                    ? 'Cricket: numerot 15–20 ja Bull. Kolme merkintää sulkee numeron, ylimääräiset osumat tuovat pisteitä niin kauan kuin vastustaja ei ole sulkenut numeroa. Voittaja sulkee kaikki numerot ja johtaa pisteissä. Cricketillä on omat tilastonsa.'
                    : 'Cricket: numbers 15–20 and Bull. Three marks close a number; extra hits score points while an opponent has not closed it. Win by closing every number while leading on points. Cricket has its own statistics.'}
              </p>
            </div>
          )}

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
