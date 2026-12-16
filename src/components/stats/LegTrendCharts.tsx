/** @file Displays recent leg statistics using the configured chart lengths. Code provenance requires author verification. */

// [A] Viisi legikohtaista kehitysgraafia. Kunkin graafin pituus (montako viimeisintä tulosta)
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
  // Lisärivi kaavion alle (harjoituspelien ennätys).
  footer?: React.ReactNode;
}

// [A] Yksinkertainen pylväsgraafi samalla tyylillä kuin tilastonäkymän olemassa oleva graafi.
export const TrendChart: React.FC<TrendChartProps> = ({ title, subtitle, points, limit, unit = '', lowerIsBetter, isFi, footer }) => {
  const shown = points.slice(-limit);
  const max = Math.max(...shown.map((p) => p.value), 1);
  // Pylväät alkavat pienimmästä arvosta, jos tuloksissa on negatiivisia (Bob's 27 voi päättyä miinukselle).
  const floor = Math.min(0, ...shown.map((p) => p.value));
  const avg = shown.length ? shown.reduce((s, p) => s + p.value, 0) / shown.length : 0;

  return (
    <div className="bg-panel border border-line rounded-xl p-5 flex flex-col">
      <div className="mb-3">
        <h4 className="eyebrow">{title}</h4>
        <p className="text-[11px] text-stone-400 mt-0.5">
          {subtitle}
          {lowerIsBetter ? (isFi ? ' (pienempi on parempi)' : ' (lower is better)') : ''}
        </p>
      </div>

      {shown.length === 0 ? (
        <div className="flex-1 py-8 text-center text-stone-500 text-xs">
          {isFi ? 'Ei vielä tuloksia.' : 'No results yet.'}
        </div>
      ) : (
        <>
          <div className="h-32 flex items-end gap-1 pt-5 pb-1 border-b border-line" role="img" aria-label={title}>
            {shown.map((p, idx) => (
              // h-full: pylvään prosenttikorkeus lasketaan sarakkeesta, muuten se jää nollaan.
              <div key={`${p.label}-${idx}`} className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1 group relative">
                <span className="text-[10px] font-mono text-stone-300 font-medium opacity-0 group-hover:opacity-100 transition-opacity absolute -top-5 whitespace-nowrap">
                  {p.value}
                  {unit}
                </span>
                <div
                  className="w-full bg-accent/80 hover:bg-chalk rounded-t-md transition-all"
                  style={{ height: `${Math.max(4, Math.round(((p.value - floor) / (max - floor)) * 100))}%` }}
                  title={`${p.label}: ${p.value}${unit}`}
                />
              </div>
            ))}
          </div>
          <div className="flex justify-between text-[10px] text-stone-400 font-mono mt-2">
            <span>
              {isFi ? 'Tuloksia' : 'Results'}: {shown.length}
              {points.length > shown.length ? ` / ${points.length}` : ''}
            </span>
            <span>
              {isFi ? 'Ka.' : 'Avg'} {avg.toFixed(1)}
              {unit}
            </span>
          </div>
          {footer}
        </>
      )}
    </div>
  );
};

/** Displays recent leg statistics using the configured chart lengths.  @remarks Code provenance requires author verification. */
export const LegTrendCharts: React.FC<LegTrendChartsProps> = ({ matches, playerId, chartLengths, language = 'fi' }) => {
  const isFi = language === 'fi';
  const trends = computeLegTrends(matches, playerId);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Activity className="w-4 h-4 text-stone-500" />
        <h3 className="eyebrow">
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
