/** @file Displays saved matches with expandable results and leg details. Code provenance requires author verification. */

import React, { useState } from 'react';
import { MatchState } from '../../types/darts';
import { computePlayerStats, finishRuleLabel } from '../../engine/scoring';
import { History, Calendar, Trophy, ChevronDown, ChevronUp, Target } from 'lucide-react';

interface MatchHistoryViewProps {
  matches: MatchState[];
  onStartNewGame: () => void;
  language?: 'fi' | 'en';
}

/** Displays saved matches with expandable results and leg details.  @remarks Code provenance requires author verification. */
export const MatchHistoryView: React.FC<MatchHistoryViewProps> = ({
  matches,
  onStartNewGame,
  language = 'fi'
}) => {
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);
  const isFi = language === 'fi';

  /** Opens or closes the selected match details.  @remarks Code provenance requires author verification. */
  const toggleExpand = (id: string) => {
    setExpandedMatchId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 pb-16">
      <div className="bg-panel border border-line rounded-xl p-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <History className="w-4 h-4 text-stone-500" />
            <span className="eyebrow">
              {isFi ? 'Arkisto' : 'Archive'}
            </span>
          </div>
          <h1 className="text-4xl md:text-5xl font-display font-bold uppercase text-chalk leading-none">
            {isFi ? 'Pelihistoria' : 'Match History'}
          </h1>
          <p className="text-xs text-stone-400 mt-1">
            {isFi
              ? 'Kaikki pelatut ottelut, heittotilastot ja legikohtaiset tulokset.'
              : 'All completed matches, throw statistics and leg breakdowns.'}
          </p>
        </div>
        <span className="text-xs px-3.5 py-2 rounded-lg bg-raised text-stone-300 font-mono font-semibold border border-line-strong">
          {matches.length} {isFi ? 'ottelua' : 'matches'}
        </span>
      </div>

      {matches.length === 0 ? (
        <div className="bg-panel border border-line rounded-xl p-12 text-center text-stone-500 space-y-3">
          <Target className="w-12 h-12 mx-auto text-stone-600 opacity-50 mb-2" />
          <h3 className="text-lg font-medium text-stone-300">
            {isFi ? 'Ei vielä tallennettuja otteluita' : 'No recorded matches yet'}
          </h3>
          <p className="text-xs text-stone-500 max-w-sm mx-auto">
            {isFi
              ? 'Kun saat ottelun päätökseen, sen täydelliset heittotiedot ja tilastot arkistoidaan tähän.'
              : 'When you finish a match, its full throw records and analytics will appear here.'}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onStartNewGame}
              className="px-6 py-3 rounded-lg font-semibold bg-chalk text-ink text-xs hover:bg-chalk-hi transition-all min-h-[44px]"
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
                className="bg-panel border border-line rounded-lg overflow-hidden transition-all"
              >
                <div
                  onClick={() => toggleExpand(match.id)}
                  className="p-4 flex items-center justify-between cursor-pointer hover:bg-raised transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-raised border border-line-strong font-semibold text-sm text-accent flex items-center justify-center font-mono">
                      {match.mode}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm md:text-base font-semibold text-chalk">
                          {match.players.map((p) => p.name).join(' vs ')}
                        </span>
                        {winner && (
                          <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-accent/15 text-accent border border-accent/30 flex items-center gap-1">
                            <Trophy className="w-3 h-3 text-stone-500" />
                            {winner.name}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-stone-400 flex flex-wrap items-center gap-2 mt-1">
                        <Calendar className="w-3 h-3 text-stone-500" />
                        <span>{dateStr}</span>
                        <span>•</span>
                        <span>
                          {match.startRule === 'double_in' ? 'Double In • ' : ''}
                          {finishRuleLabel(match.finishRule)}
                        </span>
                        <span>•</span>
                        <span>{match.completedLegs.length} {isFi ? 'legiä' : 'legs'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      className="text-stone-400 hover:text-chalk p-2 min-h-[44px] min-w-[44px] flex items-center justify-center"
                      aria-label="Expand match details"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="p-4 bg-ink border-t border-line space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                      {match.players.map((p) => {
                        const pStats = computePlayerStats(match, p.id);
                        return (
                          <div
                            key={p.id}
                            className="bg-panel border border-line rounded-lg p-3"
                          >
                            <div className="text-sm font-medium text-chalk mb-1.5 flex items-center gap-1.5">
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: p.avatarColor }}
                              />
                              {p.name}
                            </div>
                            <div className="space-y-1 text-xs text-stone-400">
                              <div className="flex justify-between">
                                <span>{isFi ? '3 tikan ka:' : '3-Dart avg:'}</span>
                                <strong className="text-accent font-mono">{pStats.threeDartAvg}</strong>
                              </div>
                              <div className="flex justify-between">
                                <span>{isFi ? 'Paras checkout:' : 'Best checkout:'}</span>
                                <strong className="text-chalk font-mono">{pStats.bestCheckout || '-'}</strong>
                              </div>
                              <div className="flex justify-between">
                                <span>180s:</span>
                                <strong className="text-chalk font-mono">{pStats.count180}</strong>
                              </div>
                              <div className="flex justify-between">
                                <span>{isFi ? 'Heitetyt tikat:' : 'Total darts:'}</span>
                                <strong className="text-chalk font-mono">{pStats.totalDarts}</strong>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Leg details */}
                    <div className="space-y-1.5">
                      <h4 className="eyebrow">
                        {isFi ? 'Legikohtaiset tulokset' : 'Legs Breakdown'}
                      </h4>
                      {match.completedLegs.map((leg) => {
                        const legWinner = match.players.find((p) => p.id === leg.winnerPlayerId);
                        return (
                          <div
                            key={leg.legIndex}
                            className="flex items-center justify-between text-xs bg-panel/80 px-3.5 py-2.5 rounded-lg border border-line"
                          >
                            <span className="font-medium text-stone-300">
                              Leg #{leg.legIndex}
                            </span>
                            <span className="text-accent font-medium">
                              {legWinner ? `${legWinner.name} ${isFi ? 'voitti' : 'won'}` : '-'}
                            </span>
                            <span className="text-stone-500 font-mono">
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
