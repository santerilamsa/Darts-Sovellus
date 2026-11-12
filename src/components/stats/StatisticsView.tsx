import React, { useState } from 'react';
import { MatchState, Player, PlayerStats } from '../../types/darts';
import { aggregatePlayerStats, getSkillLevel } from '../../engine/scoring';
import { ChartLengths } from '../../types/darts'; // [AI]
import { DEFAULT_CHART_LENGTHS } from '../../engine/settings'; // [AI]
import { LegTrendCharts } from './LegTrendCharts'; // [AI]
import {
  TrendingUp,
  BarChart2,
  Lightbulb
} from 'lucide-react';

interface StatisticsViewProps {
  matches: MatchState[];
  players: Player[];
  language?: 'fi' | 'en';
  // [AI] Käyttäjän asettamat kehitysgraafien pituudet (montako viimeisintä tulosta).
  chartLengths?: ChartLengths;
}

export const StatisticsView: React.FC<StatisticsViewProps> = ({
  matches,
  players,
  language = 'fi',
  chartLengths = DEFAULT_CHART_LENGTHS // [AI]
}) => {
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>(
    players[0]?.id || 'user_testaaja'
  );

  const isFi = language === 'fi';
  const selectedPlayer = players.find((p) => p.id === selectedPlayerId) || players[0];
  const stats: PlayerStats = aggregatePlayerStats(
    matches,
    selectedPlayerId,
    selectedPlayer?.name || 'Pelaaja'
  );

  const skill = getSkillLevel(stats.threeDartAvg);

  // Compute trend data: 3-dart average in chronological match order
  const matchAverages = matches
    .filter((m) => m.players.some((p) => p.id === selectedPlayerId))
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((m, idx) => {
      const pTurns = m.allTurns.filter((t) => t.playerId === selectedPlayerId);
      const totalDarts = pTurns.reduce((sum, t) => sum + t.darts.length, 0);
      const totalScore = pTurns.reduce(
        (sum, t) => sum + t.darts.reduce((dSum, d) => dSum + (d.isBust ? 0 : d.score), 0),
        0
      );
      const avg = totalDarts > 0 ? Number(((totalScore / totalDarts) * 3).toFixed(1)) : 0;
      return { matchIdx: idx + 1, avg, date: new Date(m.createdAt).toLocaleDateString() };
    });

  // Turn score distribution
  let countUnder60 = 0;
  let count60to99 = 0;
  let count100to139 = 0;
  let count140to179 = 0;
  let count180 = 0;

  matches.forEach((m) => {
    m.allTurns
      .filter((t) => t.playerId === selectedPlayerId)
      .forEach((t) => {
        const score = t.darts.reduce((sum, d) => sum + (d.isBust ? 0 : d.score), 0);
        if (score === 180) count180++;
        else if (score >= 140) count140to179++;
        else if (score >= 100) count100to139++;
        else if (score >= 60) count60to99++;
        else countUnder60++;
      });
  });

  const totalTurnsRecorded =
    countUnder60 + count60to99 + count100to139 + count140to179 + count180;

  // Training tips generator
  const getTrainingTips = () => {
    const tips: string[] = [];
    if (stats.threeDartAvg < 40) {
      tips.push(
        isFi
          ? 'Keskity heittorytmiin ja pidä kyynärpää vakaana tähdätessäsi 20-sektoriin.'
          : 'Focus on your release rhythm and keep your elbow steady when aiming at sector 20.'
      );
    } else if (stats.threeDartAvg < 60) {
      tips.push(
        isFi
          ? 'Harjoittele T20- ja T19-vaihtoa: jos ensimmäinen tikka tukkii T20, siirry heti T19-sektoriin.'
          : 'Practice switching: if your first dart blocks T20, switch smoothly to T19.'
      );
    }

    if (stats.checkoutPercentage < 20 && stats.checkoutAttempts > 3) {
      tips.push(
        isFi
          ? 'Priorisoi suosikkituplat: treenaa D16 (Topit), D20 ja D8 päivittäin 10 minuutin jaksoissa.'
          : 'Prioritize your pet doubles: drill D16, D20, and D8 for 10 minutes every session.'
      );
    } else if (stats.checkoutPercentage >= 35) {
      tips.push(
        isFi
          ? 'Erinomainen checkout-tarkkuus! Keskity nyt 100+ pisteen setup-reitteihin.'
          : 'Great checkout efficiency! Focus on 100+ point setup routes.'
      );
    }

    tips.push(
      isFi
        ? 'Muista 3 tikan sääntö: Älä koskaan jätä paritonta pistemäärää alle 40 pisteen.'
        : 'Rule of thumb: never leave an odd number when under 40 points.'
    );

    return tips;
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 pb-16">
      {/* Header and Player Selector */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-black uppercase tracking-wider text-[#00C896]">
              {isFi ? 'Suorituskyky' : 'Analytics'}
            </span>
            <span className={`text-xs px-2.5 py-0.5 rounded-full border font-bold ${skill.color}`}>
              {isFi ? skill.titleFi : skill.titleEn}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-white">
            {isFi ? 'Pelaajatilastot' : 'Player Statistics'}
          </h1>
        </div>

        {/* Player Selector Dropdown / Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          {players.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedPlayerId(p.id)}
              className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all min-h-[44px] ${
                selectedPlayerId === p.id
                  ? 'bg-[#00C896] text-[#090B0F] shadow-md ring-2 ring-[#00C896]'
                  : 'bg-[#182030] text-zinc-300 hover:bg-[#202B40]'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-[#111622] border border-[#1C263A] rounded-2xl p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-bold text-zinc-400 mb-1">
            {isFi ? '3 tikan keskiarvo' : '3-Dart Average'}
          </div>
          <div className="text-3xl font-black font-mono text-[#00C896]">
            {stats.threeDartAvg}
          </div>
          <div className="text-[11px] text-zinc-400 mt-1">
            1. 9 {isFi ? 'tikkaa' : 'darts'}: {stats.first9Avg}
          </div>
        </div>

        <div className="bg-[#111622] border border-[#1C263A] rounded-2xl p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-bold text-zinc-400 mb-1">
            {isFi ? 'Checkout-tehokkuus' : 'Checkout Efficiency'}
          </div>
          <div className="text-3xl font-black font-mono text-white">
            {stats.checkoutPercentage}%
          </div>
          <div className="text-[11px] text-zinc-400 mt-1">
            {stats.checkoutSuccesses} / {stats.checkoutAttempts} {isFi ? 'onnistui' : 'hit'}
          </div>
        </div>

        <div className="bg-[#111622] border border-[#1C263A] rounded-2xl p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-bold text-zinc-400 mb-1">
            {isFi ? 'Korkein vuoro' : 'Highest Turn'}
          </div>
          <div className="text-3xl font-black font-mono text-amber-400">
            {stats.highestTurn}
          </div>
          <div className="text-[11px] text-zinc-400 mt-1">
            {isFi ? 'Paras checkout:' : 'Best checkout:'} {stats.bestCheckout || '-'}
          </div>
        </div>

        <div className="bg-[#111622] border border-[#1C263A] rounded-2xl p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-bold text-zinc-400 mb-1">
            {isFi ? 'Tikkoja / legi' : 'Darts per Leg'}
          </div>
          <div className="text-3xl font-black font-mono text-white">
            {stats.averageDartsPerLeg || '-'}
          </div>
          <div className="text-[11px] text-zinc-400 mt-1">
            {stats.legsWon} {isFi ? 'voitettua legiä' : 'legs won'}
          </div>
        </div>
      </div>

      {/* Scoring Distribution & Milestones */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Scoring Distribution Bar chart */}
        <div className="bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl">
          <div className="flex items-center gap-2 mb-4">
            <BarChart2 className="w-4 h-4 text-[#00C896]" />
            <h3 className="text-sm font-black text-white uppercase tracking-wider">
              {isFi ? 'Vuoropisteiden jakauma' : 'Turn Score Distribution'}
            </h3>
          </div>

          {totalTurnsRecorded === 0 ? (
            <div className="py-10 text-center text-zinc-500 text-xs">
              {isFi ? 'Ei heitettyjä vuoroja vielä' : 'No turns recorded yet'}
            </div>
          ) : (
            <div className="space-y-3">
              {[
                { label: '180 (Maksimi)', count: count180, color: 'bg-red-500' },
                { label: '140 - 179', count: count140to179, color: 'bg-amber-500' },
                { label: '100 - 139', count: count100to139, color: 'bg-[#00C896]' },
                { label: '60 - 99', count: count60to99, color: 'bg-blue-500' },
                { label: '< 60', count: countUnder60, color: 'bg-zinc-600' }
              ].map((tier) => {
                const pct = Math.round((tier.count / totalTurnsRecorded) * 100);
                return (
                  <div key={tier.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-zinc-300">{tier.label}</span>
                      <span className="font-mono text-zinc-400">
                        {tier.count} kpl ({pct}%)
                      </span>
                    </div>
                    <div className="w-full bg-[#182030] rounded-full h-2.5 overflow-hidden">
                      <div
                        className={`${tier.color} h-full rounded-full transition-all duration-500`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Performance Trend Chart */}
        <div className="bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp className="w-4 h-4 text-[#00C896]" />
              <h3 className="text-sm font-black text-white uppercase tracking-wider">
                {isFi ? 'Keskiarvon kehitys otteluittain' : 'Average Trend by Match'}
              </h3>
            </div>

            {matchAverages.length < 2 ? (
              <div className="py-12 text-center text-zinc-500 text-xs space-y-1">
                <p>
                  {isFi
                    ? 'Pelaa vähintään 2 ottelua nähdäksesi kehityskäyrän.'
                    : 'Play at least 2 matches to view trend.'}
                </p>
              </div>
            ) : (
              <div className="h-44 flex items-end gap-2 pt-6 pb-2 px-2 border-b border-[#1C263A]">
                {matchAverages.slice(-8).map((m, idx) => {
                  const maxAvg = Math.max(...matchAverages.map((item) => item.avg), 60);
                  const heightPercent = Math.max(10, Math.round((m.avg / maxAvg) * 100));
                  return (
                    <div key={idx} className="flex-1 flex flex-col items-center gap-1 group relative">
                      <span className="text-[10px] font-mono text-zinc-400 font-bold opacity-0 group-hover:opacity-100 transition-opacity absolute -top-5">
                        {m.avg}
                      </span>
                      <div
                        className="w-full bg-[#00C896]/80 hover:bg-[#00C896] rounded-t-lg transition-all"
                        style={{ height: `${heightPercent}%` }}
                      />
                      <span className="text-[9px] text-zinc-400 font-mono">#{m.matchIdx}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Darts Training Tips */}
          <div className="mt-4 pt-4 border-t border-[#1C263A]">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-400 mb-2">
              <Lightbulb className="w-3.5 h-3.5" />
              <span>{isFi ? 'Valmentajan suositukset' : 'Coaching Recommendations'}</span>
            </div>
            <ul className="space-y-1.5 text-xs text-zinc-400">
              {getTrainingTips().map((tip, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <span className="text-[#00C896] font-bold">•</span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* [AI] Legikohtaiset kehitysgraafit; pituudet käyttäjän asetuksista. */}
      {selectedPlayer && (
        <LegTrendCharts
          matches={matches}
          playerId={selectedPlayerId}
          chartLengths={chartLengths}
          language={language}
        />
      )}
    </div>
  );
};
