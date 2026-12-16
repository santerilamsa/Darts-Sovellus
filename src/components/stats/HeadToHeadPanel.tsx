/** @file Keskinäiset tilastot: vastustajan valinta sekä voitot, tappiot ja keskiarvot häntä vastaan. */

import React, { useState } from 'react';
import { Swords } from 'lucide-react';
import { MatchState } from '../../types/darts';
import { computeHeadToHead, HeadToHead, HeadToHeadSide } from '../../engine/headToHead';

interface HeadToHeadPanelProps {
  // Pelimuodon ja ajanjakson mukaan jo rajatut ottelut.
  matches: MatchState[];
  playerId: string;
  playerName: string;
  isFi: boolean;
}

export const HeadToHeadPanel: React.FC<HeadToHeadPanelProps> = ({ matches, playerId, playerName, isFi }) => {
  const [opponentKey, setOpponentKey] = useState<string | null>(null);
  const rows = computeHeadToHead(matches, playerId);
  // Valinta voi kadota rajauksen tai pelaajan vaihtuessa: silloin näytetään eniten pelattu vastustaja.
  const row = rows.find((r) => r.key === opponentKey) ?? rows[0];

  // Samanniminen tili ja laitteella lisätty kaveri erotetaan toisistaan valikossa.
  const label = (r: HeadToHead) => {
    const clash = rows.some((o) => o !== r && o.name.trim().toLowerCase() === r.name.trim().toLowerCase());
    if (!clash) return r.name;
    return `${r.name} (${r.isAccount ? (isFi ? 'tili' : 'account') : isFi ? 'tällä laitteella' : 'this device'})`;
  };

  const metrics: { label: string; value: (side: HeadToHeadSide) => number | null; format: (side: HeadToHeadSide) => string }[] = [
    {
      label: isFi ? '3 tikan ka.' : '3-dart avg',
      value: (s) => (s.totalDarts > 0 ? s.threeDartAvg : null),
      format: (s) => (s.totalDarts > 0 ? String(s.threeDartAvg) : '–')
    },
    {
      label: 'Checkout %',
      value: (s) => (s.checkoutAttempts > 0 ? s.checkoutPercentage : null),
      format: (s) =>
        s.checkoutAttempts > 0 ? `${s.checkoutPercentage}% (${s.checkoutSuccesses}/${s.checkoutAttempts})` : '–'
    },
    {
      label: isFi ? 'Paras lopetus' : 'Best checkout',
      value: (s) => s.bestCheckout || null,
      format: (s) => String(s.bestCheckout || '–')
    },
    {
      label: isFi ? 'Voitetut legit' : 'Legs won',
      value: (s) => s.legsWon,
      format: (s) => String(s.legsWon)
    }
  ];

  return (
    <div className="bg-panel border border-line rounded-xl p-6" data-testid="head-to-head">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Swords className="w-4 h-4 text-stone-500" />
          <h3 className="eyebrow">{isFi ? 'Keskinäiset' : 'Head to head'}</h3>
        </div>
        {row && (
          <label className="flex items-center gap-2 text-xs text-stone-400 min-w-0 max-w-full">
            {isFi ? 'Vastustaja' : 'Opponent'}
            <select
              value={row.key}
              onChange={(e) => setOpponentKey(e.target.value)}
              className="min-w-0 max-w-full min-h-[40px] rounded-lg bg-raised border border-line px-3 text-xs font-semibold text-chalk"
            >
              {rows.map((r) => (
                <option key={r.key} value={r.key}>
                  {label(r)} ({r.matches})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {!row ? (
        <p className="text-xs text-stone-500">
          {isFi
            ? 'Ei vielä otteluita toista pelaajaa vastaan tällä rajauksella.'
            : 'No matches against another player with these filters yet.'}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3 mb-4 text-center">
            <div className="min-w-0">
              <div className="text-xs text-stone-400 truncate">{playerName}</div>
              <div className="text-4xl font-display font-bold text-chalk" data-testid="h2h-wins">
                {row.player.wins}
              </div>
            </div>
            <div className="pb-1 text-xs text-stone-500">{isFi ? 'voitot' : 'wins'}</div>
            <div className="min-w-0">
              <div className="text-xs text-stone-400 truncate">{row.name}</div>
              <div className="text-4xl font-display font-bold text-chalk" data-testid="h2h-losses">
                {row.opponent.wins}
              </div>
            </div>
          </div>

          <table className="w-full text-sm table-fixed">
            <thead className="sr-only">
              <tr>
                <th scope="col">{playerName}</th>
                <th scope="col">{isFi ? 'Mittari' : 'Metric'}</th>
                <th scope="col">{row.name}</th>
              </tr>
            </thead>
            <tbody>
              {metrics.map((m) => {
                const own = m.value(row.player);
                const theirs = m.value(row.opponent);
                // Parempi luku korostetaan; tasatilanteessa tai puuttuvalla arvolla ei kumpaakaan.
                const better = own === null || theirs === null || own === theirs ? null : own > theirs ? 'own' : 'theirs';
                return (
                  <tr key={m.label} className="border-t border-line">
                    <td className={`py-2 text-center font-mono ${better === 'own' ? 'text-accent font-semibold' : 'text-chalk'}`}>
                      {m.format(row.player)}
                    </td>
                    <th scope="row" className="py-2 px-1 text-center text-xs font-medium text-stone-400">
                      {m.label}
                    </th>
                    <td className={`py-2 text-center font-mono ${better === 'theirs' ? 'text-accent font-semibold' : 'text-chalk'}`}>
                      {m.format(row.opponent)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {row.otherWinner > 0 && (
            <p className="text-[11px] text-stone-500 mt-3">
              {isFi
                ? `Otteluita yhteensä ${row.matches}, joista ${row.otherWinner} päättyi ilman kummankaan voittoa (voittaja oli muu pelaaja).`
                : `${row.matches} matches in total; ${row.otherWinner} ended without either of you winning (another player won).`}
            </p>
          )}
        </>
      )}
    </div>
  );
};
