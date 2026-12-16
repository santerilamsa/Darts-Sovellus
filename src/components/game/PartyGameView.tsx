/** @file Seurapelien (Shanghai ja Killer) pelinäkymät. Seurapelit eivät vaikuta tilastoihin.
 * Pelitauluja (ShanghaiBoard, KillerBoard) käyttävät paikallinen peli, verkkohuone ja katsoja. */

import React, { useState } from 'react';
import { Flag, Heart, Play, RotateCcw, Skull, Trophy, X } from 'lucide-react';
import {
  SHANGHAI_DARTS_PER_TURN,
  ShanghaiHit,
  ShanghaiState,
  ShanghaiView,
  shanghaiThrow,
  shanghaiUndo,
  shanghaiView
} from '../../engine/shanghai';
import { KILLER_DARTS_PER_TURN, KillerState, KillerView, killerThrow, killerUndo, killerView } from '../../engine/killer';
import type { Player } from '../../types/darts';
import type { PartyGameState } from '../../engine/storage';
import { useWakeLock } from '../../hooks/useWakeLock';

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

/** Pelitaulun ympäristö: paikallinen peli, verkkohuone ja katsoja täydentävät taulun omilla toiminnoillaan. */
export interface PartyBoardProps {
  isFi: boolean;
  // Otsikkorivin painike (Lopeta, Poistu tai Lopeta katselu).
  headerAction?: React.ReactNode;
  // Päättyneen pelin painikkeet voittajan alla.
  resultActions?: React.ReactNode;
  // Kun tämä on annettu, tikkaa ei voi syöttää ja teksti näytetään syötön tilalla (toisen vuoro, katsoja).
  waitingText?: string;
  // Kumoaminen on käytössä vain paikallisessa pelissä.
  undo?: { enabled: boolean; run: () => void };
}

/** Yhteinen kehys: otsikko, vuoron tikat, voittaja ja tikan syöttö. */
const PartyFrame: React.FC<
  PartyBoardProps & {
    title: string;
    subtitle: string;
    isFinished: boolean;
    winnerText: string;
    activeName: string;
    turnDarts: string[];
    dartsPerTurn: number;
    scoreboard: React.ReactNode;
    input: React.ReactNode;
  }
> = ({
  title,
  subtitle,
  isFi,
  headerAction,
  resultActions,
  waitingText,
  undo,
  isFinished,
  winnerText,
  activeName,
  turnDarts,
  dartsPerTurn,
  scoreboard,
  input
}) => (
  <div className="w-full max-w-3xl mx-auto space-y-3">
    <div className="flex items-center justify-between bg-panel border border-line rounded-lg px-3 py-1 min-h-[52px]">
      <div className="flex items-center gap-2">
        <span className="font-semibold text-chalk">{title}</span>
        <span className="text-xs text-stone-400">{subtitle}</span>
      </div>
      {headerAction}
    </div>

    {scoreboard}

    {isFinished ? (
      <div className="bg-panel border border-line rounded-2xl p-6 text-center space-y-3">
        <Trophy className="w-8 h-8 text-amber-400 mx-auto" />
        <h2 className="text-2xl font-semibold text-chalk" data-testid="party-winner">
          {winnerText}
        </h2>
        {resultActions}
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

        {waitingText ? (
          <div className="bg-panel border border-line rounded-xl p-6 text-center text-sm text-stone-400">{waitingText}</div>
        ) : (
          <div className="bg-panel border border-line rounded-xl p-3 space-y-2">
            {input}
            {undo && (
              <button
                type="button"
                disabled={!undo.enabled}
                onClick={undo.run}
                className="w-full py-2.5 rounded-lg bg-raised border border-line-strong text-stone-300 text-sm font-semibold hover:bg-raised-2 disabled:opacity-40 min-h-[44px] flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                {isFi ? 'Kumoa' : 'Undo'}
              </button>
            )}
          </div>
        )}
      </>
    )}
  </div>
);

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

export const ShanghaiBoard: React.FC<
  PartyBoardProps & { players: Player[]; view: ShanghaiView; rounds: number; onThrow: (hit: ShanghaiHit) => void }
