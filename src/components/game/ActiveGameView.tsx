/** @file Displays the current score, turn darts, checkout suggestions and scoring controls. Code provenance requires author verification. */

import React, { useState, useEffect, useRef } from 'react';
import { MatchState, DartThrow } from '../../types/darts';
import {
  processThrow,
  formatDartThrow,
  finishRuleLabel,
  startRuleLabel,
  awaitsDoubleIn,
  createDartThrow
} from '../../engine/scoring';
import { computePlayerStats } from '../../engine/playerStats';
import { getCheckoutAlternatives, getCheckoutRoute } from '../../engine/checkouts';
import { resolvePreferredDoubles } from '../../engine/settings';
import { sounds } from '../../engine/audio';
import { ScoringKeypad } from './ScoringKeypad';
import { McpCall, McpReply, VOICE_CONTROL_ENABLED, VoiceControl } from './VoiceControl';
import { describeRemaining, VoiceCommand } from '../../engine/voiceCommands';
import { Celebration180 } from './Celebration180';
import { NineDarterCelebration } from './NineDarterCelebration';
import { isNineDarter } from '../../engine/nineDarter';
import { BOT_DART_DELAY, botX01Dart } from '../../engine/bot';
import { bustTurnDarts, checkoutDartOptions, isEstimatedTurn, splitTurnTotal, turnTotalError } from '../../engine/turnTotal';
import {
  RotateCcw,
  Trophy,
  ArrowLeft,
  Volume2,
  VolumeX,
  Sparkles,
  Zap,
  AlertTriangle,
  Flag,
  Bot
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useWakeLock } from '../../hooks/useWakeLock';

interface ActiveGameViewProps {
  match: MatchState;
  onUpdateMatch: (updated: MatchState) => void;
  onFinishMatch: (completedMatch: MatchState) => void;
  onExit: () => void;
  currentUserId?: string;
  isOnlineGame?: boolean;
  // continuesVisit = summana syötetyn vuoron jatkotikka (kumoaminen palauttaa koko vuoron).
  onOnlineThrow?: (dart: DartThrow, continuesVisit?: boolean) => Promise<void>;
  // Verkkopelissä oman viimeisimmän heiton voi kumota, kunnes joku muu heittää.
  canOnlineUndo?: boolean;
  onOnlineUndo?: () => Promise<void>;
  language?: 'fi' | 'en';
  celebrationsEnabled?: boolean;
  // [A] Montako vaihtoehtoista reittiä näytetään optimaalisen lisäksi (0 = vain optimaalinen).
  checkoutAlternatives?: number;
  preferredDoubles?: number[];
  // [AI] Lopettaa keskeneräisen paikallisen pelin tallentamatta sitä. Puuttuu verkkopelissä.
  onAbandon?: () => void;
  // Verkkopelin voittoikkunan lisäsisältö (uusintaottelu).
  resultExtra?: React.ReactNode;
  // Katsojatila: ottelu näkyy reaaliajassa ilman näppäimistöä, kumoamista ja juhlaääniä.
  spectator?: boolean;
}

