/** @file Cricket-pelinäkymä: pistetaulu, tikkojen syöttö ja voittonäkymä. */

import React, { useEffect, useRef, useState } from 'react';
import { Bot, Flag, Play, RotateCcw, SkipForward, Trophy, X } from 'lucide-react';
import { CricketDart, CricketState } from '../../types/darts';
import {
  CRICKET_DARTS_PER_TURN,
  CRICKET_MARKS_TO_CLOSE,
  CRICKET_NUMBERS,
  cricketDartsThrown,
  cricketEndTurn,
  cricketNumberLabel,
  cricketRoundsPlayed,
  cricketThrow,
  cricketUndo,
  isCutThroat
} from '../../engine/cricket';
import { BOT_DART_DELAY, botCricketDart } from '../../engine/bot';
import { useWakeLock } from '../../hooks/useWakeLock';

interface CricketGameViewProps {
  state: CricketState;
  language?: 'fi' | 'en';
  onUpdate: (next: CricketState) => void;
  // Päättynyt peli tallennetaan historiaan (tilastot) ja keskeneräinen peli tyhjennetään.
  onFinish: (finished: CricketState) => void;
  // Tallentaa päättyneen pelin ja aloittaa uuden samoilla pelaajilla.
  onRematch: (finished: CricketState) => void;
  // Hylkää keskeneräisen pelin tallentamatta (verkkopelissä: poistuu huoneesta).
  onAbandon: () => void;
  // [AI] Verkkopeli: oma pelaajatunnus. Tikat voi syöttää vain omalla vuorolla, eikä kumoaminen ole käytössä.
  myPlayerId?: string;
  // Verkkopelin tulosnäkymän lisäsisältö (uusintaottelu).
  resultExtra?: React.ReactNode;
  // Katsojatila: peli näkyy reaaliajassa, mutta tikkoja ei syötetä ja poistuminen ei ole luovutus.
  spectator?: boolean;
}

/** Merkintöjen symboli: / = 1, X = 2, suljettu = ympyröity X. */
const MarkSymbol: React.FC<{ marks: number }> = ({ marks }) => {
  if (marks <= 0) return <span className="text-stone-700">·</span>;
  if (marks === 1) return <span className="text-stone-200 font-bold">/</span>;
  if (marks === 2) return <span className="text-stone-200 font-bold">✕</span>;
  return (
    <span className="inline-flex w-6 h-6 items-center justify-center rounded-full border-2 border-accent text-accent text-xs font-bold">
      ✕
    </span>
  );
};

