/** @file Ranks player statistics by the selected performance measure. Code provenance requires author verification. */

import React, { useState } from 'react';
import { MatchState, Player } from '../../types/darts';
import { aggregatePlayerStats, getSkillLevel } from '../../engine/playerStats';
import { LeaderboardEntry, LeaderboardRow, mergeLeaderboardRows } from '../../engine/leaderboard';
import { Trophy } from 'lucide-react';
import { GameMode } from '../../types/darts';
import { LEADERBOARD_MODE_OPTIONS, ModeFilter } from '../stats/ModeFilter';

interface LeaderboardViewProps {
  matches: MatchState[];
  players: Player[];
  language?: 'fi' | 'en';
  // [A] Käyttäjän asettama tulostaulun koko (montako pelaajaa näytetään).
  leaderboardSize?: number;
  // [AI] Pelimuoto (501 / 301 / 101); App rajaa ottelut valintaan.
  mode?: GameMode;
  onModeChange?: (mode: GameMode) => void;
  // [AI] Muiden pelaajien julkiset yhteenvedot (leaderboardStats) ja oma tunnus.
  remoteEntries?: LeaderboardEntry[];
  selfId?: string | null;
  // [AI] Muiden tulosten latauksen tila; virhe näytetään käyttäjälle ja haun voi yrittää uudelleen.
  remoteStatus?: 'idle' | 'loading' | 'ready' | 'error';
  onRetryRemote?: () => void;
}

type TabType = 'average' | 'wins' | 'checkout' | 'max180';

