import React, { useState } from 'react';
import { MatchState, Player, PlayerStats } from '../../types/darts';
import { aggregatePlayerStats, getSkillLevel } from '../../engine/scoring';
import { Trophy } from 'lucide-react';

interface LeaderboardViewProps {
  matches: MatchState[];
  players: Player[];
  language?: 'fi' | 'en';
  // [AI] Käyttäjän asettama tulostaulun koko (montako pelaajaa näytetään).
  leaderboardSize?: number;
}

type TabType = 'average' | 'wins' | 'checkout' | 'max180';

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  matches,
  players,
  language = 'fi',
  leaderboardSize = 10 // [AI]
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
      <div className="bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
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
        <div className="flex items-center gap-1.5 bg-[#182030] p-1.5 rounded-2xl border border-[#222E44] flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('average')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all min-h-[40px] ${
              activeTab === 'average'
                ? 'bg-[#00C896] text-[#090B0F] shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {isFi ? 'Keskiarvo' : 'Average'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('wins')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all min-h-[40px] ${
              activeTab === 'wins'
                ? 'bg-[#00C896] text-[#090B0F] shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {isFi ? 'Voitot' : 'Wins'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('checkout')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all min-h-[40px] ${
              activeTab === 'checkout'
                ? 'bg-[#00C896] text-[#090B0F] shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Checkout %
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('max180')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all min-h-[40px] ${
              activeTab === 'max180'
                ? 'bg-[#00C896] text-[#090B0F] shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            180s
          </button>
        </div>
      </div>

      {/* Leaderboard Table / Cards */}
      <div className="bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl">
        <div className="space-y-3">
          {sortedStats.slice(0, leaderboardSize).map((item, idx) => { // [AI] rajattu admin-asetuksella
            const skill = getSkillLevel(item.threeDartAvg);
            const isFirst = idx === 0;
            const isSecond = idx === 1;
            const isThird = idx === 2;

            let rankBadge = (
              <span className="w-8 h-8 rounded-xl bg-[#182030] text-zinc-400 font-mono font-black text-xs flex items-center justify-center border border-[#222E44]">
                #{idx + 1}
              </span>
            );

            if (isFirst) {
              rankBadge = (
                <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-300 border border-amber-400/40 flex items-center justify-center font-bold text-sm">
                  🥇
                </div>
              );
            } else if (isSecond) {
              rankBadge = (
                <div className="w-8 h-8 rounded-xl bg-slate-400/20 text-slate-300 border border-slate-400/40 flex items-center justify-center font-bold text-sm">
                  🥈
                </div>
              );
            } else if (isThird) {
              rankBadge = (
                <div className="w-8 h-8 rounded-xl bg-amber-700/20 text-amber-500 border border-amber-700/40 flex items-center justify-center font-bold text-sm">
                  🥉
                </div>
              );
            }

            return (
              <div
                key={item.playerId}
                className={`p-4 rounded-2xl border flex items-center justify-between transition-all ${
                  isFirst
                    ? 'bg-gradient-to-r from-amber-500/10 via-[#131A28] to-[#111622] border-amber-500/30'
                    : 'bg-[#0D121B] border-[#1A2335]'
                }`}
              >
                <div className="flex items-center gap-3">
                  {rankBadge}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-black text-white">
                        {item.playerName}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${skill.color}`}>
                        {isFi ? skill.titleFi : skill.titleEn}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-400 flex items-center gap-3 mt-0.5">
                      <span>{item.matchesPlayed} {isFi ? 'ottelua' : 'matches'}</span>
                      <span>•</span>
                      <span>{item.matchesWon} {isFi ? 'voittoa' : 'won'}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  {activeTab === 'average' && (
                    <div>
                      <div className="text-2xl font-black font-mono text-[#00C896]">
                        {item.threeDartAvg}
                      </div>
                      <div className="text-[10px] text-zinc-400 font-bold">3 tikan ka</div>
                    </div>
                  )}
                  {activeTab === 'wins' && (
                    <div>
                      <div className="text-2xl font-black font-mono text-amber-400">
                        {item.matchesWon}
                      </div>
                      <div className="text-[10px] text-zinc-400 font-bold">{isFi ? 'Voittoa' : 'Wins'}</div>
                    </div>
                  )}
                  {activeTab === 'checkout' && (
                    <div>
                      <div className="text-2xl font-black font-mono text-[#00C896]">
                        {item.checkoutPercentage}%
                      </div>
                      <div className="text-[10px] text-zinc-400 font-bold">{item.checkoutSuccesses}/{item.checkoutAttempts}</div>
                    </div>
                  )}
                  {activeTab === 'max180' && (
                    <div>
                      <div className="text-2xl font-black font-mono text-red-400">
                        {item.count180}
                      </div>
                      <div className="text-[10px] text-zinc-400 font-bold">180s</div>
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
