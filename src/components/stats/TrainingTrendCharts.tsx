/** @file Harjoituspelien kehityskaaviot ja ennätykset tilastosivulla, legikaavioiden alla samalla tyylillä. */

import React, { useState } from 'react';
import { Target, Trophy } from 'lucide-react';
import { TrainingSession } from '../../types/darts';
import {
  computeTrainingTrends,
  filterTrainingSource,
  TrainingSeries,
  TrainingSeriesId,
  TrainingSource
} from '../../engine/trainingTrends';
import { CATCH40_COUNT } from '../../engine/catch40';
import { TrendChart } from './LegTrendCharts';

interface TrainingTrendChartsProps {
  history: TrainingSession[];
  playerId: string;
  // Montako viimeisintä peliä kukin kaavio näyttää (asetuksista).
  limit: number;
  // Tilastosivun ajanjakso: 0 = kaikki. Rajattaessa ennätyksen tilalla näytetään valinnan paras tulos.
  since: number;
  language?: 'fi' | 'en';
}

const TEXTS: Record<TrainingSeriesId, { title: string; titleEn?: string; fi: string; en: string; unit?: string }> = {
  bobs27: { title: "Bob's 27", fi: 'Pisteet pelin lopussa', en: 'Score at the end of the game' },
  bobs27_bull: { title: "Bob's 27 + Bull", fi: 'Pisteet pelin lopussa', en: 'Score at the end of the game' },
  checkout121: { title: '121 Checkout', fi: 'Onnistuneet lopetukset pelissä', en: 'Successful checkouts per game' },
  atc: { title: 'Around the Clock', fi: 'Tikkoja kierrokseen 1–20', en: 'Darts to go round 1–20' },
  atc_bull: { title: 'Around the Clock + Bull', fi: 'Tikkoja kierrokseen 1–20 ja Bull', en: 'Darts to go round 1–20 and Bull' },
  catch40: { title: 'Catch 40', fi: `Onnistuneet lopetukset / ${CATCH40_COUNT}`, en: `Successful checkouts / ${CATCH40_COUNT}` },
  halveit: { title: 'Halve-It', fi: 'Pisteet', en: 'Score' },
  shanghai_practice: { title: 'Shanghai', fi: 'Pisteet (numerot 1–20)', en: 'Score (numbers 1–20)' },
  jdc: { title: 'JDC Challenge', fi: 'Pisteet (maksimi 3380)', en: 'Score (max 3380)' },
  doubles: { title: 'Tuplatreeni', titleEn: 'Doubles drill', fi: 'Osumaprosentti', en: 'Hit percentage' }
};

const formatDate = (ms: number, isFi: boolean) =>
  new Date(ms).toLocaleDateString(isFi ? 'fi-FI' : 'en-GB', { day: 'numeric', month: 'numeric', year: 'numeric' });

// Rajattu = ajanjakso tai pelipaikka on valittu, jolloin paras tulos ei ole kaikkien aikojen ennätys.
const RecordLine: React.FC<{ series: TrainingSeries; limited: boolean; isFi: boolean }> = ({ series, limited, isFi }) => {
  const label =
    series.recordKind === 'highestCheckout'
      ? isFi ? 'Korkein lopetus' : 'Highest checkout'
      : limited
        ? isFi ? 'Paras valinnalla' : 'Best in selection'
        : isFi ? 'Ennätys' : 'Record';
  return (
    <div className="mt-2 flex items-center justify-between gap-2 text-xs" data-testid={`training-record-${series.id}`}>
      <span className="flex items-center gap-1.5 text-stone-400">
        <Trophy className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
        {label}
      </span>
      {series.record ? (
        <span className="font-mono text-chalk">
          <strong>{series.record.value}</strong>
          <span className="text-stone-500"> · {formatDate(series.record.date, isFi)}</span>
        </span>
      ) : (
        <span className="text-stone-500">–</span>
      )}
    </div>
  );
};

/** Harjoituspelien kehitys: yksi kaavio jokaiselle pelatulle harjoituspelille. */
export const TrainingTrendCharts: React.FC<TrainingTrendChartsProps> = ({ history, playerId, limit, since, language = 'fi' }) => {
  const isFi = language === 'fi';
  const [source, setSource] = useState<TrainingSource>('all');
  const inPeriod = since > 0 ? history.filter((s) => (s.finishedAt ?? s.updatedAt) >= since) : history;
  const series = computeTrainingTrends(filterTrainingSource(inPeriod, source), playerId);
  const limited = since > 0 || source !== 'all';
  const sources: { id: TrainingSource; fi: string; en: string }[] = [
    { id: 'all', fi: 'Kaikki', en: 'All' },
    { id: 'local', fi: 'Tällä laitteella', en: 'On this device' },
    { id: 'online', fi: 'Verkossa pelatut', en: 'Played online' }
  ];

  return (
    <div className="space-y-4" data-testid="training-trends">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-stone-500" />
          <h3 className="eyebrow">{isFi ? 'Harjoituspelien kehitys' : 'Training Progress'}</h3>
        </div>
        <div className="flex gap-1" role="group" aria-label={isFi ? 'Pelipaikka' : 'Where played'}>
          {sources.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setSource(o.id)}
              aria-pressed={source === o.id}
              data-testid={`training-source-${o.id}`}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[36px] ${
                source === o.id ? 'bg-chalk text-ink' : 'bg-raised text-stone-400 hover:text-chalk'
              }`}
            >
              {isFi ? o.fi : o.en}
            </button>
          ))}
        </div>
      </div>

      {series.length === 0 ? (
        <div className="bg-panel border border-line rounded-xl p-6 text-center text-xs text-stone-500">
          {source === 'online'
            ? isFi
              ? 'Ei vielä loppuun pelattuja verkkoharjoituksia. Halve-It, Around the Clock, Shanghai ja JDC pelataan verkossa Verkkomoninpeli-sivulla.'
              : 'No completed online training games yet. Halve-It, Around the Clock, Shanghai and JDC can be played online on the Multiplayer page.'
            : isFi
              ? 'Ei vielä loppuun pelattuja harjoituspelejä. Kehitys ja ennätykset näkyvät täällä, kun pelaat Harjoittelu-sivulla.'
              : 'No completed training games yet. Progress and records appear here once you play on the Training page.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {series.map((s) => {
            const text = TEXTS[s.id];
            return (
              <TrendChart
                key={s.id}
                title={isFi ? text.title : (text.titleEn ?? text.title)}
                subtitle={isFi ? text.fi : text.en}
                points={s.points}
                limit={limit}
                lowerIsBetter={s.lowerIsBetter}
                isFi={isFi}
                footer={<RecordLine series={s} limited={limited} isFi={isFi} />}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
