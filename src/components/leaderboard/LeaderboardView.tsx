import React, { useState } from 'react';
import { MatchState, Player, PlayerStats } from '../../types/darts';
import { aggregatePlayerStats, getSkillLevel } from '../../engine/scoring';
import { Trophy, Medal, Award, Flame, Target } from 'lucide-react';

interface LeaderboardViewProps {
  matches: MatchState[];
  players: Player[];
  language?: 'fi' | 'en';
}

type TabType = 'average' | 'wins' | 'checkout' | 'max180';

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  matches,
  players,
  language = 'fi'
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('average');
  const isFi = language === 'fi';

  // Compute stats for all players
  const playerStatsList: PlayerStats[] = players.map((p) =>
    aggregatePlayerStats(matches, p.id, p.name)
  );

  // Sort based on active tab
  const sortedStats = [...playerStatsList].sort((a, b) => {
    if (activeTab === 'average') return b.threeDartAvg - a.threeDartAvg;
    if (activeTab === 'wins') return b.matchesWon - a.matchesWon;
    if (activeTab === 'checkout') return b.checkoutPercentage - a.checkoutPercentage;
    if (activeTab === 'max180') return b.count180 - a.count180;
    return 0;
  });

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 pb-16">
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-black uppercase tracking-wider text-amber-400">
              {isFi ? 'Rankingit' : 'Rankings'}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-white">
            {isFi ? 'Tulostaulu & Parhaat' : 'Leaderboard'}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            {isFi
              ? 'Pelaajien keskinäiset tilastot ja parhaat saavutukset.'
              : 'Player rankings and top achievements based on recorded games.'}
          </p>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 bg-zinc-800/80 p-1 rounded-2xl border border-zinc-700">
          <button
            type="button"
            onClick={() => setActiveTab('average')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'average'
                ? 'bg-emerald-500 text-zinc-950 shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {isFi ? 'Keskiarvo' : 'Average'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('wins')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'wins'
                ? 'bg-emerald-500 text-zinc-950 shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {isFi ? 'Voitot' : 'Wins'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('checkout')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'checkout'
                ? 'bg-emerald-500 text-zinc-950 shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Checkout %
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('max180')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'max180'
                ? 'bg-emerald-500 text-zinc-950 shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            180s
          </button>
        </div>
      </div>

      {/* Leaderboard Table / Cards */}
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 shadow-xl">
        <div className="space-y-3">
          {sortedStats.map((item, idx) => {
            const skill = getSkillLevel(item.threeDartAvg);
            const isFirst = idx === 0;
            const isSecond = idx === 1;
            const isThird = idx === 2;

            let rankBadge = (
              <span className="w-7 h-7 rounded-full bg-zinc-800 text-zinc-400 font-mono font-bold text-xs flex items-center justify-center">
                #{idx + 1}
              </span>
            );

            if (isFirst) {
              rankBadge = (
                <div className="w-7 h-7 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/40 flex items-center justify-center font-bold text-xs">
                  🥇
                </div>
              );
            } else if (isSecond) {
              rankBadge = (
                <div className="w-7 h-7 rounded-full bg-slate-400/20 text-slate-300 border border-slate-400/40 flex items-center justify-center font-bold text-xs">
                  🥈
                </div>
              );
            } else if (isThird) {
              rankBadge = (
                <div className="w-7 h-7 rounded-full bg-amber-700/20 text-amber-500 border border-amber-700/40 flex items-center justify-center font-bold text-xs">
                  🥉
                </div>
              );
            }

            return (
              <div
                key={item.playerId}
                className={`p-4 rounded-2xl border flex items-center justify-between transition-all ${
                  isFirst
                    ? 'bg-gradient-to-r from-amber-500/10 via-zinc-900 to-zinc-900 border-amber-500/30'
                    : 'bg-zinc-950/60 border-zinc-800/80'
                }`}
              >
                <div className="flex items-center gap-3">
                  {rankBadge}
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-black text-white">
                        {item.playerName}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${skill.color}`}>
                        {isFi ? skill.titleFi : skill.titleEn}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-500 flex items-center gap-3 mt-0.5">
                      <span>{item.matchesPlayed} {isFi ? 'ottelua' : 'matches'}</span>
                      <span>•</span>
                      <span>{item.matchesWon} {isFi ? 'voittoa' : 'won'}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  {activeTab === 'average' && (
                    <div>
                      <div className="text-2xl font-black font-mono text-emerald-400">
                        {item.threeDartAvg}
                      </div>
                      <div className="text-[10px] text-zinc-400">3 tikan ka</div>
                    </div>
                  )}
                  {activeTab === 'wins' && (
                    <div>
                      <div className="text-2xl font-black font-mono text-amber-400">
                        {item.matchesWon}
                      </div>
                      <div className="text-[10px] text-zinc-400">{isFi ? 'Voittoa' : 'Wins'}</div>
                    </div>
                  )}
                  {activeTab === 'checkout' && (
                    <div>
                      <div className="text-2xl font-black font-mono text-blue-400">
                        {item.checkoutPercentage}%
                      </div>
                      <div className="text-[10px] text-zinc-400">{item.checkoutSuccesses}/{item.checkoutAttempts}</div>
                    </div>
                  )}
                  {activeTab === 'max180' && (
                    <div>
                      <div className="text-2xl font-black font-mono text-red-400">
                        {item.count180}
                      </div>
                      <div className="text-[10px] text-zinc-400">180s</div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
