import React, { useState, useMemo } from 'react';
import { MatchState, Player } from '../../types/darts';
import { formatDartThrow } from '../../engine/scoring';
import { DartboardSVG } from '../dartboard/DartboardSVG';
import { getHeatmapColor, getMaxSectorHits, HEATMAP_COLORS } from '../dartboard/heatmapColors';
import { Target, BarChart } from 'lucide-react';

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
  const maxHits = getMaxSectorHits(sectorHits);
  const scaleLabels = isFi
    ? ['Ei osumia', 'Vähän', 'Kohtalaisesti', 'Paljon']
    : ['No hits', 'Few', 'Moderate', 'Many'];

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 pb-16">
      {/* Header and Filters */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-white">
            {isFi ? 'Heittojen lämpökartta' : 'Throw Heatmap'}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            {isFi
              ? 'Sektorin numero kertoo osumien määrän. Taulun reunalla näkyvät sektorin pisteet.'
              : 'The number inside each segment shows its hit count. The outer ring shows sector values.'}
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
            <DartboardSVG interactive={false} heatmapHits={sectorHits} showHitLabels size="100%" />
          </div>

          {/* Color Scale Legend */}
          <div className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-zinc-300">
            {HEATMAP_COLORS.map((color, index) => (
              <span key={color} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-3 rounded-sm border border-white/25" style={{ backgroundColor: color }} />
                {scaleLabels[index]}
              </span>
            ))}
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
                {topSectors.map((sec) => (
                  <div
                    key={sec.sector}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[#0D121B] border border-[#1A2335] hover:border-[#25324C] transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      {sec.sector !== 'Huti' && (
                        <span
                          aria-hidden="true"
                          className="size-3 rounded-sm"
                          style={{ backgroundColor: getHeatmapColor(sec.count, maxHits) }}
                        />
                      )}
                      <span className="font-mono font-bold text-sm text-zinc-100">
                        {sec.sector === 'Huti' && !isFi ? 'Miss' : sec.sector}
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
