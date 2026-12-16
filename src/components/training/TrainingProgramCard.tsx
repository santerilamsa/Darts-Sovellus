/** @file Valmentajan harjoitusohjelma harjoittelunäkymän yläosassa: harjoitukset perusteluineen ja kehitys. */

import React from 'react';
import { ClipboardList, Play, TrendingDown, TrendingUp } from 'lucide-react';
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
import { DoubleResult, WEAK_DOUBLE_MIN_ATTEMPTS } from '../../engine/weakDoubles';
import { DoubleProgress, ProgramStep, Rate, ScoringProgress, TrainingProgram } from '../../engine/trainingProgram';

type Game = TrainingSession['game'];

const GAME_NAMES: Partial<Record<Game, { fi: string; en: string }>> = {
  doubles: { fi: 'Tuplatreeni', en: 'Doubles drill' },
  bobs27: { fi: 'Bob’s 27', en: 'Bob’s 27' },
  checkout121: { fi: '121', en: '121' },
  shanghai_practice: { fi: 'Shanghai', en: 'Shanghai' },
  jdc: { fi: 'JDC Challenge', en: 'JDC Challenge' }
};

/** Harjoituksen tarkoitus yhdellä lauseella. */
function purposeText(step: ProgramStep, isFi: boolean): string {
  if (step.reason === 'starter') {
    return step.game === 'bobs27'
      ? isFi
        ? 'Käy jokaisen tuplan läpi, joten heikot kohdat alkavat näkyä.'
        : 'Goes through every double, so weak spots start to show.'
      : isFi
        ? 'Mittaa lähtötason: pisteytys ja tuplat samalla testillä.'
        : 'Measures your starting level: scoring and doubles in one test.';
  }
  if (step.reason === 'maintenance') {
    return step.game === 'bobs27'
      ? isFi
        ? 'Pitää tuplat tuntumassa.'
        : 'Keeps your doubles sharp.'
      : isFi
        ? 'Pitää pisteytyksen kunnossa.'
        : 'Keeps your scoring in shape.';
  }
  const texts: Record<Exclude<ProgramStep['reason'], 'starter' | 'maintenance'>, { fi: string; en: string }> = {
    weakDoubles: {
      fi: 'Toistoja juuri niihin tupliin, jotka menevät ohi.',
      en: 'Repetitions on exactly the doubles you miss.'
    },
    allDoubles: {
      fi: 'Kaikki tuplat järjestyksessä, ja huteista menettää pisteitä.',
      en: 'Every double in order, and misses cost you points.'
    },
    finishing: {
      fi: 'Tuplan osuminen oikeassa lopetustilanteessa.',
      en: 'Hitting the double in a real checkout situation.'
    },
    triples: {
      fi: 'Numeroiden 1–20 tarkkuus, tuplat ja triplat mukaan lukien.',
      en: 'Accuracy on numbers 1–20, including doubles and triples.'
    },
    scoringTest: {
      fi: 'Testaa pisteytyksen ja tuplat samalla kertaa.',
      en: 'Tests scoring and doubles in one go.'
    }
  };
  return texts[step.reason][isFi ? 'fi' : 'en'];
}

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

/** Luvut, joiden takia ohjelman vaihe on mukana. Näytetään alueen ensimmäisellä harjoituksella. */
function evidence(advice: TrainingAdvice, isFi: boolean): string[] {
  const lines = advice.reasons.map((reason) => reasonText(reason, isFi));
  if (advice.area === 'doubles' && advice.targets.length > 0) {
    lines.push(targetsText(advice.targets, isFi), ...advice.targets.map((t) => targetText(t, isFi)));
  }
  return lines;
}

const areaOf = (step: ProgramStep): TrainingAdvice['area'] | null =>
  step.reason === 'starter' || step.reason === 'maintenance'
    ? null
    : step.reason === 'triples' || step.reason === 'scoringTest'
      ? 'scoring'
      : 'doubles';

function Change({ before, now, unit }: { before: number; now: number; unit: string }) {
  const Icon = now < before ? TrendingDown : TrendingUp;
  const color = now > before ? 'text-accent' : now < before ? 'text-red-300' : 'text-stone-400';
  return (
    <span className="flex items-center gap-1.5 font-mono text-chalk shrink-0">
      <span className="text-stone-400">
        {before}
        {unit}
      </span>
      →
      <strong>
        {now}
        {unit}
      </strong>
      {now !== before && <Icon className={`w-4 h-4 ${color}`} aria-hidden="true" />}
    </span>
  );
}

/** Yrityksiä voi olla jo tarpeeksi yhteensä, mutta ei vielä aiemmissa peleissä, koska pelejä ei pilkota. */
function comparisonPending(attempts: number, isFi: boolean): string {
  const needed = WEAK_DOUBLE_MIN_ATTEMPTS * 2;
  if (attempts >= needed) return isFi ? 'vertailu seuraavien pelien jälkeen' : 'comparison after a few more games';
  return isFi
    ? `vertailu, kun yrityksiä on ${needed} (nyt ${attempts})`
    : `comparison after ${needed} attempts (now ${attempts})`;
}

function doubleRow(p: DoubleProgress, isFi: boolean): React.ReactNode {
  const source = p.group === 'practice' ? (isFi ? 'harjoituksissa' : 'in practice') : isFi ? 'otteluissa' : 'in matches';
  const counts = (r: Rate) => `${r.hits}/${r.attempts}`;
  return (
    <li key={p.double} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
      <span className="text-stone-200">
        <strong className="font-mono">D{p.double}</strong>
        <span className="text-xs text-stone-500">
          {' '}
          {p.before && p.now ? `${source}, ${counts(p.before)} → ${counts(p.now)}` : source}
        </span>
      </span>
      {p.before && p.now ? (
        <Change before={p.before.value} now={p.now.value} unit=" %" />
      ) : (
        <span className="text-xs text-stone-500">
          {comparisonPending(p.attempts, isFi)}
        </span>
      )}
    </li>
  );
}

