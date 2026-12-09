/** @file Collects players and rules before creating a match. Code provenance requires author verification. */

import React, { useState } from 'react';
import { bestOfText } from '../../engine/matchStats';
import { BotLevel, CricketVariant, GameMode, FinishRule, Player, GameType, StartRule } from '../../types/darts';
import { initializeMatch } from '../../engine/scoring';
import {
  Target,
  Plus,
  Trash2,
  Play,
  X,
  Bot,
  ChevronUp,
  ChevronDown
} from 'lucide-react';
import { BOT_LEVELS, botName } from '../../engine/bot';
import { BoardIcon } from '../navigation/BrandMark';
import { PreferredDoublesPicker } from '../settings/PreferredDoublesPicker';

interface NewGameModalProps {
  onStartMatch: (newMatch: ReturnType<typeof initializeMatch>) => void;
  // [AI] Cricket on oma ottelumuotonsa: aloitetaan valituilla pelaajilla.
  onStartCricket?: (players: Player[], variant: CricketVariant) => void;
  // Seurapelit (Shanghai, Killer) 2-6 pelaajalle; eivät vaikuta tilastoihin.
  onStartParty?: (game: 'shanghai' | 'killer', players: Player[]) => void;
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

/** Uusi ottelu -ikkunan pelit: 501, muut X01-pisteet, Cricket sekä seurapelit Shanghai ja Killer. */
type GameKind = '501' | 'x01' | 'cricket' | 'shanghai' | 'killer';
type X01Score = 301 | 701 | 1001;

const MAIN_KINDS: { kind: GameKind; label: string }[] = [
  { kind: '501', label: '501' },
  { kind: 'x01', label: 'X01' },
  { kind: 'cricket', label: 'Cricket' }
];
const PARTY_KINDS: { kind: 'shanghai' | 'killer'; label: string }[] = [
  { kind: 'shanghai', label: 'Shanghai' },
  { kind: 'killer', label: 'Killer' }
];
const X01_SCORES: X01Score[] = [301, 701, 1001];

/** Valintanapin tyyli (valittu tai ei). */
const choiceClass = (selected: boolean) =>
  `p-3 rounded-lg text-left border transition-all min-h-[54px] ${
    selected ? 'bg-raised-2 border-chalk/70 text-chalk' : 'bg-raised border-line-strong text-stone-300 hover:bg-raised-2'
  }`;

/** Pelimuotonapin tyyli. */
const kindClass = (selected: boolean, size: 'lg' | 'md') =>
  `rounded-lg font-semibold transition-all ${size === 'lg' ? 'py-3.5 text-lg min-h-[52px]' : 'py-2.5 text-sm min-h-[44px]'} ${
    selected ? 'bg-chalk text-ink' : 'bg-raised text-stone-300 hover:bg-raised-2'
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
  onStartParty,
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
  const [gameKind, setGameKind] = useState<GameKind>(defaultMode === 501 || defaultMode === 101 ? '501' : 'x01');
  const [x01Score, setX01Score] = useState<X01Score>(
    defaultMode === 701 || defaultMode === 1001 ? defaultMode : 301
  );
  const isX01 = gameKind === '501' || gameKind === 'x01';
  const isParty = gameKind === 'shanghai' || gameKind === 'killer';
  const [finishRule, setFinishRule] = useState<FinishRule>(defaultFinishRule);
  const [startRule, setStartRule] = useState<StartRule>('straight_in');
  const [cricketVariant, setCricketVariant] = useState<CricketVariant>('standard');
  const [gameType] = useState<GameType>('local');
  const [setsToWin, setSetsToWin] = useState<number>(defaultSetsToWin);
  const [legsToWin, setLegsToWin] = useState<number>(defaultLegsToWin);
  // Suosikkituplat tälle pelille (Double Out ja Master Out).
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

  const [botLevel, setBotLevel] = useState<BotLevel>('casual');

  const isFi = language === 'fi';
  // Seurapeleissä tarvitaan vähintään kaksi pelaajaa.
  const minPlayers = isParty ? 2 : 1;
  const hasBot = players.some((p) => p.bot);
  const hasHuman = players.some((p) => !p.bot);
  // Botti pelaa x01:tä ja Cricketiä, ei seurapelejä; mukana on oltava vähintään yksi ihminen.
  const startBlocker =
    players.length < minPlayers
      ? isFi
        ? 'Lisää vähintään toinen pelaaja.'
        : 'Add at least one more player.'
      : !hasHuman
        ? isFi
          ? 'Lisää vähintään yksi pelaaja bottien lisäksi.'
          : 'Add at least one human player.'
        : isParty && hasBot
          ? isFi
            ? 'Botti ei pelaa seurapelejä. Poista botti listalta.'
            : 'Bots do not play party games. Remove the bot.'
          : null;
  const canStart = startBlocker === null;

  /** Lisää botin valitulla tasolla. */
  const handleAddBot = () => {
    if (players.length >= 6) return;
    const sameLevel = players.filter((p) => p.bot === botLevel).length;
    const bot: Player = {
      id: `bot_${botLevel}_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      name: botName(botLevel, isFi) + (sameLevel > 0 ? ` ${sameLevel + 1}` : ''),
      isGuest: true,
      avatarColor: '#78716c',
      bot: botLevel
    };
    setPlayers([...players, bot]);
  };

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
  // [AI] Heittojärjestyksen vaihto: pelaaja siirtyy paikasta from paikkaan to.
  const movePlayer = (from: number, to: number) => {
    if (to < 0 || to >= players.length) return;
    const next = [...players];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setPlayers(next);
  };

  const handleRemovePlayer = (id: string) => {
    if (players.length <= 1) return;
    setPlayers(players.filter((p) => p.id !== id));
  };

  /** Builds a match using the selected players and rules.  @remarks Code provenance requires author verification. */
  const handleStart = () => {
    if (!canStart) return;
    if (gameKind === 'cricket') {
      onStartCricket?.(players, cricketVariant);
      return;
    }
    if (gameKind === 'shanghai' || gameKind === 'killer') {
      onStartParty?.(gameKind, players);
      return;
    }
    const match = initializeMatch(
      players,
      gameKind === '501' ? 501 : x01Score,
      finishRule,
      setsToWin,
      legsToWin,
      players.length === 1 ? 'solo' : gameType,
      startRule
    );
    // Suosikkituplat tallennetaan otteluun, jolloin checkout-ehdotukset päättyvät niihin.
    onStartMatch({
      ...match,
      preferredDoubles: finishRule !== 'straight_out' ? preferredDoubles : [],
      // Bottiottelu on harjoitusottelu: ei tilastoihin, tulostauluun eikä pilveen.
      ...(hasBot ? { practice: true } : {})
    });
  };

  const ruleButtons = <T extends string>(
    options: readonly (readonly [T, string, string])[],
    value: T,
    onChange: (v: T) => void,
    cols: string
  ) => (
    <div className={`grid ${cols} gap-2`}>
      {options.map(([rule, label, help]) => (
        <button key={rule} type="button" onClick={() => onChange(rule)} aria-pressed={value === rule} className={choiceClass(value === rule)}>
          <div className="font-semibold text-sm">{label}</div>
          <div className="text-[11px] opacity-75 mt-0.5">{help}</div>
        </button>
      ))}
    </div>
  );

  // [AI] Ikkuna mahtuu aina näkymään: otsikko ja Aloita peli -rivi pysyvät paikallaan,
  // ja vain asetukset vierivät ikkunan sisällä (yläreuna ei katoa näkymän yläpuolelle).
  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-8">
      <div
        className="bg-panel border border-line rounded-xl max-w-xl w-full max-h-full flex flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
        data-testid="new-game-modal"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-5 sm:px-7 pt-5 sm:pt-7 pb-4 border-b border-line">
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

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-7 py-4 space-y-5" data-testid="new-game-modal-body">
          {/* Pelimuoto: 501, X01 (301/701/1001) tai Cricket sekä seurapelit */}
          <div>
            <label className="eyebrow block mb-2">
              {isFi ? '1. Pelimuoto' : '1. Game Mode'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {MAIN_KINDS.map(({ kind, label }) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setGameKind(kind)}
                  aria-pressed={gameKind === kind}
                  className={kindClass(gameKind === kind, 'lg')}
                >
                  {label}
                </button>
              ))}
            </div>
            {gameKind === 'x01' && (
              <div className="grid grid-cols-3 gap-2 mt-2" role="group" aria-label={isFi ? 'Aloituspisteet' : 'Starting score'}>
                {X01_SCORES.map((score) => (
                  <button
                    key={score}
                    type="button"
                    onClick={() => setX01Score(score)}
                    aria-pressed={x01Score === score}
                    className={choiceClass(x01Score === score) + ' text-center font-semibold min-h-[44px] py-2'}
                  >
                    {score}
                  </button>
                ))}
              </div>
            )}

            <label className="eyebrow block mt-3 mb-2">{isFi ? 'Seurapelit' : 'Party games'}</label>
            <div className="grid grid-cols-2 gap-2">
              {PARTY_KINDS.map(({ kind, label }) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setGameKind(kind)}
                  aria-pressed={gameKind === kind}
                  className={kindClass(gameKind === kind, 'md')}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {isX01 && (
          <>
          {/* Lopetussääntö: Double Out, Master Out tai Straight Out */}
          <div>
            <label className="eyebrow block mb-2">
              {isFi ? '2. Lopetussääntö' : '2. Finish Rule'}
            </label>
            {ruleButtons<FinishRule>(
              [
                ['double_out', 'Double Out', isFi ? 'Virallinen: tupla tai Bull' : 'Official: double or bull'],
                ['master_out', 'Master Out', isFi ? 'Tupla, tripla tai Bull' : 'Double, triple or bull'],
                ['straight_out', 'Straight Out', isFi ? 'Mikä tahansa osuma nollaan' : 'Any hit to zero']
              ],
              finishRule,
              setFinishRule,
              'grid-cols-3'
            )}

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

          {/* Aloitussääntö: Straight In, Double In tai Master In */}
          <div>
            <label className="eyebrow block mb-2">{isFi ? '3. Aloitussääntö' : '3. Start Rule'}</label>
            {ruleButtons<StartRule>(
              [
                ['straight_in', 'Straight In', isFi ? 'Virallinen: pisteet heti' : 'Official: every dart scores'],
                ['double_in', 'Double In', isFi ? 'Legi avataan tuplalla' : 'Open the leg with a double'],
                ['master_in', 'Master In', isFi ? 'Tupla tai tripla avaa legin' : 'Open with a double or triple']
              ],
              startRule,
              setStartRule,
              'grid-cols-3'
            )}
          </div>

          {/* Sets and Legs */}
          <div>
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
          <p className="text-[11px] text-stone-400 mt-1.5" data-testid="best-of">{bestOfText(setsToWin, legsToWin, isFi)}</p>
          </div>
          </>
          )}

          {gameKind === 'cricket' && (
            <div>
              <label className="eyebrow block mb-2">{isFi ? '2. Muunnelma' : '2. Variant'}</label>
              {ruleButtons<CricketVariant>(
                [
                  ['standard', 'Standard', isFi ? 'Ylimääräiset osumat ovat omia pisteitä' : 'Extra hits score for you'],
                  ['cut_throat', 'Cut-Throat', isFi ? 'Ylimääräiset osumat ovat vastustajien pisteitä' : 'Extra hits score for opponents']
                ],
                cricketVariant,
                setCricketVariant,
                'grid-cols-2'
              )}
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

          {isParty && (
            <p className="text-xs text-stone-400 bg-raised rounded-lg p-3" data-testid="party-rules">
              {gameKind === 'shanghai'
                ? isFi
                  ? 'Shanghai: seitsemän kierrosta, ja kierroksen numero on kohde (1–7). Osuma tuo numeron arvon kerrottuna. Yksi, tupla ja kolmoinen samalla vuorolla voittaa heti. Seurapelit eivät vaikuta tilastoihin.'
                  : 'Shanghai: seven rounds, and the round number is the target (1–7). A hit scores the number times the multiplier. A single, double and triple in one turn wins instantly. Party games do not affect statistics.'
                : isFi
                  ? 'Killer: jokainen saa oman numeron ja kolme elämää. Osu oman numerosi tuplaan, niin sinusta tulee tappaja, ja vie sitten muiden elämiä osumalla heidän tuplaansa. Viimeinen jäljellä oleva voittaa. Seurapelit eivät vaikuta tilastoihin.'
                  : 'Killer: everyone gets a number and three lives. Hit the double of your number to become a killer, then take lives by hitting the other players’ doubles. The last player standing wins. Party games do not affect statistics.'}
            </p>
          )}

          {/* Players Management */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="eyebrow">
                {isFi ? `Pelaajat (${minPlayers}-6) · Heittojärjestys` : `Players (${minPlayers}-6) · Throw order`}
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
                    {p.bot && <Bot className="w-3.5 h-3.5 text-stone-400" aria-label={isFi ? 'botti' : 'bot'} />}
                    <span className="text-[10px] text-stone-400 font-mono">
                      #{idx + 1}
                    </span>
                  </div>
                  {players.length > 1 && (
                    <div className="flex items-center">
                      <button
                        type="button"
                        onClick={() => movePlayer(idx, idx - 1)}
                        disabled={idx === 0}
                        data-testid={`player-up-${idx}`}
                        className="text-stone-500 hover:text-chalk disabled:opacity-25 p-2 min-h-[38px] min-w-[32px] flex items-center justify-center"
                        aria-label={isFi ? `Siirrä ${p.name} ylemmäs` : `Move ${p.name} up`}
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => movePlayer(idx, idx + 1)}
                        disabled={idx === players.length - 1}
                        className="text-stone-500 hover:text-chalk disabled:opacity-25 p-2 min-h-[38px] min-w-[32px] flex items-center justify-center"
                        aria-label={isFi ? `Siirrä ${p.name} alemmas` : `Move ${p.name} down`}
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemovePlayer(p.id)}
                        className="text-stone-500 hover:text-red-400 p-2 min-h-[38px] min-w-[38px] flex items-center justify-center transition-colors"
                        title={isFi ? 'Poista' : 'Remove'}
                        aria-label={isFi ? `Poista ${p.name}` : `Remove ${p.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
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
            {/* Botti (x01 ja Cricket): taso ja lisäys */}
            {!isParty && players.length < 6 && (
              <div className="flex gap-2 mt-2">
                <select
                  value={botLevel}
                  onChange={(e) => setBotLevel(e.target.value as BotLevel)}
                  aria-label={isFi ? 'Botin taso' : 'Bot level'}
                  className="flex-1 bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-sm text-chalk min-h-[44px]"
                >
                  {BOT_LEVELS.map((l) => (
                    <option key={l.level} value={l.level}>
                      {isFi ? l.nameFi : l.nameEn} (~{l.average})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddBot}
                  className="px-4 py-2.5 rounded-lg bg-raised-2 hover:bg-line-strong text-chalk font-semibold text-xs flex items-center gap-1.5 transition-all min-h-[44px]"
                >
                  <Bot className="w-3.5 h-3.5" />
                  {isFi ? 'Lisää botti' : 'Add bot'}
                </button>
              </div>
            )}
            {hasBot && !isParty && (
              <p className="text-[11px] text-stone-400 mt-1.5" data-testid="bot-practice-note">
                {isFi
                  ? 'Bottiottelu on harjoitusottelu: tulokset eivät näy tilastoissa eivätkä tulostaulussa. Luku sulkeissa on botin 3 tikan keskiarvo.'
                  : 'A bot match is a practice match: results are not included in statistics or the leaderboard. The number in brackets is the bot’s 3-dart average.'}
              </p>
            )}
          </div>
        </div>

        {/* Start Game Action */}
        <div className="shrink-0 px-5 sm:px-7 pt-4 pb-5 sm:pb-7 border-t border-line flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-3 rounded-lg text-sm font-medium text-stone-400 hover:text-chalk transition-colors min-h-[44px]"
          >
            {isFi ? 'Peruuta' : 'Cancel'}
          </button>
          {startBlocker && <span className="text-xs text-amber-400 mr-auto">{startBlocker}</span>}
          <button
            type="button"
            onClick={handleStart}
            disabled={!canStart}
            className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi disabled:opacity-40 text-ink active:scale-98 transition-all min-h-[44px]"
          >
            <Play className="w-4 h-4 fill-ink" />
            {isFi ? 'Aloita peli' : 'Start Match'}
          </button>
        </div>
      </div>
    </div>
  );
};
