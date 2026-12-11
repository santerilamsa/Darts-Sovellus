/** @file Coordinates authentication, navigation, settings and the active match. Code provenance requires author verification. */

﻿import React, { useState, useEffect, useRef } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  MatchState,
  UserProfile,
  AppSettings,
  Player,
  PlayerStats,
  TrainingSession,
  GameMode,
  CricketState,
  CricketVariant
} from './types/darts';
import { createCricket } from './engine/cricket';
import { CricketGameView } from './components/game/CricketGameView';
import { PartyGameView } from './components/game/PartyGameView';
import { createShanghai } from './engine/shanghai';
import { createKiller } from './engine/killer';
import type { PartyGameState } from './engine/storage';
import { StorageService } from './engine/storage';
import {
  aggregatePlayerStats,
  countsTowardStats,
  initializeMatch
} from './engine/scoring';
import { auth, logoutUser } from './firebase/config';
import { FirestoreService } from './firebase/service';
import { LeaderboardEntry, buildLeaderboardEntry } from './engine/leaderboard';
import { consumeRegistrationHint } from './firebase/auth';
import { AuthView } from './components/auth/AuthView';
import { Sidebar } from './components/navigation/Sidebar';
import { MobileNav } from './components/navigation/MobileNav';
import { MobileMenuDrawer } from './components/navigation/MobileMenuDrawer';
import { DashboardView } from './components/dashboard/DashboardView';
import { ActiveGameView } from './components/game/ActiveGameView';
import { NewGameModal } from './components/game/NewGameModal';
import { StatisticsView } from './components/stats/StatisticsView';
import { HeatmapView } from './components/heatmap/HeatmapView';
import { LeaderboardView } from './components/leaderboard/LeaderboardView';
import { MatchHistoryView } from './components/history/MatchHistoryView';
import { ProfileView } from './components/profile/ProfileView';
import { SettingsView } from './components/settings/SettingsView';
import { fetchIsAdmin } from './firebase/roles'; // [A]
import { fetchUserSettings, saveUserSettings } from './firebase/userSettings'; // [A]
import { MultiplayerView } from './components/multiplayer/MultiplayerView';
import { TrainingView } from './components/training/TrainingView';
import { sounds } from './engine/audio';
import { deviceSettings } from './engine/settings';
import { GUEST_PLAYER_ID, adoptGuestCricket, adoptGuestMatch } from './engine/guestMatches';
import { flushPendingUploads, mergeMatches, queueMatchUpload, queueMissingLongMatches } from './engine/cloudSync';

