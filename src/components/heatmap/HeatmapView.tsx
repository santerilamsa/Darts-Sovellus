import React, { useState, useMemo } from 'react';
import { MatchState, Player } from '../../types/darts';
import { formatDartThrow } from '../../engine/scoring';
import { DartboardSVG } from '../dartboard/DartboardSVG';
import { Target, Flame, BarChart } from 'lucide-react';

interface HeatmapViewProps {
  matches: MatchState[];
  players: Player[];
  language?: 'fi' | 'en';
}

export const HeatmapView: React.FC<HeatmapViewProps> = ({
  matches,
  players,
  language = 'fi'
}) => {
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>(
    players[0]?.id || 'user_testaaja'
  );
  const [timeFilter, setTimeFilter] = useState<'all' | 'recent'>('all');
  const isFi = language === 'fi';

  // Compute sector hits from matches
  const { sectorHits, totalThrows, topSectors } = useMemo(() => {
    const hits: Record<string, number> = {};
    let total = 0;

    const filteredMatches =
      timeFilter === 'recent' ? matches.slice(0, 5) : matches;

    filteredMatches.forEach((match) => {
      match.allTurns
        .filter((t) => t.playerId === selectedPlayerId)
        .forEach((turn) => {
          turn.darts.forEach((d) => {
            total++;
            const code = formatDartThrow(d);
            hits[code] = (hits[code] || 0) + 1;
          });
        });
    });

    const sorted = Object.entries(hits)
      .map(([sector, count]) => ({
        sector,
        count,
        pct: total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0
      }))
      .sort((a, b) => b.count - a.count);

    return { sectorHits: hits, totalThrows: total, topSectors: sorted };
  }, [matches, selectedPlayerId, timeFilter]);

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 pb-16">
      {/* Header and Filters */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-black uppercase tracking-wider text-[#00C896]">
              {isFi ? 'Visuaalinen analyysi' : 'Visual Analytics'}
            </span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-red-950/40 text-red-400 border border-red-500/30 font-bold flex items-center gap-1">
              <Flame className="w-3 h-3" />
              {isFi ? 'Lämpökartta' : 'Heatmap'}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-white">
            {isFi ? 'Heittojen lämpökartta' : 'Throw Heatmap'}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            {isFi
              ? 'Tarkkaile osumatiheyttäsi taululla. Värit osoittavat eniten osutut sektorit.'
              : 'Observe your hit concentration on the board. Colors highlight frequent sectors.'}
          </p>
        </div>

        {/* Player and Time Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {players.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedPlayerId(p.id)}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all min-h-[44px] ${
                selectedPlayerId === p.id
                  ? 'bg-[#00C896] text-[#090B0F] shadow-md ring-2 ring-[#00C896]'
                  : 'bg-[#182030] text-zinc-300 hover:bg-[#202B40]'
              }`}
            >
              {p.name}
            </button>
          ))}

          <div className="flex items-center bg-[#182030] rounded-xl p-1 border border-[#222E44] ml-1">
            <button
              type="button"
              onClick={() => setTimeFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors min-h-[36px] ${
                timeFilter === 'all'
                  ? 'bg-[#202B40] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {isFi ? 'Kaikki' : 'All'}
            </button>
            <button
              type="button"
              onClick={() => setTimeFilter('recent')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors min-h-[36px] ${
                timeFilter === 'recent'
                  ? 'bg-[#202B40] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {isFi ? 'Viim. 5' : 'Last 5'}
            </button>
          </div>
        </div>
      </div>

      {/* Main Heatmap Display & Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* SVG Board Container */}
        <div className="lg:col-span-7 bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl flex flex-col items-center justify-center">
          <div className="max-w-[420px] w-full aspect-square relative">
            <DartboardSVG interactive={false} heatmapHits={sectorHits} size="100%" />
          </div>

          {/* Color Scale Legend */}
          <div className="mt-6 flex items-center justify-center gap-3 text-xs text-zinc-400">
            <span className="text-[11px] text-zinc-500 font-semibold">{isFi ? 'Vähän osumia' : 'Few hits'}</span>
            <div className="flex items-center gap-1">
              <span className="w-5 h-2.5 rounded bg-emerald-600 inline-block" />
              <span className="w-5 h-2.5 rounded bg-[#00C896] inline-block" />
              <span className="w-5 h-2.5 rounded bg-amber-400 inline-block" />
              <span className="w-5 h-2.5 rounded bg-red-500 inline-block" />
            </div>
            <span className="text-[11px] text-zinc-500 font-semibold">{isFi ? 'Paljon osumia' : 'Hot spot'}</span>
          </div>
        </div>

        {/* Top Hit Sectors Table */}
        <div className="lg:col-span-5 bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <BarChart className="w-4 h-4 text-[#00C896]" />
                <h3 className="text-sm font-black text-white uppercase tracking-wider">
                  {isFi ? 'Osumatilasto sektoreittain' : 'Hit Breakdown by Sector'}
                </h3>
              </div>
              <span className="text-xs font-mono text-zinc-400">
                {totalThrows} {isFi ? 'tikkaa' : 'darts'}
              </span>
            </div>

            {totalThrows === 0 ? (
              <div className="py-16 text-center text-zinc-500 text-xs">
                <Target className="w-8 h-8 mx-auto mb-2 text-zinc-600 opacity-60" />
                <p>{isFi ? 'Ei heittoja tallennettuna tälle suodattimelle.' : 'No throws recorded for this filter.'}</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {topSectors.slice(0, 10).map((sec, idx) => (
                  <div
                    key={sec.sector}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[#0D121B] border border-[#1A2335] hover:border-[#25324C] transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 text-center text-xs font-mono font-bold text-zinc-500">
                        #{idx + 1}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg font-mono font-black text-xs bg-[#182030] text-[#00C896] border border-[#00C896]/30">
                        {sec.sector}
                      </span>
                    </div>

                    <div className="flex items-center gap-4">
                      <span className="text-xs font-mono text-zinc-300 font-bold">
                        {sec.count} {isFi ? 'kpl' : 'hits'}
                      </span>
                      <span className="text-xs font-mono font-black text-white w-12 text-right">
                        {sec.pct}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-[#1C263A] text-[11px] text-zinc-500">
            {isFi
              ? 'Lämpökartta päivittyy automaattisesti jokaisen heitetyn ja tallennetun ottelun jälkeen.'
              : 'Heatmap updates automatically following each completed match.'}
          </div>
        </div>
      </div>
    </div>
  );
};
