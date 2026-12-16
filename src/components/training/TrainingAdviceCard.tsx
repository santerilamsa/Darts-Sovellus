/** @file Harjoitussuositukset harjoittelunäkymän yläosassa: heikko luku perusteluineen ja nappi suoraan harjoitukseen. */

import React from 'react';
import { Play, Target } from 'lucide-react';
import { TrainingSession } from '../../types/darts';
import {
  ADVICE_LIMIT,
  ADVICE_MATCH_WINDOW,
  ADVICE_MIN_SAMPLE,
  AdviceMetric,
  TrainingAdvice,
  TrainingAdviceResult
} from '../../engine/trainingAdvice';
import { FATIGUE_MIN, FatigueAnalysis } from '../../engine/fatigue';
import { DoubleResult, PRACTICE_GAME_WINDOW, WEAK_DOUBLE_MIN_ATTEMPTS } from '../../engine/weakDoubles';

type Game = TrainingSession['game'];

const GAME_NAMES: Partial<Record<Game, string>> = {
  bobs27: 'Bob’s 27',
  checkout121: '121',
  shanghai_practice: 'Shanghai',
  jdc: 'JDC Challenge'
};

const AREA_TITLES: Record<TrainingAdvice['area'], { fi: string; en: string }> = {
  doubles: { fi: 'Harjoittele tuplia', en: 'Practise your doubles' },
  scoring: { fi: 'Harjoittele pisteytystä', en: 'Practise your scoring' },
  stamina: { fi: 'Taso laskee ottelun aikana', en: 'Your level drops during a match' }
};

function reasonText(m: AdviceMetric, isFi: boolean): string {
  const limit = ADVICE_LIMIT[m.id];
  switch (m.id) {
    case 'doubleRate':
      return isFi
        ? `Tuplaosumasi on ${m.value} % (${m.hits}/${m.sample} yritystä), tavoite vähintään ${limit} %.`
        : `Your double hit rate is ${m.value}% (${m.hits}/${m.sample} attempts), target at least ${limit}%.`;
    case 'tripleRate':
      return isFi
        ? `Triplaosumasi pisteytysvaiheessa on ${m.value} % (${m.hits}/${m.sample} tikkaa), tavoite vähintään ${limit} %.`
        : `Your triple rate while scoring is ${m.value}% (${m.hits}/${m.sample} darts), target at least ${limit}%.`;
    case 'average':
      return isFi
        ? `3 tikan keskiarvosi on ${m.value} (${m.sample} tikkaa), tavoite vähintään ${limit}.`
        : `Your 3-dart average is ${m.value} (${m.sample} darts), target at least ${limit}.`;
  }
}

function targetsText(targets: DoubleResult[], isFi: boolean): string {
  const names = targets.map((t) => `D${t.double}`);
  const last = names.pop();
  if (names.length === 0) return isFi ? `${last} menee usein ohi.` : `You often miss ${last}.`;
  const list = `${names.join(', ')} ${isFi ? 'ja' : 'and'} ${last}`;
  return isFi ? `${list} menevät usein ohi.` : `You often miss ${list}.`;
}

function targetText(t: DoubleResult, isFi: boolean): string {
  return isFi
    ? `D${t.double}: ${t.rate} % (${t.hits}/${t.attempts}), oma tasosi muissa tuplissa ennustaisi ${t.expectedRate} %.`
    : `D${t.double}: ${t.rate}% (${t.hits}/${t.attempts}), your level on other doubles predicts ${t.expectedRate}%.`;
}

function fatigueText(f: FatigueAnalysis, isFi: boolean): string {
  return isFi
    ? `3 tikan keskiarvosi on ottelun alkupuolen legeissä ${f.earlyAverage} ja loppupuolen legeissä ${f.lateAverage} (${f.matches} ottelua).`
    : `Your 3-dart average is ${f.earlyAverage} in the early legs of a match and ${f.lateAverage} in the later ones (${f.matches} matches).`;
}

/** Kertoo, montako näytettä mittarista vielä puuttuu, ennen kuin se otetaan huomioon. */
function missingText(m: AdviceMetric, isFi: boolean): string {
  const min = ADVICE_MIN_SAMPLE[m.id];
  if (m.id === 'doubleRate') {
    return isFi ? `tuplayrityksiä ${m.sample}/${min} (Double Out)` : `double attempts ${m.sample}/${min} (Double Out)`;
  }
  if (m.id === 'tripleRate') {
    return isFi ? `tikkoja triplaosuuteen ${m.sample}/${min}` : `darts for triple rate ${m.sample}/${min}`;
  }
  return isFi ? `tikkoja keskiarvoon ${m.sample}/${min}` : `darts for average ${m.sample}/${min}`;
}

interface TrainingAdviceCardProps {
  result: TrainingAdviceResult;
  isFi: boolean;
  onStart: (game: Game) => void;
}

