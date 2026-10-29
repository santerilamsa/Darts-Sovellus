import React from 'react';
import { MatchState, PlayerStats, UserProfile } from '../../types/darts';
import { getSkillLevel } from '../../engine/scoring';
import { DartboardSVG } from '../dartboard/DartboardSVG';
import {
  Play,
  RotateCcw,
  Trophy,
  Target,
  Flame,
  Award,
  TrendingUp,
  History,
  Calendar,
  Sparkles,
  ChevronRight
} from 'lucide-react';

interface DashboardViewProps {
  profile: UserProfile;
  stats: PlayerStats;
  activeMatch: MatchState | null;
  recentMatches: MatchState[];
  onStartNewGame: () => void;
  onResumeGame: () => void;
  onNavigate: (page: string) => void;
  language?: 'fi' | 'en';
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  stats,
  activeMatch,
  recentMatches,
  onStartNewGame,
  onResumeGame,
  onNavigate,
  language = 'fi'
}) => {
  const isFi = language === 'fi';
  const skill = getSkillLevel(stats.threeDartAvg);
  const winRate = stats.matchesPlayed > 0
    ? Math.round((stats.matchesWon / stats.matchesPlayed) * 100)
    : 0;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 pb-16">
      {/* Hero Welcome & Quick Action Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-zinc-900 via-zinc-900/95 to-zinc-950 border border-zinc-800 p-6 md:p-8 shadow-2xl">
        {/* Glow backdrop */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Darts Pro Live
              </span>
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${skill.color}`}>
                {isFi ? skill.titleFi : skill.titleEn}
              </span>
            </div>

            <h1 className="text-2xl md:text-4xl font-black text-white tracking-tight">
              {isFi ? 'Tervetuloa,' : 'Welcome back,'}{' '}
              <span className="text-emerald-400">{profile.nickname || profile.firstName}</span>
            </h1>
            <p className="text-xs md:text-sm text-zinc-400 max-w-md">
              {isFi
                ? 'Seuraa heittojasi, paranna tuplaosumia ja hallitse otteluita ammattilaistason tulostaululla.'
                : 'Track throws, master checkouts, and compete with professional accuracy.'}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
            {activeMatch && !activeMatch.isFinished && (
              <button
                type="button"
                onClick={onResumeGame}
                className="flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl font-black text-sm bg-amber-500 hover:bg-amber-400 text-zinc-950 active:scale-98 transition-all shadow-lg shadow-amber-500/20"
              >
                <RotateCcw className="w-4 h-4" />
                {isFi ? 'Jatka peliä' : 'Continue Match'}
              </button>
            )}

            <button
              type="button"
              onClick={onStartNewGame}
              className="flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl font-black text-sm bg-emerald-500 hover:bg-emerald-400 text-zinc-950 active:scale-98 transition-all shadow-lg shadow-emerald-500/25"
            >
              <Play className="w-4 h-4 fill-zinc-950" />
              {isFi ? 'Uusi ottelu' : 'New Match'}
            </button>
          </div>
        </div>
      </div>

      {/* Primary Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        {/* 3-Dart Average */}
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-zinc-400 mb-2">
            <span className="text-xs font-semibold">{isFi ? '3 tikan ka' : '3-Dart Avg'}</span>
            <Flame className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <div className="text-2xl md:text-3xl font-black font-mono text-white">
              {stats.threeDartAvg || '0.00'}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {isFi ? '1. yhdeksän tikkaa:' : 'First 9 avg:'} {stats.first9Avg || '0.00'}
            </div>
          </div>
        </div>

        {/* Win Rate */}
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-zinc-400 mb-2">
            <span className="text-xs font-semibold">{isFi ? 'Voittoprosentti' : 'Win Rate'}</span>
            <Trophy className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <div className="text-2xl md:text-3xl font-black font-mono text-white">
              {winRate}%
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {stats.matchesWon} / {stats.matchesPlayed} {isFi ? 'voittoa' : 'won'}
            </div>
          </div>
        </div>

        {/* Checkout Percentage */}
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-zinc-400 mb-2">
            <span className="text-xs font-semibold">{isFi ? 'Checkout-%' : 'Checkout %'}</span>
            <Target className="w-4 h-4 text-blue-400" />
          </div>
          <div>
            <div className="text-2xl md:text-3xl font-black font-mono text-white">
              {stats.checkoutPercentage}%
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {isFi ? 'Paras:' : 'Best:'} {stats.bestCheckout ? `${stats.bestCheckout} pts` : '-'}
            </div>
          </div>
        </div>

        {/* 180s and High Scores */}
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4 flex flex-col justify-between shadow-md">
          <div className="flex items-center justify-between text-zinc-400 mb-2">
            <span className="text-xs font-semibold">{isFi ? '180-heitot' : '180s Hit'}</span>
            <Award className="w-4 h-4 text-red-400" />
          </div>
          <div>
            <div className="text-2xl md:text-3xl font-black font-mono text-white">
              {stats.count180}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {stats.count140Plus} {isFi ? 'kpl 140+' : 'times 140+'}
            </div>
          </div>
        </div>
      </div>

      {/* Two-Column Layout: Visual Board & Recent Matches */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Visual Dartboard Teaser Card */}
        <div className="lg:col-span-1 bg-zinc-900/80 border border-zinc-800 rounded-3xl p-5 flex flex-col items-center justify-between shadow-xl">
          <div className="w-full flex items-center justify-between mb-2">
            <span className="text-xs font-black uppercase tracking-wider text-zinc-300">
              {isFi ? 'Tikkataulu & Lämpökartta' : 'Board & Heatmap'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('heatmap')}
              className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-0.5 font-bold"
            >
              {isFi ? 'Avaa' : 'View'} <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="w-full max-w-[220px] aspect-square my-2">
            <DartboardSVG
              interactive={false}
              heatmapHits={stats.sectorHits}
              size="100%"
            />
          </div>

          <div className="w-full text-center text-xs text-zinc-400 pt-2 border-t border-zinc-800/80">
            {stats.totalDarts > 0 ? (
              <span>
                {stats.totalDarts} {isFi ? 'rekisteröityä tikkaa' : 'registered darts'}
              </span>
            ) : (
              <span>{isFi ? 'Ei heittoja vielä tallennettuna' : 'No throws recorded yet'}</span>
            )}
          </div>
        </div>

        {/* Recent Matches List */}
        <div className="lg:col-span-2 bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-black text-white uppercase tracking-wider">
                  {isFi ? 'Viimeisimmät ottelut' : 'Recent Matches'}
                </h3>
              </div>
              {recentMatches.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="text-xs text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-0.5"
                >
                  {isFi ? 'Kaikki ottelut' : 'All matches'} <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {recentMatches.length === 0 ? (
              <div className="py-12 text-center text-zinc-500 space-y-2">
                <Target className="w-10 h-10 mx-auto text-zinc-600 mb-2 opacity-50" />
                <p className="text-sm font-bold text-zinc-300">
                  {isFi ? 'Ei vielä pelattuja otteluita' : 'No matches played yet'}
                </p>
                <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                  {isFi
                    ? 'Aloita nopea harjoitusottelu tai pelaa ystävää vastaan tallentaaksesi tilastoja.'
                    : 'Start a practice match or play with a friend to record your statistics.'}
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onStartNewGame}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-zinc-800 hover:bg-zinc-700 text-white transition-colors"
                  >
                    {isFi ? 'Aloita peli nyt' : 'Start game now'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentMatches.slice(0, 4).map((match) => {
                  const winner = match.players.find((p) => p.id === match.winnerPlayerId);
                  const isUserWinner = match.winnerPlayerId === profile.id;
                  const dateStr = new Date(match.createdAt).toLocaleDateString(
                    isFi ? 'fi-FI' : 'en-US',
                    { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }
                  );

                  return (
                    <div
                      key={match.id}
                      className="bg-zinc-950/60 border border-zinc-800/80 rounded-2xl p-3.5 flex items-center justify-between hover:border-zinc-700 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs ${
                            isUserWinner
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {match.mode}
                        </div>
                        <div>
                          <div className="text-sm font-black text-white flex items-center gap-2">
                            <span>
                              {match.players.map((p) => p.name).join(' vs ')}
                            </span>
                            {winner && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-zinc-800 text-emerald-400">
                                {winner.name} {isFi ? 'voitti' : 'won'}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-zinc-500 flex items-center gap-2 mt-0.5">
                            <Calendar className="w-3 h-3" />
                            <span>{dateStr}</span>
                            <span>•</span>
                            <span>{match.finishRule === 'double_out' ? 'Double Out' : 'Straight Out'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-xs text-zinc-400 block font-mono">
                          {match.completedLegs.length} {isFi ? 'legiä' : 'legs'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
