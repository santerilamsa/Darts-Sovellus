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
import { Celebration180 } from './Celebration180';
import {
  RotateCcw,
  Trophy,
  ArrowLeft,
  Volume2,
  VolumeX,
  Sparkles,
  Zap,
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
  celebrationsEnabled?: boolean;
  // [AI] Montako vaihtoehtoista reittiä näytetään optimaalisen lisäksi (0 = vain optimaalinen).
  checkoutAlternatives?: number;
}

export const ActiveGameView: React.FC<ActiveGameViewProps> = ({
  match,
  onUpdateMatch,
  onFinishMatch,
  onExit,
  currentUserId,
  isOnlineGame = false,
  onOnlineThrow,
  language = 'fi',
  celebrationsEnabled = true,
  checkoutAlternatives = 1 // [AI]
}) => {
  const [historyStack, setHistoryStack] = useState<MatchState[]>([]);
  const [lastBustMessage, setLastBustMessage] = useState<string | null>(null);
  const [legNotification, setLegNotification] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(sounds.enabled);
  const [show180Celebration, setShow180Celebration] = useState(false);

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
      if (celebrationsEnabled) {
        setShow180Celebration(true);
      }
    }
  }, [match.currentTurnDarts, turnTotal, celebrationsEnabled]);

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
          origin: { y: 0.5 },
          colors: ['#00C896', '#F59E0B', '#FFFFFF']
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
          origin: { y: 0.6 },
          colors: ['#00C896', '#FFFFFF']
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
    setLegNotification(null);
  };

  const toggleSound = () => {
    sounds.enabled = !soundEnabled;
    setSoundEnabled(!soundEnabled);
  };

  return (
    <div className="w-full max-w-6xl mx-auto grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-4">
      {/* 180 Celebration Modal Overlay */}
      {show180Celebration && (
        <Celebration180
          playerName={activePlayer.name}
          onDismiss={() => setShow180Celebration(false)}
          language={language}
        />
      )}

      {/* Top Header Bar */}
      <div className="flex items-center justify-between bg-[#111622] border border-[#1C263A] rounded-2xl px-3 py-1 lg:col-span-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="p-2.5 rounded-xl bg-[#182030] text-zinc-300 hover:text-white hover:bg-[#202B40] transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
            title={isFi ? 'Palaa valikkoon' : 'Back to menu'}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black text-sm sm:text-base text-white tracking-tight">
                {match.mode} Darts
              </span>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full font-bold bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30">
                {match.finishRule === 'double_out' ? 'Double Out' : 'Straight Out'}
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">
              {isFi ? 'Erät:' : 'Sets:'}{' '}
              <span className="text-zinc-200 font-bold">{match.setsToWin}</span> |{' '}
              {isFi ? 'Legit:' : 'Legs:'}{' '}
              <span className="text-zinc-200 font-bold">{match.legsToWin}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSound}
            className={`p-2.5 rounded-xl border transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center ${
              soundEnabled
                ? 'bg-[#00C896]/15 text-[#00C896] border-[#00C896]/30'
                : 'bg-[#182030] text-zinc-400 border-[#20293D]'
            }`}
            title={soundEnabled ? (isFi ? 'Mykistä äänet' : 'Mute') : (isFi ? 'Ota äänet käyttöön' : 'Unmute')}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="min-w-0 flex flex-col gap-2">
        {/* Notifications banner */}
        {lastBustMessage && (
          <div className="bg-red-500/20 border border-red-500/50 text-red-200 px-4 py-3 rounded-2xl flex items-center justify-center gap-2 text-sm font-bold animate-pulse shadow-lg">
            <AlertTriangle className="w-4 h-4 text-red-400" />
            {lastBustMessage}
          </div>
        )}

        {legNotification && (
          <div className="bg-[#00C896]/20 border border-[#00C896]/60 text-[#00C896] px-4 py-3 rounded-2xl flex items-center justify-center gap-2 text-base font-black shadow-lg">
            <Sparkles className="w-5 h-5 text-[#00C896]" />
            {legNotification}
          </div>
        )}

        {/* Main Active Player Score Card - Modern Sports Scoreboard Look */}
        <div className="relative overflow-hidden rounded-2xl bg-[#111622] border border-[#00C896]/50 p-2.5 lg:p-5">
          {/* Ambient Top Glow */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-16 bg-[#00C896]/20 blur-3xl pointer-events-none" />

          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <div
                className="w-4 h-4 rounded-full ring-2 ring-[#00C896]/60"
                style={{ backgroundColor: activePlayer.avatarColor || '#00C896' }}
              />
              <span className="text-base sm:text-lg font-black tracking-wide text-white">
                {activePlayer.name}
              </span>
              <span className="text-[11px] px-2.5 py-0.5 rounded-md bg-[#00C896]/20 text-[#00C896] font-bold tracking-wider uppercase border border-[#00C896]/30">
                {isFi ? 'Vuorossa' : 'Throwing'}
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs sm:text-sm">
              <span className="text-zinc-400">
                {isFi ? 'Erät:' : 'Sets:'}{' '}
                <strong className="text-[#00C896] font-black font-mono">
                  {match.setsWon[activePlayer.id] || 0}
                </strong>
              </span>
              <span className="text-zinc-400">
                {isFi ? 'Legit:' : 'Legs:'}{' '}
                <strong className="text-[#00C896] font-black font-mono">
                  {match.legsWon[activePlayer.id] || 0}
                </strong>
              </span>
              <span className="text-zinc-400">
                {isFi ? 'Ka:' : 'Avg:'}{' '}
                <strong className="text-white font-mono font-black">
                  {activeStats.threeDartAvg}
                </strong>
              </span>
            </div>
          </div>

          {/* Big Score Display */}
          <div className="text-center">
            <div className="text-5xl lg:text-8xl font-black font-mono tracking-tight text-white leading-none select-none">
              {currentScore}
            </div>
          </div>

          {/* Turn Darts Tracker */}
          <div className="mt-2 pt-2 border-t border-[#1C263A] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-black text-zinc-400 uppercase tracking-wider">
                {isFi ? 'Tikat:' : 'Darts:'}
              </span>
              <div className="flex items-center gap-2">
                {[0, 1, 2].map((slotIdx) => {
                  const dart = match.currentTurnDarts[slotIdx];
                  return (
                    <div
                      key={slotIdx}
                      className={`min-w-[48px] h-10 px-2.5 rounded-xl flex items-center justify-center text-xs font-black font-mono transition-all ${
                        dart
                          ? 'bg-[#182030] text-[#00C896] border border-[#00C896]/40 shadow-sm'
                          : slotIdx === match.currentTurnDarts.length
                          ? 'bg-[#111622] border-2 border-[#00C896]/60 text-zinc-400 animate-pulse'
                          : 'bg-[#111622]/60 border border-[#1A2234] text-zinc-600'
                      }`}
                    >
                      {dart ? formatDartThrow(dart) : '-'}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="text-right">
              <span className="text-xs text-zinc-400 block font-bold">
                {isFi ? 'Vuoron summa' : 'Turn total'}
              </span>
              <span className="text-xl font-black font-mono text-[#00C896]">
                +{turnTotal}
              </span>
            </div>
          </div>

          {/* Checkout Suggestion Box - Highly Visible & Clear */}
          {checkoutSuggestion && (
            <div className="mt-2 p-2 rounded-xl bg-[#00C896]/10 border border-[#00C896]/40 flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-[#00C896]/20 flex items-center justify-center">
                  <Zap className="w-3.5 h-3.5 text-[#00C896] fill-[#00C896]" />
                </div>
                <span className="text-xs font-black uppercase tracking-wider text-[#00C896]">
                  {isFi ? 'Lopetussuositus:' : 'Checkout:'}
                </span>
                <div className="flex items-center gap-1.5 ml-1">
                  {checkoutSuggestion.darts.map((dartCode, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-[#00C896] text-[#090B0F] font-mono font-black text-xs shadow-sm"
                    >
                      {dartCode}
                    </span>
                  ))}
                </div>
              </div>

              {checkoutAlternatives >= 1 && checkoutSuggestion.alternate && ( // [AI] vaihtoehto vain, jos käyttäjä on sallinut
                <span className="text-[11px] text-zinc-300 font-mono">
                  {isFi ? 'Vaihtoehto:' : 'Alt:'} {checkoutSuggestion.alternate.join(' - ')}
                </span>
              )}
              {checkoutSuggestion.note && (
                <span className="text-[11px] text-amber-400 font-bold">
                  {checkoutSuggestion.note}
                </span>
              )}
            </div>
          )}
        </div>

        {!isOnlineGame && (
          <button
            type="button"
            disabled={historyStack.length === 0}
            onClick={handleUndo}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-amber-300 px-4 text-sm font-bold text-zinc-950 hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 disabled:cursor-not-allowed disabled:bg-[#182030] disabled:text-zinc-400"
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            {isFi ? 'Kumoa viimeisin tikka' : 'Undo last dart'}
          </button>
        )}

        {/* Opponent / Other Players Strip */}
        {match.players.length > 1 && (
          <div className="grid auto-cols-[minmax(7rem,1fr)] grid-flow-col gap-2 overflow-x-auto lg:grid-flow-row lg:grid-cols-2">
            {match.players.map((p, idx) => {
              const isActive = idx === match.activePlayerIndex;
              const pStats = computePlayerStats(match, p.id);
              return (
                <div
                  key={p.id}
                  className={`p-3 rounded-2xl border transition-all ${
                    isActive
                      ? 'bg-[#182030] border-[#00C896] shadow-md ring-1 ring-[#00C896]/40'
                      : 'bg-[#111622] border-[#1C263A] opacity-80'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <div
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: p.avatarColor || '#3b82f6' }}
                    />
                    <span className="text-xs font-black truncate text-zinc-200">
                      {p.name}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xl font-black font-mono text-white">
                      {match.playerScores[p.id]}
                    </span>
                    <span className="text-[11px] text-zinc-400 font-mono">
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
          <div
            className={`p-3.5 rounded-2xl text-xs font-black text-center border ${
              isMyTurn
                ? 'bg-[#00C896]/20 text-[#00C896] border-[#00C896]/40 animate-pulse'
                : 'bg-[#111622] text-zinc-400 border-[#1C263A]'
            }`}
          >
            {isMyTurn
              ? (isFi ? '🎯 Sinun vuorosi heittää!' : '🎯 It is your turn to throw!')
              : (isFi
                  ? `⏳ Odotetaan pelaajan ${activePlayer.name} heittoa...`
                  : `⏳ Waiting for ${activePlayer.name} to throw...`)}
          </div>
        )}

      </div>
      {/* Interactive Scoring Input Area */}
      <ScoringKeypad
        onThrow={handleThrow}
        disabled={match.isFinished || (isOnlineGame && !isMyTurn)}
        language={language}
      />

      {/* Victory Modal */}
      {match.isFinished && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#111622] border-2 border-[#00C896]/60 rounded-3xl p-6 sm:p-8 max-w-md w-full text-center shadow-2xl relative overflow-hidden">
            <div className="w-16 h-16 bg-[#00C896]/20 text-[#00C896] rounded-2xl flex items-center justify-center mx-auto mb-4 border border-[#00C896]/40 shadow-lg shadow-[#00C896]/20">
              <Trophy className="w-8 h-8" />
            </div>

            <h3 className="text-xs uppercase tracking-widest text-[#00C896] font-black mb-1">
              {isFi ? 'Ottelu päättynyt' : 'Match Finished'}
            </h3>
            <h2 className="text-2xl sm:text-3xl font-black text-white mb-4">
              {match.players.find((p) => p.id === match.winnerPlayerId)?.name}{' '}
              {isFi ? 'voitti ottelun!' : 'won the match!'}
            </h2>

            {/* Final Match Stats Summary */}
            <div className="bg-[#090B0F] rounded-2xl p-4 border border-[#1C263A] text-left mb-6 space-y-2.5">
              <h4 className="text-xs font-black text-zinc-400 uppercase tracking-wider mb-2">
                {isFi ? 'Ottelutilastot' : 'Match Statistics'}
              </h4>
              {match.players.map((p) => {
                const pStats = computePlayerStats(match, p.id);
                return (
                  <div key={p.id} className="border-b border-[#182030] pb-2 last:border-0 last:pb-0">
                    <div className="flex items-center justify-between text-sm font-bold text-zinc-200">
                      <span>{p.name}</span>
                      <span className="font-mono text-[#00C896] font-black">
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
                className="w-full py-3.5 px-4 rounded-xl font-black bg-[#00C896] text-[#090B0F] hover:bg-[#00DFAB] active:scale-98 transition-all shadow-lg shadow-[#00C896]/25 min-h-[48px]"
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
