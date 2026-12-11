/** @file Aggregates player throws and displays their distribution on the board. Code provenance requires author verification. */

import React, { useState, useMemo } from 'react';
import { MatchState, Player, GameMode } from '../../types/darts';
import { ModeFilter } from '../stats/ModeFilter';
import { formatDartThrow } from '../../engine/scoring';
import { DartboardSVG } from '../dartboard/DartboardSVG';
import { getHeatmapColor, getMaxSectorHits, HEATMAP_COLORS } from '../dartboard/heatmapColors';
import { Target, BarChart } from 'lucide-react';

interface HeatmapViewProps {
  matches: MatchState[];
  players: Player[];
  language?: 'fi' | 'en';
  // [AI] Pelimuoto (501 / 301 / 101); App rajaa ottelut valintaan.
  mode?: GameMode;
  onModeChange?: (mode: GameMode) => void;
}

/** Aggregates player throws and displays their distribution on the board.  @remarks Code provenance requires author verification. */
export const HeatmapView: React.FC<HeatmapViewProps> = ({
  matches,
  players,
  language = 'fi',
  mode = 501,
  onModeChange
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

    // [AI] "Viim. 5" = valitun pelaajan viisi viimeisintä ottelua, ei viisi viimeisintä ottelua ylipäätään.
    const playerMatches = matches.filter((m) => m.players.some((p) => p.id === selectedPlayerId));
    const filteredMatches =
      timeFilter === 'recent' ? playerMatches.slice(0, 5) : playerMatches;

    filteredMatches.forEach((match) => {
      match.allTurns
        .filter((t) => t.playerId === selectedPlayerId)
        .forEach((turn) => {
          turn.darts.forEach((d) => {
            if (d.estimated) return; // summana kirjattu vuoro: tikat arvioituja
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
      <div className="flex flex-col md:flex-row md:flex-wrap items-start md:items-center justify-between gap-4 bg-panel border border-line rounded-xl p-6">
        <div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl break-words font-display font-bold uppercase text-chalk leading-none">
            {isFi ? 'Heittojen lämpökartta' : 'Throw Heatmap'}
          </h1>
          <p className="text-xs text-stone-400 mt-1">
            {isFi
              ? 'Sektorin numero kertoo osumien määrän. Taulun reunalla näkyvät sektorin pisteet.'
              : 'The number inside each segment shows its hit count. The outer ring shows sector values.'}
          </p>
        </div>

        {/* Player and Time Filters */}
        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          {onModeChange && <ModeFilter mode={mode} onChange={onModeChange} language={language} />}
          {/* Pelaajavalinta näkyy vain, kun pelaajia on useampi kuin yksi */}
          {players.length > 1 && (
            <>
            {players.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPlayerId(p.id)}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all min-h-[44px] ${
                  selectedPlayerId === p.id
                    ? 'bg-chalk text-ink'
                    : 'bg-raised text-stone-300 hover:bg-raised-2'
                }`}
              >
                {p.name}
              </button>
            ))}
            </>
          )}

          <div className="flex items-center bg-raised rounded-lg p-1 border border-line-strong ml-1">
            <button
              type="button"
              onClick={() => setTimeFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[36px] ${
                timeFilter === 'all'
                  ? 'bg-raised-2 text-chalk shadow-sm'
                  : 'text-stone-400 hover:text-chalk'
              }`}
            >
              {isFi ? 'Kaikki' : 'All'}
            </button>
            <button
              type="button"
              onClick={() => setTimeFilter('recent')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[36px] ${
                timeFilter === 'recent'
                  ? 'bg-raised-2 text-chalk shadow-sm'
                  : 'text-stone-400 hover:text-chalk'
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
        <div className="lg:col-span-7 bg-panel border border-line rounded-xl p-6 flex flex-col items-center justify-center">
          <div className="max-w-[420px] w-full aspect-square relative">
            <DartboardSVG interactive={false} heatmapHits={sectorHits} showHitLabels size="100%" />
          </div>

          {/* Color Scale Legend */}
          <div className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-stone-300">
            {HEATMAP_COLORS.map((color, index) => (
              <span key={color} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-3 rounded-sm border border-white/25" style={{ backgroundColor: color }} />
                {scaleLabels[index]}
              </span>
            ))}
          </div>
        </div>

        {/* Top Hit Sectors Table */}
        <div className="lg:col-span-5 bg-panel border border-line rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <BarChart className="w-4 h-4 text-stone-500" />
                <h3 className="eyebrow">
                  {isFi ? 'Osumatilasto sektoreittain' : 'Hit Breakdown by Sector'}
                </h3>
              </div>
              <span className="text-xs font-mono text-stone-400">
                {totalThrows} {isFi ? 'tikkaa' : 'darts'}
              </span>
            </div>

            {totalThrows === 0 ? (
              <div className="py-16 text-center text-stone-500 text-xs">
                <Target className="w-8 h-8 mx-auto mb-2 text-stone-600 opacity-60" />
                <p>{isFi ? 'Ei heittoja tallennettuna tälle suodattimelle.' : 'No throws recorded for this filter.'}</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {topSectors.map((sec) => (
                  <div
                    key={sec.sector}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-sunk border border-line hover:border-line-strong transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      {sec.sector !== 'Huti' && (
                        <span
                          aria-hidden="true"
                          className="size-3 rounded-sm"
                          style={{ backgroundColor: getHeatmapColor(sec.count, maxHits) }}
                        />
                      )}
                      <span className="font-mono font-medium text-sm text-stone-100">
                        {sec.sector === 'Huti' && !isFi ? 'Miss' : sec.sector}
                      </span>
                    </div>

                    <div className="flex items-center gap-4">
                      <span className="text-xs font-mono text-stone-300 font-medium">
                        {sec.count} {isFi ? 'kpl' : 'hits'}
                      </span>
                      <span className="text-xs font-mono font-semibold text-chalk w-12 text-right">
                        {sec.pct}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-line text-[11px] text-stone-500">
            {isFi
              ? 'Lämpökartta päivittyy automaattisesti jokaisen heitetyn ja tallennetun ottelun jälkeen.'
              : 'Heatmap updates automatically following each completed match.'}
          </div>
        </div>
      </div>
    </div>
  );
};
