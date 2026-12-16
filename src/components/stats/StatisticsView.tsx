/** @file Displays player statistics and practice suggestions from recorded matches. Code provenance requires author verification. */

import React, { useState } from 'react';
import { CricketState, MatchState, Player, PlayerStats, TrainingSession } from '../../types/darts';
import { ModeFilter } from './ModeFilter';
import { CricketStatsPanel } from './CricketStatsPanel';
import { computeCricketStats } from '../../engine/cricketStats';
import { countsTowardStats } from '../../engine/scoring';
import { aggregatePlayerStats, getSkillLevel } from '../../engine/playerStats';
import { ChartLengths } from '../../types/darts'; // [A]
import { DEFAULT_CHART_LENGTHS } from '../../engine/settings'; // [A]
import { LegTrendCharts } from './LegTrendCharts'; // [A]
import { TrainingTrendCharts } from './TrainingTrendCharts';
import { HeadToHeadPanel } from './HeadToHeadPanel';
import { computeDoubleStats } from '../../engine/doubleStats'; // [AI]
import { compareFavouriteDoubles, linearTrend, matchTrend } from '../../engine/matchStats';
import {
  TrendingUp,
  BarChart2
} from 'lucide-react';

interface StatisticsViewProps {
  matches: MatchState[];
  players: Player[];
  language?: 'fi' | 'en';
  // [A] Käyttäjän asettamat kehitysgraafien pituudet (montako viimeisintä tulosta).
  chartLengths?: ChartLengths;
  // [AI] Päättyneet Cricket-pelit (omat tilastot).
  cricketGames?: CricketState[];
  // Asetusten suosikkituplat (1–20, 25 = Bull): niiden osumaprosenttia verrataan muihin tupliin.
  preferredDoubles?: number[];
  // Päättyneet harjoituspelit: kehityskaaviot ja ennätykset sivun lopussa.
  trainingHistory?: TrainingSession[];
}

/** Kehityskaavion mittari. */
type TrendMetric = 'avg' | 'first9' | 'checkout';

/** Tilastojen pelimuotonäkymä: 501, 301, kaikki '01-pelit yhteensä tai Cricket. 101 on harjoittelua eikä kuulu tilastoihin. */
type StatsView = 501 | 301 | 701 | 1001 | 'all01' | 'cricket';

