// [AI] Viisi legikohtaista kehitysgraafia. Kunkin graafin pituus (montako viimeisintä tulosta)
// tulee käyttäjän asetuksista (AppSettings.chartLengths).
import React from 'react';
import { Activity } from 'lucide-react';
import { ChartLengths, MatchState } from '../../types/darts';
import { computeLegTrends, TrendPoint } from '../../engine/legTrends';

interface LegTrendChartsProps {
  matches: MatchState[];
  playerId: string;
  chartLengths: ChartLengths;
  language?: 'fi' | 'en';
}

interface TrendChartProps {
  title: string;
  subtitle: string;
  points: TrendPoint[];
  limit: number;
  unit?: string;
  // Pienempi arvo on parempi (esim. tikkoja katkaisuun): näytetään vihjeenä otsikossa.
  lowerIsBetter?: boolean;
  isFi: boolean;
}

// [AI] Yksinkertainen pylväsgraafi samalla tyylillä kuin tilastonäkymän olemassa oleva graafi.
const TrendChart: React.FC<TrendChartProps> = ({ title, subtitle, points, limit, unit = '', lowerIsBetter, isFi }) => {
  const shown = points.slice(-limit);
  const max = Math.max(...shown.map((p) => p.value), 1);
  const avg = shown.length ? shown.reduce((s, p) => s + p.value, 0) / shown.length : 0;

  return (
    <div className="bg-[#111622] border border-[#1C263A] rounded-3xl p-5 shadow-xl flex flex-col">
      <div className="mb-3">
        <h4 className="text-xs font-black text-white uppercase tracking-wider">{title}</h4>
        <p className="text-[11px] text-zinc-400 mt-0.5">
          {subtitle}
          {lowerIsBetter ? (isFi ? ' (pienempi on parempi)' : ' (lower is better)') : ''}
        </p>
      </div>

      {shown.length === 0 ? (
        <div className="flex-1 py-8 text-center text-zinc-500 text-xs">
          {isFi ? 'Ei vielä tuloksia.' : 'No results yet.'}
        </div>
      ) : (
        <>
          <div className="h-32 flex items-end gap-1 pt-5 pb-1 border-b border-[#1C263A]" role="img" aria-label={title}>
            {shown.map((p, idx) => (
              <div key={`${p.label}-${idx}`} className="flex-1 min-w-0 flex flex-col items-center gap-1 group relative">
                <span className="text-[10px] font-mono text-zinc-300 font-bold opacity-0 group-hover:opacity-100 transition-opacity absolute -top-5 whitespace-nowrap">
                  {p.value}
                  {unit}
                </span>
                <div
                  className="w-full bg-[#00C896]/80 hover:bg-[#00C896] rounded-t-md transition-all"
                  style={{ height: `${Math.max(4, Math.round((p.value / max) * 100))}%` }}
                  title={`${p.label}: ${p.value}${unit}`}
                />
              </div>
            ))}
          </div>
          <div className="flex justify-between text-[10px] text-zinc-400 font-mono mt-2">
            <span>
              {isFi ? 'Tuloksia' : 'Results'}: {shown.length}
              {points.length > shown.length ? ` / ${points.length}` : ''}
            </span>
            <span>
              {isFi ? 'Ka.' : 'Avg'} {avg.toFixed(1)}
              {unit}
            </span>
          </div>
        </>
      )}
    </div>
  );
};

export const LegTrendCharts: React.FC<LegTrendChartsProps> = ({ matches, playerId, chartLengths, language = 'fi' }) => {
  const isFi = language === 'fi';
  const trends = computeLegTrends(matches, playerId);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Activity className="w-4 h-4 text-[#00C896]" />
        <h3 className="text-sm font-black text-white uppercase tracking-wider">
          {isFi ? 'Kehitys legeittäin' : 'Progress by Leg'}
        </h3>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <TrendChart
          title={isFi ? 'Ensimmäinen tikka' : 'First dart'}
          subtitle={isFi ? 'Legin ensimmäisen tikan pisteet' : 'Points of the first dart in a leg'}
          points={trends.firstDart}
          limit={chartLengths.firstDart}
          isFi={isFi}
        />
        <TrendChart
          title={isFi ? 'Kolme ensimmäistä tikkaa' : 'First three darts'}
          subtitle={isFi ? 'Legin kolmen ensimmäisen tikan keskiarvo' : 'Average of the first three darts in a leg'}
          points={trends.firstThreeDarts}
          limit={chartLengths.firstThreeDarts}
          isFi={isFi}
        />
        <TrendChart
          title={isFi ? 'Legin keskiarvo' : 'Leg average'}
          subtitle={isFi ? 'Kaikkien heittojen keskiarvo (3 tikkaa)' : 'Average of all throws (3 darts)'}
          points={trends.legAverage}
          limit={chartLengths.legAverage}
          isFi={isFi}
        />
        <TrendChart
          title={isFi ? 'Tikkoja katkaisuun' : 'Darts to checkout'}
          subtitle={isFi ? 'Voitetun legin tikkamäärä' : 'Darts used in a won leg'}
          points={trends.checkoutDarts}
          limit={chartLengths.checkoutDarts}
          lowerIsBetter
          isFi={isFi}
        />
        <TrendChart
          title={isFi ? 'Katkaisuprosentti' : 'Checkout rate'}
          subtitle={isFi ? 'Onnistuneet katkaisut otteluittain' : 'Successful checkouts per match'}
          points={trends.checkoutRate}
          limit={chartLengths.checkoutRate}
          unit="%"
          isFi={isFi}
        />
      </div>
    </div>
  );
};
