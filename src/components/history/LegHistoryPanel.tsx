/** @file Ottelun legit pelihistoriassa: avattava heittohistoria vuoro vuorolta sekä kaaviot. */

import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { MatchState, Player } from '../../types/darts';
import { formatDartThrow, formatDartThrowEn } from '../../engine/scoring';
import { LegHistory, LegTurnRow, buildLegHistories, legAverageByPlayer } from '../../engine/legHistory';

interface LegHistoryPanelProps {
  match: MatchState;
  isFi: boolean;
}

interface ChartSeries {
  id: string;
  name: string;
  color: string;
  dashed: boolean;
  // null = ei arvoa tässä kohdassa (pelaaja ei heittänyt), viiva katkeaa.
  values: (number | null)[];
}

interface LineChartProps {
  title: string;
  subtitle: string;
  series: ChartSeries[];
  xLabels: string[];
  yMax: number;
  testId?: string;
}

const W = 320;
const H = 150;
const PAD = { left: 34, right: 10, top: 10, bottom: 22 };

// Viivakaavio samalla paneelityylillä kuin kehityskaaviot. Sarjat piirretään pelaajan värillä,
// ja toisesta pelaajasta alkaen katkoviivalla, ettei erottelu jää pelkän värin varaan.
const LineChart: React.FC<LineChartProps> = ({ title, subtitle, series, xLabels, yMax, testId }) => {
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const n = xLabels.length;
  const x = (i: number) => PAD.left + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - (Math.max(0, v) / yMax) * plotH;
  // Sopiva määrä x-akselin nimiöitä kapealle näytölle.
  const step = Math.max(1, Math.ceil(n / 8));

  return (
    <div className="bg-panel border border-line rounded-lg p-3" data-testid={testId}>
      <h5 className="eyebrow">{title}</h5>
      <p className="text-[11px] text-stone-400 mt-0.5 mb-2">{subtitle}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={title}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(yMax * f)} y2={y(yMax * f)} stroke="rgb(255 240 215 / 0.1)" />
            <text x={PAD.left - 5} y={y(yMax * f) + 3} textAnchor="end" fontSize="9" fill="#a8a29e">
              {Math.round(yMax * f)}
            </text>
          </g>
        ))}
        {xLabels.map((label, i) =>
          i % step === 0 || i === n - 1 ? (
            <text key={`${label}-${i}`} x={x(i)} y={H - 6} textAnchor="middle" fontSize="9" fill="#a8a29e">
              {label}
            </text>
          ) : null
        )}
        {series.map((s) => {
          // Yhtenäiset pätkät: null katkaisee viivan.
          const segments: string[][] = [[]];
          s.values.forEach((v, i) => {
            if (v === null) segments.push([]);
            else segments[segments.length - 1].push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`);
          });
          return (
            <g key={s.id}>
              {segments
                .filter((seg) => seg.length > 1)
                .map((seg, i) => (
                  <polyline
                    key={i}
                    points={seg.join(' ')}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2"
                    strokeLinejoin="round"
                    strokeDasharray={s.dashed ? '5 3' : undefined}
                  />
                ))}
              {s.values.map((v, i) =>
                v === null ? null : <circle key={i} cx={x(i)} cy={y(v)} r="2.5" fill={s.color} />
              )}
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1 text-[11px] text-stone-300">
        {series.map((s) => (
          <span key={s.id} className="flex items-center gap-1.5">
            <svg width="16" height="6" aria-hidden="true">
              <line x1="0" x2="16" y1="3" y2="3" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? '4 2' : undefined} />
            </svg>
            {s.name}
          </span>
        ))}
      </div>
    </div>
  );
};

// Pyöristää y-akselin ylärajan siistiksi luvuksi.
const niceMax = (v: number) => {
  if (v <= 0) return 10;
  const unit = v > 200 ? 100 : v > 60 ? 20 : 10;
  return Math.ceil(v / unit) * unit;
};

const dartLabel = (isFi: boolean) => (isFi ? formatDartThrow : formatDartThrowEn);

/** Yksi vuoro kierrostaulukon solussa. */
const TurnCell: React.FC<{ turn?: LegTurnRow; isFi: boolean }> = ({ turn, isFi }) => {
  if (!turn) return <div className="text-stone-600 text-xs">–</div>;
  const label = dartLabel(isFi);
  return (
    <div className="text-xs space-y-0.5">
      <div className="flex flex-wrap gap-x-1.5 font-mono text-[11px] text-stone-300 min-h-[1rem]">
        {turn.estimated ? (
          <span className="text-stone-500 italic" title={isFi ? 'Kirjattu summana, tikat ovat arvioita' : 'Entered as a total, darts are estimates'}>
            {isFi ? 'summa' : 'total'}
          </span>
        ) : (
          turn.darts.map((d, i) => (
            <span
              key={i}
              className={d.notCounted ? 'text-stone-500 line-through' : undefined}
              title={d.notCounted ? (isFi ? 'Ei laskettu: peli ei ollut vielä auki' : 'Not counted: not opened yet') : undefined}
            >
              {label(d)}
            </span>
          ))
        )}
      </div>
      <div className="flex items-baseline gap-1.5 font-mono">
        {turn.isBust ? (
          <span className="font-semibold text-red-400">BUST</span>
        ) : (
          <span className={`font-semibold ${turn.isCheckout ? 'text-accent' : 'text-chalk'}`}>
            {turn.estimated ? '~' : ''}
            {turn.points}
          </span>
        )}
        <span className="text-stone-500">
          {turn.isCheckout ? (isFi ? '→ lopetus' : '→ checkout') : `→ ${turn.remaining}`}
        </span>
      </div>
    </div>
  );
};

/** Legin sisältö: pelaajien yhteenveto, kaaviot ja kierrostaulukko. */
const LegDetails: React.FC<{ leg: LegHistory; players: Player[]; isFi: boolean }> = ({ leg, players, isFi }) => {
  const colorOf = (p: Player) => p.avatarColor;
  const maxTurns = Math.max(...leg.players.map((p) => p.turns), 0);
  const remainingSeries: ChartSeries[] = players.map((p, i) => ({
    id: p.id,
    name: p.name,
    color: colorOf(p),
    dashed: i > 0,
    values: leg.remainingSeries[p.id] ?? []
  }));
  const pointSeries: ChartSeries[] = players.map((p, i) => ({
    id: p.id,
    name: p.name,
    color: colorOf(p),
    dashed: i > 0,
    values: [null, ...(leg.turnPointsSeries[p.id] ?? [])]
  }));
  const xLabels = Array.from({ length: maxTurns + 1 }, (_, i) => String(i));
  const hasEstimates = leg.turns.some((t) => t.estimated);
  const hasUncounted = leg.turns.some((t) => t.hasUncounted);

  return (
    <div className="space-y-3 pt-3" data-testid={`leg-details-${leg.number}`}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {leg.players.map((s) => {
          const p = players.find((x) => x.id === s.playerId);
          if (!p) return null;
          return (
            <div key={s.playerId} className="bg-panel border border-line rounded-lg p-3 text-xs">
              <div className="font-medium text-chalk flex items-center gap-1.5 mb-1">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.avatarColor }} />
                {p.name}
              </div>
              <dl className="space-y-0.5 text-stone-400">
                <div className="flex justify-between gap-2">
                  <dt>{isFi ? 'Legin ka. (3 tikkaa)' : 'Leg avg (3 darts)'}</dt>
                  <dd className="font-mono font-semibold text-accent">{s.average ?? '-'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>{isFi ? 'Vuoroja / tikkoja' : 'Turns / darts'}</dt>
                  <dd className="font-mono font-semibold text-chalk">
                    {s.turns} / {s.darts}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>{isFi ? 'Korkein vuoro' : 'Highest turn'}</dt>
                  <dd className="font-mono font-semibold text-chalk">{s.highestTurn}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>{isFi ? 'Jäljellä lopussa' : 'Left at end'}</dt>
                  <dd className="font-mono font-semibold text-chalk">{s.remaining}</dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>

      {maxTurns > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
          <LineChart
            title={isFi ? 'Jäljellä olevat pisteet' : 'Score remaining'}
            subtitle={isFi ? 'Vuoro vuorolta, alhaalla on lähellä lopetusta' : 'Turn by turn, lower is closer to a finish'}
            series={remainingSeries}
            xLabels={xLabels}
            yMax={niceMax(leg.startingScore)}
            testId={`leg-remaining-chart-${leg.number}`}
          />
          <LineChart
            title={isFi ? 'Vuorojen summat' : 'Turn totals'}
            subtitle={isFi ? 'Pisteet vuoroa kohden, bust on 0' : 'Points per turn, a bust counts as 0'}
            series={pointSeries}
            xLabels={xLabels}
            yMax={niceMax(Math.max(...Object.values(leg.turnPointsSeries).flat(), 0))}
            testId={`leg-turns-chart-${leg.number}`}
          />
        </div>
      )}

      {leg.rounds.length > 0 && (
        <div className="overflow-x-auto" data-testid={`leg-rounds-${leg.number}`}>
          <table className="w-full text-left border-collapse" style={{ minWidth: `${40 + players.length * 110}px` }}>
            <thead>
              <tr className="text-[11px] text-stone-400">
                <th className="font-normal py-1 pr-2 w-8">#</th>
                {players.map((p) => (
                  <th key={p.id} className="font-medium py-1 pr-2 text-stone-300">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.avatarColor }} />
                      {p.name}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {leg.rounds.map((row, i) => (
                <tr key={i} className="border-t border-line align-top">
                  <td className="py-1.5 pr-2 text-[11px] font-mono text-stone-500">{i + 1}</td>
                  {players.map((p, j) => (
                    <td key={p.id} className="py-1.5 pr-2">
                      <TurnCell turn={row[j]} isFi={isFi} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(hasEstimates || hasUncounted) && (
        <p className="text-[11px] text-stone-500">
          {hasEstimates && (isFi ? 'Summana kirjatuista vuoroista tikkoja ei tiedetä (~ = summa). ' : 'Darts of turns entered as a total are not known (~ = total). ')}
          {hasUncounted && (isFi ? 'Yliviivatut tikat eivät laskeneet, koska peli ei ollut vielä auki.' : 'Struck-through darts did not count because the game was not open yet.')}
        </p>
      )}
    </div>
  );
};

/** Ottelun legit: ottelutason graafi ja jokaisen legin avattava heittohistoria. */
export const LegHistoryPanel: React.FC<LegHistoryPanelProps> = ({ match, isFi }) => {
  const legs = useMemo(() => buildLegHistories(match), [match]);
  const [openLeg, setOpenLeg] = useState<number | null>(null);

  const averages = useMemo(() => legAverageByPlayer(legs), [legs]);
  const averageSeries: ChartSeries[] = match.players.map((p, i) => ({
    id: p.id,
    name: p.name,
    color: p.avatarColor,
    dashed: i > 0,
    values: legs.map((l) => averages[p.id]?.find((pt) => pt.label === String(l.number))?.value ?? null)
  }));
  const maxAverage = Math.max(...averageSeries.flatMap((s) => s.values.filter((v): v is number => v !== null)), 0);

  if (legs.length === 0) return null;

  return (
    <div className="space-y-2" data-testid="leg-history">
      <h4 className="eyebrow">{isFi ? 'Legikohtaiset tulokset' : 'Legs Breakdown'}</h4>

      {legs.length > 1 && (
        <LineChart
          title={isFi ? 'Keskiarvo legeittäin' : 'Average by leg'}
          subtitle={isFi ? '3 tikan keskiarvo kussakin legissä' : '3-dart average in each leg'}
          series={averageSeries}
          xLabels={legs.map((l) => String(l.number))}
          yMax={niceMax(maxAverage)}
          testId="leg-average-chart"
        />
      )}

      {legs.map((leg) => {
        const winner = match.players.find((p) => p.id === leg.winnerPlayerId);
        const isOpen = openLeg === leg.number;
        const turnCount = leg.turns.length;
        return (
          <div key={leg.number} className="bg-panel/80 rounded-lg border border-line px-3.5 py-1">
            <button
              type="button"
              onClick={() => setOpenLeg(isOpen ? null : leg.number)}
              aria-expanded={isOpen}
              data-testid={`leg-toggle-${leg.number}`}
              className="w-full flex items-center justify-between gap-2 text-xs min-h-[44px] text-left"
            >
              <span className="font-medium text-stone-300">
                {isFi ? 'Legi' : 'Leg'} {leg.number}
              </span>
              <span className="text-accent font-medium flex-1 truncate">
                {winner
                  ? `${winner.name} ${isFi ? 'voitti' : 'won'}`
                  : leg.finished
                  ? '-'
                  : isFi
                  ? 'Keskeytyi'
                  : 'Unfinished'}
              </span>
              <span className="text-stone-500 font-mono whitespace-nowrap">
                {turnCount} {isFi ? 'vuoroa' : 'turns'}
              </span>
              {isOpen ? <ChevronUp className="w-4 h-4 text-stone-400" /> : <ChevronDown className="w-4 h-4 text-stone-400" />}
            </button>
            {isOpen && <LegDetails leg={leg} players={match.players} isFi={isFi} />}
            {isOpen && <div className="pb-2" />}
          </div>
        );
      })}
    </div>
  );
};
