import React, { useState, useEffect } from 'react';
import { MatchState, DartThrow } from '../../types/darts';
import {
  processThrow,
  formatDartThrow,
  computePlayerStats
} from '../../engine/scoring';
import { getCheckoutRoute } from '../../engine/checkouts';
import { sounds } from '../../engine/audio';
import { ScoringKeypad } from './ScoringKeypad';
import {
  RotateCcw,
  Trophy,
  ArrowLeft,
  Volume2,
  VolumeX,
  Sparkles,
  Zap,
  Target,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface ActiveGameViewProps {
  match: MatchState;
  onUpdateMatch: (updated: MatchState) => void;
  onFinishMatch: (completedMatch: MatchState) => void;
  onExit: () => void;
  currentUserId?: string;
  isOnlineGame?: boolean;
  onOnlineThrow?: (dart: DartThrow) => Promise<void>;
  language?: 'fi' | 'en';
}

export const ActiveGameView: React.FC<ActiveGameViewProps> = ({
  match,
  onUpdateMatch,
  onFinishMatch,
  onExit,
  currentUserId,
  isOnlineGame = false,
  onOnlineThrow,
  language = 'fi'
}) => {
  const [historyStack, setHistoryStack] = useState<MatchState[]>([]);
  const [lastBustMessage, setLastBustMessage] = useState<string | null>(null);
  const [legNotification, setLegNotification] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(sounds.enabled);

  const isFi = language === 'fi';
  const activePlayer = match.players[match.activePlayerIndex] || match.players[0];
  const currentScore = match.playerScores[activePlayer.id] ?? match.mode;
  const dartsThrownThisTurn = match.currentTurnDarts.length;
  const dartsRemainingThisTurn = 3 - dartsThrownThisTurn;

  // Checkout route recommendation
  const checkoutSuggestion = getCheckoutRoute(
    currentScore,
    dartsRemainingThisTurn,
    match.finishRule
  );

  // Current turn total
  const turnTotal = match.currentTurnDarts.reduce((sum, d) => sum + (d.isBust ? 0 : d.score), 0);

  // Live player stats
  const activeStats = computePlayerStats(match, activePlayer.id);

  // Check if 180 was scored
  useEffect(() => {
    if (match.currentTurnDarts.length === 3 && turnTotal === 180) {
      sounds.play180Call();
      try {
        confetti({
          particleCount: 80,
          spread: 60,
          origin: { y: 0.6 }
        });
      } catch {
        // ignore
      }
    }
  }, [match.currentTurnDarts, turnTotal]);

  const isMyTurn = !isOnlineGame || !currentUserId || activePlayer.id === currentUserId;

  const handleThrow = async (dart: DartThrow) => {
    if (isOnlineGame && onOnlineThrow) {
      if (!isMyTurn) {
        setLastBustMessage(isFi ? 'Ei ole sinun vuorosi heittää!' : 'Not your turn to throw!');
        setTimeout(() => setLastBustMessage(null), 2500);
        return;
      }
      try {
        await onOnlineThrow(dart);
      } catch (err) {
        setLastBustMessage(err instanceof Error ? err.message : 'Virhe heiton lähetyksessä');
        setTimeout(() => setLastBustMessage(null), 3000);
      }
      return;
    }

    // Save state for undo
    setHistoryStack((prev) => [...prev, JSON.parse(JSON.stringify(match))]);

    const result = processThrow(match, dart);

    if (result.isBust) {
      sounds.playBust();
      setLastBustMessage(isFi ? 'BUST! Pisteet palautettu' : 'BUST! Score restored');
      setTimeout(() => setLastBustMessage(null), 2500);
    } else {
      setLastBustMessage(null);
    }

    if (result.isMatchWin) {
      sounds.playWinFanfare();
      try {
        confetti({
          particleCount: 150,
          spread: 90,
          origin: { y: 0.5 }
        });
      } catch {
        // ignore
      }
      onFinishMatch(result.nextState);
      return;
    }

    if (result.isLegWin) {
      sounds.playWinFanfare();
      try {
        confetti({
          particleCount: 60,
          spread: 50,
          origin: { y: 0.6 }
        });
      } catch {
        // ignore
      }
      setLegNotification(
        result.isSetWin
          ? (isFi ? `${activePlayer.name} voitti ERÄN!` : `${activePlayer.name} won the SET!`)
          : (isFi ? `${activePlayer.name} voitti LEGIN!` : `${activePlayer.name} won the LEG!`)
      );
      setTimeout(() => setLegNotification(null), 3000);
    }

    onUpdateMatch(result.nextState);
  };

  const handleUndo = () => {
    if (historyStack.length === 0) return;
    const previousState = historyStack[historyStack.length - 1];
    setHistoryStack((prev) => prev.slice(0, prev.length - 1));
    onUpdateMatch(previousState);
    setLastBustMessage(null);
  };

  const toggleSound = () => {
    sounds.enabled = !soundEnabled;
    setSoundEnabled(!soundEnabled);
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col gap-4 pb-12">
      {/* Top Header Bar */}
      <div className="flex items-center justify-between bg-zinc-900/80 border border-zinc-800 rounded-2xl px-4 py-3 shadow-lg">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="p-2 rounded-xl bg-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-700 transition-colors"
            title={isFi ? 'Palaa valikkoon' : 'Back to menu'}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm md:text-base text-zinc-100">
                {match.mode} Darts
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-emerald-950/60 text-emerald-400 border border-emerald-500/30">
                {match.finishRule === 'double_out' ? 'Double Out' : 'Straight Out'}
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              {isFi ? 'Erät:' : 'Sets:'} {match.setsToWin} | {isFi ? 'Legit:' : 'Legs:'} {match.legsToWin}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSound}
            className={`p-2 rounded-xl border transition-colors ${
              soundEnabled
                ? 'bg-zinc-800 text-emerald-400 border-zinc-700'
                : 'bg-zinc-900 text-zinc-500 border-zinc-800'
            }`}
            title={soundEnabled ? (isFi ? 'Mykistä äänet' : 'Mute') : (isFi ? 'Ota äänet käyttöön' : 'Unmute')}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            disabled={historyStack.length === 0}
            onClick={handleUndo}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
              historyStack.length > 0
                ? 'bg-zinc-800 hover:bg-zinc-700 text-amber-300 border border-amber-500/30 shadow'
                : 'bg-zinc-900 text-zinc-600 border border-zinc-800 cursor-not-allowed'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isFi ? 'Kumoa' : 'Undo'}</span>
          </button>
        </div>
      </div>

      {/* Notifications banner */}
      {lastBustMessage && (
        <div className="bg-red-500/20 border border-red-500/50 text-red-200 px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 text-sm font-bold animate-pulse shadow-lg">
          <AlertTriangle className="w-4 h-4 text-red-400" />
          {lastBustMessage}
        </div>
      )}

      {legNotification && (
        <div className="bg-emerald-500/20 border border-emerald-500/50 text-emerald-200 px-4 py-3 rounded-xl flex items-center justify-center gap-2 text-base font-extrabold shadow-lg animate-bounce">
          <Sparkles className="w-5 h-5 text-emerald-400" />
          {legNotification}
        </div>
      )}

      {/* Main Active Player Score Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-zinc-900 via-zinc-900 to-zinc-950 border border-zinc-800 p-5 md:p-6 shadow-2xl">
        {/* Glow accent */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-12 bg-emerald-500/15 blur-2xl pointer-events-none" />

        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-4 h-4 rounded-full ring-2 ring-white/20"
              style={{ backgroundColor: activePlayer.avatarColor || '#10b981' }}
            />
            <span className="text-base md:text-lg font-black tracking-wide text-white">
              {activePlayer.name}
            </span>
            <span className="text-xs px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-400 font-mono">
              {isFi ? 'Vuorossa' : 'Throwing'}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs md:text-sm">
            <span className="text-zinc-400">
              {isFi ? 'Erät:' : 'Sets:'}{' '}
              <strong className="text-emerald-400 font-bold">
                {match.setsWon[activePlayer.id] || 0}
              </strong>
            </span>
            <span className="text-zinc-400">
              {isFi ? 'Legit:' : 'Legs:'}{' '}
              <strong className="text-emerald-400 font-bold">
                {match.legsWon[activePlayer.id] || 0}
              </strong>
            </span>
            <span className="text-zinc-400">
              {isFi ? 'Ka:' : 'Avg:'}{' '}
              <strong className="text-zinc-200 font-mono font-bold">
                {activeStats.threeDartAvg}
              </strong>
            </span>
          </div>
        </div>

        {/* Big Score Display */}
        <div className="text-center my-2">
          <div className="text-7xl md:text-8xl font-black font-mono tracking-tight text-white drop-shadow-md">
            {currentScore}
          </div>
        </div>

        {/* Turn Darts Tracker */}
        <div className="mt-4 pt-4 border-t border-zinc-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
              {isFi ? 'Tikat:' : 'Darts:'}
            </span>
            <div className="flex items-center gap-1.5">
              {[0, 1, 2].map((slotIdx) => {
                const dart = match.currentTurnDarts[slotIdx];
                return (
                  <div
                    key={slotIdx}
                    className={`min-w-[42px] px-2 py-1.5 rounded-lg text-center text-xs font-black font-mono transition-all ${
                      dart
                        ? 'bg-zinc-800 text-emerald-400 border border-emerald-500/30'
                        : slotIdx === match.currentTurnDarts.length
                        ? 'bg-zinc-900 border border-emerald-500/50 text-zinc-400 animate-pulse'
                        : 'bg-zinc-900/60 border border-zinc-800 text-zinc-600'
                    }`}
                  >
                    {dart ? formatDartThrow(dart) : '-'}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="text-right">
            <span className="text-xs text-zinc-400 block font-medium">
              {isFi ? 'Vuoron summa' : 'Turn total'}
            </span>
            <span className="text-lg font-black font-mono text-emerald-400">
              +{turnTotal}
            </span>
          </div>
        </div>

        {/* Checkout Suggestion Box */}
        {checkoutSuggestion && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-xs font-bold text-emerald-300">
                {isFi ? 'Lopetussuositus:' : 'Checkout:'}
              </span>
              <div className="flex items-center gap-1.5">
                {checkoutSuggestion.darts.map((dartCode, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono font-black text-xs"
                  >
                    {dartCode}
                  </span>
                ))}
              </div>
            </div>
            {checkoutSuggestion.alternate && (
              <span className="text-[11px] text-zinc-400">
                {isFi ? 'Vaihtoehto:' : 'Alt:'} {checkoutSuggestion.alternate.join(' - ')}
              </span>
            )}
            {checkoutSuggestion.note && (
              <span className="text-[11px] text-amber-400 font-medium">
                {checkoutSuggestion.note}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Opponent / Other Players Strip */}
      {match.players.length > 1 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          {match.players.map((p, idx) => {
            const isActive = idx === match.activePlayerIndex;
            const pStats = computePlayerStats(match, p.id);
            return (
              <div
                key={p.id}
                className={`p-3 rounded-xl border transition-all ${
                  isActive
                    ? 'bg-zinc-800/90 border-emerald-500/50 shadow-md ring-1 ring-emerald-500/30'
                    : 'bg-zinc-900/60 border-zinc-800/80 opacity-80'
                }`}
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <div
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: p.avatarColor || '#3b82f6' }}
                  />
                  <span className="text-xs font-bold truncate text-zinc-200">
                    {p.name}
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-xl font-black font-mono text-white">
                    {match.playerScores[p.id]}
                  </span>
                  <span className="text-[10px] text-zinc-400 font-mono">
                    Ka {pStats.threeDartAvg}
                  </span>
                </div>
                <div className="text-[10px] text-zinc-400 mt-1">
                  {match.legsWon[p.id] || 0} L | {match.setsWon[p.id] || 0} E
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Turn Status Notice for Online Matches */}
      {isOnlineGame && (
        <div className={`p-3 rounded-2xl text-xs font-bold text-center border ${
          isMyTurn
            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 animate-pulse'
            : 'bg-zinc-900 text-zinc-400 border-zinc-800'
        }`}>
          {isMyTurn
            ? (isFi ? '🎯 Sinun vuorosi heittää!' : '🎯 It is your turn to throw!')
            : (isFi ? `⏳ Odotetaan pelaajan ${activePlayer.name} heittoa...` : `⏳ Waiting for ${activePlayer.name} to throw...`)}
        </div>
      )}

      {/* Interactive Scoring Input Area */}
      <ScoringKeypad
        onThrow={handleThrow}
        disabled={match.isFinished || (isOnlineGame && !isMyTurn)}
        language={language}
      />

      {/* Victory Modal */}
      {match.isFinished && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-emerald-500/50 rounded-3xl p-6 md:p-8 max-w-md w-full text-center shadow-2xl relative overflow-hidden">
            <div className="w-16 h-16 bg-emerald-500/20 text-emerald-400 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-emerald-500/40">
              <Trophy className="w-8 h-8" />
            </div>

            <h3 className="text-xs uppercase tracking-widest text-emerald-400 font-black mb-1">
              {isFi ? 'Ottelu päättynyt' : 'Match Finished'}
            </h3>
            <h2 className="text-2xl md:text-3xl font-black text-white mb-4">
              {match.players.find((p) => p.id === match.winnerPlayerId)?.name}{' '}
              {isFi ? 'voitti ottelun!' : 'won the match!'}
            </h2>

            {/* Final Match Stats Summary */}
            <div className="bg-zinc-950/80 rounded-2xl p-4 border border-zinc-800 text-left mb-6 space-y-2">
              <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-2">
                {isFi ? 'Ottelutilastot' : 'Match Statistics'}
              </h4>
              {match.players.map((p) => {
                const pStats = computePlayerStats(match, p.id);
                return (
                  <div key={p.id} className="border-b border-zinc-800/60 pb-2 last:border-0 last:pb-0">
                    <div className="flex items-center justify-between text-sm font-bold text-zinc-200">
                      <span>{p.name}</span>
                      <span className="font-mono text-emerald-400">
                        {pStats.threeDartAvg} Ka
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-zinc-400 mt-0.5">
                      <span>{isFi ? 'Tikat:' : 'Darts:'} {pStats.totalDarts}</span>
                      <span>{isFi ? 'Paras checkout:' : 'Best checkout:'} {pStats.bestCheckout || '-'}</span>
                      <span>180: {pStats.count180}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onExit}
                className="w-full py-3 px-4 rounded-xl font-bold bg-emerald-500 text-zinc-950 hover:bg-emerald-400 active:scale-98 transition-all shadow-lg"
              >
                {isFi ? 'Palaa etusivulle' : 'Return to Dashboard'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
