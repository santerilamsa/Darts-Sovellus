import React, { useState } from 'react';
import { MatchState } from '../../types/darts';
import { computePlayerStats } from '../../engine/scoring';
import { History, Calendar, Trophy, ChevronDown, ChevronUp, Target } from 'lucide-react';

interface MatchHistoryViewProps {
  matches: MatchState[];
  onStartNewGame: () => void;
  language?: 'fi' | 'en';
}

export const MatchHistoryView: React.FC<MatchHistoryViewProps> = ({
  matches,
  onStartNewGame,
  language = 'fi'
}) => {
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);
  const isFi = language === 'fi';

  const toggleExpand = (id: string) => {
    setExpandedMatchId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 pb-16">
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 shadow-xl flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <History className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-black uppercase tracking-wider text-emerald-400">
              {isFi ? 'Arkisto' : 'Archive'}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-white">
            {isFi ? 'Pelihistoria' : 'Match History'}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            {isFi
              ? 'Kaikki pelatut ottelut, heittotilastot ja legikohtaiset tulokset.'
              : 'All completed matches, throw statistics and leg breakdowns.'}
          </p>
        </div>
        <span className="text-xs px-3 py-1.5 rounded-xl bg-zinc-800 text-zinc-300 font-mono font-bold">
          {matches.length} {isFi ? 'ottelua' : 'matches'}
        </span>
      </div>

      {matches.length === 0 ? (
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-12 text-center text-zinc-500 shadow-xl space-y-3">
          <Target className="w-12 h-12 mx-auto text-zinc-600 opacity-50 mb-2" />
          <h3 className="text-lg font-bold text-zinc-300">
            {isFi ? 'Ei vielä tallennettuja otteluita' : 'No recorded matches yet'}
          </h3>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto">
            {isFi
              ? 'Kun saat ottelun päätökseen, sen täydelliset heittotiedot ja tilastot arkistoidaan tähän.'
              : 'When you finish a match, its full throw records and analytics will appear here.'}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onStartNewGame}
              className="px-5 py-2.5 rounded-xl font-bold bg-emerald-500 text-zinc-950 text-xs hover:bg-emerald-400 transition-all shadow-md"
            >
              {isFi ? 'Aloita uusi ottelu' : 'Start a match'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {matches.map((match) => {
            const isExpanded = expandedMatchId === match.id;
            const winner = match.players.find((p) => p.id === match.winnerPlayerId);
            const dateStr = new Date(match.createdAt).toLocaleDateString(
              isFi ? 'fi-FI' : 'en-US',
              { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }
            );

            return (
              <div
                key={match.id}
                className="bg-zinc-900/80 border border-zinc-800 rounded-2xl overflow-hidden transition-all shadow-md"
              >
                <div
                  onClick={() => toggleExpand(match.id)}
                  className="p-4 flex items-center justify-between cursor-pointer hover:bg-zinc-800/40 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-zinc-800 border border-zinc-700 font-black text-sm text-emerald-400 flex items-center justify-center">
                      {match.mode}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm md:text-base font-black text-white">
                          {match.players.map((p) => p.name).join(' vs ')}
                        </span>
                        {winner && (
                          <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                            <Trophy className="w-3 h-3" />
                            {winner.name}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-500 flex items-center gap-2 mt-1">
                        <Calendar className="w-3 h-3" />
                        <span>{dateStr}</span>
                        <span>•</span>
                        <span>{match.finishRule === 'double_out' ? 'Double Out' : 'Straight Out'}</span>
                        <span>•</span>
                        <span>{match.completedLegs.length} {isFi ? 'legiä' : 'legs'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      className="text-zinc-400 hover:text-white p-1"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="p-4 bg-zinc-950/70 border-t border-zinc-800 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                      {match.players.map((p) => {
                        const pStats = computePlayerStats(match, p.id);
                        return (
                          <div
                            key={p.id}
                            className="bg-zinc-900 border border-zinc-800 rounded-xl p-3"
                          >
                            <div className="text-sm font-bold text-white mb-1.5 flex items-center gap-1.5">
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: p.avatarColor }}
                              />
                              {p.name}
                            </div>
                            <div className="space-y-1 text-xs text-zinc-400">
                              <div className="flex justify-between">
                                <span>{isFi ? '3 tikan ka:' : '3-Dart avg:'}</span>
                                <strong className="text-emerald-400 font-mono">{pStats.threeDartAvg}</strong>
                              </div>
                              <div className="flex justify-between">
                                <span>{isFi ? 'Paras checkout:' : 'Best checkout:'}</span>
                                <strong className="text-white font-mono">{pStats.bestCheckout || '-'}</strong>
                              </div>
                              <div className="flex justify-between">
                                <span>180s:</span>
                                <strong className="text-white font-mono">{pStats.count180}</strong>
                              </div>
                              <div className="flex justify-between">
                                <span>{isFi ? 'Heitetyt tikat:' : 'Total darts:'}</span>
                                <strong className="text-white font-mono">{pStats.totalDarts}</strong>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Leg details */}
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                        {isFi ? 'Legikohtaiset tulokset' : 'Legs Breakdown'}
                      </h4>
                      {match.completedLegs.map((leg) => {
                        const legWinner = match.players.find((p) => p.id === leg.winnerPlayerId);
                        return (
                          <div
                            key={leg.legIndex}
                            className="flex items-center justify-between text-xs bg-zinc-900/60 px-3 py-2 rounded-lg border border-zinc-800/80"
                          >
                            <span className="font-bold text-zinc-300">
                              Leg #{leg.legIndex}
                            </span>
                            <span className="text-emerald-400 font-bold">
                              {legWinner ? `${legWinner.name} ${isFi ? 'voitti' : 'won'}` : '-'}
                            </span>
                            <span className="text-zinc-500 font-mono">
                              {leg.turns.length} {isFi ? 'vuoroa' : 'turns'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