/** Coordinates authentication, navigation, settings and the active match.  @remarks Code provenance requires author verification. */
export default function App() {
  const [currentPage, setCurrentPage] = useState<string>('dashboard');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  // Profiili on null, kunnes käyttäjä on kirjautunut (ei oletusprofiilia).
  const [profile, setProfile] = useState<UserProfile | null>(StorageService.getProfile());
  // Kertoo, että Firebase on kertonut kirjautumistilan. Ennen sitä ei näytetä kirjautumisnäkymää turhaan.
  const [authReady, setAuthReady] = useState(false);
  // Vierailijatila: käyttäjä pelaa ilman kirjautumista (pelit vain tässä selaimessa).
  const [guestMode, setGuestMode] = useState<boolean>(StorageService.isGuest());
  const [settings, setSettings] = useState<AppSettings>(StorageService.getSettings());
  // [AI] Kasvaa aina kun käyttäjä muuttaa asetuksia: kirjautumisen pilvihaku ei saa ylikirjoittaa tuoretta muutosta.
  const settingsEditCountRef = useRef(0);
  const [players, setPlayers] = useState<Player[]>(StorageService.getSavedPlayers());
  const [activeMatch, setActiveMatch] = useState<MatchState | null>(StorageService.getActiveMatch());
  const [matchHistory, setMatchHistory] = useState<MatchState[]>(StorageService.getMatchHistory());
  // [AI] Tilastot, lämpökartta ja tulostaulu näytetään pelimuodoittain (oletuksena virallinen 501).
  const [statsMode, setStatsMode] = useState<GameMode>(501);
  const statsMatches = matchHistory.filter((m) => countsTowardStats(m) && m.mode === statsMode);
  // Tulostaulussa ovat vain 501 ja 301; 701/1001-valinnalla näytetään 501.
  const leaderboardMode: GameMode = statsMode === 301 ? 301 : 501;
  const leaderboardMatches = matchHistory.filter((m) => countsTowardStats(m) && m.mode === leaderboardMode);
  // [AI] Cricket on oma pelimuotonsa: oma keskeneräinen peli ja historia (erillään x01-otteluista).
  const [activeCricket, setActiveCricket] = useState<CricketState | null>(StorageService.getActiveCricket());
  const [cricketHistory, setCricketHistory] = useState<CricketState[]>(StorageService.getCricketHistory());
  // Seurapeli (Shanghai tai Killer): ei tallennu historiaan eikä tilastoihin.
  const [activeParty, setActiveParty] = useState<PartyGameState | null>(StorageService.getActiveParty());
  // [AI] Harjoituspelit (Bob's 27) erillään otteluista, jotta ottelutilastot eivät sotkeudu.
  const [activeTraining, setActiveTraining] = useState<TrainingSession | null>(StorageService.getActiveTraining());
  const [trainingHistory, setTrainingHistory] = useState<TrainingSession[]>(StorageService.getTrainingHistory());
  const [isNewGameModalOpen, setIsNewGameModalOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  // x01-verkko-ottelu on näkyvissä: alapalkki piiloon kuten paikallisessa ottelussa.
  const [isInOnlineMatch, setIsInOnlineMatch] = useState(false);
  // [A] Onko kirjautunut käyttäjä ylläpitäjä (/admins/{uid} olemassa).
  const [isAdmin, setIsAdmin] = useState(false);
  // [A] Ajastin, jolla asetusten pilvitallennusta viivästetään (ei tallennusta joka näppäilyllä).
  const settingsSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // [AI] Julkinen tulostaulu: muiden pelaajien yhteenvedot pilvestä (vain kirjautuneille).
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const lastLeaderboardUpload = useRef<string>('');
  // [AI] Tulostaulun latauksen tila, jotta käyttäjä näkee, jos muiden tuloksia ei saada haettua.
  const [leaderboardStatus, setLeaderboardStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  // [AI] Kasvatetaan "Yritä uudelleen" -painikkeella, jolloin haku tehdään uudestaan.
  const [leaderboardReload, setLeaderboardReload] = useState(0);

  // [AI] Käyttäjä, jonka pilvihistoria on saatu haettua. Ennen sitä paikallinen historia voi olla vajaa
  // (uusi laite, ei verkkoa), eikä siitä laskettu yhteenveto saa korvata pilvessä olevaa.
  const [historySyncedFor, setHistorySyncedFor] = useState<string | null>(null);

  // Päivittää oman yhteenvedon pilveen, kun 301/501-tilastot muuttuvat.
  useEffect(() => {
    if (!currentUser || !profile || profile.id !== currentUser.uid || !authReady) return;
    if (historySyncedFor !== currentUser.uid) return;
    const entry = buildLeaderboardEntry(
      matchHistory,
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

  // [AI] Yhdistää pilven ottelut paikalliseen historiaan ja merkitsee historian täydeksi.
  const applyCloudMatches = (userId: string, cloudMatches: MatchState[], first: MatchState[] = []) => {
    if (cloudMatches.length > 0 || first.length > 0) {
      const merged = mergeMatches(first, StorageService.getMatchHistory(), cloudMatches);
      setMatchHistory(merged);
      StorageService.saveMatchHistory(merged);
    }
    queueMissingLongMatches(userId, cloudMatches);
    setHistorySyncedFor(userId);
  };

  // [AI] Jos historian haku epäonnistui kirjautuessa, yritetään uudelleen, kun tulostaulu avataan.
  useEffect(() => {
    if (currentPage !== 'leaderboard' || !currentUser || historySyncedFor === currentUser.uid) return;
    const uid = currentUser.uid;
    FirestoreService.getMatches(uid)
      .then((cloudMatches) => {
        if (auth.currentUser?.uid !== uid) return;
        applyCloudMatches(uid, cloudMatches);
        void flushPendingUploads(uid, FirestoreService.uploadMatch);
      })
      .catch((err) => console.warn('Match history sync warning:', err));
  }, [currentPage, currentUser, leaderboardReload]);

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

  // Synchronize audio setting
  useEffect(() => {
    sounds.enabled = settings.soundEnabled;
  }, [settings.soundEnabled]);

  // [A] Teema: vaalea tila lisää <html>-elementtiin luokan theme-light (värit index.css:ssä).
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('theme-light', settings.theme === 'light');
    root.classList.toggle('dark', settings.theme !== 'light');
  }, [settings.theme]);

  // [A] Sivun kieli seuraa kieliasetusta (ruudunlukijat ja selaimen käännöstyökalut).
  useEffect(() => {
    document.documentElement.lang = settings.language;
  }, [settings.language]);

  // [AI] Yksikkötestejä ei enää ajeta selaimessa joka käynnistyksellä (ne ajetaan CI:ssä npm testillä),
  // eikä yhteystarkistus lue sääntöjen estämää test/connection-dokumenttia.

  // Edellisen käyttäjän tilikohtaiset asetukset pois, ettei uusi tili tallenna niitä omaan pilveensä.
  const resetAccountSettings = () => {
    const next = deviceSettings(StorageService.getSettings());
    setSettings(next);
    StorageService.saveSettings(next);
  };

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      setHistorySyncedFor(null);
      // [A] Admin-tila nollataan aina ensin; oikeus haetaan vain kirjautuneelle.
      setIsAdmin(false);
      if (user) {
        fetchIsAdmin(user.uid).then(setIsAdmin);
      }

      // Ei kirjautunutta käyttäjää: nollataan profiili, jolloin näytetään kirjautumisnäkymä.
      if (!user) {
        // Vierailijalla profiili säilyy muistissa; muuten nollataan.
        if (!StorageService.isGuest()) {
          setProfile(null);
        }
        setAuthReady(true);
        return;
      }

      // [AI] Kilpailutilanne: await-kutsujen aikana käyttäjä on voinut kirjautua ulos tai vaihtaa tiliä.
      // Silloin tämän (vanhentuneen) kirjautumisen tuloksia ei saa tallentaa tilaan eikä muistiin.
      const isStale = () => auth.currentUser?.uid !== user.uid;

      // Kirjautuminen päättää vierailijatilan.
      setGuestMode(false);
      StorageService.setGuest(false);

      // Nimivihje tulee rekisteröitymisestä. Se pitää hakea heti, ennen yhtään await-kutsua.
      const registrationHint = consumeRegistrationHint();

      // [AI] Väliaikainen profiili Firebase-tilin tiedoista. Käytetään, jos pilviprofiilia ei saada (esim. ei verkkoa).
      const fallbackProfile: UserProfile = {
        id: user.uid,
        firstName: registrationHint?.firstName || user.displayName || '',
        lastName: registrationHint?.lastName || '',
        nickname: registrationHint?.nickname || user.displayName || user.email?.split('@')[0] || '',
        email: user.email || '',
        avatarColor: '#10b981',
        joinedAt: Date.now()
      };

      // Kirjautunut käyttäjä on aina pelaajalistan ensimmäinen pelaaja.
      const applyOwnPlayer = (p: UserProfile): Player => {
        const ownPlayer: Player = {
          id: p.id,
          name: p.nickname || p.firstName,
          isGuest: false,
          avatarColor: p.avatarColor
        };
        // 'user_testaaja' ja 'player_guest_2' ovat vanhoja oletuspelaajia, jotka voivat olla jäänneinä selaimen muistissa.
        const otherPlayers = StorageService.getSavedPlayers().filter(
          (pl) => pl.id !== ownPlayer.id && pl.id !== 'user_testaaja' && pl.id !== 'player_guest_2'
        );
        const nextPlayers = [ownPlayer, ...otherPlayers];
        setPlayers(nextPlayers);
        StorageService.savePlayers(nextPlayers);
        return ownPlayer;
      };

      // [AI] Profiili ja pelaajalista asetettu oikealle käyttäjälle (ei jää vierasprofiilia virhetilanteessa).
      let profileApplied = false;
      // Paikallinen profiili ennen kirjautumista; catch-haara käyttää sitä, jos se on tämän käyttäjän.
      let baseProfile: UserProfile = fallbackProfile;

      try {
        // Jos selaimen muistissa on toisen käyttäjän tietoja, poistetaan ne,
        // ettei kahden tilin pelit sekoitu keskenään.
        const stored = StorageService.getProfile();
        if (stored?.id === user.uid) baseProfile = stored;
        // Vierastilassa pelatut valmiit ottelut otetaan talteen ennen tyhjennystä ja siirretään tilille.
        const guestMatches =
          stored?.id === GUEST_PLAYER_ID
            ? StorageService.getMatchHistory().filter((m) => m.isFinished)
            : [];
        // [AI] Vierastilassa pelatut harjoitukset siirretään samalla tavalla käyttäjän nimiin.
        if (stored?.id === GUEST_PLAYER_ID) {
          const adoptedTraining = StorageService.getTrainingHistory().map((t) =>
            t.playerId === GUEST_PLAYER_ID ? { ...t, playerId: user.uid } : t
          );
          StorageService.saveTrainingHistory(adoptedTraining);
          // [AI] Myös vierastilassa pelatut Cricket-pelit siirretään, muuten ne putoavat tilastoista.
          StorageService.saveCricketHistory(
            StorageService.getCricketHistory().map((g) =>
              adoptGuestCricket(g, user.uid, fallbackProfile.nickname || fallbackProfile.firstName)
            )
          );
        }
        if (stored?.id !== user.uid) {
          // Jos edellinen kirjautuminen päättyi ilman uloskirjautumispainiketta, hänen asetuksensa ovat vielä muistissa.
          if (stored && stored.id !== GUEST_PLAYER_ID) resetAccountSettings();
          StorageService.clearUserData();
          setActiveMatch(null);
          setTrainingHistory(StorageService.getTrainingHistory());
          setActiveTraining(null);
          // [AI] Edellisen käyttäjän keskeneräiset Cricket- ja seurapelit eivät saa jäädä näkyviin.
          setActiveCricket(null);
          setActiveParty(null);
          setCricketHistory(StorageService.getCricketHistory());
          // [AI] Vierasottelut siirretään tilille heti paikallisesti, ennen yhtään verkkokutsua.
          // Näin ne eivät katoa, vaikka profiilin tai otteluiden haku pilvestä epäonnistuisi.
          // Profiili tallennetaan samalla, ettei seuraava kirjautuminen tyhjennä niitä uudelleen.
          const adoptedLocal = guestMatches.map((m) =>
            adoptGuestMatch(m, user.uid, fallbackProfile.nickname || fallbackProfile.firstName)
          );
          StorageService.saveProfile(fallbackProfile);
          // [AI] Mukaan myös tämän käyttäjän aiemmin lähettämättä jääneet ottelut.
          const localHistory = mergeMatches(adoptedLocal, StorageService.getStashedMatches(user.uid));
          StorageService.saveMatchHistory(localHistory);
          adoptedLocal.forEach((m) => queueMatchUpload(user.uid, m));
          setMatchHistory(localHistory);
        }

        const hint = registrationHint ?? (stored?.id === user.uid ? stored : undefined);
        const syncedProfile = await FirestoreService.syncUserProfile(user, hint);
        if (isStale()) return;
        setProfile(syncedProfile);
        StorageService.saveProfile(syncedProfile);

        // [A] Käyttäjän omat asetukset pilvestä: ne seuraavat käyttäjää laitteelta toiselle.
        // Jos pilvessä ei vielä ole asetuksia, tallennetaan sinne tämän selaimen asetukset.
        const editsBeforeFetch = settingsEditCountRef.current;
        fetchUserSettings(user.uid)
          .then((cloudSettings) => {
            if (isStale()) return;
            // [AI] Käyttäjä ehti muuttaa asetuksia haun aikana: oma muutos voittaa (se tallennetaan pilveen erikseen).
            if (settingsEditCountRef.current !== editsBeforeFetch) return;
            if (cloudSettings) {
              setSettings(cloudSettings);
              StorageService.saveSettings(cloudSettings);
            } else {
              saveUserSettings(user.uid, StorageService.getSettings()).catch((err) =>
                console.warn('User settings upload failed:', err)
              );
            }
          })
          // [AI] Haku epäonnistui: pilven asetuksiin ei kosketa, käytetään tämän selaimen asetuksia.
          .catch((err) => console.warn('User settings load failed:', err));

        const ownPlayer = applyOwnPlayer(syncedProfile);
        profileApplied = true;

        // Sync cloud matches
        const cloudMatches = await FirestoreService.getMatches(user.uid); // [AI] vain omat ottelut
        if (isStale()) return;
        // [AI] Vierasottelut siirretään käyttäjän nimiin (tunnus vaihdetaan) ja tallennetaan pilveen.
        const adoptedMatches = guestMatches.map((m) => adoptGuestMatch(m, user.uid, ownPlayer.name));
        // Yhdistetään ID:n perusteella. Vierasottelut ensin, jotta niissä on pilviprofiilin oikea nimi
        // (paikallisesti ne siirrettiin aiemmin väliaikaisella nimellä).
        applyCloudMatches(user.uid, cloudMatches, adoptedMatches);
      } catch (err) {
        console.warn('Firebase profile/match sync warning:', err);
        if (isStale()) return;
        // Jos profiilin haku epäonnistuu (esim. ei verkkoa), käyttäjä on silti kirjautunut.
        // Käytetään tämän käyttäjän paikallista profiilia tai väliaikaista profiilia Firebase-tilin tiedoista,
        // ettei käyttäjä jää lukkoon. [AI] Aiempaa profiilia (esim. vierasprofiilia) ei säilytetä,
        // koska silloin ottelut pelattaisiin väärällä pelaajatunnuksella.
        if (!profileApplied) {
          setProfile(baseProfile);
          StorageService.saveProfile(baseProfile);
          applyOwnPlayer(baseProfile);
        }
      } finally {
        // [AI] Lähetetään odottavat ottelut (vierasottelut ja aiemmin ilman verkkoa pelatut). Tehdään vasta
        // synkronoinnin jälkeen, jotta vierasotteluissa on jo pilviprofiilin nimi. Ei odoteta valmistumista.
        if (!isStale()) void flushPendingUploads(user.uid, FirestoreService.uploadMatch);
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  // Aloittaa pelaamisen ilman kirjautumista. Vierailijalle tehdään paikallinen profiili.
  const handleContinueAsGuest = () => {
    const isFiLang = settings.language === 'fi';
    const guestProfile: UserProfile = {
      id: GUEST_PLAYER_ID,
      firstName: isFiLang ? 'Vieras' : 'Guest',
      lastName: '',
      nickname: isFiLang ? 'Vieras' : 'Guest',
      email: '',
      avatarColor: '#3b82f6',
      joinedAt: Date.now()
    };
    const guestPlayer: Player = {
      id: guestProfile.id,
      name: guestProfile.nickname,
      isGuest: true,
      avatarColor: guestProfile.avatarColor
    };
    // Vanhat oletuspelaajat suodatetaan pois, jos niitä on jäänyt selaimen muistiin.
    const otherPlayers = StorageService.getSavedPlayers().filter(
      (p) => p.id !== guestPlayer.id && p.id !== 'user_testaaja' && p.id !== 'player_guest_2'
    );
    const nextPlayers = [guestPlayer, ...otherPlayers];
    StorageService.setGuest(true);
    StorageService.saveProfile(guestProfile);
    StorageService.savePlayers(nextPlayers);
    setGuestMode(true);
    setProfile(guestProfile);
    setPlayers(nextPlayers);
  };

  // Vierailija haluaa kirjautua: palataan kirjautumisnäkymään.
  const handleLeaveGuest = () => {
    StorageService.setGuest(false);
    setGuestMode(false);
  };

  // Odotetaan, että Firebase kertoo onko käyttäjä kirjautunut.
  if (!authReady) {
    return (
      <div className="min-h-screen text-stone-400 flex items-center justify-center">
        {settings.language === 'fi' ? 'Ladataan...' : 'Loading...'}
      </div>
    );
  }

  // Kirjautuminen tai vierailijatila vaaditaan: muuten näytetään kirjautumisnäkymä.
  if ((!currentUser && !guestMode) || !profile) {
    return (
      <AuthView
        onContinueAsGuest={handleContinueAsGuest}
        language={settings.language}
        onLanguageChange={(lang) => {
          const next = { ...settings, language: lang };
          setSettings(next);
          StorageService.saveSettings(next);
        }}
      />
    );
  }

  // Compute stats for current profile
  const userStats: PlayerStats = aggregatePlayerStats(
    matchHistory.filter(countsTowardStats), // [AI] Harjoitusottelut (101, vapaa pistemäärä) eivät kuulu tilastoihin
    profile.id,
    profile.nickname || profile.firstName
  );

  // Handlers
  const handleStartNewMatch = (newMatch: MatchState) => {
    setActiveMatch(newMatch);
    StorageService.saveActiveMatch(newMatch);
    // [AI] Uusi ottelu korvaa keskeneräisen Cricket-pelin ja seurapelin (yksi peli kerrallaan).
    setActiveCricket(null);
    StorageService.saveActiveCricket(null);
    setActiveParty(null);
    StorageService.saveActiveParty(null);
    setIsNewGameModalOpen(false);
    setCurrentPage('active_game');
  };

  // [AI] 101 on harjoittelua: aloitetaan yksin pelattava 101-ottelu Harjoittelu-näkymästä.
  const handleStartPractice101 = (startScore: number = 101) => {
    const self: Player = {
      id: profile.id,
      name: profile.nickname || profile.firstName,
      isGuest: !currentUser,
      avatarColor: profile.avatarColor
    };
    // practice: true pitää ottelun poissa tilastoista, tulostaulusta ja pilvestä myös silloin, kun pistemäärä on 301 tai 501.
    handleStartNewMatch({
      ...initializeMatch([self], startScore, settings.defaultFinishRule, 1, 1, 'solo'),
      practice: true
    });
  };

  // [AI] Cricket: aloitus, päivitys, tallennus tilastoihin ja hylkäys.
  const handleStartCricket = (cricketPlayers: Player[], variant: CricketVariant = 'standard') => {
    const created = createCricket(cricketPlayers, Date.now(), undefined, variant);
    // Bottipeli on harjoitus: ei Cricket-tilastoihin.
    const game = cricketPlayers.some((p) => p.bot) ? { ...created, practice: true } : created;
    setActiveCricket(game);
    StorageService.saveActiveCricket(game);
    setActiveMatch(null);
    StorageService.saveActiveMatch(null);
    setActiveParty(null);
    StorageService.saveActiveParty(null);
    setIsNewGameModalOpen(false);
    setCurrentPage('active_game');
  };

  // Seurapelit: aloitus korvaa muut keskeneräiset pelit, päättynyt peli vain suljetaan.
  const handleStartParty = (game: 'shanghai' | 'killer', partyPlayers: Player[]) => {
    const party = game === 'shanghai' ? createShanghai(partyPlayers) : createKiller(partyPlayers);
    setActiveParty(party);
    StorageService.saveActiveParty(party);
    setActiveMatch(null);
    StorageService.saveActiveMatch(null);
    setActiveCricket(null);
    StorageService.saveActiveCricket(null);
    setIsNewGameModalOpen(false);
    setCurrentPage('active_game');
  };

  const handleUpdateParty = (updated: PartyGameState) => {
    setActiveParty(updated);
    StorageService.saveActiveParty(updated);
  };

  const handleCloseParty = () => {
    setActiveParty(null);
    StorageService.saveActiveParty(null);
    setCurrentPage('dashboard');
  };

  const handleUpdateCricket = (updated: CricketState) => {
    setActiveCricket(updated);
    StorageService.saveActiveCricket(updated);
  };

  const handleFinishCricket = (finished: CricketState) => {
    StorageService.saveCompletedCricket(finished);
    setCricketHistory(StorageService.getCricketHistory());
    setActiveCricket(null);
    setCurrentPage('stats');
  };

  const handleRematchCricket = (finished: CricketState) => {
    StorageService.saveCompletedCricket(finished);
    setCricketHistory(StorageService.getCricketHistory());
    handleStartCricket(finished.players, finished.variant);
  };

  // [AI] Päättynyt verkko-Cricket tallennetaan tilastoihin (paikalliseen Cricket-historiaan), kuten paikallinen peli.
  const handleSaveOnlineCricket = (finished: CricketState) => {
    StorageService.saveCompletedCricket(finished);
    setCricketHistory(StorageService.getCricketHistory());
  };

  const handleAbandonCricket = () => {
    StorageService.saveActiveCricket(null);
    setActiveCricket(null);
    setCurrentPage('dashboard');
  };

  /** Updates the active match in state and local storage.  @remarks Code provenance requires author verification. */
  const handleUpdateActiveMatch = (updated: MatchState) => {
    setActiveMatch(updated);
    StorageService.saveActiveMatch(updated);
  };

  /** Archives the completed match locally and synchronizes it when signed in.  @remarks Code provenance requires author verification. */
  const handleFinishMatch = async (completedMatch: MatchState) => {
    // [AI] Päättynyt verkkopeli ei saa korvata käynnissä olevaa paikallista peliä.
    if (activeMatch?.id === completedMatch.id) {
      setActiveMatch(completedMatch);
    }
    StorageService.saveCompletedMatch(completedMatch);
    setMatchHistory(StorageService.getMatchHistory());

    // Save to Firestore if authenticated
    // [AI] Ottelu merkitään ensin lähetysjonoon, jotta se lähetetään myöhemmin, jos tallennus ei nyt onnistu.
    if (currentUser) {
      queueMatchUpload(currentUser.uid, completedMatch);
      void flushPendingUploads(currentUser.uid, FirestoreService.uploadMatch);
    }
  };

  /** Updates the player profile and its saved representation.  @remarks Code provenance requires author verification. */
  const handleUpdateProfile = (updated: UserProfile) => {
    setProfile(updated);
    StorageService.saveProfile(updated);

    // [AI] Kirjautuneen käyttäjän muutos tallennetaan myös pilveen, muuten se palautuisi vanhaksi seuraavassa kirjautumisessa.
    if (currentUser && currentUser.uid === updated.id) {
      FirestoreService.updateUserProfile(currentUser.uid, updated).catch((err) =>
        console.warn('Profile cloud save warning:', err)
      );
    }

    // Also update in players list
    const updatedPlayers = players.map((p) =>
      p.id === updated.id
        ? { ...p, name: updated.nickname || updated.firstName, avatarColor: updated.avatarColor }
        : p
    );
    setPlayers(updatedPlayers);
    StorageService.savePlayers(updatedPlayers);
  };

  /** Applies settings and persists them for the current user.  @remarks Code provenance requires author verification. */
  const handleUpdateSettings = (updated: AppSettings) => {
    settingsEditCountRef.current += 1;
    setSettings(updated);
    StorageService.saveSettings(updated);

    // [A] Kirjautuneen käyttäjän asetukset tallennetaan myös Firestoreen (users/{uid}.settings).
    // Viive 800 ms: numerokenttien näppäily ei aiheuta kirjoitusta jokaisesta merkistä.
    if (currentUser) {
      const uid = currentUser.uid;
      if (settingsSaveTimer.current) clearTimeout(settingsSaveTimer.current);
      settingsSaveTimer.current = setTimeout(() => {
        saveUserSettings(uid, updated).catch((err) => console.warn('User settings save failed:', err));
      }, 800);
    }
  };

  // [AI] Lopettaa keskeneräisen pelin tallentamatta sitä historiaan ja palaa etusivulle.
  const handleAbandonMatch = () => {
    StorageService.saveActiveMatch(null);
    setActiveMatch(null);
    setCurrentPage('dashboard');
  };

  /** Clears the locally saved match history.  @remarks Code provenance requires author verification. */
  const handleClearData = () => {
    StorageService.clearHistory(currentUser?.uid);
    setMatchHistory([]);
    setTrainingHistory([]);
    setCricketHistory([]);
    // [AI] Keskeneräistä peliä ei poisteta; vain pelattujen otteluiden historia tyhjennetään.
    // [AI] Kirjautuneella käyttäjällä myös pilvikopiot poistetaan, muuten ne palaisivat seuraavassa kirjautumisessa.
    if (currentUser && !StorageService.isGuest()) {
      FirestoreService.deleteAllMatches(currentUser.uid).catch((err) =>
        console.warn('Cloud history delete warning:', err)
      );
    }
  };

  /** Signs out and clears the local user session.  @remarks Code provenance requires author verification. */
  const handleLogout = async () => {
    await logoutUser();
    setIsAdmin(false); // [A]
    setLeaderboardStatus('idle');
    setLeaderboardEntries([]); // [AI] Julkiset tulostaulutiedot eivät saa jäädä näkyviin uloskirjautumisen jälkeen (vieras ei saa nähdä niitä)
    lastLeaderboardUpload.current = '';
    // Tyhjennetään kirjautuneen käyttäjän tiedot muistista, jotta seuraava kirjautuja ei näe niitä.
    StorageService.clearUserData();
    resetAccountSettings();
    setProfile(null);
    setPlayers([]);
    setActiveMatch(null);
    setMatchHistory([]);
    setActiveTraining(null);
    setActiveCricket(null);
    setActiveParty(null);
    // Historiat luetaan uudelleen, jottei tilin poistossa poistettu data jää näkyviin muistista.
    setTrainingHistory(StorageService.getTrainingHistory());
    setCricketHistory(StorageService.getCricketHistory());
    setCurrentPage('dashboard');
  };

  // [AI] Harjoituspelit: keskeneräinen peli säilyy sivun päivityksen yli, päättynyt tallennetaan historiaan.
  const handleUpdateTraining = (session: TrainingSession | null) => {
    setActiveTraining(session);
    StorageService.saveActiveTraining(session);
  };

  // [AI] Päättynyt verkkoharjoituspeli (Halve-It, Around the Clock) tallennetaan harjoitushistoriaan koskematta käynnissä olevaan yksinpeliin.
  const handleSaveOnlineTraining = (session: TrainingSession) => {
    StorageService.saveCompletedTraining(session);
    setTrainingHistory(StorageService.getTrainingHistory());
  };

  const handleFinishTraining = (session: TrainingSession) => {
    StorageService.saveCompletedTraining(session);
    setActiveTraining(null);
    setTrainingHistory(StorageService.getTrainingHistory());
  };

  const handleReopenTraining = (finished: TrainingSession, reopened: TrainingSession) => {
    const remaining = StorageService.getTrainingHistory().filter((t) => t.id !== finished.id);
    StorageService.saveTrainingHistory(remaining);
    setTrainingHistory(remaining);
    handleUpdateTraining(reopened);
  };

  /** Routes menu actions to a page or the new-game dialog.  @remarks Code provenance requires author verification. */
  const handleNavigate = (page: string) => {
    if (page === 'new_game') {
      setIsNewGameModalOpen(true);
      return;
    }
    if (page === 'active_game' && !activeMatch && !activeCricket && !activeParty) {
      setIsNewGameModalOpen(true);
      return;
    }
    setCurrentPage(page);
  };

  return (
    <div className="min-h-screen text-stone-100 flex flex-col md:flex-row antialiased font-sans">
      {/* Desktop Sidebar */}
      <Sidebar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        hasActiveGame={(activeMatch !== null && !activeMatch.isFinished) || activeCricket !== null || activeParty !== null}
        isGuest={!currentUser}
        onLogin={handleLeaveGuest}
        onLogout={handleLogout}
        language={settings.language}
      />

      {/* Main Content Area */}
      <main key={currentPage} className={`animate-page-in flex-1 min-h-screen flex flex-col overflow-y-auto max-w-7xl mx-auto w-full ${
        (currentPage === 'active_game' && activeMatch) || (currentPage === 'multiplayer' && isInOnlineMatch) ? 'px-2 py-2 md:px-4' : 'px-4 md:px-8 py-6'
      }`}>
        {currentPage === 'dashboard' && (
          <DashboardView
            profile={profile}
            stats={userStats}
            activeMatch={activeMatch}
            recentMatches={matchHistory}
            onStartNewGame={() => setIsNewGameModalOpen(true)}
            onResumeGame={() => setCurrentPage('active_game')}
            onNavigate={handleNavigate}
            language={settings.language}
          />
        )}

        {currentPage === 'active_game' && activeCricket && (
          <CricketGameView
            key={activeCricket.id}
            state={activeCricket}
            language={settings.language}
            onUpdate={handleUpdateCricket}
            onFinish={handleFinishCricket}
            onRematch={handleRematchCricket}
            onAbandon={handleAbandonCricket}
          />
        )}

        {currentPage === 'active_game' && activeParty && !activeCricket && !activeMatch && (
          <PartyGameView
            key={activeParty.id}
            state={activeParty}
            language={settings.language}
            onUpdate={handleUpdateParty}
            onClose={handleCloseParty}
            onRematch={(finished) => handleStartParty(finished.game, finished.players)}
          />
        )}

        {currentPage === 'active_game' && activeMatch && !activeCricket && (
          <ActiveGameView
            // [AI] Uusi ottelu = uusi komponentti: kumoamishistoria ja muu pelinäkymän tila eivät siirry edellisestä ottelusta.
            key={activeMatch.id}
            match={activeMatch}
            onUpdateMatch={handleUpdateActiveMatch}
            onFinishMatch={handleFinishMatch}
            onExit={() => setCurrentPage('dashboard')}
            onAbandon={handleAbandonMatch} // [AI]
            language={settings.language}
            celebrationsEnabled={settings.celebrationsEnabled !== false}
            checkoutAlternatives={settings.checkoutAlternatives} // [A]
            preferredDoubles={settings.preferredDoubles}
          />
        )}

        {currentPage === 'multiplayer' && (
          <MultiplayerView
            onMatchActiveChange={setIsInOnlineMatch}
            preferredDoubles={settings.preferredDoubles}
            checkoutAlternatives={settings.checkoutAlternatives}
            currentUser={currentUser}
            profile={profile}
            onFinishMatch={handleFinishMatch}
            onFinishCricket={handleSaveOnlineCricket}
            onFinishTraining={handleSaveOnlineTraining}
            language={settings.language}
            onLogin={handleLeaveGuest}
          />
        )}

        {currentPage === 'training' && (
          <TrainingView
            language={settings.language}
            playerId={profile.id}
            playerName={profile.nickname || profile.firstName}
            activeSession={activeTraining}
            history={trainingHistory}
            onUpdateActive={handleUpdateTraining}
            onFinish={handleFinishTraining}
            onReopen={handleReopenTraining}
            onStartPractice101={handleStartPractice101}
            inputBlocked={isNewGameModalOpen || isMobileMenuOpen}
          />
        )}

        {currentPage === 'stats' && (
          <StatisticsView
            matches={matchHistory}
            cricketGames={cricketHistory}
            players={players}
            language={settings.language}
            chartLengths={settings.chartLengths} // [A]
            preferredDoubles={settings.preferredDoubles}
          />
        )}

        {currentPage === 'heatmap' && (
          <HeatmapView
            matches={statsMatches}
            mode={statsMode}
            onModeChange={setStatsMode}
            players={players}
            language={settings.language}
          />
        )}

        {currentPage === 'leaderboard' && (
          <LeaderboardView
            matches={leaderboardMatches}
            mode={leaderboardMode}
            onModeChange={setStatsMode}
            players={players}
            language={settings.language}
            remoteEntries={currentUser ? leaderboardEntries : []}
            remoteStatus={currentUser ? leaderboardStatus : 'idle'}
            onRetryRemote={() => setLeaderboardReload((n) => n + 1)}
            selfId={currentUser?.uid ?? null}
            leaderboardSize={settings.leaderboardSize} // [A]
          />
        )}

        {currentPage === 'history' && (
          <MatchHistoryView
            matches={matchHistory}
            onStartNewGame={() => setIsNewGameModalOpen(true)}
            language={settings.language}
          />
        )}

        {currentPage === 'profile' && (
          <ProfileView
            profile={profile}
            stats={userStats}
            onUpdateProfile={handleUpdateProfile}
            currentUser={currentUser}
            onLogin={handleLeaveGuest}
            onLogout={handleLogout}
            language={settings.language}
            isAdmin={isAdmin} // [A]
          />
        )}

        {currentPage === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onClearData={handleClearData}
            clearsCloudData={!!currentUser && !guestMode} // [AI] tyhjennys poistaa myös pilvikopiot
            playerName={profile.nickname || profile.firstName}
            language={settings.language}
          />
        )}
      </main>

      {/* New Game Setup Modal */}
      {isNewGameModalOpen && (
        <NewGameModal
          onStartMatch={handleStartNewMatch}
          onStartCricket={handleStartCricket}
          onStartParty={handleStartParty}
          onClose={() => setIsNewGameModalOpen(false)}
          defaultPlayers={players}
          language={settings.language}
          defaultPreferredDoubles={settings.preferredDoubles}
          defaultMode={settings.defaultMode}
          defaultFinishRule={settings.defaultFinishRule}
          defaultSetsToWin={settings.defaultSetsToWin}
          defaultLegsToWin={settings.defaultLegsToWin}
        />
      )}

      {/* Mobile Bottom Navigation */}
      {!((currentPage === 'active_game' && activeMatch) || (currentPage === 'multiplayer' && isInOnlineMatch)) && <MobileNav
        currentPage={currentPage}
        onNavigate={handleNavigate}
        hasActiveGame={activeMatch !== null && !activeMatch.isFinished}
        onOpenMenu={() => setIsMobileMenuOpen(true)}
        language={settings.language}
      />}

      {/* Mobile Drawer */}
      <MobileMenuDrawer
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        onNavigate={handleNavigate}
        isGuest={!currentUser}
        onLogin={handleLeaveGuest}
        onLogout={handleLogout}
        language={settings.language}
      />
    </div>
  );
}

