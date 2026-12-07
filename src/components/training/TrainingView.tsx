/** @file Harjoituspelien näkymä: pelin valinta, Bob's 27 -peli ja tulokset. */

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Flag, Play, RotateCcw, Trophy, X, Zap } from 'lucide-react';
import { AtcState, Bobs27State, Catch40State, Checkout121State, HalveItState, TrainingSession } from '../../types/darts';
import { HALVEIT_START, HALVEIT_TARGETS, createHalveIt, halveItBest, halveItUndo } from '../../engine/halveit';
import { HalveItGame, HalveItHistoryList, HalveItResult } from './HalveItViews';
import {
  ScoringPracticeState,
  createJdc,
  createShanghaiPractice,
  practiceBest,
  practiceMaxScore,
  practiceUndo
} from '../../engine/shanghaiJdc';
import { ScoringPracticeGame, ScoringPracticeHistoryList, ScoringPracticeResult } from './ShanghaiJdcViews';
import {
  DuelTrainingGame,
  TrainingDuelState,
  createTrainingDuel,
  duelApply,
  duelFinished,
  duelRematch,
  duelUndo
} from '../../engine/trainingDuel';
import { StorageService } from '../../engine/storage';
import { FriendsPanel, TrainingDuelBar, TrainingDuelResult } from './TrainingDuelViews';
import { CHECKOUT121_MAX_ATTEMPTS, CHECKOUT121_START, checkout121Undo, createCheckout121 } from '../../engine/checkout121';
import {
  Checkout121Game,
  Checkout121HistoryList,
  Checkout121Result,
  bestCheckout121
} from './Checkout121Views';
import { atcBestDarts, atcUndo, createAtc } from '../../engine/atc';
import { CATCH40_COUNT, CATCH40_FIRST, catch40Best, catch40Undo, createCatch40 } from '../../engine/catch40';
import {
  AtcGame,
  AtcHistoryList,
  AtcResult,
  Catch40Game,
  Catch40HistoryList,
  Catch40Result
} from './AtcCatch40Views';
import {
  BOBS27_DARTS_PER_ROUND,
  bobs27CurrentTarget,
  bobs27MaxScore,
  bobs27Summary,
  bobs27TargetLabel,
  bobs27TargetValue,
  bobs27Throw,
  bobs27ThrowRound,
  bobs27Undo,
  createBobs27,
  getBobs27Targets
} from '../../engine/bobs27';

interface TrainingViewProps {
  language?: 'fi' | 'en';
  playerId: string;
  playerName: string;
  activeSession: TrainingSession | null;
  history: TrainingSession[];
  onUpdateActive: (session: TrainingSession | null) => void;
  // Päättynyt peli tallennetaan historiaan.
  onFinish: (session: TrainingSession) => void;
  // Päättyneen pelin viimeinen tikka kumotaan: peli poistetaan historiasta ja palautetaan kesken olevaksi.
  onReopen: (finished: TrainingSession, reopened: TrainingSession) => void;
  // Modaali tai valikko on auki: näppäinoikotiet eivät saa kirjata tikkoja taustalla olevaan peliin.
  inputBlocked?: boolean;
  // Käynnistää 101-harjoitusottelun (tulokset eivät mene tilastoihin).
  onStartPractice101?: (startScore?: number) => void;
}

/** Harjoituspelien näkymä. Uudet harjoituspelit lisätään valintalistaan ja omaksi pelikomponentikseen. */
const PRACTICE_MIN = 2;
const PRACTICE_MAX = 1001;