/** Ranks player statistics by the selected performance measure.  @remarks Code provenance requires author verification. */
export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  matches,
  players,
  language = 'fi',
  leaderboardSize = 10, // [A]
  mode = 501,
  onModeChange,
  remoteEntries = [],
  selfId = null,
  remoteStatus = 'idle',
  onRetryRemote
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('average');
  const isFi = language === 'fi';

  // Paikalliset pelaajat lasketaan omasta historiasta, muut pelaajat tulevat pilven yhteenvedoista.
  const localRows: LeaderboardRow[] = players.map((p) => aggregatePlayerStats(matches, p.id, p.name));
  const playerStatsList: LeaderboardRow[] = mergeLeaderboardRows(localRows, remoteEntries, mode, selfId);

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
      <div className="bg-panel border border-line rounded-xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              {isFi ? 'Rankingit' : 'Rankings'}
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl break-words font-display font-bold uppercase text-chalk leading-none">
            {isFi ? 'Tulostaulu & Parhaat' : 'Leaderboard'}
          </h1>
          <p className="text-xs text-stone-400 mt-1">
            {isFi
              ? 'Pelaajien keskinäiset tilastot ja parhaat saavutukset.'
              : 'Player rankings and top achievements based on recorded games.'}
          </p>
        </div>

        <div className="flex flex-col items-start md:items-end gap-3">
          {onModeChange && (
            <ModeFilter mode={mode} onChange={onModeChange} options={LEADERBOARD_MODE_OPTIONS} language={language} />
          )}
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 bg-raised p-1.5 rounded-lg border border-line-strong flex-wrap">
            <button
              type="button"
              onClick={() => setActiveTab('average')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all min-h-[40px] ${
                activeTab === 'average'
                  ? 'bg-chalk text-ink shadow-sm'
                  : 'text-stone-400 hover:text-chalk'
              }`}
            >
              {isFi ? 'Keskiarvo' : 'Average'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('wins')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all min-h-[40px] ${
                activeTab === 'wins'
                  ? 'bg-chalk text-ink shadow-sm'
                  : 'text-stone-400 hover:text-chalk'
              }`}
            >
              {isFi ? 'Voitot' : 'Wins'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('checkout')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all min-h-[40px] ${
                activeTab === 'checkout'
                  ? 'bg-chalk text-ink shadow-sm'
                  : 'text-stone-400 hover:text-chalk'
              }`}
            >
              Checkout %
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('max180')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all min-h-[40px] ${
                activeTab === 'max180'
                  ? 'bg-chalk text-ink shadow-sm'
                  : 'text-stone-400 hover:text-chalk'
              }`}
            >
              180s
            </button>
          </div>
        </div>
      </div>

      {/* Leaderboard Table / Cards */}
      <div className="bg-panel border border-line rounded-xl p-6">
        {remoteStatus === 'error' && (
          <div
            role="alert"
            data-testid="leaderboard-error"
            className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300 flex flex-wrap items-center justify-between gap-3"
          >
            <span>
              {isFi
                ? 'Muiden pelaajien tuloksia ei saatu ladattua. Näytetään vain omat tulokset. Tarkista verkkoyhteys ja yritä uudelleen.'
                : "Other players' results could not be loaded. Showing only your own results. Check your connection and try again."}
            </span>
            {onRetryRemote && (
              <button
                type="button"
                onClick={onRetryRemote}
                className="px-3 py-2 rounded-lg bg-raised border border-line-strong text-stone-200 hover:text-chalk min-h-[40px]"
              >
                {isFi ? 'Yritä uudelleen' : 'Try again'}
              </button>
            )}
          </div>
        )}
        {remoteStatus === 'loading' && (
          <div className="mb-4 text-xs text-stone-400" role="status">
            {isFi ? 'Ladataan muiden pelaajien tuloksia…' : "Loading other players' results…"}
          </div>
        )}
        <div className="space-y-3">
          {sortedStats.slice(0, leaderboardSize).map((item, idx) => { // [A] rajattu admin-asetuksella
            const skill = getSkillLevel(item.threeDartAvg);
            const isFirst = idx === 0;
            const isSecond = idx === 1;
            const isThird = idx === 2;

            let rankBadge = (
              <span className="w-8 h-8 rounded-lg bg-raised text-stone-400 font-mono font-semibold text-xs flex items-center justify-center border border-line-strong">
                #{idx + 1}
              </span>
            );

            if (isFirst) {
              rankBadge = (
                <div className="w-8 h-8 rounded-lg bg-amber-400/20 text-amber-300 border border-amber-400/40 flex items-center justify-center font-medium text-sm">
                  🥇
                </div>
              );
            } else if (isSecond) {
              rankBadge = (
                <div className="w-8 h-8 rounded-lg bg-slate-400/20 text-slate-300 border border-slate-400/40 flex items-center justify-center font-medium text-sm">
                  🥈
                </div>
              );
            } else if (isThird) {
              rankBadge = (
                <div className="w-8 h-8 rounded-lg bg-amber-700/20 text-amber-500 border border-amber-700/40 flex items-center justify-center font-medium text-sm">
                  🥉
                </div>
              );
            }

            return (
              <div
                key={item.playerId}
                className={`p-4 rounded-lg border flex items-center justify-between transition-all ${
                  isFirst
                    ? 'bg-raised border-line-strong'
                    : 'bg-sunk border-line'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {rankBadge}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-chalk break-all">
                        {item.playerName}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium border ${skill.color}`}>
                        {isFi ? skill.titleFi : skill.titleEn}
                      </span>
                    </div>
                    <div className="text-xs text-stone-400 flex items-center gap-3 mt-0.5">
                      <span>{item.matchesPlayed} {isFi ? 'ottelua' : 'matches'}</span>
                      <span>•</span>
                      <span>{item.matchesWon} {isFi ? 'voittoa' : 'won'}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  {activeTab === 'average' && (
                    <div>
                      <div className="text-2xl font-display font-bold text-chalk">
                        {item.threeDartAvg}
                      </div>
                      <div className="text-[10px] text-stone-400 font-medium">3 tikan ka</div>
                    </div>
                  )}
                  {activeTab === 'wins' && (
                    <div>
                      <div className="text-2xl font-display font-bold text-chalk">
                        {item.matchesWon}
                      </div>
                      <div className="text-[10px] text-stone-400 font-medium">{isFi ? 'Voittoa' : 'Wins'}</div>
                    </div>
                  )}
                  {activeTab === 'checkout' && (
                    <div>
                      <div className="text-2xl font-display font-bold text-chalk">
                        {item.checkoutPercentage}%
                      </div>
                      <div className="text-[10px] text-stone-400 font-medium">{item.checkoutSuccesses}/{item.checkoutAttempts}</div>
                    </div>
                  )}
                  {activeTab === 'max180' && (
                    <div>
                      <div className="text-2xl font-display font-bold text-red-400">
                        {item.count180}
                      </div>
                      <div className="text-[10px] text-stone-400 font-medium">180s</div>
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
