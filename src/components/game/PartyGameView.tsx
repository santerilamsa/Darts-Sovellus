/** @file Seurapelien (Shanghai ja Killer) pelinäkymät. Seurapelit eivät vaikuta tilastoihin. */

import React, { useState } from 'react';
import { Flag, Heart, Play, RotateCcw, Skull, Trophy, X } from 'lucide-react';
import { SHANGHAI_DARTS_PER_TURN, ShanghaiHit, ShanghaiState, shanghaiThrow, shanghaiUndo, shanghaiView } from '../../engine/shanghai';
import { KILLER_DARTS_PER_TURN, KillerState, killerThrow, killerUndo, killerView } from '../../engine/killer';
import type { PartyGameState } from '../../engine/storage';

interface PartyGameViewProps {
  state: PartyGameState;
  language?: 'fi' | 'en';
  onUpdate: (next: PartyGameState) => void;
  // Päättynyt tai keskeytetty peli suljetaan (seurapelejä ei tallenneta).
  onClose: () => void;
  onRematch: (finished: PartyGameState) => void;
}

const inputClass =
  'py-2.5 rounded-lg bg-raised border border-line-strong text-stone-200 text-sm font-semibold hover:bg-raised-2 active:scale-95 transition min-h-[48px]';

/** Yhteinen kehys: otsikko, lopetusvahvistus, vuoron tikat ja voittonäkymä. */
const PartyFrame: React.FC<{
  title: string;
  subtitle: string;
  isFi: boolean;
  isFinished: boolean;
  winnerText: string;
  activeName: string;
  turnDarts: string[];
  dartsPerTurn: number;
  canUndo: boolean;
  onUndo: () => void;
  onClose: () => void;
  onRematch: () => void;
  scoreboard: React.ReactNode;
  input: React.ReactNode;
}> = ({ title, subtitle, isFi, isFinished, winnerText, activeName, turnDarts, dartsPerTurn, canUndo, onUndo, onClose, onRematch, scoreboard, input }) => {
  const [confirmEnd, setConfirmEnd] = useState(false);
  return (
    <div className="w-full max-w-3xl mx-auto space-y-3">
      {confirmEnd && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-panel border border-line rounded-xl max-w-sm w-full p-5 space-y-4">
            <h2 className="text-lg font-semibold text-chalk">{isFi ? 'Lopetetaanko peli?' : 'End this game?'}</h2>
            <p className="text-sm text-stone-400">
              {isFi ? 'Seurapelejä ei tallenneta tilastoihin.' : 'Party games are not saved to statistics.'}
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setConfirmEnd(false)}
                className="px-4 py-2.5 rounded-lg text-sm font-medium bg-raised text-stone-300 hover:text-chalk min-h-[44px]"
              >
                {isFi ? 'Jatka peliä' : 'Keep playing'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-red-950/60 text-red-200 border border-red-500/40 hover:bg-red-900/60 min-h-[44px]"
              >
                {isFi ? 'Lopeta' : 'End'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between bg-panel border border-line rounded-lg px-3 py-1">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-chalk">{title}</span>
          <span className="text-xs text-stone-400">{subtitle}</span>
        </div>
        {!isFinished && (
          <button
            type="button"
            onClick={() => setConfirmEnd(true)}
            className="px-3 py-2.5 rounded-lg border border-line bg-raised text-stone-300 hover:text-red-300 hover:border-red-500/40 transition-colors min-h-[44px] flex items-center gap-1.5 text-xs font-medium"
          >
            <Flag className="w-4 h-4" />
            {isFi ? 'Lopeta' : 'End'}
          </button>
        )}
      </div>

      {scoreboard}

      {isFinished ? (
        <div className="bg-panel border border-line rounded-2xl p-6 text-center space-y-3">
          <Trophy className="w-8 h-8 text-amber-400 mx-auto" />
          <h2 className="text-2xl font-semibold text-chalk" data-testid="party-winner">
            {winnerText}
          </h2>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={onUndo}
              className="px-4 py-2.5 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk min-h-[44px] flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              {isFi ? 'Kumoa viimeinen tikka' : 'Undo last dart'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk min-h-[44px]"
            >
              {isFi ? 'Sulje' : 'Close'}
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
      ) : (
        <>
          <div className="flex items-center justify-between bg-panel border border-line rounded-lg px-4 py-2">
            <div>
              <div className="eyebrow">{isFi ? 'Vuorossa' : 'Throwing'}</div>
              <div className="font-semibold text-chalk" data-testid="party-active-player">{activeName}</div>
            </div>
            <div className="flex gap-2" aria-label={isFi ? 'Vuoron tikat' : 'Darts this turn'}>
              {Array.from({ length: dartsPerTurn }, (_, i) => {
                const d = turnDarts[i];
                return (
                  <div
                    key={i}
                    className={`min-w-12 h-10 px-1 rounded-lg border flex items-center justify-center text-xs font-mono ${
                      d !== undefined ? 'border-accent bg-accent/15 text-accent' : 'border-line-strong text-stone-600'
                    }`}
                  >
                    {d ?? i + 1}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-panel border border-line rounded-xl p-3 space-y-2">
            {input}
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              className="w-full py-2.5 rounded-lg bg-raised border border-line-strong text-stone-300 text-sm font-semibold hover:bg-raised-2 disabled:opacity-40 min-h-[44px] flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              {isFi ? 'Kumoa' : 'Undo'}
            </button>
          </div>
        </>
      )}
    </div>
  );
};

/** Pistetaulun pelaajakortti. */
const PlayerCard: React.FC<{ name: string; color: string; active: boolean; children: React.ReactNode; dim?: boolean }> = ({
  name,
  color,
  active,
  children,
  dim
}) => (
  <div
    aria-current={active ? 'true' : undefined}
    className={`rounded-lg border p-2.5 ${active ? 'border-accent bg-accent/10' : 'border-line bg-panel'} ${dim ? 'opacity-40' : ''}`}
  >
    <div className="flex items-center gap-1.5">
      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
      <span className={`text-xs font-semibold truncate ${active ? 'text-accent' : 'text-stone-300'}`}>{name}</span>
    </div>
    {children}
  </div>
);

const ShanghaiGame: React.FC<PartyGameViewProps & { state: ShanghaiState }> = ({ state, language = 'fi', onUpdate, onClose, onRematch }) => {
  const isFi = language === 'fi';
  const view = shanghaiView(state);
  const active = state.players[view.activePlayerIndex];
  const names = (ids: string[]) => state.players.filter((p) => ids.includes(p.id)).map((p) => p.name).join(' & ');
  const winnerText = view.shanghaiBy
    ? `Shanghai! ${names([view.shanghaiBy])} ${isFi ? 'voitti!' : 'wins!'}`
    : view.winnerIds.length > 1
      ? `${isFi ? 'Tasapeli' : 'Draw'}: ${names(view.winnerIds)}`
      : `${names(view.winnerIds)} ${isFi ? 'voitti!' : 'wins!'}`;
  const hitLabel = (h: ShanghaiHit) => (h === 0 ? '–' : `${h === 3 ? 'T' : h === 2 ? 'D' : 'S'}${view.target}`);

  return (
    <PartyFrame
      title="Shanghai"
      subtitle={`${isFi ? 'Kierros' : 'Round'} ${view.round}/${state.rounds}`}
      isFi={isFi}
      isFinished={view.isFinished}
      winnerText={winnerText}
      activeName={active?.name ?? ''}
      turnDarts={view.currentTurnDarts.map(hitLabel)}
      dartsPerTurn={SHANGHAI_DARTS_PER_TURN}
      canUndo={state.darts.length > 0}
      onUndo={() => onUpdate(shanghaiUndo(state))}
      onClose={onClose}
      onRematch={() => onRematch(state)}
      scoreboard={
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {state.players.map((p, i) => (
            <PlayerCard key={p.id} name={p.name} color={p.avatarColor} active={!view.isFinished && i === view.activePlayerIndex}>
              <div className="text-2xl font-mono font-semibold text-chalk" data-testid={`shanghai-score-${i}`}>
                {view.scores[p.id]}
              </div>
            </PlayerCard>
          ))}
        </div>
      }
      input={
        <>
          <div className="text-center">
            <div className="eyebrow">{isFi ? 'Kohde' : 'Target'}</div>
            <div className="text-4xl font-display font-bold text-chalk" data-testid="shanghai-target">{view.target}</div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {([1, 2, 3] as const).map((h) => (
              <button key={h} type="button" onClick={() => onUpdate(shanghaiThrow(state, h))} className={inputClass}>
                {h === 1 ? (isFi ? 'Yksi' : 'Single') : h === 2 ? (isFi ? 'Tupla' : 'Double') : isFi ? 'Kolmoinen' : 'Triple'}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onUpdate(shanghaiThrow(state, 0))}
              className={`${inputClass} flex items-center justify-center gap-1`}
            >
              <X className="w-4 h-4" />
              {isFi ? 'Huti' : 'Miss'}
            </button>
          </div>
          <p className="text-[11px] text-stone-500">
            {isFi
              ? `Heitä kierroksen numeroon (1–${state.rounds}). Osuma tuo numeron arvon kerrottuna (tupla ×2, kolmoinen ×3). Yksi, tupla ja kolmoinen samalla vuorolla on Shanghai ja voittaa heti. Muuten eniten pisteitä voittaa.`
              : `Throw at the round number (1–${state.rounds}). A hit scores the number times the multiplier. A single, double and triple in one turn is a Shanghai and wins instantly. Otherwise the highest score wins.`}
          </p>
        </>
      }
    />
  );
};

const KillerGame: React.FC<PartyGameViewProps & { state: KillerState }> = ({ state, language = 'fi', onUpdate, onClose, onRematch }) => {
  const isFi = language === 'fi';
  const view = killerView(state);
  const active = state.players[view.activePlayerIndex];
  const winner = state.players.find((p) => p.id === view.winnerId);
  const isKiller = (id: string) => view.killers.includes(id);
  const dartLabel = (target: string | null) => (target === null ? '–' : `D${state.numbers[target]}`);

  return (
    <PartyFrame
      title="Killer"
      subtitle={isFi ? `${state.lives} elämää` : `${state.lives} lives`}
      isFi={isFi}
      isFinished={view.isFinished}
      winnerText={`${winner?.name ?? ''} ${isFi ? 'voitti!' : 'wins!'}`}
      activeName={active ? `${active.name}${isKiller(active.id) ? (isFi ? ' (tappaja)' : ' (killer)') : ''}` : ''}
      turnDarts={view.currentTurnDarts.map(dartLabel)}
      dartsPerTurn={KILLER_DARTS_PER_TURN}
      canUndo={state.darts.length > 0}
      onUndo={() => onUpdate(killerUndo(state))}
      onClose={onClose}
      onRematch={() => onRematch(state)}
      scoreboard={
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {state.players.map((p, i) => {
            const lives = view.lives[p.id];
            return (
              <PlayerCard
                key={p.id}
                name={p.name}
                color={p.avatarColor}
                active={!view.isFinished && i === view.activePlayerIndex}
                dim={lives <= 0}
              >
                <div className="flex items-end justify-between mt-1">
                  <span className="text-2xl font-mono font-semibold text-chalk">D{state.numbers[p.id]}</span>
                  {isKiller(p.id) && lives > 0 && (
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-red-300">
                      <Skull className="w-3.5 h-3.5" />
                      {isFi ? 'Tappaja' : 'Killer'}
                    </span>
                  )}
                </div>
                <div className="flex gap-0.5 mt-1" aria-label={`${lives} ${isFi ? 'elämää' : 'lives'}`} data-testid={`killer-lives-${i}`}>
                  {Array.from({ length: state.lives }, (_, k) => (
                    <Heart key={k} className={`w-3.5 h-3.5 ${k < lives ? 'text-red-400 fill-red-400' : 'text-stone-600'}`} />
                  ))}
                </div>
              </PlayerCard>
            );
          })}
        </div>
      }
      input={
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {state.players.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={view.lives[p.id] <= 0}
                onClick={() => onUpdate(killerThrow(state, p.id))}
                className={`${inputClass} disabled:opacity-30`}
                aria-label={`D${state.numbers[p.id]} ${p.name}`}
              >
                D{state.numbers[p.id]} <span className="text-xs font-normal text-stone-400">{p.name}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => onUpdate(killerThrow(state, null))}
              className={`${inputClass} flex items-center justify-center gap-1`}
            >
              <X className="w-4 h-4" />
              {isFi ? 'Huti' : 'Miss'}
            </button>
          </div>
          <p className="text-[11px] text-stone-500">
            {isFi
              ? 'Jokaisella on oma numero. Osu ensin oman numerosi tuplaan, niin sinusta tulee tappaja. Tappajan osuma vastustajan tuplaan vie tältä elämän, ja osuma omaan tuplaan vie oman elämän. Viimeinen jäljellä oleva voittaa.'
              : 'Everyone has a number. Hit the double of your own number to become a killer. A killer’s hit on an opponent’s double takes one of their lives, and a hit on your own double takes one of yours. The last player standing wins.'}
          </p>
        </>
      }
    />
  );
};

/** Valitsee seurapelin näkymän. */
export const PartyGameView: React.FC<PartyGameViewProps> = (props) =>
  props.state.game === 'shanghai' ? (
    <ShanghaiGame {...props} state={props.state} />
  ) : (
    <KillerGame {...props} state={props.state} />
  );