> = ({ players, view, rounds, onThrow, ...frame }) => {
  const { isFi } = frame;
  useWakeLock(!view.isFinished);
  const active = players[view.activePlayerIndex];
  const names = (ids: string[]) => players.filter((p) => ids.includes(p.id)).map((p) => p.name).join(' & ');
  const winnerText = view.shanghaiBy
    ? `Shanghai! ${names([view.shanghaiBy])} ${isFi ? 'voitti!' : 'wins!'}`
    : view.winnerIds.length > 1
      ? `${isFi ? 'Tasapeli' : 'Draw'}: ${names(view.winnerIds)}`
      : `${names(view.winnerIds)} ${isFi ? 'voitti!' : 'wins!'}`;
  const hitLabel = (h: ShanghaiHit) => (h === 0 ? '–' : `${h === 3 ? 'T' : h === 2 ? 'D' : 'S'}${view.target}`);

  return (
    <PartyFrame
      {...frame}
      title="Shanghai"
      subtitle={`${isFi ? 'Kierros' : 'Round'} ${view.round}/${rounds}`}
      isFinished={view.isFinished}
      winnerText={winnerText}
      activeName={active?.name ?? ''}
      turnDarts={view.currentTurnDarts.map(hitLabel)}
      dartsPerTurn={SHANGHAI_DARTS_PER_TURN}
      scoreboard={
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {players.map((p, i) => (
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
              <button key={h} type="button" onClick={() => onThrow(h)} className={inputClass}>
                {h === 1 ? (isFi ? 'Yksi' : 'Single') : h === 2 ? (isFi ? 'Tupla' : 'Double') : isFi ? 'Kolmoinen' : 'Triple'}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onThrow(0)}
              className={`${inputClass} flex items-center justify-center gap-1`}
            >
              <X className="w-4 h-4" />
              {isFi ? 'Huti' : 'Miss'}
            </button>
          </div>
          <p className="text-[11px] text-stone-500">
            {isFi
              ? `Heitä kierroksen numeroon (1–${rounds}). Osuma tuo numeron arvon kerrottuna (tupla ×2, kolmoinen ×3). Yksi, tupla ja kolmoinen samalla vuorolla on Shanghai ja voittaa heti. Muuten eniten pisteitä voittaa.`
              : `Throw at the round number (1–${rounds}). A hit scores the number times the multiplier. A single, double and triple in one turn is a Shanghai and wins instantly. Otherwise the highest score wins.`}
          </p>
        </>
      }
    />
  );
};

export const KillerBoard: React.FC<
  PartyBoardProps & {
    players: Player[];
    view: KillerView;
    // Pelaajan oma numero 1-20.
    numbers: Record<string, number>;
    // Elämiä pelin alussa.
    maxLives: number;
    // Pelaajan tunnus, jonka tuplaan osui, tai null = ohi.
    onThrow: (target: string | null) => void;
  }
> = ({ players, view, numbers, maxLives, onThrow, ...frame }) => {
  const { isFi } = frame;
  useWakeLock(!view.isFinished);
  const active = players[view.activePlayerIndex];
  const winner = players.find((p) => p.id === view.winnerId);
  const isKiller = (id: string) => view.killers.includes(id);
  const dartLabel = (target: string | null) => (target === null ? '–' : `D${numbers[target]}`);

  return (
    <PartyFrame
      {...frame}
      title="Killer"
      subtitle={isFi ? `${maxLives} elämää` : `${maxLives} lives`}
      isFinished={view.isFinished}
      winnerText={`${winner?.name ?? ''} ${isFi ? 'voitti!' : 'wins!'}`}
      activeName={active ? `${active.name}${isKiller(active.id) ? (isFi ? ' (tappaja)' : ' (killer)') : ''}` : ''}
      turnDarts={view.currentTurnDarts.map(dartLabel)}
      dartsPerTurn={KILLER_DARTS_PER_TURN}
      scoreboard={
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {players.map((p, i) => {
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
                  <span className="text-2xl font-mono font-semibold text-chalk" data-testid={`killer-number-${i}`}>
                    D{numbers[p.id]}
                  </span>
                  {isKiller(p.id) && lives > 0 && (
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-red-300">
                      <Skull className="w-3.5 h-3.5" />
                      {isFi ? 'Tappaja' : 'Killer'}
                    </span>
                  )}
                </div>
                <div className="flex gap-0.5 mt-1" aria-label={`${lives} ${isFi ? 'elämää' : 'lives'}`} data-testid={`killer-lives-${i}`}>
                  {Array.from({ length: maxLives }, (_, k) => (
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
            {players.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={view.lives[p.id] <= 0}
                onClick={() => onThrow(p.id)}
                className={`${inputClass} disabled:opacity-30`}
                aria-label={`D${numbers[p.id]} ${p.name}`}
              >
                D{numbers[p.id]} <span className="text-xs font-normal text-stone-400">{p.name}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => onThrow(null)}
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

/** Paikallinen seurapeli: lopetusvahvistus, kumoaminen ja uusi peli samoilla pelaajilla. */
export const PartyGameView: React.FC<PartyGameViewProps> = ({ state, language = 'fi', onUpdate, onClose, onRematch }) => {
  const isFi = language === 'fi';
  const [confirmEnd, setConfirmEnd] = useState(false);
  const isFinished = state.game === 'shanghai' ? shanghaiView(state).isFinished : killerView(state).isFinished;
  const undo = () => onUpdate(state.game === 'shanghai' ? shanghaiUndo(state) : killerUndo(state));

  const board: PartyBoardProps = {
    isFi,
    undo: { enabled: state.darts.length > 0, run: undo },
    headerAction: !isFinished && (
      <button
        type="button"
        onClick={() => setConfirmEnd(true)}
        className="px-3 py-2.5 rounded-lg border border-line bg-raised text-stone-300 hover:text-red-300 hover:border-red-500/40 transition-colors min-h-[44px] flex items-center gap-1.5 text-xs font-medium"
      >
        <Flag className="w-4 h-4" />
        {isFi ? 'Lopeta' : 'End'}
      </button>
    ),
    resultActions: (
      <div className="flex flex-wrap justify-center gap-2 pt-2">
        <button
          type="button"
          onClick={undo}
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
          onClick={() => onRematch(state)}
          className="px-5 py-2.5 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink min-h-[44px] flex items-center gap-1.5"
        >
          <Play className="w-4 h-4 fill-ink" />
          {isFi ? 'Uusi peli samoilla' : 'Rematch'}
        </button>
      </div>
    )
  };

  return (
    <>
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
      {state.game === 'shanghai' ? (
        <ShanghaiBoard
          {...board}
          players={state.players}
          view={shanghaiView(state)}
          rounds={state.rounds}
          onThrow={(hit) => onUpdate(shanghaiThrow(state, hit))}
        />
      ) : (
        <KillerBoard
          {...board}
          players={state.players}
          view={killerView(state)}
          numbers={state.numbers}
          maxLives={state.lives}
          onThrow={(target) => onUpdate(killerThrow(state, target))}
        />
      )}
    </>
  );
};