function scoringRow(p: ScoringProgress, isFi: boolean): React.ReactNode {
  const name =
    p.id === 'average' ? (isFi ? '3 tikan keskiarvo' : '3-dart average') : isFi ? 'Triplaosuus' : 'Triple rate';
  return (
    <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
      <span className="text-stone-200">
        {name}
        <span className="text-xs text-stone-500"> {isFi ? 'otteluissa' : 'in matches'}</span>
      </span>
      <Change before={p.before} now={p.now} unit={p.id === 'tripleRate' ? ' %' : ''} />
    </li>
  );
}

function introText(kind: TrainingProgram['kind'], isFi: boolean): string {
  if (kind === 'starter') {
    return isFi
      ? 'Aloitusohjelma. Pelaa Double Out -otteluita ja näitä harjoituksia, niin ohjelmasta tulee omaan pelaamiseesi perustuva.'
      : 'Starter program. Play Double Out matches and these games, and the program becomes based on your own play.';
  }
  if (kind === 'maintenance') {
    return isFi
      ? 'Mitatuissa luvuissa ei ole selvää heikkoa kohtaa. Tällä ohjelmalla taso pysyy yllä.'
      : 'No clear weak spot in the numbers measured so far. This program keeps your level up.';
  }
  return isFi
    ? `Tärkein ensin. Ohjelma päivittyy, kun pelaat: se perustuu enintään ${ADVICE_MATCH_WINDOW} viimeisimpään '01-otteluusi ja harjoituksiisi.`
    : `Most important first. The program updates as you play: it uses up to your last ${ADVICE_MATCH_WINDOW} '01 matches and your practice games.`;
}

interface TrainingProgramCardProps {
  program: TrainingProgram;
  isFi: boolean;
  onStart: (step: ProgramStep) => void;
}

export const TrainingProgramCard: React.FC<TrainingProgramCardProps> = ({ program, isFi, onStart }) => {
  const result: TrainingAdviceResult = program.advice;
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
  const stamina = result.advice.find((a) => a.area === 'stamina');
  const hasProgress = program.doubleProgress.length > 0 || program.scoringProgress.length > 0;

  return (
    <section className="bg-panel border border-accent/40 rounded-xl p-5 space-y-4" data-testid="training-program">
      <div>
        <div className="flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-accent" />
          <h2 className="text-lg font-semibold text-chalk">{isFi ? 'Harjoitusohjelmasi' : 'Your training program'}</h2>
        </div>
        <p className="text-xs text-stone-400 mt-1">{introText(program.kind, isFi)}</p>
      </div>

      <ol className="space-y-3">
        {program.steps.map((step, i) => {
          const area = areaOf(step);
          const first = program.steps.findIndex((other) => areaOf(other) === area) === i;
          const advice = first ? result.advice.find((a) => a.area === area) : undefined;
          const name = GAME_NAMES[step.game]?.[isFi ? 'fi' : 'en'] ?? step.game;
          return (
            <li key={step.game} className="rounded-lg border border-line bg-raised p-4 space-y-2">
              <h3 className="text-sm font-semibold text-chalk">
                {i + 1}. {name}
                {step.targets && (
                  <span className="font-mono text-accent"> {step.targets.map((t) => `D${t}`).join(' ')}</span>
                )}
              </h3>
              <p className="text-sm text-stone-300">{purposeText(step, isFi)}</p>
              {advice && (
                <ul className="space-y-1">
                  {evidence(advice, isFi).map((line) => (
                    <li key={line} className="text-xs text-stone-400">
                      {line}
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                onClick={() => onStart(step)}
                aria-label={`${isFi ? 'Harjoittele' : 'Practise'}: ${name}`}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all min-h-[44px] ${
                  i === 0 ? 'bg-chalk hover:bg-chalk-hi text-ink' : 'border border-line text-stone-200 hover:bg-raised-2'
                }`}
              >
                <Play className="w-4 h-4" />
                {isFi ? 'Harjoittele' : 'Practise'}
              </button>
            </li>
          );
        })}
      </ol>

      {stamina && stamina.area === 'stamina' && (
        <div className="rounded-lg border border-line bg-raised p-4 space-y-1">
          <h3 className="text-sm font-semibold text-chalk">
            {isFi ? 'Taso laskee ottelun aikana' : 'Your level drops during a match'}
          </h3>
          <p className="text-sm text-stone-300">{fatigueText(stamina.fatigue, isFi)}</p>
          <p className="text-sm text-stone-400">
            {isFi
              ? 'Kokeile pientä taukoa legien välissä ja pidä heittorytmi samana loppuun asti.'
              : 'Try a short break between legs and keep your throwing rhythm to the end.'}
          </p>
        </div>
      )}

      {hasProgress && (
        <div data-testid="training-progress">
          <h3 className="eyebrow mb-1">{isFi ? 'Kehitys: ennen → nyt' : 'Progress: before → now'}</h3>
          <ul className="divide-y divide-line">
            {program.doubleProgress.map((p) => doubleRow(p, isFi))}
            {program.scoringProgress.map((p) => scoringRow(p, isFi))}
          </ul>
        </div>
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
