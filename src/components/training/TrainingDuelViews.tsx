/** @file Harjoittelu kaverin kanssa samalla laitteella: pelaajien valinta, tulostaulu pelin aikana ja lopputulos. */

import React, { useState } from 'react';
import { ArrowLeft, Play, RotateCcw, Trophy, UserPlus, Users, X } from 'lucide-react';
import { SharedTrainingSession } from '../../types/darts';
import {
  DUEL_MAX_PLAYERS,
  DuelScore,
  DuelTrainingGame,
  TrainingDuelState,
  atcTargetCount,
  duelScore,
  duelStandings
} from '../../engine/trainingDuel';
import { CATCH40_COUNT } from '../../engine/catch40';

/** Harjoituspelin nimi. */
export const trainingGameName = (game: DuelTrainingGame): string =>
  ({
    bobs27: "Bob's 27",
    checkout121: '121',
    atc: 'Around the Clock',
    catch40: 'Catch 40',
    halveit: 'Halve-It',
    shanghai_practice: 'Shanghai',
    jdc: 'JDC Challenge'
  })[game];

/** Tulos tekstinä pelin mittayksikössä. */
export function formatDuelScore(score: DuelScore, session: SharedTrainingSession, isFi: boolean): string {
  switch (score.unit) {
    case 'points':
      return `${score.value} ${isFi ? 'p' : 'pts'}`;
    case 'checkouts':
      return session.game === 'catch40'
        ? `${score.value} / ${CATCH40_COUNT}`
        : `${score.value} ${isFi ? 'lopetusta' : 'checkouts'}`;
    case 'darts':
      return `${score.value} ${isFi ? 'tikkaa' : 'darts'}`;
    case 'targets':
      return `${score.value} / ${atcTargetCount(session)}`;
  }
}

interface FriendsPanelProps {
  isFi: boolean;
  playerName: string;
  friends: string[];
  onChange: (friends: string[]) => void;
}

/** Kaverien lisääminen: kun kavereita on, harjoituspeli pelataan vuorotellen samalla laitteella. */
export const FriendsPanel: React.FC<FriendsPanelProps> = ({ isFi, playerName, friends, onChange }) => {
  const [name, setName] = useState('');
  const trimmed = name.trim();
  const isFull = friends.length >= DUEL_MAX_PLAYERS - 1;
  const taken = [playerName, ...friends].some((n) => n.toLowerCase() === trimmed.toLowerCase());
  const canAdd = trimmed.length > 0 && trimmed.length <= 20 && !isFull && !taken;

  const add = () => {
    if (!canAdd) return;
    onChange([...friends, trimmed]);
    setName('');
  };

  return (
    <div className="bg-panel border border-line rounded-xl p-5 space-y-3" data-testid="training-friends">
      <div className="flex items-center gap-2">
        <Users className="w-5 h-5 text-accent" />
        <h2 className="text-lg font-semibold text-chalk">{isFi ? 'Harjoittele kaverin kanssa' : 'Practice with a friend'}</h2>
      </div>
      <p className="text-sm text-stone-400">
        {isFi
          ? `Lisää 1–${DUEL_MAX_PLAYERS - 1} kaveria, niin valitsemasi harjoituspeli pelataan vuorotellen samalla laitteella. Vuoro vaihtuu kierroksen tai yrityksen jälkeen.`
          : `Add 1–${DUEL_MAX_PLAYERS - 1} friends and the practice game you pick is played in turns on this device. The turn changes after each round or attempt.`}
      </p>
      <div className="flex flex-wrap gap-2">
        <span className="px-3 py-1.5 rounded-full bg-chalk text-ink text-sm font-semibold">{playerName}</span>
        {friends.map((f, i) => (
          <span key={f} className="pl-3 pr-1 py-1 rounded-full bg-raised border border-line-strong text-sm text-stone-200 flex items-center gap-1">
            {f}
            <button
              type="button"
              onClick={() => onChange(friends.filter((_, j) => j !== i))}
              aria-label={isFi ? `Poista ${f}` : `Remove ${f}`}
              className="w-7 h-7 rounded-full flex items-center justify-center text-stone-400 hover:text-red-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </span>
        ))}
      </div>
      {!isFull && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={20}
            placeholder={isFi ? 'Kaverin nimi' : "Friend's name"}
            aria-label={isFi ? 'Kaverin nimi' : "Friend's name"}
            className="flex-1 min-w-0 bg-sunk border border-line rounded-lg px-3 py-2.5 text-chalk min-h-[44px]"
          />
          <button
            type="submit"
            disabled={!canAdd}
            className="px-4 py-2.5 rounded-lg bg-raised border border-line-strong text-sm font-semibold text-stone-200 hover:text-chalk disabled:opacity-40 min-h-[44px] flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" />
            {isFi ? 'Lisää' : 'Add'}
          </button>
        </form>
      )}
      {taken && trimmed.length > 0 && (
        <p className="text-xs text-stone-500">{isFi ? 'Nimi on jo listalla.' : 'That name is already on the list.'}</p>
      )}
    </div>
  );
};

