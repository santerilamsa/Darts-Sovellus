/** @file Cricket-tilastot: MPR, voitto-%, korkeat kierrokset ja paras peli. */

import React from 'react';
import { CricketStats } from '../../engine/cricketStats';

interface CricketStatsPanelProps {
  stats: CricketStats;
  isFi: boolean;
}

const Card: React.FC<{ label: string; value: React.ReactNode; hint?: React.ReactNode }> = ({ label, value, hint }) => (
  <div className="bg-panel border border-line rounded-lg p-4 sm:p-5 shadow-sm">
    <div className="text-xs font-medium text-stone-400 mb-1">{label}</div>
    <div className="text-3xl font-display font-bold text-chalk">{value}</div>
    {hint !== undefined && <div className="text-[11px] text-stone-400 mt-1">{hint}</div>}
  </div>
);

/** Cricketillä on omat mittarinsa: se ei käytä x01-pelien keskiarvoja tai tuplaprosenttia. */
export const CricketStatsPanel: React.FC<CricketStatsPanelProps> = ({ stats, isFi }) => {
  if (stats.gamesPlayed === 0) {
    return (
      <div className="bg-panel border border-line rounded-xl p-10 text-center text-sm text-stone-400">
        {isFi
          ? 'Ei vielä Cricket-pelejä tällä ajanjaksolla. Aloita peli valitsemalla Uusi ottelu → Cricket.'
          : 'No Cricket games in this period yet. Start one from New Match → Cricket.'}
      </div>
    );
  }

  const highRounds = [
    { label: '5M+', value: stats.rounds5Plus },
    { label: '6M+', value: stats.rounds6Plus },
    { label: '7M+', value: stats.rounds7Plus },
    { label: '9M', value: stats.rounds9 }
  ];

  return (
    <div className="space-y-6" data-testid="cricket-stats">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <Card
          label="MPR"
          value={stats.mpr.toFixed(2)}
          hint={isFi ? 'Merkintöjä per kierros' : 'Marks per round'}
        />
        <Card
          label={isFi ? 'Voitto-%' : 'Win %'}
          value={stats.competitiveGames > 0 ? `${stats.winPercentage}%` : '-'}
          hint={`${stats.gamesWon} / ${stats.competitiveGames} ${isFi ? 'voittoa' : 'wins'}`}
        />
        <Card
          label={isFi ? 'Paras kierros' : 'Best round'}
          value={stats.bestRoundMarks}
          hint={isFi ? 'merkintää' : 'marks'}
        />
        <Card
          label={isFi ? 'Paras peli' : 'Best game'}
          value={stats.bestGameDarts ?? '-'}
          hint={isFi ? 'vähiten tikkoja voitossa' : 'fewest darts in a win'}
        />
      </div>

      <div className="bg-panel border border-line rounded-xl p-6">
        <h3 className="eyebrow mb-4">{isFi ? 'Korkeat kierrokset' : 'High rounds'}</h3>
        <div className="grid grid-cols-4 gap-3">
          {highRounds.map((r) => (
            <div key={r.label} className="bg-raised rounded-lg p-3 text-center">
              <div className="text-xs text-stone-400">{r.label}</div>
              <div className="text-2xl font-display font-bold text-chalk">{r.value}</div>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-stone-500 mt-3">
          {isFi
            ? `Kierrokset, joissa vähintään näin monta merkintää. Kierroksia yhteensä ${stats.roundsPlayed}, merkintöjä ${stats.totalMarks}, pisteitä ${stats.totalPoints}.`
            : `Rounds with at least that many marks. ${stats.roundsPlayed} rounds in total, ${stats.totalMarks} marks, ${stats.totalPoints} points.`}
        </p>
      </div>
    </div>
  );
};