/** Cricket-pelinäkymä: pistetaulu, tikkojen syöttö ja voittonäkymä. */
export const CricketGameView: React.FC<CricketGameViewProps> = ({
  state,
  language = 'fi',
  onUpdate,
  onFinish,
  onRematch,
  onAbandon,
  myPlayerId,
  resultExtra,
  spectator = false
}) => {
  const isFi = language === 'fi';
  useWakeLock(!state.isFinished);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const activePlayer = state.players[state.activePlayerIndex];
  const solo = state.players.length === 1;
  const online = myPlayerId !== undefined;
  // [AI] Verkkopelissä kesken pelin poistuminen on luovutus (paitsi jos pelaaja on jo luovuttanut).
  const forfeits = online && !spectator && !state.isFinished && !state.forfeitedPlayerIds?.includes(myPlayerId ?? '');
  // Verkossa vain vuorossa oleva pelaaja syöttää tikat; paikallisesti aina.
  // [AI] Botti heittää automaattisesti omalla vuorollaan (vain paikallisessa pelissä).
  const botLevel = !online && !state.isFinished ? activePlayer?.bot : undefined;
  const canInput = !spectator && (!online || activePlayer?.id === myPlayerId) && !botLevel;

  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;
  useEffect(() => {
    if (!botLevel) return;
    const timer = setTimeout(() => onUpdateRef.current(cricketThrow(state, botCricketDart(state, botLevel))), BOT_DART_DELAY);
    return () => clearTimeout(timer);
  }, [state, botLevel]);

  // [AI] Kumoaminen palaa viimeisimpään ihmispelaajan tikkaan: botin tikat ohitetaan,
  // muuten botti heittäisi kumotun tikan heti uudelleen.
  const undoTarget = (() => {
    let next = cricketUndo(state);
    while (next.events.length > 0 && next.players[next.activePlayerIndex]?.bot) next = cricketUndo(next);
    return next;
  })();
  const canUndo = state.events.length > 0 && !undoTarget.players[undoTarget.activePlayerIndex]?.bot;

  const throwDart = (sector: number, multiplier: 1 | 2 | 3) => {
    const dart: CricketDart = { sector, multiplier };
    onUpdate(cricketThrow(state, dart));
  };

  const winner = state.players.find((p) => p.id === state.winnerPlayerId);

  return (
    <div className="w-full max-w-3xl mx-auto space-y-3">
      {confirmAbandon && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-panel border border-line rounded-xl max-w-sm w-full p-5 space-y-4">
            <h2 className="text-lg font-semibold text-chalk">
              {forfeits
                ? isFi ? 'Luovutetaanko peli?' : 'Forfeit the game?'
                : online ? (isFi ? 'Poistutaanko huoneesta?' : 'Leave the room?') : isFi ? 'Lopetetaanko peli?' : 'End this game?'}
            </h2>
            <p className="text-sm text-stone-400">
              {forfeits
                ? isFi
                  ? 'Poistuminen kesken pelin on luovutus. Jos jäljelle jää yksi pelaaja, hän voittaa; muuten peli jatkuu muilla. Sinulle kirjataan tappio.'
                  : 'Leaving during the game is a forfeit. If one player remains, they win; otherwise the others continue. You get a loss.'
                : online
                ? isFi
                  ? 'Voit poistua huoneesta. Peli jatkuu muilla pelaajilla.'
                  : 'You can leave the room. The game continues for the other players.'
                : isFi
                  ? 'Keskeneräistä peliä ei tallenneta tilastoihin.'
                  : 'The unfinished game will not be saved to statistics.'}
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setConfirmAbandon(false)}
                className="px-4 py-2.5 rounded-lg text-sm font-medium bg-raised text-stone-300 hover:text-chalk min-h-[44px]"
              >
                {isFi ? 'Jatka peliä' : 'Keep playing'}
              </button>
              <button
                type="button"
                onClick={onAbandon}
                className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-red-950/60 text-red-200 border border-red-500/40 hover:bg-red-900/60 min-h-[44px]"
              >
                {forfeits ? (isFi ? 'Luovuta ja poistu' : 'Forfeit and leave') : online ? (isFi ? 'Poistu' : 'Leave') : isFi ? 'Lopeta' : 'End'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between bg-panel border border-line rounded-lg px-3 py-1">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-chalk">Cricket</span>
          {isCutThroat(state) && (
            <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-accent/15 text-accent border border-accent/30">
              Cut-Throat
            </span>
          )}
          <span className="text-xs text-stone-400">
            {isFi ? 'Kierros' : 'Round'} {Math.floor(state.turns.length / state.players.length) + 1}
          </span>
        </div>
        {!state.isFinished && (
          <button
            type="button"
            onClick={() => (spectator ? onAbandon() : setConfirmAbandon(true))}
            className="px-3 py-2.5 rounded-lg border border-line bg-raised text-stone-300 hover:text-red-300 hover:border-red-500/40 transition-colors min-h-[44px] flex items-center gap-1.5 text-xs font-medium"
          >
            <Flag className="w-4 h-4" />
            {spectator ? (isFi ? 'Lopeta katselu' : 'Stop watching') : online ? (isFi ? 'Poistu' : 'Leave') : isFi ? 'Lopeta' : 'End'}
          </button>
        )}
      </div>

      {/* Pistetaulu */}
      <div className="bg-panel border border-line rounded-xl overflow-hidden">
        <table className="w-full text-center">
          <thead>
            <tr className="border-b border-line">
              <th className="py-2 px-2 w-16" />
              {state.players.map((p, i) => {
                const isActive = !state.isFinished && i === state.activePlayerIndex;
                return (
                  <th
                    key={p.id}
                    className={`py-2 px-2 align-bottom ${isActive ? 'bg-accent/10' : ''}`}
                    aria-current={isActive ? 'true' : undefined}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.avatarColor }} />
                      <span className={`text-xs font-semibold truncate max-w-[6rem] ${isActive ? 'text-accent' : 'text-stone-300'}`}>
                        {p.name}
                      </span>
                    </div>
                    <div className="text-2xl font-mono font-semibold text-chalk" data-testid={`cricket-points-${i}`}>
                      {state.points[p.id] ?? 0}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {CRICKET_NUMBERS.map((n) => (
              <tr key={n} className="border-t border-line">
                <td className="py-2 px-2 font-mono font-semibold text-stone-200">{cricketNumberLabel(n)}</td>
                {state.players.map((p, i) => (
                  <td
                    key={p.id}
                    className={`py-2 px-2 ${!state.isFinished && i === state.activePlayerIndex ? 'bg-accent/10' : ''}`}
                  >
                    <MarkSymbol marks={state.marks[p.id]?.[n] ?? 0} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {state.isFinished ? (
        <div className="bg-panel border border-line rounded-2xl p-6 text-center space-y-3">
          <Trophy className="w-8 h-8 text-amber-400 mx-auto" />
          <h2 className="text-2xl font-semibold text-chalk" data-testid="cricket-winner">
            {winner ? `${winner.name} ${isFi ? 'voitti!' : 'wins!'}` : ''}
          </h2>
          <div className="grid gap-2 text-sm" style={{ gridTemplateColumns: `repeat(${Math.min(state.players.length, 3)}, minmax(0, 1fr))` }}>
            {state.players.map((p) => {
              const rounds = cricketRoundsPlayed(state, p.id);
              const marks = state.turns.filter((t) => t.playerId === p.id).reduce((sum, t) => sum + t.marks, 0);
              return (
                <div key={p.id} className="bg-raised rounded-lg p-2">
                  <div className="text-xs text-stone-400 truncate">{p.name}</div>
                  <div className="font-mono text-chalk">
                    MPR {rounds > 0 ? (marks / rounds).toFixed(2) : '0.00'}
                  </div>
                  <div className="text-[11px] text-stone-500">
                    {cricketDartsThrown(state, p.id)} {isFi ? 'tikkaa' : 'darts'}
                  </div>
                </div>
              );
            })}
          </div>
          {resultExtra && <div className="max-w-sm mx-auto pt-2">{resultExtra}</div>}
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {!online && (
              <button
                type="button"
                onClick={() => onUpdate(undoTarget)}
                disabled={!canUndo}
                className="disabled:opacity-40 px-4 py-2.5 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk min-h-[44px] flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                {isFi ? 'Kumoa viimeinen tikka' : 'Undo last dart'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onFinish(state)}
              className="px-4 py-2.5 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk min-h-[44px]"
            >
              {spectator ? (isFi ? 'Poistu' : 'Leave') : online ? (isFi ? 'Tallenna ja poistu' : 'Save and leave') : isFi ? 'Tallenna ja sulje' : 'Save and close'}
            </button>
            {!online && (
              <button
                type="button"
                onClick={() => onRematch(state)}
                className="px-5 py-2.5 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink min-h-[44px] flex items-center gap-1.5"
              >
                <Play className="w-4 h-4 fill-ink" />
                {isFi ? 'Uusi peli samoilla' : 'Rematch'}
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Vuorossa */}
          <div className="flex items-center justify-between bg-panel border border-line rounded-lg px-4 py-2">
            <div>
              <div className="eyebrow">{isFi ? 'Vuorossa' : 'Throwing'}</div>
              <div className="font-semibold text-chalk">{activePlayer?.name}</div>
            </div>
            <div className="flex gap-2" aria-label={isFi ? 'Vuoron tikat' : 'Darts this turn'}>
              {Array.from({ length: CRICKET_DARTS_PER_TURN }, (_, i) => {
                const d = state.currentTurnDarts[i];
                return (
                  <div
                    key={i}
                    className={`w-12 h-10 rounded-lg border flex items-center justify-center text-xs font-mono ${
                      d ? 'border-accent bg-accent/15 text-accent' : 'border-line-strong text-stone-600'
                    }`}
                  >
                    {d ? (d.sector === 0 ? '–' : `${d.multiplier === 3 ? 'T' : d.multiplier === 2 ? 'D' : 'S'}${cricketNumberLabel(d.sector)}`) : i + 1}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Syöttö */}
          {botLevel ? (
            <p className="text-center text-xs text-stone-400 py-1 flex items-center justify-center gap-1.5" role="status" data-testid="bot-throwing">
              <Bot className="w-4 h-4" aria-hidden="true" />
              {isFi ? `${activePlayer?.name ?? ''} heittää…` : `${activePlayer?.name ?? ''} is throwing…`}
            </p>
          ) : (
            !canInput && (
              <p className="text-center text-xs text-stone-400 py-1" role="status">
                {isFi ? `Odotetaan pelaajaa ${activePlayer?.name ?? ''}...` : `Waiting for ${activePlayer?.name ?? ''}...`}
              </p>
            )
          )}
          {!spectator && (
          <div
            className={`bg-panel border border-line rounded-xl p-3 space-y-2 ${canInput ? '' : 'opacity-40 pointer-events-none'}`}
            aria-disabled={!canInput}
          >
            {CRICKET_NUMBERS.map((n) => {
              const allClosed = state.players.every((p) => (state.marks[p.id]?.[n] ?? 0) >= CRICKET_MARKS_TO_CLOSE);
              return (
                <div key={n} className={`grid grid-cols-[3.5rem_1fr_1fr_1fr] gap-2 items-center ${allClosed ? 'opacity-50' : ''}`}>
                  <span className="font-mono font-semibold text-chalk text-sm">{cricketNumberLabel(n)}</span>
                  {([1, 2, 3] as const).map((m) =>
                    n === 25 && m === 3 ? (
                      <span key={m} />
                    ) : (
                      <button
                        key={m}
                        type="button"
                        onClick={() => throwDart(n, m)}
                        className="py-2.5 rounded-lg bg-raised border border-line-strong text-stone-200 text-sm font-semibold hover:bg-raised-2 active:scale-95 transition min-h-[44px]"
                        aria-label={`${m === 1 ? (isFi ? 'Yksi' : 'Single') : m === 2 ? (isFi ? 'Tupla' : 'Double') : (isFi ? 'Kolmoinen' : 'Triple')} ${cricketNumberLabel(n)}`}
                      >
                        {m === 1 ? 'S' : m === 2 ? 'D' : 'T'}
                      </button>
                    )
                  )}
                </div>
              );
            })}
            <div className={`grid ${online ? 'grid-cols-2' : 'grid-cols-3'} gap-2 pt-1`}>
              <button
                type="button"
                onClick={() => throwDart(0, 1)}
                className="py-2.5 rounded-lg bg-raised border border-line-strong text-stone-300 text-sm font-semibold hover:bg-raised-2 min-h-[44px] flex items-center justify-center gap-1.5"
              >
                <X className="w-4 h-4" />
                {isFi ? 'Huti' : 'Miss'}
              </button>
              <button
                type="button"
                onClick={() => onUpdate(cricketEndTurn(state))}
                className="py-2.5 rounded-lg bg-raised border border-line-strong text-stone-300 text-sm font-semibold hover:bg-raised-2 min-h-[44px] flex items-center justify-center gap-1.5"
              >
                <SkipForward className="w-4 h-4" />
                {solo ? (isFi ? 'Uusi kierros' : 'New round') : isFi ? 'Päätä vuoro' : 'End turn'}
              </button>
              {!online && (
              <button
                type="button"
                onClick={() => onUpdate(undoTarget)}
                disabled={!canUndo}
                className="py-2.5 rounded-lg bg-raised border border-line text-stone-300 text-sm font-semibold hover:text-chalk disabled:opacity-40 min-h-[44px] flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                {isFi ? 'Kumoa' : 'Undo'}
              </button>
              )}
            </div>
          </div>
          )}

          <p className="text-[11px] text-stone-500">
            {isCutThroat(state)
              ? isFi
                ? 'S = yksittäinen, D = tupla, T = kolmoinen. Cut-Throat: kolme merkintää sulkee numeron; ylimääräiset osumat antavat pisteitä jokaiselle vastustajalle, jolla numero on auki. Voittaja sulkee kaikki numerot, ja hänellä on vähiten pisteitä.'
                : 'S = single, D = double, T = triple. Cut-Throat: three marks close a number; extra hits give points to every opponent who has the number open. Close every number with the fewest points to win.'
              : isFi
                ? 'S = yksittäinen, D = tupla, T = kolmoinen. Kolme merkintää sulkee numeron; ylimääräiset osumat antavat pisteitä, jos vastustaja ei ole sulkenut numeroa. Voittaja sulkee kaikki numerot ja johtaa pisteissä.'
                : 'S = single, D = double, T = triple. Three marks close a number; extra hits score points while an opponent has not closed it. Close every number while leading on points to win.'}
          </p>
        </>
      )}
    </div>
  );
};