interface DuelBarProps {
  duel: TrainingDuelState;
  isFi: boolean;
  onUndoPrevious: () => void;
}

/** Pelaajien tilanne pelin aikana; vuorossa oleva korostettuna. */
export const TrainingDuelBar: React.FC<DuelBarProps> = ({ duel, isFi, onUndoPrevious }) => {
  const last = duel.log[duel.log.length - 1];
  const canUndoPrevious = last !== undefined && last !== duel.active;
  return (
    <div className="w-full max-w-3xl mx-auto mb-3 space-y-2">
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${duel.sessions.length}, minmax(0, 1fr))` }}>
        {duel.sessions.map((s, i) => (
          <div
            key={s.id}
            data-testid={`duel-player-${i}`}
            aria-current={i === duel.active ? 'true' : undefined}
            className={`rounded-lg border px-2 py-1.5 text-center ${
              i === duel.active ? 'border-accent bg-accent/10' : s.isFinished ? 'border-line opacity-60' : 'border-line bg-panel'
            }`}
          >
            <div className={`text-xs truncate ${i === duel.active ? 'text-accent font-semibold' : 'text-stone-400'}`}>{s.playerName}</div>
            <div className="font-mono text-sm text-chalk">{formatDuelScore(duelScore(s), s, isFi)}</div>
            {s.isFinished && <div className="text-[10px] text-stone-500">{isFi ? 'Valmis' : 'Done'}</div>}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-xs text-stone-400">
        <span data-testid="duel-turn">
          {isFi ? 'Vuorossa' : 'Turn'}: <strong className="text-chalk">{duel.sessions[duel.active].playerName}</strong>
        </span>
        {canUndoPrevious && (
          <button
            type="button"
            onClick={onUndoPrevious}
            className="px-3 py-1.5 rounded-lg bg-raised border border-line text-stone-300 hover:text-chalk min-h-[36px] flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {isFi ? `Kumoa edellinen tikka (${duel.sessions[last].playerName})` : `Undo last dart (${duel.sessions[last].playerName})`}
          </button>
        )}
      </div>
    </div>
  );
};

interface DuelResultProps {
  duel: TrainingDuelState;
  isFi: boolean;
  onRematch: () => void;
  onClose: () => void;
  // [AI] Päättyneen pelin viimeisen tikan kumoaminen avaa pelin uudelleen.
  onUndo: () => void;
}

/** Lopputulos: sijoitus ja tulokset. */
export const TrainingDuelResult: React.FC<DuelResultProps> = ({ duel, isFi, onRematch, onClose, onUndo }) => {
  const standings = duelStandings(duel);
  const winners = standings.filter((s) => s.rank === 1);
  return (
    <div className="w-full max-w-3xl mx-auto space-y-4">
      <div className="bg-panel border border-line rounded-2xl p-6 text-center space-y-4">
        <div className="eyebrow">
          {trainingGameName(duel.game)} · {isFi ? 'Lopputulos' : 'Final result'}
        </div>
        <p className="text-2xl font-bold text-chalk flex items-center justify-center gap-2" data-testid="duel-winner">
          <Trophy className="w-6 h-6 text-accent" />
          {winners.length > 1
            ? isFi
              ? `Tasapeli: ${winners.map((w) => w.name).join(', ')}`
              : `Tie: ${winners.map((w) => w.name).join(', ')}`
            : isFi
              ? `${winners[0].name} voitti!`
              : `${winners[0].name} wins!`}
        </p>
        <ol className="divide-y divide-line text-left">
          {standings.map((s) => (
            <li key={s.playerId} className="flex items-center justify-between py-2 text-sm text-stone-300">
              <span className="flex items-center gap-3">
                <span className={`w-6 font-mono ${s.rank === 1 ? 'text-accent' : 'text-stone-500'}`}>{s.rank}.</span>
                {s.name}
                {(duel.sessions[s.index] as { completed?: boolean }).completed === false && (
                  <span className="text-[11px] text-stone-500">{isFi ? '(lopetti kesken)' : '(ended early)'}</span>
                )}
              </span>
              <strong className="font-mono">{formatDuelScore(s.score, duel.sessions[s.index], isFi)}</strong>
            </li>
          ))}
        </ol>
        <p className="text-[11px] text-stone-500">
          {isFi ? 'Oma tuloksesi tallentui harjoitushistoriaan.' : 'Your own result was saved to your training history.'}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {duel.log.length > 0 && (
            <button
              type="button"
              onClick={onUndo}
              data-testid="duel-undo-finished"
              className="px-4 py-2.5 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk min-h-[44px] flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              {isFi ? 'Kumoa viimeinen tikka' : 'Undo last dart'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk min-h-[44px] flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            {isFi ? 'Harjoituksiin' : 'Back to training'}
          </button>
          <button
            type="button"
            onClick={onRematch}
            className="px-5 py-2.5 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink min-h-[44px] flex items-center gap-1.5"
          >
            <Play className="w-4 h-4 fill-ink" />
            {isFi ? 'Uusi peli samoilla' : 'Rematch'}
          </button>
        </div>
      </div>
    </div>
  );
};
