/** @file Julkinen tulostaulu: oman yhteenvedon lähetys pilveen ja muiden pelaajien yhteenvetojen haku. */
import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { FirestoreService } from '../firebase/service';
import { LeaderboardEntry, buildLeaderboardEntry } from '../engine/leaderboard';
import { withoutDemo } from '../engine/guestMatches';
import type { MatchState, UserProfile } from '../types/darts';

interface LeaderboardSource {
  currentPage: string;
  currentUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  matchHistory: MatchState[];
  // Käyttäjä, jonka pilvihistoria on haettu. Ennen sitä paikallinen historia voi olla vajaa, eikä siitä
  // laskettu yhteenveto saa korvata pilvessä olevaa.
  historySyncedFor: string | null;
}

export function useLeaderboard({ currentPage, currentUser, profile, authReady, matchHistory, historySyncedFor }: LeaderboardSource) {
  // [AI] Julkinen tulostaulu: muiden pelaajien yhteenvedot pilvestä (vain kirjautuneille).
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const lastLeaderboardUpload = useRef<string>('');
  // [AI] Tulostaulun latauksen tila, jotta käyttäjä näkee, jos muiden tuloksia ei saada haettua.
  const [leaderboardStatus, setLeaderboardStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  // [AI] Kasvatetaan "Yritä uudelleen" -painikkeella, jolloin haku tehdään uudestaan.
  const [leaderboardReload, setLeaderboardReload] = useState(0);

  // Päivittää oman yhteenvedon pilveen, kun 301/501-tilastot muuttuvat.
  useEffect(() => {
    if (!currentUser || !profile || profile.id !== currentUser.uid || !authReady) return;
    if (historySyncedFor !== currentUser.uid) return;
    // Ennen nimimerkin valintaa profiilin nimenä on sähköpostin alkuosa, joka ei saa näkyä julkisesti.
    if (profile.needsNickname) return;
    const entry = buildLeaderboardEntry(
      withoutDemo(matchHistory), // esimerkkidata ei kuulu julkiseen tulostauluun
      currentUser.uid,
      profile.nickname || profile.firstName,
      profile.avatarColor
    );
    if (!entry) return;
    const { updatedAt: _ignored, ...stable } = entry;
    const key = JSON.stringify(stable);
    if (key === lastLeaderboardUpload.current) return;
    lastLeaderboardUpload.current = key;
    FirestoreService.saveLeaderboardEntry(entry).catch((err) => {
      lastLeaderboardUpload.current = ''; // yritetään uudelleen seuraavalla muutoksella
      console.warn('Leaderboard upload warning:', err);
    });
  }, [matchHistory, currentUser, profile, authReady, historySyncedFor]);

  // Haetaan muiden yhteenvedot, kun tulostaulu avataan.
  useEffect(() => {
    if (currentPage !== 'leaderboard' || !currentUser) return;
    let cancelled = false;
    setLeaderboardStatus('loading');
    FirestoreService.getLeaderboardEntries()
      .then((entries) => {
        if (cancelled) return;
        setLeaderboardEntries(entries);
        setLeaderboardStatus('ready');
      })
      .catch((err) => {
        console.warn('Leaderboard load warning:', err);
        if (!cancelled) setLeaderboardStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [currentPage, currentUser, leaderboardReload]);

  /** Uloskirjautuminen: muiden tulokset pois näkyvistä, ja seuraava kirjautuja lähettää yhteenvetonsa uudelleen. */
  const resetLeaderboard = () => {
    setLeaderboardStatus('idle');
    setLeaderboardEntries([]);
    lastLeaderboardUpload.current = '';
  };

  return { leaderboardEntries, leaderboardStatus, leaderboardReload, setLeaderboardReload, resetLeaderboard };
}
