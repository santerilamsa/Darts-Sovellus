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
  History,
  Calendar,
  Sparkles,
  ChevronRight,
  TrendingUp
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
  const winRate =
    stats.matchesPlayed > 0
      ? Math.round((stats.matchesWon / stats.matchesPlayed) * 100)
      : 0;

  const hasUnfinishedGame = activeMatch && !activeMatch.isFinished;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-7 pb-16">
      {/* Hero Welcome & Quick Action Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#121824] via-[#0E141F] to-[#0A0E17] border border-[#1C263A] p-6 sm:p-8 md:p-9 shadow-2xl">
        {/* Soft Ambient Glow */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-[#00C896]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 w-64 h-64 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30 flex items-center gap-1.5 shadow-sm">
                <Sparkles className="w-3.5 h-3.5" />
                Darts Pro Live
              </span>
              <span className={`px-3 py-1 rounded-full text-xs font-bold border ${skill.color}`}>
                {isFi ? skill.titleFi : skill.titleEn}
              </span>
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-white tracking-tight">
                {isFi ? 'Tervetuloa,' : 'Welcome back,'}{' '}
                <span className="text-[#00C896]">
                  {profile.nickname || profile.firstName}
                </span>
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400 mt-1 max-w-lg leading-relaxed">
                {isFi
                  ? 'Ammattilaistason tulostaulu ja reaaliaikainen tilastoanalytiikka. Seuraa heittojasi ja hio tuplasi huippuiskuun.'
                  : 'Professional scoring system and real-time statistics. Master your checkouts and elevate your game.'}
              </p>
            </div>
          </div>

          {/* Hero Action Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto shrink-0">
            {hasUnfinishedGame && (
              <button
                type="button"
                onClick={onResumeGame}
                className="flex items-center justify-center gap-2.5 px-6 py-4 rounded-2xl font-black text-sm bg-amber-500 hover:bg-amber-400 text-zinc-950 active:scale-98 transition-all shadow-lg shadow-amber-500/20 min-h-[48px]"
              >
                <RotateCcw className="w-4 h-4 stroke-[2.5]" />
                <span>{isFi ? 'Jatka peliä' : 'Continue Match'}</span>
                <span className="text-[10px] bg-zinc-950/20 px-2 py-0.5 rounded-full font-bold">
                  {activeMatch.mode}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onStartNewGame}
              className="flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl font-black text-sm bg-[#00C896] hover:bg-[#00DFAB] text-[#090B0F] active:scale-98 transition-all shadow-lg shadow-[#00C896]/25 min-h-[48px]"
            >
              <Play className="w-4 h-4 fill-[#090B0F]" />
              <span>{isFi ? 'Uusi ottelu' : 'New Match'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Primary 4 Key Statistics Cards */}
      <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <h2 className="text-xs font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-[#00C896]" />
            {isFi ? 'Avaintilastot' : 'Key Metrics'}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('stats')}
            className="text-xs font-bold text-[#00C896] hover:text-[#00DFAB] flex items-center gap-1 transition-colors"
          >
            {isFi ? 'Kaikki tilastot' : 'View all'}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* 3-Dart Average */}
          <div className="bg-[#111622] hover:bg-[#141B2A] border border-[#1C263A] rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-colors shadow-sm">
            <div className="flex items-center justify-between text-zinc-400 mb-2">
              <span className="text-xs font-bold">{isFi ? '3 tikan ka' : '3-Dart Avg'}</span>
              <Flame className="w-4 h-4 text-[#00C896]" />
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-white">
                {stats.threeDartAvg || '0.00'}
              </div>
              <div className="text-[11px] text-zinc-400 mt-1">
                {isFi ? 'Ensimmäiset 9:' : 'First 9 avg:'}{' '}
                <span className="font-mono text-zinc-300 font-semibold">
                  {stats.first9Avg || '0.00'}
                </span>
              </div>
            </div>
          </div>

          {/* Win Rate */}
          <div className="bg-[#111622] hover:bg-[#141B2A] border border-[#1C263A] rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-colors shadow-sm">
            <div className="flex items-center justify-between text-zinc-400 mb-2">
              <span className="text-xs font-bold">{isFi ? 'Voittoprosentti' : 'Win Rate'}</span>
              <Trophy className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-white">
                {winRate}%
              </div>
              <div className="text-[11px] text-zinc-400 mt-1">
                <span className="font-mono text-zinc-300 font-semibold">{stats.matchesWon}</span> /{' '}
                <span className="font-mono text-zinc-300">{stats.matchesPlayed}</span>{' '}
                {isFi ? 'ottelua voitettu' : 'won'}
              </div>
            </div>
          </div>

          {/* Checkout Percentage */}
          <div className="bg-[#111622] hover:bg-[#141B2A] border border-[#1C263A] rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-colors shadow-sm">
            <div className="flex items-center justify-between text-zinc-400 mb-2">
              <span className="text-xs font-bold">{isFi ? 'Checkout-%' : 'Checkout %'}</span>
              <Target className="w-4 h-4 text-[#00C896]" />
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-white">
                {stats.checkoutPercentage}%
              </div>
              <div className="text-[11px] text-zinc-400 mt-1">
                {isFi ? 'Korkein lopetus:' : 'High checkout:'}{' '}
                <span className="font-mono text-zinc-300 font-semibold">
                  {stats.bestCheckout ? `${stats.bestCheckout} pts` : '-'}
                </span>
              </div>
            </div>
          </div>

          {/* 180s */}
          <div className="bg-[#111622] hover:bg-[#141B2A] border border-[#1C263A] rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-colors shadow-sm">
            <div className="flex items-center justify-between text-zinc-400 mb-2">
              <span className="text-xs font-bold">{isFi ? '180-heitot' : '180s Hit'}</span>
              <Award className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-white">
                {stats.count180}
              </div>
              <div className="text-[11px] text-zinc-400 mt-1">
                <span className="font-mono text-zinc-300 font-semibold">{stats.count140Plus}</span>{' '}
                {isFi ? 'kpl 140+ sarjoja' : 'sets 140+'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Two-Column Section: Visual Board & Compact Recent Matches */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Visual Dartboard Teaser Card */}
        <div className="lg:col-span-1 bg-[#111622] border border-[#1C263A] rounded-3xl p-5 flex flex-col items-center justify-between shadow-xl">
          <div className="w-full flex items-center justify-between mb-3 px-1">
            <span className="text-xs font-black uppercase tracking-wider text-zinc-300">
              {isFi ? 'Tikkataulu & Osumat' : 'Board & Hits'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('heatmap')}
              className="text-xs text-[#00C896] hover:text-[#00DFAB] flex items-center gap-0.5 font-bold transition-colors"
            >
              {isFi ? 'Lämpökartta' : 'Heatmap'} <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="w-full max-w-[220px] aspect-square my-2">
            <DartboardSVG interactive={false} heatmapHits={stats.sectorHits} size="100%" />
          </div>

          <div className="w-full text-center text-xs text-zinc-400 pt-3 border-t border-[#1C263A]">
            {stats.totalDarts > 0 ? (
              <span>
                <strong className="text-white font-mono">{stats.totalDarts}</strong>{' '}
                {isFi ? 'rekisteröityä tikkaa' : 'registered darts'}
              </span>
            ) : (
              <span>{isFi ? 'Ei heittoja vielä tallennettuna' : 'No throws recorded yet'}</span>
            )}
          </div>
        </div>

        {/* Compact Recent Matches List */}
        <div className="lg:col-span-2 bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#00C896]" />
                <h3 className="text-sm font-black text-white uppercase tracking-wider">
                  {isFi ? 'Viimeisimmät ottelut' : 'Recent Matches'}
                </h3>
              </div>
              {recentMatches.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="text-xs text-[#00C896] hover:text-[#00DFAB] font-bold flex items-center gap-0.5 transition-colors"
                >
                  {isFi ? 'Kaikki ottelut' : 'All matches'} <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {recentMatches.length === 0 ? (
              <div className="py-10 text-center text-zinc-500 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#161D2C] flex items-center justify-center mx-auto text-zinc-500">
                  <Target className="w-6 h-6 stroke-[1.5]" />
                </div>
                <div>
                  <p className="text-sm font-bold text-zinc-200">
                    {isFi ? 'Ei vielä pelattuja otteluita' : 'No matches played yet'}
                  </p>
                  <p className="text-xs text-zinc-400 max-w-sm mx-auto mt-1">
                    {isFi
                      ? 'Aloita nopea ottelu tai harjoittele ystävää vastaan tallentaaksesi tuloksia.'
                      : 'Start a quick match to record your scores and elevate your average.'}
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onStartNewGame}
                    className="px-5 py-2.5 rounded-xl text-xs font-black bg-[#00C896] hover:bg-[#00DFAB] text-[#090B0F] transition-colors"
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
                      className="bg-[#0D121B] border border-[#1A2335] hover:border-[#25324C] rounded-2xl p-3.5 flex items-center justify-between transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs font-mono shrink-0 ${
                            isUserWinner
                              ? 'bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30'
                              : 'bg-[#161E2E] text-zinc-400 border border-[#20293D]'
                          }`}
                        >
                          {match.mode}
                        </div>
                        <div>
                          <div className="text-sm font-black text-white flex flex-wrap items-center gap-2">
                            <span>{match.players.map((p) => p.name).join(' vs ')}</span>
                            {winner && (
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                                  isUserWinner
                                    ? 'bg-[#00C896]/20 text-[#00C896]'
                                    : 'bg-zinc-800 text-zinc-300'
                                }`}
                              >
                                {winner.name} {isFi ? 'voitti' : 'won'}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-zinc-400 flex items-center gap-2 mt-0.5">
                            <Calendar className="w-3 h-3 text-zinc-400" />
                            <span>{dateStr}</span>
                            <span>•</span>
                            <span>
                              {match.finishRule === 'double_out' ? 'Double Out' : 'Straight Out'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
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
