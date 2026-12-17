/** @file Displays the player overview and shortcuts to recent or active games. Code provenance requires author verification. */

import React from 'react';
import { MatchState, PlayerStats, UserProfile } from '../../types/darts';
import { finishRuleLabel, startRuleLabel } from '../../engine/scoring';
import { getSkillLevel } from '../../engine/playerStats';
import { DartboardSVG } from '../dartboard/DartboardSVG';
import { AnimatedNumber } from './AnimatedNumber';
import { HeroBoard } from './HeroBoard';
import {
  Play,
  RotateCcw,
  Trophy,
  Target,
  Flame,
  Award,
  History,
  Calendar,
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
  // Annettu vain vierastilassa tyhjällä historialla: lataa keksityn esimerkkidatan.
  onLoadDemo?: () => void;
}

/** Displays the player overview and shortcuts to recent or active games.  @remarks Code provenance requires author verification. */
export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  stats,
  activeMatch,
  recentMatches,
  onStartNewGame,
  onResumeGame,
  onNavigate,
  language = 'fi',
  onLoadDemo
}) => {
  const isFi = language === 'fi';
  const skill = getSkillLevel(stats.threeDartAvg);

  const hasUnfinishedGame = activeMatch && !activeMatch.isFinished;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-7 pb-16 stagger">
      {/* Hero Welcome & Quick Action Card */}
      <div className="relative overflow-hidden rounded-2xl border border-line bg-panel ring-gradient p-6 sm:p-9">
        <div className="absolute -top-24 -left-16 w-72 h-72 rounded-full bg-accent/25 blur-[90px] pointer-events-none" aria-hidden="true" />
        <div className="absolute -bottom-28 right-24 w-64 h-64 rounded-full bg-signal/20 blur-[90px] pointer-events-none" aria-hidden="true" />
        <HeroBoard />
        <div className="relative flex flex-col md:flex-row items-start md:items-end justify-between gap-6">
          <div className="space-y-3 min-w-0 max-w-full">
            <div className="eyebrow flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-accent shadow-[0_0_10px_2px_var(--color-accent)]" />
              {new Date().toLocaleDateString(isFi ? 'fi-FI' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
            </div>
            <h1 className="text-3xl sm:text-5xl font-display font-bold uppercase text-chalk leading-[0.95] break-words">
              {isFi ? 'Hei' : 'Hi'}, {profile.nickname || profile.firstName}
            </h1>
            <p className="text-sm text-stone-400">
              {isFi ? 'Taso:' : 'Level:'}{' '}
              <span className="text-stone-200">{isFi ? skill.titleFi : skill.titleEn}</span>
              {stats.totalDarts > 0 && (
                <>
                  <span className="mx-2 text-stone-600">/</span>
                  {isFi ? 'keskiarvo' : 'average'}{' '}
                  <span className="text-stone-200">{stats.threeDartAvg}</span>
                </>
              )}
            </p>
          </div>

          {/* Hero Action Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto shrink-0">
            {hasUnfinishedGame && (
              <button
                type="button"
                onClick={onResumeGame}
                className="flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg font-medium text-sm border border-line-strong bg-raised/60 backdrop-blur text-chalk hover:bg-raised-2 hover:border-accent/50 active:scale-98 transition-all min-h-[46px]"
              >
                <RotateCcw className="w-4 h-4 stroke-2" />
                <span>{isFi ? 'Jatka peliä' : 'Continue Match'}</span>
                <span className="text-xs text-stone-400">
                  {activeMatch.mode}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onStartNewGame}
              className="sheen flex items-center justify-center gap-2.5 px-6 py-3 rounded-lg font-semibold text-sm bg-chalk hover:bg-chalk-hi text-ink active:scale-98 transition-all min-h-[46px]"
            >
              <Play className="w-4 h-4 fill-ink" />
              <span>{isFi ? 'Uusi ottelu' : 'New Match'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Primary 4 Key Statistics Cards */}
      <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <h2 className="eyebrow">
            {isFi ? 'Avaintilastot' : 'Key Metrics'}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('stats')}
            className="text-xs font-medium text-accent hover:text-accent-hi flex items-center gap-1 transition-colors"
          >
            {isFi ? 'Kaikki tilastot' : 'View all'}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* 3-Dart Average */}
          <div className="group relative overflow-hidden bg-panel border border-line rounded-xl p-4 sm:p-5 flex flex-col justify-between transition-all duration-300 hover:-translate-y-0.5 hover:border-line-strong">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent opacity-40 group-hover:opacity-100 transition-opacity" />
            <div className="flex items-center justify-between text-stone-400 mb-2">
              <span className="eyebrow">{isFi ? '3 tikan ka' : '3-Dart Avg'}</span>
            </div>
            <div>
              <div className="text-4xl sm:text-5xl font-display font-bold text-chalk leading-none mt-1">
                <AnimatedNumber value={stats.threeDartAvg || '0.00'} />
              </div>
              <div className="text-xs text-stone-500 mt-2">
                {isFi ? 'Ensimmäiset 9:' : 'First 9 avg:'}{' '}
                <span className="font-mono text-stone-300 font-semibold">
                  {stats.first9Avg || '0.00'}
                </span>
              </div>
            </div>
          </div>

          {/* Win Rate */}
          <div className="group relative overflow-hidden bg-panel border border-line rounded-xl p-4 sm:p-5 flex flex-col justify-between transition-all duration-300 hover:-translate-y-0.5 hover:border-line-strong">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent opacity-40 group-hover:opacity-100 transition-opacity" />
            <div className="flex items-center justify-between text-stone-400 mb-2">
              <span className="eyebrow">{isFi ? 'Voittoprosentti' : 'Win Rate'}</span>
            </div>
            <div>
              <div className="text-4xl sm:text-5xl font-display font-bold text-chalk leading-none mt-1">
                <AnimatedNumber value={`${stats.winPercentage}%`} />
              </div>
              <div className="text-xs text-stone-500 mt-2">
                <span className="font-mono text-stone-300 font-semibold">{stats.matchesWon}</span> /{' '}
                <span className="font-mono text-stone-300">{stats.competitiveMatchesPlayed}</span>{' '}
                {isFi ? 'ottelua voitettu' : 'won'}
              </div>
            </div>
          </div>

          {/* Checkout Percentage */}
          <div className="group relative overflow-hidden bg-panel border border-line rounded-xl p-4 sm:p-5 flex flex-col justify-between transition-all duration-300 hover:-translate-y-0.5 hover:border-line-strong">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent opacity-40 group-hover:opacity-100 transition-opacity" />
            <div className="flex items-center justify-between text-stone-400 mb-2">
              <span className="eyebrow">{isFi ? 'Checkout-%' : 'Checkout %'}</span>
            </div>
            <div>
              <div className="text-4xl sm:text-5xl font-display font-bold text-chalk leading-none mt-1">
                <AnimatedNumber value={`${stats.checkoutPercentage}%`} />
              </div>
              <div className="text-xs text-stone-500 mt-2">
                {isFi ? 'Korkein lopetus:' : 'High checkout:'}{' '}
                <span className="font-mono text-stone-300 font-semibold">
                  {stats.bestCheckout ? `${stats.bestCheckout} pts` : '-'}
                </span>
              </div>
            </div>
          </div>

          {/* 180s */}
          <div className="group relative overflow-hidden bg-panel border border-line rounded-xl p-4 sm:p-5 flex flex-col justify-between transition-all duration-300 hover:-translate-y-0.5 hover:border-line-strong">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent opacity-40 group-hover:opacity-100 transition-opacity" />
            <div className="flex items-center justify-between text-stone-400 mb-2">
              <span className="eyebrow">{isFi ? '180-heitot' : '180s Hit'}</span>
            </div>
            <div>
              <div className="text-4xl sm:text-5xl font-display font-bold text-chalk leading-none mt-1">
                <AnimatedNumber value={stats.count180} />
              </div>
              <div className="text-xs text-stone-500 mt-2">
                <span className="font-mono text-stone-300 font-semibold">{stats.count140Plus}</span>{' '}
                {isFi ? 'kpl 140+ sarjoja' : 'sets 140+'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Two-Column Section: Visual Board & Compact Recent Matches */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Visual Dartboard Teaser Card */}
        <div className="lg:col-span-1 bg-panel border border-line rounded-2xl p-5 flex flex-col items-center justify-between">
          <div className="w-full flex items-center justify-between mb-3 px-1">
            <span className="eyebrow">
              {isFi ? 'Tikkataulu & Osumat' : 'Board & Hits'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('heatmap')}
              className="text-xs text-accent hover:text-accent-hi flex items-center gap-0.5 font-medium transition-colors"
            >
              {isFi ? 'Lämpökartta' : 'Heatmap'} <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="w-full max-w-[220px] aspect-square my-2">
            <DartboardSVG interactive={false} heatmapHits={stats.sectorHits} size="100%" />
          </div>

          <div className="w-full text-center text-xs text-stone-400 pt-3 border-t border-line">
            {stats.totalDarts > 0 ? (
              <span>
                <strong className="text-chalk font-mono">{stats.totalDarts}</strong>{' '}
                {isFi ? 'rekisteröityä heittoa' : 'registered darts'}
              </span>
            ) : (
              <span>{isFi ? 'Ei heittoja vielä tallennettuna' : 'No throws recorded yet'}</span>
            )}
          </div>
        </div>

        {/* Compact Recent Matches List */}
        <div className="lg:col-span-2 bg-panel border border-line rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <h3 className="eyebrow">
                  {isFi ? 'Viimeisimmät ottelut' : 'Recent Matches'}
                </h3>
              </div>
              {recentMatches.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="text-xs text-accent hover:text-accent-hi font-medium flex items-center gap-0.5 transition-colors"
                >
                  {isFi ? 'Kaikki ottelut' : 'All matches'} <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {recentMatches.length === 0 ? (
              <div className="py-10 text-center text-stone-500 space-y-3">
                <div className="w-12 h-12 rounded-lg bg-raised flex items-center justify-center mx-auto text-stone-500">
                  <Target className="w-6 h-6 stroke-[1.5]" />
                </div>
                <div>
                  <p className="text-sm font-medium text-stone-200">
                    {isFi ? 'Ei vielä pelattuja otteluita' : 'No matches played yet'}
                  </p>
                  <p className="text-xs text-stone-400 max-w-sm mx-auto mt-1">
                    {isFi
                      ? 'Aloita nopea ottelu tai harjoittele ystävää vastaan tallentaaksesi tuloksia.'
                      : 'Start a quick match to record your scores and elevate your average.'}
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onStartNewGame}
                    className="px-5 py-2.5 rounded-lg text-xs font-semibold bg-chalk hover:bg-chalk-hi text-ink transition-colors"
                  >
                    {isFi ? 'Aloita peli nyt' : 'Start game now'}
                  </button>
                  {onLoadDemo && (
                    <button
                      type="button"
                      onClick={onLoadDemo}
                      className="ml-2 px-5 py-2.5 rounded-lg text-xs font-semibold border border-line text-stone-200 hover:bg-raised transition-colors"
                    >
                      {isFi ? 'Kokeile esimerkkidatalla' : 'Try with sample data'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="">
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
                      className="border-b border-line last:border-0 py-3 flex items-center justify-between transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-lg flex items-center justify-center font-semibold text-xs font-mono shrink-0 ${
                            isUserWinner
                              ? 'bg-accent/15 text-accent border border-accent/30'
                              : 'bg-raised text-stone-400 border border-line'
                          }`}
                        >
                          {match.mode}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-chalk flex flex-wrap items-center gap-2">
                            <span className="break-all">{match.players.map((p) => p.name).join(' vs ')}</span>
                            {winner && (
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                                  isUserWinner
                                    ? 'bg-accent/20 text-accent'
                                    : 'bg-stone-800 text-stone-300'
                                }`}
                              >
                                {winner.name} {isFi ? 'voitti' : 'won'}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-stone-400 flex items-center gap-2 mt-0.5">
                            <Calendar className="w-3 h-3 text-stone-400" />
                            <span>{dateStr}</span>
                            <span>•</span>
                            <span>
                              {match.startRule === 'double_in' || match.startRule === 'master_in' ? `${startRuleLabel(match.startRule)} • ` : ''}
                              {finishRuleLabel(match.finishRule)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-xs text-stone-400 block font-mono">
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