export const TrainingAdviceCard: React.FC<TrainingAdviceCardProps> = ({ result, isFi, onStart }) => {
  const { doubles, fatigue } = result;
  const missing = result.metrics.filter((m) => !m.enough).map((m) => missingText(m, isFi));
  if (!doubles.enough) {
    missing.push(
      isFi
        ? `yrityksiä samaan tuplaan ${doubles.maxAttempts}/${WEAK_DOUBLE_MIN_ATTEMPTS}`
        : `attempts on one double ${doubles.maxAttempts}/${WEAK_DOUBLE_MIN_ATTEMPTS}`
    );
  }
  if (!fatigue.enough) {
    // Otteluita voi olla jo tarpeeksi, jolloin puuttuvat ovat tikkoja.
    const darts = Math.min(fatigue.earlyDarts, fatigue.lateDarts);
    missing.push(
      fatigue.matches < FATIGUE_MIN.matches
        ? isFi
          ? `vähintään 3 legin otteluita ${fatigue.matches}/${FATIGUE_MIN.matches}`
          : `matches of at least 3 legs ${fatigue.matches}/${FATIGUE_MIN.matches}`
        : isFi
          ? `tikkoja väsymisen arviointiin ${darts}/${FATIGUE_MIN.darts}`
          : `darts for stamina ${darts}/${FATIGUE_MIN.darts}`
    );
  }
  const measured = result.metrics.some((m) => m.enough) || doubles.enough || fatigue.enough;

  return (
    <section className="bg-panel border border-accent/40 rounded-xl p-5 space-y-4" data-testid="training-advice">
      <div>
        <div className="flex items-center gap-2">
          <Target className="w-5 h-5 text-accent" />
          <h2 className="text-lg font-semibold text-chalk">{isFi ? 'Suositus sinulle' : 'Recommended for you'}</h2>
        </div>
        <p className="text-xs text-stone-400 mt-1">
          {isFi
            ? `Perustuu enintään ${ADVICE_MATCH_WINDOW} viimeisimpään '01-otteluusi. Tuplakohtaisessa vertailussa ovat mukana myös ${PRACTICE_GAME_WINDOW} viimeisintä Bob’s 27- ja JDC-peliäsi.`
            : `Based on up to your last ${ADVICE_MATCH_WINDOW} '01 matches. The per-double comparison also includes your last ${PRACTICE_GAME_WINDOW} Bob’s 27 and JDC games.`}
        </p>
      </div>

      {result.advice.map((advice) => (
        <div key={advice.area} className="rounded-lg border border-line bg-raised p-4 space-y-2">
          <h3 className="text-sm font-semibold text-chalk">{AREA_TITLES[advice.area][isFi ? 'fi' : 'en']}</h3>
          <ul className="space-y-1">
            {advice.reasons.map((reason) => (
              <li key={reason.id} className="text-sm text-stone-300">
                {reasonText(reason, isFi)}
              </li>
            ))}
            {advice.area === 'doubles' && advice.targets.length > 0 && (
              <>
                <li className="text-sm font-semibold text-chalk">{targetsText(advice.targets, isFi)}</li>
                {advice.targets.map((t) => (
                  <li key={t.double} className="text-sm text-stone-300">
                    {targetText(t, isFi)}
                  </li>
                ))}
              </>
            )}
            {advice.area === 'stamina' && (
              <>
                <li className="text-sm text-stone-300">{fatigueText(advice.fatigue, isFi)}</li>
                <li className="text-sm text-stone-400">
                  {isFi
                    ? 'Kokeile pientä taukoa legien välissä ja pidä heittorytmi samana loppuun asti.'
                    : 'Try a short break between legs and keep your throwing rhythm to the end.'}
                </li>
              </>
            )}
          </ul>
          <div className="flex flex-wrap gap-2 pt-1">
            {advice.games.map((game, i) => (
              <button
                key={game}
                type="button"
                onClick={() => onStart(game)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all min-h-[44px] ${
                  i === 0 ? 'bg-chalk hover:bg-chalk-hi text-ink' : 'border border-line text-stone-200 hover:bg-raised-2'
                }`}
              >
                <Play className="w-4 h-4" />
                {isFi ? `Harjoittele: ${GAME_NAMES[game]}` : `Practise: ${GAME_NAMES[game]}`}
              </button>
            ))}
          </div>
        </div>
      ))}

      {result.advice.length === 0 && measured && (
        <p className="text-sm text-stone-300">
          {isFi
            ? 'Mitatuissa luvuissa ei ole selvää heikkoa kohtaa.'
            : 'No clear weak spot in the numbers measured so far.'}
        </p>
      )}

      {missing.length > 0 && (
        <p className="text-xs text-stone-500">
          {isFi ? 'Lisää aineistoa tarvitaan: ' : 'More data needed: '}
          {missing.join(', ')}.
        </p>
      )}
    </section>
  );
};