export const TrainingView: React.FC<TrainingViewProps> = ({
  language = 'fi',
  playerId,
  playerName,
  activeSession,
  history,
  onUpdateActive,
  onFinish,
  onReopen,
  inputBlocked = false,
  onStartPractice101
}) => {
  const isFi = language === 'fi';
  const [includeBull, setIncludeBull] = useState(false);
  // Juuri päättynyt peli näytetään tulosnäkymässä, kunnes käyttäjä palaa valintaan.
  const [finished, setFinished] = useState<Bobs27State | null>(null);
  const [finished121, setFinished121] = useState<Checkout121State | null>(null);
  const [atcIncludeBull, setAtcIncludeBull] = useState(false);
  const [finishedAtc, setFinishedAtc] = useState<AtcState | null>(null);
  const [finishedCatch40, setFinishedCatch40] = useState<Catch40State | null>(null);
  const [finishedHalveIt, setFinishedHalveIt] = useState<HalveItState | null>(null);
  const [finishedScoring, setFinishedScoring] = useState<ScoringPracticeState | null>(null);
  // [AI] Harjoittelu kaverin kanssa: kaverien nimet ja keskeneräinen / juuri päättynyt yhteispeli.
  const [friends, setFriends] = useState<string[]>([]);
  const [duel, setDuel] = useState<TrainingDuelState | null>(() => StorageService.getActiveTrainingDuel());
  const [finishedDuel, setFinishedDuel] = useState<TrainingDuelState | null>(null);
  // [AI] Viimeisimmät pelit ovat oletuksena piilossa, jotta valikko pysyy tiiviinä.
  const [showHistory, setShowHistory] = useState(false);
  // [AI] X01-harjoituksen vapaa aloituspistemäärä; null = syöte ei kelpaa.
  const [practiceScoreText, setPracticeScoreText] = useState('101');
  const practiceScoreNum = Number(practiceScoreText);
  const practiceScore =
    Number.isInteger(practiceScoreNum) && practiceScoreNum >= PRACTICE_MIN && practiceScoreNum <= PRACTICE_MAX
      ? practiceScoreNum
      : null;

  const ownHistory = history.filter((s): s is Bobs27State => s.game === 'bobs27' && s.playerId === playerId);
  const ownHistory121 = history.filter(
    (s): s is Checkout121State => s.game === 'checkout121' && s.playerId === playerId
  );

  const ownHistoryAtc = history.filter((s): s is AtcState => s.game === 'atc' && s.playerId === playerId);
  const ownHistoryCatch40 = history.filter(
    (s): s is Catch40State => s.game === 'catch40' && s.playerId === playerId
  );

  const ownHistoryHalveIt = history.filter(
    (s): s is HalveItState => s.game === 'halveit' && s.playerId === playerId
  );

  const handleUpdateHalveIt = (next: HalveItState) => {
    if (next.isFinished) {
      onFinish(next);
      setFinishedHalveIt(next);
    } else {
      onUpdateActive(next);
    }
  };

  const ownHistoryShanghai = history.filter(
    (s): s is ScoringPracticeState => s.game === 'shanghai_practice' && s.playerId === playerId
  );
  const ownHistoryJdc = history.filter((s): s is ScoringPracticeState => s.game === 'jdc' && s.playerId === playerId);

  const startScoring = (game: ScoringPracticeState['game']) => {
    if (startDuelIfFriends(game)) return;
    setFinishedScoring(null);
    onUpdateActive(game === 'jdc' ? createJdc(playerId, playerName) : createShanghaiPractice(playerId, playerName));
  };

  const handleUpdateScoring = (next: ScoringPracticeState) => {
    if (next.isFinished) {
      onFinish(next);
      setFinishedScoring(next);
    } else {
      onUpdateActive(next);
    }
  };

  const saveDuel = (next: TrainingDuelState | null) => {
    setDuel(next);
    StorageService.saveActiveTrainingDuel(next);
  };

  /** Uusi yhteispeli, jos kavereita on lisätty. Palauttaa true, jos peli käynnistyi. */
  const startDuelIfFriends = (game: DuelTrainingGame, bull = false): boolean => {
    if (friends.length === 0) return false;
    const players = [{ id: playerId, name: playerName }, ...friends.map((name, i) => ({ id: `friend_${i + 1}_${name}`, name }))];
    const created = createTrainingDuel(game, players, bull);
    if (!created) return false;
    setFinishedDuel(null);
    onUpdateActive(null);
    saveDuel(created);
    return true;
  };

  const updateDuel = (next: TrainingDuelState) => {
    if (duelFinished(next)) {
      // Oma tulos tallennetaan harjoitushistoriaan; kavereiden tulokset näkyvät vain lopputuloksessa.
      const own = next.sessions.find((s) => s.playerId === playerId);
      if (own) onFinish(own);
      saveDuel(null);
      setFinishedDuel(next);
    } else {
      saveDuel(next);
    }
  };

  /** Pelaajan peli yhteispelissä: sama pelinäkymä kuin yksin pelatessa, avain vaihtuu pelaajan mukana. */
  const renderGame = (
    session: TrainingSession,
    onUpdate: (next: TrainingSession) => void,
    onAbandon: () => void
  ): React.ReactNode => {
    const common = { isFi, inputBlocked, onAbandon };
    switch (session.game) {
      case 'bobs27':
        return <Bobs27Game key={session.id} {...common} state={session} onUpdate={onUpdate} />;
      case 'checkout121':
        return <Checkout121Game key={session.id} {...common} state={session} onUpdate={onUpdate} />;
      case 'atc':
        return <AtcGame key={session.id} {...common} state={session} onUpdate={onUpdate} />;
      case 'catch40':
        return <Catch40Game key={session.id} {...common} state={session} onUpdate={onUpdate} />;
      case 'halveit':
        return <HalveItGame key={session.id} {...common} state={session} onUpdate={onUpdate} />;
      case 'shanghai_practice':
      case 'jdc':
        return <ScoringPracticeGame<ScoringPracticeState> key={session.id} {...common} state={session} onUpdate={onUpdate} />;
    }
  };

  const handleUpdateAtc = (next: AtcState) => {
    if (next.isFinished) {
      onFinish(next);
      setFinishedAtc(next);
    } else {
      onUpdateActive(next);
    }
  };

  const handleUpdateCatch40 = (next: Catch40State) => {
    if (next.isFinished) {
      onFinish(next);
      setFinishedCatch40(next);
    } else {
      onUpdateActive(next);
    }
  };

  const handleStart121 = () => {
    if (startDuelIfFriends('checkout121')) return;
    setFinished121(null);
    onUpdateActive(createCheckout121(playerId, playerName));
  };

  const handleUpdate121 = (next: Checkout121State) => {
    if (next.isFinished) {
      onFinish(next);
      setFinished121(next);
    } else {
      onUpdateActive(next);
    }
  };

  const handleStart = () => {
    if (startDuelIfFriends('bobs27', includeBull)) return;
    setFinished(null);
    onUpdateActive(createBobs27(playerId, playerName, includeBull));
  };

  const handleUpdate = (next: Bobs27State) => {
    if (next.isFinished) {
      onFinish(next);
      setFinished(next);
    } else {
      onUpdateActive(next);
    }
  };

  if (duel) {
    const current = duel.sessions[duel.active];
    return (
      <div className="w-full">
        <TrainingDuelBar duel={duel} isFi={isFi} onUndoPrevious={() => updateDuel(duelUndo(duel))} />
        {renderGame(
          current,
          (next) => updateDuel(duelApply(duel, next)),
          () => saveDuel(null)
        )}
      </div>
    );
  }

  if (finishedDuel) {
    return (
      <TrainingDuelResult
        duel={finishedDuel}
        isFi={isFi}
        onRematch={() => {
          setFinishedDuel(null);
          saveDuel(duelRematch(finishedDuel));
        }}
        onClose={() => setFinishedDuel(null)}
      />
    );
  }

  if (activeSession && !activeSession.isFinished && activeSession.game === 'checkout121') {
    return (
      <Checkout121Game
        key={activeSession.id}
        state={activeSession}
        isFi={isFi}
        inputBlocked={inputBlocked}
        onUpdate={handleUpdate121}
        onAbandon={() => onUpdateActive(null)}
      />
    );
  }

  if (finished121) {
    return (
      <Checkout121Result
        state={finished121}
        history={ownHistory121}
        isFi={isFi}
        onPlayAgain={() => {
          setFinished121(null);
          onUpdateActive(createCheckout121(playerId, playerName));
        }}
        onUndo={() => {
          const reopened = checkout121Undo(finished121);
          setFinished121(null);
          onReopen(finished121, reopened);
        }}
        onClose={() => setFinished121(null)}
      />
    );
  }

  if (activeSession && !activeSession.isFinished && activeSession.game === 'atc') {
    return (
      <AtcGame
        key={activeSession.id}
        state={activeSession}
        isFi={isFi}
        inputBlocked={inputBlocked}
        onUpdate={handleUpdateAtc}
        onAbandon={() => onUpdateActive(null)}
      />
    );
  }

  if (finishedAtc) {
    return (
      <AtcResult
        state={finishedAtc}
        history={ownHistoryAtc}
        isFi={isFi}
        onPlayAgain={() => {
          setAtcIncludeBull(finishedAtc.includeBull);
          setFinishedAtc(null);
          onUpdateActive(createAtc(playerId, playerName, finishedAtc.includeBull));
        }}
        onUndo={() => {
          const reopened = atcUndo(finishedAtc);
          setFinishedAtc(null);
          onReopen(finishedAtc, reopened);
        }}
        onClose={() => setFinishedAtc(null)}
      />
    );
  }

  if (activeSession && !activeSession.isFinished && activeSession.game === 'catch40') {
    return (
      <Catch40Game
        key={activeSession.id}
        state={activeSession}
        isFi={isFi}
        inputBlocked={inputBlocked}
        onUpdate={handleUpdateCatch40}
        onAbandon={() => onUpdateActive(null)}
      />
    );
  }

  if (finishedCatch40) {
    return (
      <Catch40Result
        state={finishedCatch40}
        history={ownHistoryCatch40}
        isFi={isFi}
        onPlayAgain={() => {
          setFinishedCatch40(null);
          onUpdateActive(createCatch40(playerId, playerName));
        }}
        onUndo={() => {
          const reopened = catch40Undo(finishedCatch40);
          setFinishedCatch40(null);
          onReopen(finishedCatch40, reopened);
        }}
        onClose={() => setFinishedCatch40(null)}
      />
    );
  }

  if (activeSession && !activeSession.isFinished && activeSession.game === 'halveit') {
    return (
      <HalveItGame
        key={activeSession.id}
        state={activeSession}
        isFi={isFi}
        inputBlocked={inputBlocked}
        onUpdate={handleUpdateHalveIt}
        onAbandon={() => onUpdateActive(null)}
      />
    );
  }

  if (finishedHalveIt) {
    return (
      <HalveItResult
        state={finishedHalveIt}
        history={ownHistoryHalveIt}
        isFi={isFi}
        onPlayAgain={() => {
          setFinishedHalveIt(null);
          onUpdateActive(createHalveIt(playerId, playerName));
        }}
        onUndo={() => {
          const reopened = halveItUndo(finishedHalveIt);
          setFinishedHalveIt(null);
          onReopen(finishedHalveIt, reopened);
        }}
        onClose={() => setFinishedHalveIt(null)}
      />
    );
  }

  if (activeSession && !activeSession.isFinished && (activeSession.game === 'shanghai_practice' || activeSession.game === 'jdc')) {
    return (
      <ScoringPracticeGame<ScoringPracticeState>
        key={activeSession.id}
        state={activeSession}
        isFi={isFi}
        inputBlocked={inputBlocked}
        onUpdate={handleUpdateScoring}
        onAbandon={() => onUpdateActive(null)}
      />
    );
  }

  if (finishedScoring) {
    return (
      <ScoringPracticeResult
        state={finishedScoring}
        history={finishedScoring.game === 'jdc' ? ownHistoryJdc : ownHistoryShanghai}
        isFi={isFi}
        onPlayAgain={() => startScoring(finishedScoring.game)}
        onUndo={() => {
          const reopened = practiceUndo(finishedScoring);
          setFinishedScoring(null);
          onReopen(finishedScoring, reopened);
        }}
        onClose={() => setFinishedScoring(null)}
      />
    );
  }

  if (activeSession && !activeSession.isFinished && activeSession.game === 'bobs27') {
    return (
      <Bobs27Game
        key={activeSession.id}
        state={activeSession}
        isFi={isFi}
        inputBlocked={inputBlocked}
        onUpdate={handleUpdate}
        onAbandon={() => onUpdateActive(null)}
      />
    );
  }

  if (finished) {
    return (
      <Bobs27Result
        state={finished}
        history={ownHistory}
        isFi={isFi}
        onPlayAgain={() => {
          setIncludeBull(finished.includeBull);
          setFinished(null);
          onUpdateActive(createBobs27(playerId, playerName, finished.includeBull));
        }}
        onUndo={() => {
          const reopened = bobs27Undo(finished);
          setFinished(null);
          onReopen(finished, reopened);
        }}
        onClose={() => setFinished(null)}
      />
    );
  }

  const best = ownHistory.reduce<number | null>((max, s) => (max === null || s.score > max ? s.score : max), null);
  const average =
    ownHistory.length > 0 ? Math.round(ownHistory.reduce((sum, s) => sum + s.score, 0) / ownHistory.length) : null;

  return (
    <div className="w-full max-w-3xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <Zap className="w-6 h-6 text-accent" />
        <div>
          <h1 className="text-xl font-semibold text-chalk">{isFi ? 'Harjoittelu' : 'Training'}</h1>
          <p className="text-xs text-stone-400">
            {isFi ? 'Harjoituspelit yksin tai kaverin kanssa. Tulokset eivät vaikuta ottelutilastoihin.' : 'Practice games solo or with friends. Results do not affect match statistics.'}
          </p>
        </div>
      </div>

      <FriendsPanel isFi={isFi} playerName={playerName} friends={friends} onChange={setFriends} />

      <div className="bg-panel border border-line rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-chalk">Bob&apos;s 27</h2>
          <p className="text-sm text-stone-400 mt-1">
            {isFi
              ? 'Tuplaharjoitus. Aloitat 27 pisteestä ja heität kolme tikkaa jokaiseen tuplaan järjestyksessä D1–D20. Jokainen osuma lisää tuplan arvon, mutta jos kaikki kolme tikkaa menevät ohi, tuplan arvo vähennetään. Peli päättyy, kun pisteet loppuvat tai kaikki tuplat on heitetty.'
              : 'Doubles practice. Start on 27 and throw three darts at each double in order D1–D20. Each hit adds the double’s value, but if all three darts miss, the value is subtracted. The game ends when your score drops to zero or below or every double has been thrown.'}
          </p>
        </div>

        <label className="flex items-center gap-3 cursor-pointer select-none min-h-[44px]">
          <input
            type="checkbox"
            checked={includeBull}
            onChange={(e) => setIncludeBull(e.target.checked)}
            className="w-5 h-5 accent-[var(--color-accent)]"
          />
          <span className="text-sm text-stone-200">
            {isFi ? 'Bull lopuksi (D20:n jälkeen, arvo 50)' : 'Finish with Bull (after D20, worth 50)'}
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-4 text-xs text-stone-400">
            <span>
              {isFi ? 'Paras' : 'Best'}: <strong className="text-chalk font-mono">{best ?? '–'}</strong>
            </span>
            <span>
              {isFi ? 'Keskiarvo' : 'Average'}: <strong className="text-chalk font-mono">{average ?? '–'}</strong>
            </span>
            <span>
              {isFi ? 'Pelejä' : 'Games'}: <strong className="text-chalk font-mono">{ownHistory.length}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={handleStart}
            className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink transition-all min-h-[44px]"
          >
            <Play className="w-4 h-4 fill-ink" />
            {isFi ? 'Aloita Bob’s 27' : 'Start Bob’s 27'}
          </button>
        </div>
      </div>

      <div className="bg-panel border border-line rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-chalk">121</h2>
          <p className="text-sm text-stone-400 mt-1">
            {isFi
              ? `Lopetusharjoitus. Yrität katkaista luvun kolmella tikalla. Onnistuessa seuraava luku on yhtä isompi, epäonnistuessa yrität samaa lukua uudelleen. Aloitus ${CHECKOUT121_START}, ${CHECKOUT121_MAX_ATTEMPTS} yritystä.`
              : `Checkout practice. Try to check out the number in three darts. If you succeed the next number is one higher, otherwise you try the same number again. Start at ${CHECKOUT121_START}, ${CHECKOUT121_MAX_ATTEMPTS} attempts.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-4 text-xs text-stone-400">
            <span>
              {isFi ? 'Paras' : 'Best'}:{' '}
              <strong className="text-chalk font-mono">{bestCheckout121(ownHistory121) ?? '–'}</strong>
            </span>
            <span>
              {isFi ? 'Pelejä' : 'Games'}: <strong className="text-chalk font-mono">{ownHistory121.length}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={handleStart121}
            className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink transition-all min-h-[44px]"
          >
            <Play className="w-4 h-4 fill-ink" />
            {isFi ? 'Aloita 121' : 'Start 121'}
          </button>
        </div>
      </div>

      <div className="bg-panel border border-line rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-chalk">Catch 40</h2>
          <p className="text-sm text-stone-400 mt-1">
            {isFi
              ? `Lopetusharjoitus. Kohteet ovat ${CATCH40_FIRST}–${CATCH40_FIRST + CATCH40_COUNT - 1} järjestyksessä, ja jokaiseen on kolme tikkaa. Seuraava luku tulee aina, onnistuitpa tai et. Pisteet ovat onnistuneet lopetukset ${CATCH40_COUNT} yrityksestä.`
              : `Checkout practice. The targets are ${CATCH40_FIRST}–${CATCH40_FIRST + CATCH40_COUNT - 1} in order, with three darts for each. The next number always follows, whether you make it or not. Your score is the checkouts made out of ${CATCH40_COUNT} attempts.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-4 text-xs text-stone-400">
            <span>
              {isFi ? 'Paras' : 'Best'}:{' '}
              <strong className="text-chalk font-mono">
                {catch40Best(ownHistoryCatch40) ?? '–'}
                {catch40Best(ownHistoryCatch40) !== null ? ` / ${CATCH40_COUNT}` : ''}
              </strong>
            </span>
            <span>
              {isFi ? 'Pelejä' : 'Games'}: <strong className="text-chalk font-mono">{ownHistoryCatch40.length}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (startDuelIfFriends('catch40')) return;
              setFinishedCatch40(null);
              onUpdateActive(createCatch40(playerId, playerName));
            }}
            className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink transition-all min-h-[44px]"
          >
            <Play className="w-4 h-4 fill-ink" />
            {isFi ? 'Aloita Catch 40' : 'Start Catch 40'}
          </button>
        </div>
      </div>

      <div className="bg-panel border border-line rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-chalk">Around the Clock</h2>
          <p className="text-sm text-stone-400 mt-1">
            {isFi
              ? 'Osu numeroihin 1–20 järjestyksessä (mikä tahansa osuma numeron alueelle kelpaa). Osuma siirtää seuraavaan numeroon, huti ei. Tavoite on mahdollisimman vähän tikkoja.'
              : 'Hit the numbers 1–20 in order (any hit in the number’s segment counts). A hit moves you to the next number, a miss does not. The goal is to use as few darts as possible.'}
          </p>
        </div>
        <label className="flex items-center gap-3 cursor-pointer select-none min-h-[44px]">
          <input
            type="checkbox"
            checked={atcIncludeBull}
            onChange={(e) => setAtcIncludeBull(e.target.checked)}
            className="w-5 h-5 accent-[var(--color-accent)]"
          />
          <span className="text-sm text-stone-200">
            {isFi ? 'Bull lopuksi (20:n jälkeen)' : 'Finish with Bull (after 20)'}
          </span>
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-4 text-xs text-stone-400">
            <span>
              {isFi ? 'Paras' : 'Best'}:{' '}
              <strong className="text-chalk font-mono">
                {atcBestDarts(ownHistoryAtc, atcIncludeBull) ?? '–'}
              </strong>
            </span>
            <span>
              {isFi ? 'Pelejä' : 'Games'}: <strong className="text-chalk font-mono">{ownHistoryAtc.length}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (startDuelIfFriends('atc', atcIncludeBull)) return;
              setFinishedAtc(null);
              onUpdateActive(createAtc(playerId, playerName, atcIncludeBull));
            }}
            className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink transition-all min-h-[44px]"
          >
            <Play className="w-4 h-4 fill-ink" />
            {isFi ? 'Aloita Around the Clock' : 'Start Around the Clock'}
          </button>
        </div>
      </div>

      <div className="bg-panel border border-line rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-chalk">Halve-It</h2>
          <p className="text-sm text-stone-400 mt-1">
            {isFi
              ? `Aloitat ${HALVEIT_START} pisteestä ja heität kolme tikkaa jokaiseen kohteeseen: 15, 16, 17, 18, 19, 20, mikä tahansa tupla, mikä tahansa tripla ja Bull. Osumat lisäävät pisteet, mutta jos kaikki kolme tikkaa menevät ohi, pisteesi puolitetaan.`
              : `Start on ${HALVEIT_START} and throw three darts at each target: 15, 16, 17, 18, 19, 20, any double, any triple and Bull. Hits add to your score, but if all three darts miss, your score is halved.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-4 text-xs text-stone-400">
            <span>
              {isFi ? 'Paras' : 'Best'}:{' '}
              <strong className="text-chalk font-mono">{halveItBest(ownHistoryHalveIt) ?? '–'}</strong>
            </span>
            <span>
              {isFi ? 'Pelejä' : 'Games'}: <strong className="text-chalk font-mono">{ownHistoryHalveIt.length}</strong>
            </span>
            <span>
              {isFi ? 'Kierroksia' : 'Rounds'}: <strong className="text-chalk font-mono">{HALVEIT_TARGETS.length}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (startDuelIfFriends('halveit')) return;
              setFinishedHalveIt(null);
              onUpdateActive(createHalveIt(playerId, playerName));
            }}
            className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink transition-all min-h-[44px]"
          >
            <Play className="w-4 h-4 fill-ink" />
            {isFi ? 'Aloita Halve-It' : 'Start Halve-It'}
          </button>
        </div>
      </div>

      <div className="bg-panel border border-line rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-chalk">Shanghai</h2>
          <p className="text-sm text-stone-400 mt-1">
            {isFi
              ? 'Heität kolme tikkaa jokaiseen numeroon 1–20 järjestyksessä. Osumat lasketaan arvonsa mukaan (single, double, triple), ja Single, Double ja Triple samalla kierroksella on Shanghai, josta saa 100 lisäpistettä.'
              : 'Throw three darts at each number 1–20 in order. Hits score their value (single, double, triple), and a Single, Double and Triple in the same round is a Shanghai worth 100 bonus points.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-4 text-xs text-stone-400">
            <span>
              {isFi ? 'Paras' : 'Best'}:{' '}
              <strong className="text-chalk font-mono">{practiceBest(ownHistoryShanghai) ?? '–'}</strong>
            </span>
            <span>
              {isFi ? 'Pelejä' : 'Games'}: <strong className="text-chalk font-mono">{ownHistoryShanghai.length}</strong>
            </span>
            <span>
              {isFi ? 'Maksimi' : 'Maximum'}: <strong className="text-chalk font-mono">{practiceMaxScore('shanghai_practice')}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => startScoring('shanghai_practice')}
            className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink transition-all min-h-[44px]"
          >
            <Play className="w-4 h-4 fill-ink" />
            {isFi ? 'Aloita Shanghai' : 'Start Shanghai'}
          </button>
        </div>
      </div>

      <div className="bg-panel border border-line rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-chalk">JDC Challenge</h2>
          <p className="text-sm text-stone-400 mt-1">
            {isFi
              ? 'Junior Darts Corporationin harjoitustesti kolmessa osassa: Shanghai 10–15 (kolme tikkaa numeroon, Shanghai +100), yksi tikka jokaiseen tuplaan D1–D20 (50 pistettä) ja Bulliin (100 pistettä) sekä Shanghai 15–20.'
              : 'The Junior Darts Corporation practice test in three parts: Shanghai 10–15 (three darts per number, Shanghai +100), one dart at each double D1–D20 (50 points) and Bull (100 points), then Shanghai 15–20.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-4 text-xs text-stone-400">
            <span>
              {isFi ? 'Paras' : 'Best'}:{' '}
              <strong className="text-chalk font-mono">{practiceBest(ownHistoryJdc) ?? '–'}</strong>
            </span>
            <span>
              {isFi ? 'Pelejä' : 'Games'}: <strong className="text-chalk font-mono">{ownHistoryJdc.length}</strong>
            </span>
            <span>
              {isFi ? 'Maksimi' : 'Maximum'}: <strong className="text-chalk font-mono">{practiceMaxScore('jdc')}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => startScoring('jdc')}
            className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink transition-all min-h-[44px]"
          >
            <Play className="w-4 h-4 fill-ink" />
            {isFi ? 'Aloita JDC Challenge' : 'Start JDC Challenge'}
          </button>
        </div>
      </div>

      {onStartPractice101 && (
        <div className="bg-panel border border-line rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-chalk">{isFi ? 'X01-harjoitus' : 'X01 practice'}</h2>
            <p className="text-sm text-stone-400 mt-1">
              {isFi
                ? 'Harjoitusottelu valitsemastasi pistemäärästä (esim. 101 tai 170). Pelataan kuten tavallinen ottelu, mutta tulokset eivät näy tilastoissa.'
                : 'A practice match from a score of your choice (e.g. 101 or 170). Played like a normal match, but results are not included in statistics.'}
            </p>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="block">
              <span className="eyebrow block mb-1.5">{isFi ? 'Aloituspisteet' : 'Starting score'}</span>
              <input
                type="number"
                inputMode="numeric"
                min={PRACTICE_MIN}
                max={PRACTICE_MAX}
                value={practiceScoreText}
                onChange={(e) => setPracticeScoreText(e.target.value)}
                data-testid="practice-start-score"
                className="w-32 bg-sunk border border-line rounded-lg px-3 py-2.5 text-chalk min-h-[44px]"
              />
            </label>
            <button
              type="button"
              disabled={practiceScore === null}
              onClick={() => practiceScore !== null && onStartPractice101(practiceScore)}
              className="flex items-center gap-2 px-6 py-3 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi disabled:opacity-40 text-ink transition-all min-h-[44px]"
            >
              <Play className="w-4 h-4 fill-ink" />
              {isFi ? 'Aloita' : 'Start'} {practiceScore ?? ''}
            </button>
          </div>
          {practiceScore === null && (
            <p className="text-xs text-stone-500">
              {isFi
                ? `Anna pistemäärä väliltä ${PRACTICE_MIN}–${PRACTICE_MAX}.`
                : `Enter a score between ${PRACTICE_MIN} and ${PRACTICE_MAX}.`}
            </p>
          )}
        </div>
      )}

      {/* [AI] Viimeisimmät pelit piilossa oletuksena, jotta valikko ei veny */}
      {ownHistory.length + ownHistory121.length + ownHistoryCatch40.length + ownHistoryAtc.length + ownHistoryHalveIt.length + ownHistoryShanghai.length + ownHistoryJdc.length > 0 && (
        <div className="space-y-5">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            aria-expanded={showHistory}
            className="w-full py-3 rounded-lg bg-raised border border-line text-sm font-medium text-stone-300 hover:text-chalk min-h-[44px]"
          >
            {showHistory
              ? isFi
                ? 'Piilota viimeisimmät pelit'
                : 'Hide recent games'
              : isFi
                ? 'Näytä viimeisimmät pelit'
                : 'Show recent games'}
          </button>
          {showHistory && (
            <>
              {ownHistory.length > 0 && <Bobs27HistoryList history={ownHistory} isFi={isFi} />}
              {ownHistory121.length > 0 && <Checkout121HistoryList history={ownHistory121} isFi={isFi} />}
              {ownHistoryCatch40.length > 0 && <Catch40HistoryList history={ownHistoryCatch40} isFi={isFi} />}
              {ownHistoryAtc.length > 0 && <AtcHistoryList history={ownHistoryAtc} isFi={isFi} />}
              {ownHistoryHalveIt.length > 0 && <HalveItHistoryList history={ownHistoryHalveIt} isFi={isFi} />}
              <ScoringPracticeHistoryList history={ownHistoryShanghai} isFi={isFi} />
              <ScoringPracticeHistoryList history={ownHistoryJdc} isFi={isFi} />
            </>
          )}
        </div>
      )}
    </div>
  );
};

/** Viimeisimmät Bob's 27 -tulokset. */
const Bobs27HistoryList: React.FC<{ history: Bobs27State[]; isFi: boolean; highlightId?: string }> = ({
  history,
  isFi,
  highlightId
}) => (
  <div className="bg-panel border border-line rounded-xl p-5">
    <h3 className="eyebrow mb-3">{isFi ? 'Viimeisimmät pelit' : 'Recent games'}</h3>
    <ul className="divide-y divide-line">
      {history.slice(0, 10).map((s) => {
        const summary = bobs27Summary(s);
        const last = s.rounds[s.rounds.length - 1];
        return (
          <li
            key={s.id}
            className={`flex items-center justify-between py-2 text-sm ${s.id === highlightId ? 'text-accent' : 'text-stone-300'}`}
          >
            <span className="text-stone-400 text-xs">
              {new Date(s.finishedAt ?? s.updatedAt).toLocaleDateString(isFi ? 'fi-FI' : 'en-GB')}
            </span>
            <span className="text-xs">
              {s.completedAllDoubles
                ? isFi ? 'Kaikki tuplat' : 'All doubles'
                : `${isFi ? 'Putosi' : 'Out at'} ${last ? bobs27TargetLabel(last.target) : ''}`}
              {s.includeBull ? ' · Bull' : ''}
            </span>
            <span className="text-xs text-stone-400">{summary.hitPercentage} %</span>
            <strong className="font-mono">{s.score}</strong>
          </li>
        );
      })}
    </ul>
  </div>
);

interface Bobs27GameProps {
  state: Bobs27State;
  isFi: boolean;
  inputBlocked: boolean;
  onUpdate: (next: Bobs27State) => void;
  onAbandon: () => void;
}

/** Käynnissä oleva Bob's 27 -peli: osuma/huti per tikka. */
const Bobs27Game: React.FC<Bobs27GameProps> = ({ state, isFi, inputBlocked, onUpdate, onAbandon }) => {
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const target = bobs27CurrentTarget(state);
  const targets = getBobs27Targets(state.includeBull);
  const canUndo = state.currentDarts.length > 0 || state.rounds.length > 0;

  // Näppäimistö: O/H tai 1/0 = osuma/huti, Backspace = kumoa.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirmAbandon || inputBlocked || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      const key = e.key.toLowerCase();
      if (key === 'o' || key === '1') onUpdate(bobs27Throw(state, true));
      else if (key === 'h' || key === 'm' || key === '0') onUpdate(bobs27Throw(state, false));
      else if (key === 'backspace' && canUndo) onUpdate(bobs27Undo(state));
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, onUpdate, confirmAbandon, inputBlocked, canUndo]);

  if (target === null) return null;
  const value = bobs27TargetValue(target);
  const hitsSoFar = state.currentDarts.filter(Boolean).length;
  const dartsLeft = BOBS27_DARTS_PER_ROUND - state.currentDarts.length;

  return (
    <div className="w-full max-w-3xl mx-auto space-y-3">
      {confirmAbandon && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bobs27-abandon-title"
        >
          <div className="bg-panel border border-line rounded-xl max-w-sm w-full p-5 space-y-4">
            <h2 id="bobs27-abandon-title" className="text-lg font-semibold text-chalk">
              {isFi ? 'Lopetetaanko harjoitus?' : 'End this practice?'}
            </h2>
            <p className="text-sm text-stone-400">
              {isFi ? 'Keskeneräistä peliä ei tallenneta.' : 'The unfinished game will not be saved.'}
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
                {isFi ? 'Lopeta' : 'End'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between bg-panel border border-line rounded-lg px-3 py-1">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-chalk">Bob&apos;s 27</span>
          <span className="text-xs text-stone-400">{state.playerName}</span>
        </div>
        <button
          type="button"
          onClick={() => setConfirmAbandon(true)}
          className="px-3 py-2.5 rounded-lg border border-line bg-raised text-stone-300 hover:text-red-300 hover:border-red-500/40 transition-colors min-h-[44px] flex items-center gap-1.5 text-xs font-medium"
        >
          <Flag className="w-4 h-4" />
          {isFi ? 'Lopeta' : 'End'}
        </button>
      </div>

      <div className="relative overflow-hidden rounded-2xl bg-panel border border-line p-5 text-center space-y-3">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent opacity-60" aria-hidden="true" />
        <div className="flex justify-between text-xs text-stone-400">
          <span>
            {isFi ? 'Tupla' : 'Double'} {state.rounds.length + 1} / {targets.length}
          </span>
          <span>
            {isFi ? 'Osuma' : 'Hit'} +{value} · {isFi ? 'kaikki ohi' : 'all miss'} −{value}
          </span>
        </div>
        <div>
          <div className="eyebrow">{isFi ? 'Kohde' : 'Target'}</div>
          <div className="text-5xl sm:text-6xl font-bold text-accent font-mono" aria-live="polite">
            {bobs27TargetLabel(target)}
          </div>
        </div>
        <div>
          <div className="eyebrow">{isFi ? 'Pisteet' : 'Score'}</div>
          <div className="text-4xl font-semibold text-chalk font-mono" data-testid="bobs27-score">
            {state.score}
          </div>
          {state.currentDarts.length > 0 && (
            <div className="text-xs text-stone-400 mt-1">
              {hitsSoFar > 0
                ? `${isFi ? 'Tällä kierroksella' : 'This round'} +${hitsSoFar * value}`
                : `${isFi ? 'Ei vielä osumaa' : 'No hit yet'} (${dartsLeft} ${isFi ? 'tikkaa jäljellä' : 'darts left'})`}
            </div>
          )}
        </div>
        <div className="flex justify-center gap-3" aria-label={isFi ? 'Kierroksen tikat' : 'Darts this round'}>
          {Array.from({ length: BOBS27_DARTS_PER_ROUND }, (_, i) => {
            const dart = state.currentDarts[i];
            return (
              <div
                key={i}
                className={`w-12 h-12 rounded-full border flex items-center justify-center ${
                  dart === undefined
                    ? 'border-line-strong text-stone-600'
                    : dart
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-red-500/50 bg-red-500/10 text-red-300'
                }`}
              >
                {dart === undefined ? i + 1 : dart ? <Check className="w-5 h-5" /> : <X className="w-5 h-5" />}
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onUpdate(bobs27Throw(state, true))}
          className="py-5 rounded-xl font-semibold text-lg bg-accent/20 border border-accent/50 text-accent hover:bg-accent/30 transition-colors min-h-[64px] flex items-center justify-center gap-2"
        >
          <Check className="w-5 h-5" />
          {isFi ? 'Osuma' : 'Hit'}
        </button>
        <button
          type="button"
          onClick={() => onUpdate(bobs27Throw(state, false))}
          className="py-5 rounded-xl font-semibold text-lg bg-raised border border-line-strong text-stone-200 hover:bg-raised-2 transition-colors min-h-[64px] flex items-center justify-center gap-2"
        >
          <X className="w-5 h-5" />
          {isFi ? 'Huti' : 'Miss'}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {state.currentDarts.length === 0 && (
          <>
            <span className="text-xs text-stone-400">{isFi ? 'Koko kierros:' : 'Whole round:'}</span>
            {[0, 1, 2, 3].map((hits) => (
              <button
                key={hits}
                type="button"
                onClick={() => onUpdate(bobs27ThrowRound(state, hits))}
                className="px-3 py-2 rounded-lg bg-raised border border-line text-sm text-stone-200 hover:bg-raised-2 min-h-[44px] min-w-[44px]"
                aria-label={isFi ? `${hits} ${hits === 1 ? 'osuma' : 'osumaa'}` : `${hits} ${hits === 1 ? 'hit' : 'hits'}`}
              >
                {hits}
              </button>
            ))}
          </>
        )}
        <button
          type="button"
          onClick={() => onUpdate(bobs27Undo(state))}
          disabled={!canUndo}
          className="ml-auto px-3 py-2 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk disabled:opacity-40 min-h-[44px] flex items-center gap-1.5"
        >
          <RotateCcw className="w-4 h-4" />
          {isFi ? 'Kumoa' : 'Undo'}
        </button>
      </div>
      <p className="hidden md:block text-[11px] text-stone-500">
        {isFi ? 'Näppäimet: O = osuma, H = huti, Backspace = kumoa.' : 'Keys: O = hit, H/M = miss, Backspace = undo.'}
      </p>

      {state.rounds.length > 0 && <Bobs27RoundTable state={state} isFi={isFi} />}
    </div>
  );
};

/** Pelatut kierrokset uusin ensin. */
const Bobs27RoundTable: React.FC<{ state: Bobs27State; isFi: boolean }> = ({ state, isFi }) => (
  <div className="bg-panel border border-line rounded-xl p-4">
    <h3 className="eyebrow mb-2">{isFi ? 'Kierrokset' : 'Rounds'}</h3>
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-stone-500 text-left">
          <th className="font-medium py-1">{isFi ? 'Tupla' : 'Double'}</th>
          <th className="font-medium py-1">{isFi ? 'Tikat' : 'Darts'}</th>
          <th className="font-medium py-1 text-right">+/−</th>
          <th className="font-medium py-1 text-right">{isFi ? 'Pisteet' : 'Score'}</th>
        </tr>
      </thead>
      <tbody>
        {[...state.rounds].reverse().map((r) => (
          <tr key={r.target} className="border-t border-line">
            <td className="py-1.5 font-mono text-stone-200">{bobs27TargetLabel(r.target)}</td>
            <td className="py-1.5 tracking-widest">
              {r.darts.map((d, i) => (
                <span key={i} className={d ? 'text-accent' : 'text-stone-600'}>
                  {d ? '●' : '○'}
                </span>
              ))}
            </td>
            <td className={`py-1.5 text-right font-mono ${r.delta > 0 ? 'text-accent' : 'text-red-300'}`}>
              {r.delta > 0 ? `+${r.delta}` : r.delta}
            </td>
            <td className="py-1.5 text-right font-mono text-chalk">{r.scoreAfter}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

interface Bobs27ResultProps {
  state: Bobs27State;
  history: Bobs27State[];
  isFi: boolean;
  onPlayAgain: () => void;
  onUndo: () => void;
  onClose: () => void;
}

/** Päättyneen pelin lopputulos. */
const Bobs27Result: React.FC<Bobs27ResultProps> = ({ state, history, isFi, onPlayAgain, onUndo, onClose }) => {
  const summary = bobs27Summary(state);
  const previousBest = history
    .filter((s) => s.id !== state.id && s.includeBull === state.includeBull)
    .reduce<number | null>((max, s) => (max === null || s.score > max ? s.score : max), null);
  const isPersonalBest = previousBest === null || state.score > previousBest;
  const last = state.rounds[state.rounds.length - 1];

  return (
    <div className="w-full max-w-3xl mx-auto space-y-4">
      <div className="bg-panel border border-line rounded-2xl p-6 text-center space-y-3">
        <div className="eyebrow">Bob&apos;s 27 · {isFi ? 'Lopputulos' : 'Final result'}</div>
        <div className="text-6xl font-bold font-mono text-chalk" data-testid="bobs27-final-score">
          {state.score}
        </div>
        <p className="text-sm text-stone-300">
          {state.completedAllDoubles
            ? isFi
              ? 'Kaikki tuplat heitetty!'
              : 'All doubles completed!'
            : isFi
              ? `Pisteet loppuivat tuplassa ${last ? bobs27TargetLabel(last.target) : ''}.`
              : `Ran out of points at ${last ? bobs27TargetLabel(last.target) : ''}.`}
        </p>
        {isPersonalBest && state.score > 0 && (
          <p className="text-sm text-accent flex items-center justify-center gap-1.5">
            <Trophy className="w-4 h-4" />
            {isFi ? 'Uusi ennätys!' : 'New personal best!'}
          </p>
        )}
        <div className="grid grid-cols-3 gap-2 pt-2 text-sm">
          <div className="bg-raised rounded-lg p-2">
            <div className="text-xs text-stone-400">{isFi ? 'Osumat' : 'Hits'}</div>
            <div className="font-mono text-chalk">
              {summary.hits} / {summary.darts}
            </div>
          </div>
          <div className="bg-raised rounded-lg p-2">
            <div className="text-xs text-stone-400">{isFi ? 'Osuma-%' : 'Hit %'}</div>
            <div className="font-mono text-chalk">{summary.hitPercentage} %</div>
          </div>
          <div className="bg-raised rounded-lg p-2">
            <div className="text-xs text-stone-400">{isFi ? 'Tuplia osuttu' : 'Doubles hit'}</div>
            <div className="font-mono text-chalk">
              {summary.roundsWithHit} / {summary.roundsPlayed}
            </div>
          </div>
        </div>
        <p className="text-[11px] text-stone-500">
          {isFi ? 'Maksimi' : 'Maximum'} {bobs27MaxScore(state.includeBull)}
          {previousBest !== null ? ` · ${isFi ? 'Aiempi paras' : 'Previous best'} ${previousBest}` : ''}
        </p>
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
            className="px-4 py-2.5 rounded-lg bg-raised border border-line text-sm text-stone-300 hover:text-chalk min-h-[44px] flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            {isFi ? 'Harjoituksiin' : 'Back to training'}
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="px-5 py-2.5 rounded-lg font-semibold bg-chalk hover:bg-chalk-hi text-ink min-h-[44px] flex items-center gap-1.5"
          >
            <Play className="w-4 h-4 fill-ink" />
            {isFi ? 'Pelaa uudelleen' : 'Play again'}
          </button>
        </div>
      </div>
      <Bobs27RoundTable state={state} isFi={isFi} />
    </div>
  );
};