/** Displays player statistics and practice suggestions from recorded matches.  @remarks Code provenance requires author verification. */
export const StatisticsView: React.FC<StatisticsViewProps> = ({
  matches: allMatches,
  players,
  language = 'fi',
  chartLengths = DEFAULT_CHART_LENGTHS, // [A]
  cricketGames = [],
  preferredDoubles = [],
  trainingHistory = []
}) => {
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('avg');
  // [AI] Oletuksena virallinen 501.
  const [view, setView] = useState<StatsView>(501);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>(
    players[0]?.id || 'user_testaaja'
  );

  // [AI] Ajanjakso: kaikki, viimeiset 30 päivää tai viimeiset 7 päivää.
  const [period, setPeriod] = useState<'all' | 'month' | 'week'>('all');

  const isFi = language === 'fi';
  const periodDays = period === 'week' ? 7 : period === 'month' ? 30 : null;
  const isCricket = view === 'cricket';
  const since = periodDays === null ? 0 : Date.now() - periodDays * 24 * 60 * 60 * 1000;
  // 101 on harjoittelua: sitä ei lasketa tilastoihin. Cricketillä ei ole x01-otteluita.
  const matches = allMatches
    .filter(countsTowardStats)
    .filter((m) => (view === 'all01' ? true : view === 'cricket' ? false : m.mode === view))
    .filter((m) => m.createdAt >= since);
  const cricketInPeriod = cricketGames.filter((g) => !g.practice && (g.finishedAt ?? g.createdAt) >= since);
  const viewOptions = [
    { value: 501 as StatsView, label: '501' },
    { value: 301 as StatsView, label: '301' },
    { value: 701 as StatsView, label: '701' },
    { value: 1001 as StatsView, label: '1001' },
    { value: 'all01' as StatsView, label: isFi ? "'01 yhteensä" : "'01 total" },
    { value: 'cricket' as StatsView, label: 'Cricket' }
  ];
  const periodOptions: { id: 'all' | 'month' | 'week'; label: string }[] = [
    { id: 'all', label: isFi ? 'Kaikki' : 'All time' },
    { id: 'month', label: isFi ? 'Kuukausi' : 'Month' },
    { id: 'week', label: isFi ? 'Viikko' : 'Week' }
  ];
  // Laskuriin ja paneeliin vain valitun pelaajan pelit: laitteen historiassa voi olla muidenkin tilien pelejä.
  const cricketStats = computeCricketStats(cricketInPeriod, selectedPlayerId);
  const gameCount = isCricket ? cricketStats.gamesPlayed : matches.length;
  const selectedPlayer = players.find((p) => p.id === selectedPlayerId) || players[0];
  const stats: PlayerStats = aggregatePlayerStats(
    matches,
    selectedPlayerId,
    selectedPlayer?.name || 'Pelaaja'
  );

  const skill = getSkillLevel(stats.threeDartAvg);
  // [AI] Tuplakohtaiset yritykset ja osumat (Double Out -peleistä).
  const doubleStats = computeDoubleStats(matches, selectedPlayerId);
  const doubleComparison = compareFavouriteDoubles(doubleStats, preferredDoubles);

  // Kehitys otteluittain valitulla mittarilla (checkout-% vain otteluista, joissa oli lopetusmahdollisuuksia).
  const matchAverages = matchTrend(matches, selectedPlayerId)
    .map((m) => ({
      matchIdx: m.matchNo,
      avg: trendMetric === 'avg' ? m.threeDartAvg : trendMetric === 'first9' ? m.first9Avg : m.checkoutPct,
      date: new Date(m.date).toLocaleDateString(isFi ? 'fi-FI' : 'en-GB')
    }))
    .filter((m): m is { matchIdx: number; avg: number; date: string } => m.avg !== null)
    .map((m) => ({ ...m, avg: Number(m.avg.toFixed(1)) }));
  const trendMetricOptions: { id: TrendMetric; label: string }[] = [
    { id: 'avg', label: isFi ? '3 tikan ka.' : '3-dart avg' },
    { id: 'first9', label: isFi ? 'Ensimmäiset 9' : 'First 9' },
    { id: 'checkout', label: 'Checkout %' }
  ];

  // Turn score distribution
  let countUnder60 = 0;
  let count60to99 = 0;
  let count100to139 = 0;
  let count140to179 = 0;
  let count180 = 0;

  matches.forEach((m) => {
    m.allTurns
      .filter((t) => t.playerId === selectedPlayerId)
      .forEach((t) => {
        // [AI] Bust-vuoro = 0 pistettä (pisteet palautetaan vuoron alkuun).
        const score = t.isBust ? 0 : t.darts.reduce((sum, d) => sum + d.score, 0);
        if (score === 180) count180++;
        else if (score >= 140) count140to179++;
        else if (score >= 100) count100to139++;
        else if (score >= 60) count60to99++;
        else countUnder60++;
      });
  });

  const totalTurnsRecorded =
    countUnder60 + count60to99 + count100to139 + count140to179 + count180;

  // [AI] Keskiarvon kehityskäyrä: viimeiset ottelut, keskiarvoviiva ja muutos edelliseen otteluun.
  const TREND_LIMIT = 12;
  const shownAverages = matchAverages.slice(-TREND_LIMIT);
  const trendAvg = shownAverages.length
    ? shownAverages.reduce((sum, m) => sum + m.avg, 0) / shownAverages.length
    : 0;
  const lastAvg = shownAverages[shownAverages.length - 1]?.avg ?? 0;
  const prevAvg = shownAverages[shownAverages.length - 2]?.avg ?? lastAvg;
  const trendDelta = Number((lastAvg - prevAvg).toFixed(1));
  const bestAvg = shownAverages.reduce((best, m) => Math.max(best, m.avg), 0);

  // SVG-käyrän mitat ja skaalaus (y-akseli pyöristetään kymmeniin, jotta ruudukko on selkeä).
  const CH_W = 400;
  const CH_H = 170;
  const PAD_L = 30;
  const PAD_R = 12;
  const PAD_T = 14;
  const PAD_B = 22;
  const rawMin = Math.min(...shownAverages.map((m) => m.avg), trendAvg);
  const rawMax = Math.max(...shownAverages.map((m) => m.avg), trendAvg);
  const yMin = Math.max(0, Math.floor((rawMin - 5) / 10) * 10);
  const yMax = Math.max(yMin + 10, Math.ceil((rawMax + 5) / 10) * 10);
  const xAt = (i: number) =>
    shownAverages.length <= 1
      ? PAD_L + (CH_W - PAD_L - PAD_R) / 2
      : PAD_L + (i / (shownAverages.length - 1)) * (CH_W - PAD_L - PAD_R);
  const yAt = (v: number) => PAD_T + (1 - (v - yMin) / (yMax - yMin)) * (CH_H - PAD_T - PAD_B);
  const linePoints = shownAverages.map((m, i) => `${xAt(i).toFixed(1)},${yAt(m.avg).toFixed(1)}`).join(' ');
  const areaPoints = shownAverages.length
    ? `${xAt(0).toFixed(1)},${CH_H - PAD_B} ${linePoints} ${xAt(shownAverages.length - 1).toFixed(1)},${CH_H - PAD_B}`
    : '';
  const gridValues = [yMin, (yMin + yMax) / 2, yMax];
  // Trendiviiva (pienimmän neliösumman suora) näkyvien otteluiden yli.
  const regression = linearTrend(shownAverages.map((m) => m.avg));
  const trendSlope = regression ? Number(regression.slope.toFixed(2)) : 0;
  const clampY = (v: number) => Math.min(yMax, Math.max(yMin, v));

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 pb-16">
      {/* Header and Player Selector */}
      <div className="flex flex-wrap flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-panel border border-line rounded-xl p-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="eyebrow">
              {isFi ? 'Suorituskyky' : 'Analytics'}
            </span>
            {!isCricket && (
              <span className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${skill.color}`}>
                {isFi ? skill.titleFi : skill.titleEn}
              </span>
            )}
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl break-words font-display font-bold uppercase text-chalk leading-none">
            {isFi ? 'Pelaajatilastot' : 'Player Statistics'}
          </h1>
          <p className="text-[11px] text-stone-400 mt-2">
            {period === 'week'
              ? isFi ? 'Viimeiset 7 päivää' : 'Last 7 days'
              : period === 'month'
                ? isFi ? 'Viimeiset 30 päivää' : 'Last 30 days'
                : isFi ? 'Kaikki ottelut' : 'All matches'}
            {' · '}
            {viewOptions.find((o) => o.value === view)?.label}
            {' · '}
            {gameCount}{' '}
            {isFi ? 'ottelua' : gameCount === 1 ? 'match' : 'matches'}
          </p>
        </div>

        <div className="flex flex-col items-start sm:items-end gap-3 min-w-0 max-w-full">
          <ModeFilter<StatsView> mode={view} onChange={setView} options={viewOptions} language={language} />
          {/* [AI] Ajanjakson valinta */}
          <div className="inline-flex flex-wrap max-w-full rounded-lg bg-raised p-1" role="group" aria-label={isFi ? 'Ajanjakso' : 'Time period'}>
            {periodOptions.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setPeriod(o.id)}
                aria-pressed={period === o.id}
                className={`px-4 py-2 rounded-md text-xs font-semibold transition-all min-h-[40px] ${
                  period === o.id ? 'bg-chalk text-ink' : 'text-stone-300 hover:text-chalk'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
          {/* Pelaajavalinta näkyy vain, kun pelaajia on useampi kuin yksi */}
          {players.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap sm:justify-end">
              {players.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPlayerId(p.id)}
                  className={`px-4 py-2.5 rounded-lg text-xs font-semibold transition-all min-h-[44px] ${
                    selectedPlayerId === p.id
                      ? 'bg-chalk text-ink'
                      : 'bg-raised text-stone-300 hover:bg-raised-2'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {isCricket ? (
        <CricketStatsPanel stats={cricketStats} isFi={isFi} />
      ) : (
      <>
      {/* Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-panel border border-line rounded-lg p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-medium text-stone-400 mb-1">
            {isFi ? '3 tikan keskiarvo' : '3-Dart Average'}
          </div>
          <div className="text-3xl font-display font-bold text-chalk">
            {stats.threeDartAvg}
          </div>
          <div className="text-[11px] text-stone-400 mt-1">
            1. 9 {isFi ? 'tikkaa' : 'darts'}: {stats.first9Avg}
          </div>
        </div>

        <div className="bg-panel border border-line rounded-lg p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-medium text-stone-400 mb-1">
            {isFi ? 'Checkout-tehokkuus' : 'Checkout Efficiency'}
          </div>
          <div className="text-3xl font-display font-bold text-chalk">
            {stats.checkoutPercentage}%
          </div>
          <div className="text-[11px] text-stone-400 mt-1">
            {stats.checkoutSuccesses} / {stats.checkoutAttempts} {isFi ? 'onnistui' : 'hit'}
          </div>
        </div>

        <div className="bg-panel border border-line rounded-lg p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-medium text-stone-400 mb-1">
            {isFi ? 'Korkein vuoro' : 'Highest Turn'}
          </div>
          <div className="text-3xl font-display font-bold text-chalk">
            {stats.highestTurn}
          </div>
          <div className="text-[11px] text-stone-400 mt-1">
            {isFi ? 'Paras checkout:' : 'Best checkout:'} {stats.bestCheckout || '-'}
          </div>
        </div>

        <div className="bg-panel border border-line rounded-lg p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-medium text-stone-400 mb-1">
            {isFi ? 'Tikkoja / legi' : 'Darts per Leg'}
          </div>
          <div className="text-3xl font-display font-bold text-chalk">
            {stats.averageDartsPerLeg || '-'}
          </div>
          <div className="text-[11px] text-stone-400 mt-1">
            {stats.legsWon} {isFi ? 'voitettua legiä' : 'legs won'}
          </div>
        </div>
      </div>

      {selectedPlayer && (
        <HeadToHeadPanel
          matches={matches}
          playerId={selectedPlayerId}
          playerName={selectedPlayer.name}
          isFi={isFi}
        />
      )}

      {/* Scoring Distribution & Milestones */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Scoring Distribution Bar chart */}
        <div className="bg-panel border border-line rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <BarChart2 className="w-4 h-4 text-stone-500" />
            <h3 className="eyebrow">
              {isFi ? 'Vuoropisteiden jakauma' : 'Turn Score Distribution'}
            </h3>
          </div>

          {totalTurnsRecorded === 0 ? (
            <div className="py-10 text-center text-stone-500 text-xs">
              {isFi ? 'Ei heitettyjä vuoroja vielä' : 'No turns recorded yet'}
            </div>
          ) : (
            <div className="space-y-3">
              {[
                { label: '180 (Maksimi)', count: count180, color: 'bg-red-500' },
                { label: '140 - 179', count: count140to179, color: 'bg-amber-500' },
                { label: '100 - 139', count: count100to139, color: 'bg-chalk' },
                { label: '60 - 99', count: count60to99, color: 'bg-blue-500' },
                { label: '< 60', count: countUnder60, color: 'bg-stone-600' }
              ].map((tier) => {
                const pct = Math.round((tier.count / totalTurnsRecorded) * 100);
                return (
                  <div key={tier.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-stone-300">{tier.label}</span>
                      <span className="font-mono text-stone-400">
                        {tier.count} kpl ({pct}%)
                      </span>
                    </div>
                    <div className="w-full bg-raised rounded-full h-2.5 overflow-hidden">
                      <div
                        className={`${tier.color} h-full rounded-full transition-all duration-500`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Performance Trend Chart */}
        <div className="bg-panel border border-line rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp className="w-4 h-4 text-stone-500" />
              <h3 className="eyebrow">
                {isFi ? 'Kehitys otteluittain' : 'Progress by Match'}
              </h3>
            </div>
            <div className="inline-flex flex-wrap max-w-full rounded-lg bg-raised p-1 mb-3" role="group" aria-label={isFi ? 'Mittari' : 'Metric'}>
              {trendMetricOptions.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setTrendMetric(o.id)}
                  aria-pressed={trendMetric === o.id}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all min-h-[36px] ${
                    trendMetric === o.id ? 'bg-chalk text-ink' : 'text-stone-300 hover:text-chalk'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>

            {matchAverages.length < 2 ? (
              <div className="py-12 text-center text-stone-500 text-xs space-y-1">
                <p>
                  {isFi
                    ? 'Kehityskäyrään tarvitaan vähintään 2 ottelua, joissa mittarilla on arvo.'
                    : 'The trend needs at least 2 matches with a value for this metric.'}
                </p>
              </div>
            ) : (
              <>
                {/* Yhteenveto: viimeisin, muutos, ka. ja paras */}
                <div className="grid grid-cols-3 gap-2 mb-3">
                  <div>
                    <div className="text-[10px] text-stone-400">{isFi ? 'Viimeisin' : 'Latest'}</div>
                    <div className="text-xl font-display font-bold text-chalk leading-tight">{lastAvg}</div>
                    <div
                      className={`text-[11px] font-mono ${
                        trendDelta > 0 ? 'text-signal' : trendDelta < 0 ? 'text-red-400' : 'text-stone-400'
                      }`}
                    >
                      {trendDelta > 0 ? '▲ +' : trendDelta < 0 ? '▼ ' : '– '}
                      {trendDelta}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-stone-400">{isFi ? 'Ka. (näkyvät)' : 'Avg (shown)'}</div>
                    <div className="text-xl font-display font-bold text-chalk leading-tight">{trendAvg.toFixed(1)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-stone-400">{isFi ? 'Paras' : 'Best'}</div>
                    <div className="text-xl font-display font-bold text-chalk leading-tight">{bestAvg}</div>
                  </div>
                </div>

                <svg
                  viewBox={`0 0 ${CH_W} ${CH_H}`}
                  className="w-full h-auto"
                  role="img"
                  aria-label={`${isFi ? 'Kehitys otteluittain' : 'Progress by match'}: ${trendMetricOptions.find((o) => o.id === trendMetric)?.label}`}
                >
                  {gridValues.map((v) => (
                    <g key={v}>
                      <line x1={PAD_L} x2={CH_W - PAD_R} y1={yAt(v)} y2={yAt(v)} className="stroke-line" strokeWidth="1" />
                      <text x={PAD_L - 6} y={yAt(v) + 3} textAnchor="end" className="fill-stone-400" fontSize="10">
                        {v}
                      </text>
                    </g>
                  ))}
                  {/* Keskiarvoviiva */}
                  <line
                    x1={PAD_L}
                    x2={CH_W - PAD_R}
                    y1={yAt(trendAvg)}
                    y2={yAt(trendAvg)}
                    className="stroke-stone-500"
                    strokeWidth="1"
                    strokeDasharray="4 4"
                  />
                  <polygon points={areaPoints} className="fill-accent/15" />
                  <polyline
                    points={linePoints}
                    fill="none"
                    className="stroke-accent"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {regression && (
                    <line
                      x1={xAt(0)}
                      x2={xAt(shownAverages.length - 1)}
                      y1={yAt(clampY(regression.intercept))}
                      y2={yAt(clampY(regression.intercept + regression.slope * (shownAverages.length - 1)))}
                      className="stroke-chalk"
                      strokeWidth="1.5"
                      strokeDasharray="2 3"
                      opacity="0.7"
                      data-testid="trend-line"
                    />
                  )}
                  {shownAverages.map((m, i) => (
                    <g key={m.matchIdx}>
                      <circle
                        cx={xAt(i)}
                        cy={yAt(m.avg)}
                        r={i === shownAverages.length - 1 ? 5 : 3.5}
                        className={i === shownAverages.length - 1 ? 'fill-chalk stroke-accent' : 'fill-accent'}
                        strokeWidth="2"
                      >
                        <title>{`#${m.matchIdx} · ${m.date}: ${m.avg}`}</title>
                      </circle>
                      {(shownAverages.length <= 8 || i % 2 === shownAverages.length % 2 || i === shownAverages.length - 1) && (
                        <text x={xAt(i)} y={CH_H - 6} textAnchor="middle" className="fill-stone-400" fontSize="9">
                          #{m.matchIdx}
                        </text>
                      )}
                    </g>
                  ))}
                  <text
                    x={xAt(shownAverages.length - 1)}
                    y={yAt(lastAvg) - 10}
                    textAnchor="end"
                    className="fill-chalk"
                    fontSize="11"
                    fontWeight="600"
                  >
                    {lastAvg}
                  </text>
                </svg>
                <p className="text-[10px] text-stone-500 mt-1" data-testid="trend-summary">
                  {isFi
                    ? `Viimeiset ${shownAverages.length} ottelua · harmaa katkoviiva = keskiarvo · vaalea pisteviiva = trendi (${trendSlope > 0 ? '+' : ''}${trendSlope} / ottelu)`
                    : `Last ${shownAverages.length} matches · grey dashed = average · light dotted = trend (${trendSlope > 0 ? '+' : ''}${trendSlope} / match)`}
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* [AI] Tuplakohtainen onnistumisprosentti */}
      <div className="bg-panel border border-line rounded-lg p-4 sm:p-5 shadow-sm">
        <div className="text-sm font-medium text-chalk mb-1">
          {isFi ? 'Tuplat: onnistumisprosentti' : 'Doubles: hit rate'}
        </div>
        <p className="text-xs text-stone-400 mb-3">
          {isFi
            ? 'Yritys = tikka, kun jäljellä oli tuplalla lopetettava luku (esim. 32 = D16). Vain Double Out -pelit.'
            : 'Attempt = a dart thrown when the remaining score was a one-dart double finish (e.g. 32 = D16). Double Out games only.'}
        </p>
        {preferredDoubles.length > 0 && doubleStats.length > 0 && (
          <div className="grid grid-cols-2 gap-2 mb-3 text-xs" data-testid="favourite-doubles-comparison">
            {[
              { label: isFi ? 'Suosikkituplat' : 'Preferred doubles', row: doubleComparison.favourites, accent: true },
              { label: isFi ? 'Muut tuplat' : 'Other doubles', row: doubleComparison.others, accent: false }
            ].map(({ label, row, accent }) => (
              <div key={label} className={`rounded-lg border p-2.5 ${accent ? 'border-accent/40 bg-accent/10' : 'border-line bg-raised'}`}>
                <div className="text-stone-400">{label}</div>
                <div className={`text-xl font-display font-bold ${accent ? 'text-accent' : 'text-chalk'}`}>
                  {row.percentage !== null ? `${row.percentage}%` : '–'}
                </div>
                <div className="text-[11px] text-stone-500 font-mono">
                  {row.hits} / {row.attempts}
                </div>
              </div>
            ))}
            <p className="col-span-2 text-[11px] text-stone-500">
              {isFi ? 'Suosikit' : 'Preferred'}: {preferredDoubles.map((d) => (d === 25 ? 'Bull' : `D${d}`)).join(', ')}
            </p>
          </div>
        )}
        {doubleStats.length === 0 ? (
          <p className="text-xs text-stone-500">{isFi ? 'Ei vielä tuplayrityksiä.' : 'No double attempts yet.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-stone-400">
                  <th scope="col" className="py-1.5 pr-3 font-medium">{isFi ? 'Tupla' : 'Double'}</th>
                  <th scope="col" className="py-1.5 pr-3 font-medium text-right">{isFi ? 'Yritykset' : 'Attempts'}</th>
                  <th scope="col" className="py-1.5 pr-3 font-medium text-right">{isFi ? 'Osumat' : 'Hits'}</th>
                  <th scope="col" className="py-1.5 font-medium text-right">%</th>
                </tr>
              </thead>
              <tbody>
                {doubleStats.map((d) => (
                  <tr key={d.double} className="border-t border-line">
                    <td className="py-1.5 pr-3 font-mono text-chalk">
                      {d.double === 25 ? 'Bull' : `D${d.double}`}
                      {preferredDoubles.includes(d.double) && (
                        <span className="ml-1.5 text-accent" title={isFi ? 'Suosikkitupla' : 'Preferred double'} aria-label={isFi ? 'suosikki' : 'preferred'}>
                          ★
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 pr-3 font-mono text-right text-stone-300">{d.attempts}</td>
                    <td className="py-1.5 pr-3 font-mono text-right text-stone-300">{d.hits}</td>
                    <td className="py-1.5 font-mono text-right text-chalk">{d.percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* [A] Legikohtaiset kehitysgraafit; pituudet käyttäjän asetuksista. */}
      {selectedPlayer && (
        <LegTrendCharts
          matches={matches}
          playerId={selectedPlayerId}
          chartLengths={chartLengths}
          language={language}
        />
      )}
      </>
      )}

      {/* Harjoituspelien kehitys näkyy pelimuodon valinnasta riippumatta: harjoituspelit eivät ole otteluita. */}
      {selectedPlayer && (
        <TrainingTrendCharts
          history={trainingHistory}
          playerId={selectedPlayerId}
          limit={chartLengths.training}
          since={since}
          language={language}
        />
      )}
    </div>
  );
};