/** Displays the current score, turn darts, checkout suggestions and scoring controls.  @remarks Code provenance requires author verification. */
export const ActiveGameView: React.FC<ActiveGameViewProps> = ({
  match,
  onUpdateMatch,
  onFinishMatch,
  onExit,
  currentUserId,
  isOnlineGame = false,
  onOnlineThrow,
  canOnlineUndo = false,
  onOnlineUndo,
  language = 'fi',
  celebrationsEnabled = true,
  checkoutAlternatives = 1, // [A]
  preferredDoubles = [],
  onAbandon,
  resultExtra,
  spectator = false
}) => {
  const [historyStack, setHistoryStack] = useState<MatchState[]>([]);
  useWakeLock(!match.isFinished);
  // [AI] Lopeta peli -vahvistusikkunan näkyvyys.
  const [showAbandonConfirm, setShowAbandonConfirm] = useState(false);
  const [lastBustMessage, setLastBustMessage] = useState<string | null>(null);
  const [legNotification, setLegNotification] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(sounds.enabled);
  const [show180Celebration, setShow180Celebration] = useState(false);
  // [AI] Juhlan nimi otetaan heittohetkellä: vuoro vaihtuu heti 180-heiton jälkeen, joten activePlayer olisi jo seuraava pelaaja.
  const [celebration180Name, setCelebration180Name] = useState('');
  const [nineDarterPlayer, setNineDarterPlayer] = useState<string | null>(null);
  // [AI] Summana kirjattu lopetus: kysytään tikkamäärä ennen kirjausta.
  const [pendingCheckout, setPendingCheckout] = useState<{ total: number; options: number[] } | null>(null);
  const observedLegs = useRef({ matchId: match.id, count: match.completedLegs.length });

  // [A] Observe newly completed legs for local and online players; ignore historical legs on mount.
  useEffect(() => {
    const previous = observedLegs.current;
    observedLegs.current = { matchId: match.id, count: match.completedLegs.length };
    if (previous.matchId !== match.id || !celebrationsEnabled) return;
    for (let index = previous.count; index < match.completedLegs.length; index++) {
      if (isNineDarter(match, index)) {
        const winner = match.players.find(player => player.id === match.completedLegs[index].winnerPlayerId);
        setShow180Celebration(false);
        setNineDarterPlayer(winner?.name ?? '');
      }
    }
  }, [match, celebrationsEnabled]);

  const isFi = language === 'fi';
  const activePlayer = match.players[match.activePlayerIndex] || match.players[0];
  const currentScore = match.playerScores[activePlayer.id] ?? match.mode;
  const dartsThrownThisTurn = match.currentTurnDarts.length;
  const dartsRemainingThisTurn = 3 - dartsThrownThisTurn;

  // Checkout route recommendation
  // Pelin alussa valitut tuplat ohittavat asetusten oletuksen.
  const favouriteDoubles = resolvePreferredDoubles(match, preferredDoubles);
  const checkoutSuggestion = getCheckoutRoute(currentScore, dartsRemainingThisTurn, match.finishRule, favouriteDoubles);
  const alternativeRoutes = getCheckoutAlternatives(
    checkoutSuggestion,
    dartsRemainingThisTurn,
    match.finishRule,
    favouriteDoubles,
    checkoutAlternatives
  );

  // Current turn total
  const turnTotal = match.currentTurnDarts.reduce((sum, d) => sum + (d.isBust ? 0 : d.score), 0);

  // [AI] Edellinen vuoro jää näkyviin, jotta heitetyn tuloksen ja jäljelle jääneet pisteet voi tarkistaa.
  const lastTurn = match.allTurns[match.allTurns.length - 1];
  const showLastTurn = !!lastTurn && match.currentTurnDarts.length === 0 && !match.isFinished;
  // [AI] Edellinen vuoro pysyy näkyvissä seuraavan vuoron ajan; vasta sitä seuraava vuoro korvaa sen.
  const showPrevTurn = !!lastTurn && !match.isFinished;
  const lastTurnPlayer = lastTurn ? match.players.find((p) => p.id === lastTurn.playerId) : undefined;
  const lastTurnByPlayer = (playerId: string) => {
    for (let i = match.allTurns.length - 1; i >= 0; i--) {
      if (match.allTurns[i].playerId === playerId) return match.allTurns[i];
    }
    return undefined;
  };

  // Live player stats
  const activeStats = computePlayerStats(match, activePlayer.id);

  // 180 tunnistetaan heittohetkellä: moottori tyhjentää vuoron tikat heti kolmannen tikan jälkeen,
  // joten tilasta katsottuna vuorossa ei koskaan näy kolmea tikkaa.
  const completes180 = (dart: DartThrow): boolean => {
    if (match.currentTurnDarts.length !== 2) return false;
    const total = [...match.currentTurnDarts, dart].reduce((sum, d) => sum + (d.isBust ? 0 : d.score), 0);
    return total === 180;
  };

  /** Starts the visual and audio celebration for a 180-point turn.  @remarks Code provenance requires author verification. */
  const celebrate180 = (throwerName: string) => {
    sounds.play180Call();
    if (celebrationsEnabled) {
      setCelebration180Name(throwerName);
      setShow180Celebration(true);
    }
  };

  const isMyTurn = !spectator && (!isOnlineGame || !currentUserId || activePlayer.id === currentUserId);

  // Verkkopelin lähetys on kesken: estää päällekkäiset syötöt, ettei sama tikka lähde kahdesti.
  const [isSending, setIsSending] = useState(false);

  /** Ajaa verkkotoiminnon (heitto tai kumoaminen) ja näyttää virheen, jos se epäonnistuu. */
  const sendOnline = async (action: () => Promise<void>) => {
    setIsSending(true);
    try {
      await action();
    } catch (err) {
      setLastBustMessage(err instanceof Error ? err.message : 'Virhe heiton lähetyksessä');
      setTimeout(() => setLastBustMessage(null), 3000);
    } finally {
      setIsSending(false);
    }
  };

  /** Processes dart input and updates the game state.  @remarks Code provenance requires author verification. */
  const handleThrow = async (dart: DartThrow) => {
    if (isOnlineGame && onOnlineThrow) {
      if (!isMyTurn) {
        setLastBustMessage(isFi ? 'Ei ole sinun vuorosi heittää!' : 'Not your turn to throw!');
        setTimeout(() => setLastBustMessage(null), 2500);
        return;
      }
      if (isSending) return;
      const is180 = completes180(dart);
      const throwerName = activePlayer.name;
      await sendOnline(async () => {
        await onOnlineThrow(dart);
        if (is180) celebrate180(throwerName);
      });
      return;
    }

    // Save state for undo
    setHistoryStack((prev) => [...prev, JSON.parse(JSON.stringify(match))]);

    const is180 = completes180(dart);
    applyLocalResult(processThrow(match, dart), is180);
  };

  /** Näyttää paikallisen heiton seuraukset (bust, legin ja ottelun voitto) ja tallentaa uuden tilan. */
  const applyLocalResult = (result: ReturnType<typeof processThrow>, is180: boolean) => {
    if (is180 && !result.isBust) celebrate180(activePlayer.name);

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
          colors: ['#EEE8DC', '#5DB283', '#DB4B3C']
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
          colors: ['#EEE8DC', '#5DB283']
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

  // Vuoron summa: ihmispelaajan vuoron alussa, ei Double In -odotuksessa.
  const turnTotalBlockedReason =
    match.currentTurnDarts.length > 0
      ? (isFi ? 'Summan voi syöttää vain vuoron alussa.' : 'Totals can only be entered at the start of a visit.')
      : awaitsDoubleIn(match, activePlayer.id)
      ? (isFi ? 'Aloitussääntö: syötä tikat yksitellen, kunnes tikka avaa legin.' : 'Start rule: enter darts one by one until a dart opens the leg.')
      : null;

  /**
   * Syöttää vuoron tikat moottorille; kumoaminen palauttaa koko syötön. Jos is180 puuttuu, se päätellään
   * kirjatusta vuorosta (puhutut tikat voivat jäädä laskematta, esim. Double In -odotuksessa).
   */
  const applyEstimatedDarts = (darts: DartThrow[], is180?: boolean) => {
    let state = match;
    let result = processThrow(state, darts[0]);
    const thrown = [darts[0]];
    for (const dart of darts.slice(1)) {
      if (result.turnCompleted) break;
      state = result.nextState;
      result = processThrow(state, dart);
      thrown.push(dart);
    }
    const lastTurn = result.nextState.allTurns[result.nextState.allTurns.length - 1];
    const scored180 = result.turnCompleted && !result.isBust && lastTurn?.turnScore === 180;
    if (isOnlineGame) {
      // Säännöt hyväksyvät yhden tikan päivitystä kohti, joten vuoro lähetetään tikka kerrallaan.
      // Huonekuuntelija päivittää näkymän; täällä näytetään vain 180-juhla.
      if (!onOnlineThrow || !isMyTurn || isSending) return result;
      const throwerName = activePlayer.name;
      void sendOnline(async () => {
        for (const [i, dart] of thrown.entries()) await onOnlineThrow(dart, i > 0);
        if (is180 ?? scored180) celebrate180(throwerName);
      });
      return result;
    }
    setHistoryStack((prev) => [...prev, JSON.parse(JSON.stringify(match))]);
    applyLocalResult(result, is180 ?? scored180);
    return result;
  };

  /** Kirjaa vuoron summan. Palauttaa virheilmoituksen, jos summaa ei voi kirjata. */
  const handleTurnTotal = (total: number): string | null => {
    if (turnTotalBlockedReason) return turnTotalBlockedReason;
    const error = turnTotalError(total, currentScore, match.finishRule);
    if (error) return isFi ? error.fi : error.en;
    const options = checkoutDartOptions(total, currentScore, match.finishRule);
    if (options.length > 0) {
      setPendingCheckout({ total, options });
      return null;
    }
    const darts = splitTurnTotal(total, currentScore, match.finishRule);
    if (!darts) return isFi ? 'Summaa ei voitu kirjata' : 'Could not enter total';
    applyEstimatedDarts(darts, total === 180);
    return null;
  };

  /** Kirjaa summana syötetyn lopetuksen valitulla tikkamäärällä. */
  const confirmCheckout = (dartsUsed: number) => {
    if (!pendingCheckout) return;
    const darts = splitTurnTotal(pendingCheckout.total, currentScore, match.finishRule, dartsUsed);
    setPendingCheckout(null);
    if (darts) applyEstimatedDarts(darts, pendingCheckout.total === 180);
  };

  // [AI] Jos peli muuttuu ikkunan ollessa auki, kysymys vanhenee: sitä ei saa kirjata toiselle pelaajalle.
  useEffect(() => {
    setPendingCheckout(null);
  }, [match.allTurns.length, match.currentTurnDarts.length, match.activePlayerIndex]);

  const bustDarts = turnTotalBlockedReason ? null : bustTurnDarts(currentScore, match.finishRule);

  /**
   * Puhuttu tilanne pelaajalle, jolla on annettu pistemäärä.
   * AI-GENERATED (Claude)
   */
  const describe = (remaining: number, dartsLeft = 3) =>
    describeRemaining(remaining, match.finishRule, favouriteDoubles, isFi, dartsLeft);

  /**
   * Suorittaa ääni- tai MCP-komennon samoilla toiminnoilla kuin näppäimistö ja palauttaa vastauksen.
   * AI-GENERATED (Claude)
   */
  const runCommand = (command: VoiceCommand): string => {
    if (showAbandonConfirm) return isFi ? 'Vastaa ensin, lopetetaanko peli.' : 'Answer the end-game question first.';
    // Avoin lopetuskysymys: "kaksi" tai "2" on tikkamäärä, eikä muuta kirjausta tehdä ennen vastausta.
    if (pendingCheckout && command.type === 'score' && command.total >= 1 && command.total <= 3) {
      command = { type: 'dartsUsed', darts: command.total };
    }
    if (pendingCheckout && !['dartsUsed', 'undo', 'checkout'].includes(command.type)) {
      return isFi ? 'Montako tikkaa lopetukseen meni? Sano yksi, kaksi tai kolme.' : 'How many darts for the checkout? Say one, two or three.';
    }
    if (command.type === 'undo') {
      if (undoIndex < 0 || match.isFinished) return isFi ? 'Ei kumottavaa.' : 'Nothing to undo.';
      handleUndo();
      return isFi ? 'Edellinen heitto peruttu.' : 'Last throw undone.';
    }
    if (command.type === 'checkout') return describe(currentScore, dartsRemainingThisTurn);
    if (match.isFinished) return isFi ? 'Peli on päättynyt.' : 'The game is over.';
    if (activePlayer.bot) return isFi ? 'Odota, botti heittää.' : 'Wait, the bot is throwing.';
    if (command.type === 'dartsUsed') {
      if (!pendingCheckout?.options.includes(command.darts)) {
        return isFi ? 'Tikkamäärä ei kelpaa.' : 'That dart count does not fit.';
      }
      confirmCheckout(command.darts);
      return isFi ? `Lopetus kirjattu, ${activePlayer.name}!` : `Checkout recorded, ${activePlayer.name}!`;
    }
    if (command.type === 'bust') {
      if (turnTotalBlockedReason) return turnTotalBlockedReason;
      if (!bustDarts) return isFi ? 'Tästä ei voi mennä yli.' : 'Cannot bust from here.';
      applyEstimatedDarts(bustDarts, false);
      return isFi ? `Yli. ${describe(currentScore)}` : `Bust. ${describe(currentScore)}`;
    }
    if (command.type === 'darts') {
      if (command.darts.length > dartsRemainingThisTurn) {
        return isFi ? `Vuorossa on enää ${dartsRemainingThisTurn} tikkaa.` : `Only ${dartsRemainingThisTurn} darts left this visit.`;
      }
      const darts = command.darts.map((d) => createDartThrow(d.sector, d.multiplier));
      const result = applyEstimatedDarts(darts);
      if (result.isBust) return isFi ? 'Yli.' : 'Bust.';
      if (result.isMatchWin || result.isLegWin) return isFi ? `${activePlayer.name} voitti legin!` : `${activePlayer.name} won the leg!`;
      const after = result.nextState;
      const left = after.playerScores[activePlayer.id] ?? match.mode;
      return describe(left, result.turnCompleted ? 3 : 3 - after.currentTurnDarts.length);
    }
    const error = handleTurnTotal(command.total);
    if (error) return error;
    if (checkoutDartOptions(command.total, currentScore, match.finishRule).length > 0) {
      return isFi ? 'Lopetus! Montako tikkaa?' : 'Checkout! How many darts?';
    }
    return `${activePlayer.name}, ${describe(currentScore - command.total)}`;
  };

  /**
   * Muuntaa MCP-työkalukutsun komennoksi. Pelaajan nimi tarkistetaan, ettei tulos mene väärälle.
   * AI-GENERATED (Claude)
   */
  const runMcpCall = ({ tool, args }: McpCall): McpReply => {
    const fail = (text: string): McpReply => ({ text, isError: true });
    if (tool === 'get_checkout_suggestion') {
      const remaining = Number(args.remaining_score ?? currentScore);
      return Number.isInteger(remaining) && remaining > 0 ? { text: describe(remaining) } : fail('remaining_score must be a positive integer');
    }
    if (tool === 'undo_last_throw') return { text: runCommand({ type: 'undo' }) };
    if (tool !== 'record_throw') return fail(`Unknown tool: ${tool}`);
    if (typeof args.player === 'string' && args.player.toLowerCase() !== activePlayer.name.toLowerCase()) {
      return fail(isFi ? `Vuorossa on ${activePlayer.name}, ei ${args.player}.` : `It is ${activePlayer.name}'s turn, not ${args.player}'s.`);
    }
    const score = Number(args.score);
    if (!Number.isInteger(score)) return fail('score must be an integer');
    // Lopetus vaatii tikkamäärän samassa kutsussa: agentti ei voi vastata kysymysikkunaan.
    const options = pendingCheckout || showAbandonConfirm ? [] : checkoutDartOptions(score, currentScore, match.finishRule);
    if (options.length > 0 && !turnTotalBlockedReason && !match.isFinished && !activePlayer.bot) {
      const dartsUsed = Number(args.checkout_darts);
      if (!options.includes(dartsUsed)) {
        return fail(isFi
          ? `Lopetus ${score}: anna checkout_darts (${options.join(' tai ')}).`
          : `Checkout ${score}: give checkout_darts (${options.join(' or ')}).`);
      }
      const darts = splitTurnTotal(score, currentScore, match.finishRule, dartsUsed);
      if (!darts) return fail(isFi ? 'Lopetusta ei voitu kirjata.' : 'Could not record the checkout.');
      applyEstimatedDarts(darts, false);
      return { text: isFi ? `Lopetus kirjattu, ${activePlayer.name}!` : `Checkout recorded, ${activePlayer.name}!` };
    }
    return { text: runCommand({ type: 'score', total: score }) };
  };

  // [AI] Botti heittää automaattisesti omalla vuorollaan (vain paikallisessa pelissä).
  const botLevel = !isOnlineGame && !match.isFinished ? activePlayer.bot : undefined;
  const handleThrowRef = useRef(handleThrow);
  handleThrowRef.current = handleThrow;
  useEffect(() => {
    if (!botLevel) return;
    const timer = setTimeout(() => {
      void handleThrowRef.current(botX01Dart(match, botLevel));
    }, BOT_DART_DELAY);
    return () => clearTimeout(timer);
  }, [match, botLevel]);

  // [AI] Kumoaminen palaa viimeisimpään ihmispelaajan tikkaan: botin tikat ohitetaan,
  // muuten botti heittäisi kumotun tikan heti uudelleen.
  let undoIndex = historyStack.length - 1;
  while (undoIndex >= 0 && historyStack[undoIndex].players[historyStack[undoIndex].activePlayerIndex]?.bot) undoIndex--;

  /** Restores the match state from before the latest local dart.  @remarks Code provenance requires author verification. */
  const handleUndo = () => {
    if (isOnlineGame) {
      if (onOnlineUndo && canOnlineUndo && !isSending) void sendOnline(onOnlineUndo);
      return;
    }
    // [AI] Päättynyttä ottelua ei voi kumota: se on jo tallennettu historiaan ja pilveen.
    if (undoIndex < 0 || match.isFinished) return;
    const previousState = historyStack[undoIndex];
    setHistoryStack((prev) => prev.slice(0, undoIndex));
    onUpdateMatch(previousState);
    setLastBustMessage(null);
    setLegNotification(null);
    setNineDarterPlayer(null);
  };

  /** Toggles sound playback for the current game view.  @remarks Code provenance requires author verification. */
  const toggleSound = () => {
    sounds.enabled = !soundEnabled;
    setSoundEnabled(!soundEnabled);
  };

  return (
    <div className="w-full max-w-6xl mx-auto grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-4">
      {nineDarterPlayer !== null && (
        <NineDarterCelebration playerName={nineDarterPlayer} language={language} onDismiss={() => setNineDarterPlayer(null)} />
      )}
      {/* 180 Celebration Modal Overlay */}
      {show180Celebration && (
        <Celebration180
          playerName={celebration180Name}
          onDismiss={() => setShow180Celebration(false)}
          language={language}
        />
      )}

      {/* [AI] Lopeta peli -vahvistus (sovelluksen oma ikkuna, ei selaimen confirm-ponnahdusikkunaa) */}
      {showAbandonConfirm && onAbandon && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="abandon-title"
        >
          <div className="bg-panel border border-line rounded-xl max-w-sm w-full p-5 space-y-4">
            <h2 id="abandon-title" className="text-lg font-semibold text-chalk">
              {isFi ? 'Lopetetaanko peli?' : 'End this game?'}
            </h2>
            <p className="text-sm text-stone-400">
              {isFi
                ? 'Keskeneräistä peliä ei tallenneta historiaan eikä tilastoihin.'
                : 'Unfinished games are not saved to history or statistics.'}
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setShowAbandonConfirm(false)}
                className="px-4 py-2.5 rounded-lg text-sm font-medium bg-raised text-stone-300 hover:text-chalk min-h-[44px]"
                autoFocus
              >
                {isFi ? 'Peruuta' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAbandonConfirm(false);
                  onAbandon();
                }}
                className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-red-950/60 text-red-200 border border-red-500/40 hover:bg-red-900/60 min-h-[44px]"
              >
                {isFi ? 'Lopeta peli' : 'End game'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Header Bar */}
      <div className="flex items-center justify-between bg-panel border border-line rounded-lg px-3 py-1 lg:col-span-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="p-2.5 rounded-lg bg-raised text-stone-300 hover:text-chalk hover:bg-raised-2 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
            title={isFi ? 'Palaa valikkoon' : 'Back to menu'}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-sm sm:text-base text-chalk tracking-tight">
                {match.mode} Darts
              </span>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full font-medium bg-accent/15 text-accent border border-accent/30">
                {finishRuleLabel(match.finishRule)}
              </span>
              {(match.startRule === 'double_in' || match.startRule === 'master_in') && (
                <span className="text-[11px] px-2.5 py-0.5 rounded-full font-medium bg-accent/15 text-accent border border-accent/30">
                  {startRuleLabel(match.startRule)}
                </span>
              )}
            </div>
            <p className="text-xs text-stone-400 mt-0.5">
              {isFi ? 'Erät:' : 'Sets:'}{' '}
              <span className="text-stone-200 font-medium">{match.setsToWin}</span> |{' '}
              {isFi ? 'Legit:' : 'Legs:'}{' '}
              <span className="text-stone-200 font-medium">{match.legsToWin}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* [AI] Lopeta peli: vain paikallisessa, keskeneräisessä pelissä */}
          {onAbandon && !isOnlineGame && !match.isFinished && (
            <button
              type="button"
              onClick={() => setShowAbandonConfirm(true)}
              className="px-3 py-2.5 rounded-lg border border-line bg-raised text-stone-300 hover:text-red-300 hover:border-red-500/40 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center gap-1.5 text-xs font-medium"
              title={isFi ? 'Lopeta peli' : 'End game'}
              aria-label={isFi ? 'Lopeta peli' : 'End game'}
            >
              <Flag className="w-4 h-4" />
              <span className="hidden sm:inline">{isFi ? 'Lopeta peli' : 'End game'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleSound}
            className={`p-2.5 rounded-lg border transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center ${
              soundEnabled
                ? 'bg-accent/15 text-accent border-accent/30'
                : 'bg-raised text-stone-400 border-line'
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
          <div className="bg-red-500/20 border border-red-500/50 text-red-200 px-4 py-3 rounded-lg flex items-center justify-center gap-2 text-sm font-medium">
            <AlertTriangle className="w-4 h-4 text-red-400" />
            {lastBustMessage}
          </div>
        )}

        {legNotification && (
          <div className="bg-raised border border-line-strong text-chalk px-4 py-3 rounded-lg flex items-center justify-center gap-2 text-base font-semibold">
            <Sparkles className="w-5 h-5 text-stone-500" />
            {legNotification}
          </div>
        )}

        {/* Main Active Player Score Card - Modern Sports Scoreboard Look */}
        <div className="relative overflow-hidden rounded-2xl bg-panel border border-line ring-gradient p-3 lg:p-6">
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/3 w-[28rem] h-48 rounded-full bg-accent/15 blur-[80px] pointer-events-none" aria-hidden="true" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent opacity-60" aria-hidden="true" />

          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <div
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: activePlayer.avatarColor || '#00C896' }}
              />
              <span className="text-base sm:text-lg font-semibold tracking-wide text-chalk">
                {activePlayer.name}
              </span>
              <span className="flex items-center gap-1.5 text-xs text-stone-400">
                <span className="w-1.5 h-1.5 rounded-full bg-signal" />
                {isFi ? 'Vuorossa' : 'Throwing'}
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs sm:text-sm">
              <span className="text-stone-400">
                {isFi ? 'Erät:' : 'Sets:'}{' '}
                <strong className="text-accent font-semibold font-mono">
                  {match.setsWon[activePlayer.id] || 0}
                </strong>
              </span>
              <span className="text-stone-400">
                {isFi ? 'Legit:' : 'Legs:'}{' '}
                <strong className="text-accent font-semibold font-mono">
                  {match.legsWon[activePlayer.id] || 0}
                </strong>
              </span>
              <span className="text-stone-400">
                {isFi ? 'Ka:' : 'Avg:'}{' '}
                <strong className="text-chalk font-mono font-semibold">
                  {activeStats.threeDartAvg}
                </strong>
              </span>
            </div>
          </div>

          {/* Big Score Display */}
          <div className="text-center">
            <div key={currentScore} className="relative text-7xl lg:text-[9rem] font-display font-bold text-chalk leading-[0.9] select-none animate-score-pop drop-shadow-[0_8px_40px_color-mix(in_srgb,var(--color-accent)_35%,transparent)]">
              {currentScore}
            </div>
          </div>

          {/* Turn Darts Tracker */}
          <div className="mt-2 pt-2 border-t border-line flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="eyebrow">
                {isFi ? 'Tikat:' : 'Darts:'}
              </span>
              <div className="flex items-center gap-2">
                {[0, 1, 2].map((slotIdx) => {
                  const dart = match.currentTurnDarts[slotIdx];
                  return (
                    <div
                      key={slotIdx}
                      className={`min-w-[48px] h-10 px-2.5 rounded-lg flex items-center justify-center text-xs font-semibold font-mono transition-all ${
                        dart
                          ? 'bg-raised text-chalk border border-line-strong'
                          : slotIdx === match.currentTurnDarts.length
                          ? 'bg-panel border border-chalk/50 text-stone-500'
                          : 'bg-panel border border-line text-stone-600'
                      }`}
                    >
                      {dart ? formatDartThrow(dart) : '-'}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* [AI] Käynnissä olevan vuoron summa tikkojen vieressä: 5 + 7 + T20 = 72 */}
            {(() => {
              const shownDarts = match.currentTurnDarts;
              const shownTotal = turnTotal;
              const shownBust = false;
              return (
                <div data-testid="turn-sum" className="text-right leading-tight min-w-0">
                  <span className="text-xs text-stone-400 block font-medium">{isFi ? 'Vuoron summa' : 'Turn total'}</span>
                  <span className="block font-mono text-[11px] sm:text-xs text-stone-300 break-words">
                    {shownDarts.length === 0
                      ? '–'
                      : isEstimatedTurn(shownDarts)
                      ? `${shownDarts.length} ${isFi ? 'tikkaa' : 'darts'}`
                      : // Double/Master In: laskematon tikka näkyy nollana, jotta lasku täsmää summaan.
                        shownDarts.map((d) => (d.notCounted ? '0' : formatDartThrow(d).replace(/^S/, '').replace('Huti', '0'))).join(' + ')}
                  </span>
                  <span className={`block whitespace-nowrap text-2xl font-display font-bold ${shownBust ? 'text-red-300' : 'text-chalk'}`}>
                    {shownBust ? 'BUST' : `= ${shownTotal}`}
                  </span>
                </div>
              );
            })()}
          </div>

          {/* [AI] Edellinen vuoro tikkojen alapuolella tarkistusta varten (oma päässälasku); seuraava vuoro korvaa sen */}
          {showPrevTurn && lastTurn && (
            <div
              data-testid="turn-history"
              className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-line bg-panel/60 px-3 py-2 text-xs"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
                <span className="eyebrow">
                  {isFi ? 'Edellinen vuoro' : 'Last turn'}
                  {match.players.length > 1 && lastTurnPlayer ? ` · ${lastTurnPlayer.name}` : ''}
                </span>
                <span className="font-mono text-sm text-chalk">
                  {isEstimatedTurn(lastTurn.darts)
                    ? `${lastTurn.darts.length} ${isFi ? 'tikkaa' : 'darts'}`
                    : lastTurn.darts.map((d) => formatDartThrow(d)).join(' · ')}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-mono text-stone-500">
                  {lastTurn.startScore} → {lastTurn.isBust ? lastTurn.startScore : lastTurn.endScore}
                </span>
                {lastTurn.isBust ? (
                  <span className="font-display text-lg font-bold text-red-300">BUST</span>
                ) : (
                  <span className="font-display text-xl font-bold text-chalk">{lastTurn.turnScore}</span>
                )}
              </div>
            </div>
          )}

          {/* Double In: pisteet alkavat laskea vasta tuplasta tai Bullista */}
          {awaitsDoubleIn(match, activePlayer.id) && (
            <div
              data-testid="double-in-hint"
              className="mt-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/40 text-xs text-amber-300 font-medium"
            >
              {match.startRule === 'master_in'
                ? (isFi ? 'Master In: pisteet alkavat laskea tuplasta, triplasta tai Bullista.' : 'Master In: scoring starts with a double, triple or bull.')
                : (isFi ? 'Double In: pisteet alkavat laskea tuplasta tai Bullista.' : 'Double In: scoring starts with a double or bull.')}
            </div>
          )}

          {/* Checkout Suggestion Box - Highly Visible & Clear */}
          {checkoutSuggestion && (
            <div className="relative mt-2 p-2 rounded-lg bg-accent/10 border border-accent/40 flex flex-wrap items-center gap-2 shadow-[0_0_30px_-8px_var(--color-accent)]">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-accent/20 flex items-center justify-center">
                  <Zap className="w-3.5 h-3.5 text-stone-500 fill-accent" />
                </div>
                <span className="eyebrow">
                  {isFi ? 'Lopetussuositus:' : 'Checkout:'}
                </span>
                <div className="flex items-center gap-1.5 ml-1">
                  {checkoutSuggestion.darts.map((dartCode, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-chalk text-ink font-mono font-semibold text-xs shadow-sm"
                    >
                      {dartCode}
                    </span>
                  ))}
                </div>
              </div>

              {/* Vaihtoehtoja näytetään enintään asetuksissa valittu määrä */}
              {alternativeRoutes.map((route, idx) => (
                <span key={route.join('-')} data-testid="checkout-alternative" className="text-[11px] text-stone-300 font-mono">
                  {isFi ? 'Vaihtoehto' : 'Alt'}
                  {alternativeRoutes.length > 1 ? ` ${idx + 1}` : ''}: {route.join(' - ')}
                </span>
              ))}
              {/* [AI] Petausohje kielen mukaan: mihin pistemäärään vuoro kannattaa jättää */}
              {checkoutSuggestion.leave !== undefined && (() => {
                // Tuplan nimi vain, kun jättö on yhden tikan tuplalopetus.
                const leave = checkoutSuggestion.leave;
                const target =
                  match.finishRule === 'straight_out' ? '' : leave === 50 ? ' (Bull)' : leave <= 40 && leave % 2 === 0 ? ` (D${leave / 2})` : '';
                return (
                  <span className="text-[11px] text-amber-400 font-medium">
                    {isFi ? `Ei lopetusta tällä vuorolla. Jätä ${leave}${target}.` : `No finish this visit. Leave ${leave}${target}.`}
                  </span>
                );
              })()}
              {checkoutSuggestion.note && (
                <span className="text-[11px] text-amber-400 font-medium">
                  {isFi ? checkoutSuggestion.note : checkoutSuggestion.noteEn ?? checkoutSuggestion.note}
                </span>
              )}
            </div>
          )}
        </div>

        {!spectator && (!isOnlineGame || onOnlineUndo) && (
          <button
            type="button"
            // Ei kumoamista voiton jälkeen. Verkossa vain oma viimeisin heitto, kunnes joku muu heittää.
            disabled={(isOnlineGame ? !canOnlineUndo || isSending : undoIndex < 0) || match.isFinished}
            onClick={handleUndo}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-line-strong bg-panel px-4 text-sm font-medium text-chalk hover:bg-raised disabled:cursor-not-allowed disabled:text-stone-600"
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
                  className={`p-3 rounded-lg border transition-all ${
                    isActive
                      ? 'bg-raised border-chalk/60'
                      : 'bg-panel border-line opacity-80'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <div
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: p.avatarColor || '#3b82f6' }}
                    />
                    <span className="text-xs font-semibold truncate text-stone-200">
                      {p.name}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xl font-semibold font-mono text-chalk">
                      {match.playerScores[p.id]}
                    </span>
                    <span className="text-[11px] text-stone-400 font-mono">
                      Ka {pStats.threeDartAvg}
                    </span>
                  </div>
                  <div className="text-[10px] text-stone-400 mt-1 flex justify-between gap-2">
                    <span>
                      {match.legsWon[p.id] || 0} L | {match.setsWon[p.id] || 0} E
                    </span>
                    {/* [AI] Pelaajan viimeisin vuoro (tarkistusta varten) */}
                    {(() => {
                      const last = lastTurnByPlayer(p.id);
                      if (!last) return null;
                      return (
                        <span data-testid="player-last-turn" className="font-mono">
                          {isFi ? 'Viim.' : 'Last'} {last.isBust ? 'BUST' : last.turnScore}
                        </span>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {botLevel && (
          <div
            data-testid="bot-throwing"
            className="p-3.5 rounded-lg text-xs font-semibold text-center border bg-panel text-stone-400 border-line flex items-center justify-center gap-2"
          >
            <Bot aria-hidden="true" className="size-4" />
            {isFi ? `${activePlayer.name} heittää…` : `${activePlayer.name} is throwing…`}
          </div>
        )}

        {/* Ääniohjaus ja MCP: vain paikallisessa pelissä (toistaiseksi piilotettu, ks. VOICE_CONTROL_ENABLED) */}
        {VOICE_CONTROL_ENABLED && !isOnlineGame && <VoiceControl isFi={isFi} onCommand={runCommand} onMcpCall={runMcpCall} />}

        {/* Turn Status Notice for Online Matches */}
        {spectator && (
          <div
            data-testid="spectator-notice"
            className="p-3.5 rounded-lg text-xs font-semibold text-center border bg-panel text-stone-400 border-line"
          >
            {isFi ? `Katsojatila · vuorossa ${activePlayer.name}` : `Spectating · ${activePlayer.name} to throw`}
          </div>
        )}
        {isOnlineGame && !spectator && (
          <div
            className={`p-3.5 rounded-lg text-xs font-semibold text-center border ${
              isMyTurn
                ? 'bg-accent/20 text-accent border-accent/40'
                : 'bg-panel text-stone-400 border-line'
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
      {!spectator && (
      <ScoringKeypad
        onThrow={handleThrow}
        disabled={match.isFinished || (isOnlineGame && (!isMyTurn || isSending)) || !!botLevel}
        language={language}
        onTurnTotal={handleTurnTotal}
        onBust={bustDarts ? () => applyEstimatedDarts(bustDarts, false) : null}
        keyboardBlocked={!!pendingCheckout || showAbandonConfirm || match.isFinished}
        turnTotalBlockedReason={turnTotalBlockedReason}
      />
      )}

      {/* [AI] Summana kirjattu lopetus: montako tikkaa käytettiin */}
      {pendingCheckout && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-darts-title"
        >
          <div className="bg-panel border border-line rounded-xl max-w-sm w-full p-5 space-y-4">
            <h2 id="checkout-darts-title" className="text-lg font-semibold text-chalk">
              {isFi ? `Lopetus ${pendingCheckout.total} – montako tikkaa?` : `Checkout ${pendingCheckout.total} – how many darts?`}
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  data-testid={`checkout-darts-${n}`}
                  disabled={!pendingCheckout.options.includes(n)}
                  onClick={() => confirmCheckout(n)}
                  className="min-h-[52px] rounded-lg bg-raised text-chalk border border-line-strong text-2xl font-display font-bold hover:bg-raised-2 disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                autoFocus
                onClick={() => setPendingCheckout(null)}
                className="px-4 py-2.5 rounded-lg text-sm font-medium bg-raised text-stone-300 hover:text-chalk min-h-[44px]"
              >
                {isFi ? 'Peruuta' : 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory Modal */}
      {match.isFinished && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="bg-panel border-2 border-accent/60 rounded-xl p-6 sm:p-8 max-w-md w-full text-center relative overflow-hidden">
            <div className="w-16 h-16 bg-accent/20 text-accent rounded-lg flex items-center justify-center mx-auto mb-4 border border-accent/40">
              <Trophy className="w-8 h-8" />
            </div>

            <h3 className="text-xs uppercase tracking-wider text-accent font-semibold mb-1">
              {isFi ? 'Ottelu päättynyt' : 'Match Finished'}
            </h3>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-chalk mb-4 break-words">
              {match.players.find((p) => p.id === match.winnerPlayerId)?.name}{' '}
              {isFi ? 'voitti ottelun!' : 'won the match!'}
            </h2>

            {/* Final Match Stats Summary */}
            <div className="bg-ink rounded-lg p-4 border border-line text-left mb-6 space-y-2.5">
              <h4 className="eyebrow mb-2">
                {isFi ? 'Ottelutilastot' : 'Match Statistics'}
              </h4>
              {match.players.map((p) => {
                const pStats = computePlayerStats(match, p.id);
                return (
                  <div key={p.id} className="border-b border-raised pb-2 last:border-0 last:pb-0">
                    <div className="flex items-center justify-between text-sm font-medium text-stone-200">
                      <span>{p.name}</span>
                      <span className="font-mono text-accent font-semibold">
                        {pStats.threeDartAvg} Ka
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-stone-400 mt-0.5">
                      <span>{isFi ? 'Tikat:' : 'Darts:'} {pStats.totalDarts}</span>
                      <span>{isFi ? 'Paras checkout:' : 'Best checkout:'} {pStats.bestCheckout || '-'}</span>
                      <span>180: {pStats.count180}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col gap-2.5">
              {resultExtra}
              <button
                type="button"
                onClick={onExit}
                className="w-full py-3.5 px-4 rounded-lg font-semibold bg-chalk text-ink hover:bg-chalk-hi active:scale-98 transition-all min-h-[48px]"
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
