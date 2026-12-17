/** @file Coordinates authentication, navigation, settings and the active match. Code provenance requires author verification. */

import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { User } from 'firebase/auth';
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
import { countsTowardStats, initializeMatch } from './engine/scoring';
import { aggregatePlayerStats } from './engine/playerStats';
import { auth, logoutUser } from './firebase/config';
import { FirestoreService } from './firebase/service';
import { AuthView } from './components/auth/AuthView';
import { NicknameSetup } from './components/auth/NicknameSetup';
import { Sidebar } from './components/navigation/Sidebar';
import { MobileNav } from './components/navigation/MobileNav';
import { MobileMenuDrawer } from './components/navigation/MobileMenuDrawer';
import { useAppearance } from './hooks/useAppearance';
import { useAuthSync } from './hooks/useAuthSync';
import { useLeaderboard } from './hooks/useLeaderboard';
import { DashboardView } from './components/dashboard/DashboardView';
import { ActiveGameView } from './components/game/ActiveGameView';
import { NewGameModal } from './components/game/NewGameModal';

import { fetchUserSettings, saveUserSettings } from './firebase/userSettings'; // [A]
import { SettingsSync } from './engine/settingsSync';

import { deviceSettings } from './engine/settings';
import { GUEST_PLAYER_ID, withoutDemo } from './engine/guestMatches';
import { generateDemoData, hasDemoData, hasRealData } from './engine/demoData';
import { DemoBanner } from './components/dashboard/DemoBanner';
import { clearPendingInvite, takeInviteFromLocation } from './engine/inviteLink';
import {
  flushPendingUploads,
  mergeMatches,
  queueMatchUpload,
  queueMissingLongMatches
} from './engine/cloudSync';
import { flushPendingTraining, mergeTraining, queueMissingTraining, queueTrainingUpload } from './engine/trainingSync';

// Harvemmin avattavat näkymät ladataan vasta, kun käyttäjä avaa ne. Etusivu ja pelinäkymä ovat
// pääpaketissa, jotta sovellus käynnistyy ja peli alkaa ilman lisälatausta.
const StatisticsView = lazy(() => import('./components/stats/StatisticsView').then((m) => ({ default: m.StatisticsView })));
const HeatmapView = lazy(() => import('./components/heatmap/HeatmapView').then((m) => ({ default: m.HeatmapView })));
const LeaderboardView = lazy(() => import('./components/leaderboard/LeaderboardView').then((m) => ({ default: m.LeaderboardView })));
const MatchHistoryView = lazy(() => import('./components/history/MatchHistoryView').then((m) => ({ default: m.MatchHistoryView })));
const ProfileView = lazy(() => import('./components/profile/ProfileView').then((m) => ({ default: m.ProfileView })));
const SettingsView = lazy(() => import('./components/settings/SettingsView').then((m) => ({ default: m.SettingsView })));
const MultiplayerView = lazy(() => import('./components/multiplayer/MultiplayerView').then((m) => ({ default: m.MultiplayerView })));
const TrainingView = lazy(() => import('./components/training/TrainingView').then((m) => ({ default: m.TrainingView })));

/** Coordinates authentication, navigation, settings and the active match.  @remarks Code provenance requires author verification. */
export default function App() {
  // Kutsulinkillä avattu huonekoodi odottaa, kunnes verkkopelinäkymä liittyy huoneeseen.
  const [pendingInvite, setPendingInvite] = useState<string | null>(() => takeInviteFromLocation());
  const [currentPage, setCurrentPage] = useState<string>(() => (pendingInvite ? 'multiplayer' : 'dashboard'));
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  // Profiili on null, kunnes käyttäjä on kirjautunut (ei oletusprofiilia).
  const [profile, setProfile] = useState<UserProfile | null>(StorageService.getProfile());
  // Kertoo, että Firebase on kertonut kirjautumistilan. Ennen sitä ei näytetä kirjautumisnäkymää turhaan.
  const [authReady, setAuthReady] = useState(false);
  // Vierailijatila: käyttäjä pelaa ilman kirjautumista (pelit vain tässä selaimessa).
  const [guestMode, setGuestMode] = useState<boolean>(StorageService.isGuest());
  const [settings, setSettings] = useState<AppSettings>(StorageService.getSettings());
  // Pilviasetuksiin kirjoitetaan vasta, kun ne on ensin luettu (ks. SettingsSync).
  const [settingsSync] = useState(() => new SettingsSync(fetchUserSettings, saveUserSettings));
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


  // [AI] Käyttäjä, jonka pilvihistoria on saatu haettua. Ennen sitä paikallinen historia voi olla vajaa
  // (uusi laite, ei verkkoa), eikä siitä laskettu yhteenveto saa korvata pilvessä olevaa.
  const [historySyncedFor, setHistorySyncedFor] = useState<string | null>(null);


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

  // Yhdistää pilven harjoitukset paikalliseen historiaan. Keskeneräiseksi avattu peli jää pois, ettei sen vanha
  // päättynyt kopio palaa historiaan; se tallentuu uudelleen, kun peli päättyy.
  const applyCloudTraining = (userId: string, cloud: TrainingSession[]) => {
    const activeId = StorageService.getActiveTraining()?.id;
    const merged = mergeTraining(StorageService.getTrainingHistory(), cloud.filter((s) => s.id !== activeId));
    StorageService.saveTrainingHistory(merged);
    setTrainingHistory(merged);
    queueMissingTraining(userId, cloud);
    void flushPendingTraining(userId, FirestoreService.uploadTraining);
  };

  const { leaderboardEntries, leaderboardStatus, leaderboardReload, setLeaderboardReload, resetLeaderboard } = useLeaderboard({
    currentPage,
    currentUser,
    profile,
    authReady,
    matchHistory,
    historySyncedFor
  });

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


  useAppearance(settings);

  // [AI] Yksikkötestejä ei enää ajeta selaimessa joka käynnistyksellä (ne ajetaan CI:ssä npm testillä),
  // eikä yhteystarkistus lue sääntöjen estämää test/connection-dokumenttia.

  // Edellisen käyttäjän tilikohtaiset asetukset pois, ettei uusi tili tallenna niitä omaan pilveensä.
  const resetAccountSettings = () => {
    const next = deviceSettings(StorageService.getSettings());
    setSettings(next);
    StorageService.saveSettings(next);
  };


  // Pilvestä haetut asetukset käyttöön tässä selaimessa.
  const applyCloudSettings = (next: AppSettings) => {
    setSettings(next);
    StorageService.saveSettings(next);
  };


  // Kirjautumistilan kuuntelu: profiilin, asetusten ja otteluiden synkronointi pilven kanssa.
  useAuthSync({
    setCurrentUser,
    setHistorySyncedFor,
    setIsAdmin,
    setProfile,
    setAuthReady,
    setGuestMode,
    setPlayers,
    setActiveMatch,
    setTrainingHistory,
    setActiveTraining,
    setActiveCricket,
    setActiveParty,
    setCricketHistory,
    setMatchHistory,
    settingsSync,
    applyCloudSettings,
    resetAccountSettings,
    applyCloudMatches,
    applyCloudTraining
  });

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
    return guestProfile;
  };

  // Vierailijan omat pelit (ei esimerkkidataa): esimerkkidatan tarjoaminen vaatii tyhjän historian, ettei se
  // ylikirjoita mitään. Muiden tilien pelit samassa selaimessa eivät ole vierailijan.
  const guestHasRealGames = hasRealData({
    matches: matchHistory,
    cricket: cricketHistory.filter((g) => g.players.some((p) => p.id === GUEST_PLAYER_ID)),
    training: trainingHistory.filter((t) => t.playerId === GUEST_PLAYER_ID)
  });
  const demoLoaded = guestMode && !currentUser && hasDemoData({ matches: matchHistory, cricket: cricketHistory, training: trainingHistory });
  const canLoadDemo = guestMode && !currentUser && !guestHasRealGames && !demoLoaded;

  // Lataa keksityn pelihistorian vierailijalle. Data tallentuu vain tähän selaimeen ja tunnistetaan demo_-tunnuksesta.
  const loadDemoData = (guest: UserProfile) => {
    const demo = generateDemoData({ playerId: guest.id, playerName: guest.nickname || guest.firstName });
    const matches = mergeMatches(demo.matches, StorageService.getMatchHistory());
    StorageService.saveMatchHistory(matches);
    StorageService.saveTrainingHistory([...demo.training, ...StorageService.getTrainingHistory()]);
    StorageService.saveCricketHistory([...demo.cricket, ...StorageService.getCricketHistory()]);
    setMatchHistory(matches);
    setTrainingHistory(StorageService.getTrainingHistory());
    setCricketHistory(StorageService.getCricketHistory());
  };

  // Kirjautumisnäkymän "Kokeile esimerkkidatalla": vierastila päälle ja esimerkkidata, jos historia on tyhjä.
  const handleTryDemo = () => {
    const guest = handleContinueAsGuest();
    if (!guestHasRealGames) loadDemoData(guest);
  };

  // Poistaa vain esimerkkidatan; oikeat pelit säilyvät.
  const handleRemoveDemo = () => {
    const matches = withoutDemo(StorageService.getMatchHistory());
    StorageService.saveMatchHistory(matches);
    StorageService.saveTrainingHistory(withoutDemo(StorageService.getTrainingHistory()));
    StorageService.saveCricketHistory(withoutDemo(StorageService.getCricketHistory()));
    setMatchHistory(matches);
    setTrainingHistory(StorageService.getTrainingHistory());
    setCricketHistory(StorageService.getCricketHistory());
  };

  // Vierailija haluaa kirjautua: palataan kirjautumisnäkymään.
  const handleLeaveGuest = () => {
    StorageService.setGuest(false);
    setGuestMode(false);
  };

  // Määritelty ennen alla olevia varhaisia return-lauseita, koska nimimerkkinäkymä käyttää tätä.
  /** Signs out and clears the local user session.  @remarks Code provenance requires author verification. */
  const handleLogout = async () => {
    await logoutUser();
    setIsAdmin(false); // [A]
    resetLeaderboard(); // [AI] Julkiset tulostaulutiedot eivät saa jäädä näkyviin uloskirjautumisen jälkeen (vieras ei saa nähdä niitä)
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
        onTryDemo={handleTryDemo}
        language={settings.language}
        onLanguageChange={(lang) => {
          const next = { ...settings, language: lang };
          setSettings(next);
          StorageService.saveSettings(next);
        }}
      />
    );
  }

  // Ensimmäinen Google-kirjautuminen: nimimerkki valitaan ennen kuin mitään näytetään muille.
  if (currentUser && profile.needsNickname) {
    const chooseNickname = async (nickname: string) => {
      const { needsNickname: _pending, ...rest } = profile;
      const updated: UserProfile = { ...rest, nickname };
      // Pilvitallennus ensin: jos se epäonnistuu, valinta kysytään uudelleen eikä profiili jää puolitiehen.
      await FirestoreService.updateUserProfile(currentUser.uid, updated);
      if (auth.currentUser?.uid !== updated.id) return;
      setProfile(updated);
      StorageService.saveProfile(updated);
      const updatedPlayers = players.map((p) => (p.id === updated.id ? { ...p, name: nickname } : p));
      setPlayers(updatedPlayers);
      StorageService.savePlayers(updatedPlayers);
    };
    return (
      <NicknameSetup
        language={settings.language}
        onSubmit={chooseNickname}
        onLogout={() => void handleLogout()}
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
    settingsSync.markChanged(settings, updated);
    setSettings(updated);
    StorageService.saveSettings(updated);

    // [A] Kirjautuneen käyttäjän asetukset tallennetaan myös Firestoreen (users/{uid}.settings).
    // Viive 800 ms: numerokenttien näppäily ei aiheuta kirjoitusta jokaisesta merkistä.
    if (currentUser) {
      const uid = currentUser.uid;
      if (settingsSaveTimer.current) clearTimeout(settingsSaveTimer.current);
      settingsSaveTimer.current = setTimeout(() => {
        settingsSync
          .sync(uid, StorageService.getSettings, applyCloudSettings)
          .catch((err) => console.warn('User settings save failed:', err));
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
    // Muiden tilien harjoitukset ja Cricket-pelit säilyvät, joten listat luetaan uudelleen.
    StorageService.clearHistory(currentUser?.uid ?? GUEST_PLAYER_ID);
    setMatchHistory([]);
    setTrainingHistory(StorageService.getTrainingHistory());
    setCricketHistory(StorageService.getCricketHistory());
    // [AI] Keskeneräistä peliä ei poisteta; vain pelattujen otteluiden historia tyhjennetään.
    // [AI] Kirjautuneella käyttäjällä myös pilvikopiot poistetaan, muuten ne palaisivat seuraavassa kirjautumisessa.
    if (currentUser && !StorageService.isGuest()) {
      FirestoreService.deleteAllMatches(currentUser.uid).catch((err) =>
        console.warn('Cloud history delete warning:', err)
      );
      FirestoreService.deleteAllTraining(currentUser.uid).catch((err) =>
        console.warn('Cloud training delete warning:', err)
      );
    }
  };

  // [AI] Harjoituspelit: keskeneräinen peli säilyy sivun päivityksen yli, päättynyt tallennetaan historiaan.
  const handleUpdateTraining = (session: TrainingSession | null) => {
    setActiveTraining(session);
    StorageService.saveActiveTraining(session);
  };

  // [AI] Päättynyt verkkoharjoituspeli (Halve-It, Around the Clock) tallennetaan harjoitushistoriaan koskematta käynnissä olevaan yksinpeliin.
  const handleSaveOnlineTraining = (session: TrainingSession) => {
    // Merkintä vasta historiaan: huoneen tilaan sitä ei lisätä, koska Firestore-säännöt rajaavat sen kentät.
    const saved = { ...session, online: true } as TrainingSession;
    StorageService.saveCompletedTraining(saved);
    setTrainingHistory(StorageService.getTrainingHistory());
    uploadTraining(saved);
  };

  // Päättynyt harjoitus lähetysjonoon ja pilveen (vain kirjautuneelle; vierastila pysyy paikallisena).
  const uploadTraining = (session: TrainingSession) => {
    if (!currentUser || StorageService.isGuest()) return;
    queueTrainingUpload(currentUser.uid, session);
    void flushPendingTraining(currentUser.uid, FirestoreService.uploadTraining);
  };

  const handleFinishTraining = (session: TrainingSession) => {
    StorageService.saveCompletedTraining(session);
    setActiveTraining(null);
    setTrainingHistory(StorageService.getTrainingHistory());
    uploadTraining(session);
  };

  const handleReopenTraining = (finished: TrainingSession, reopened: TrainingSession) => {
    const remaining = StorageService.getTrainingHistory().filter((t) => t.id !== finished.id);
    StorageService.saveTrainingHistory(remaining);
    setTrainingHistory(remaining);
    handleUpdateTraining(reopened);
    // Pilven päättynyt kopio poistetaan; peli tallentuu uudelleen, kun se päättyy.
    if (currentUser && !StorageService.isGuest()) {
      StorageService.removePendingTraining(currentUser.uid, finished.id);
      FirestoreService.deleteTraining(currentUser.uid, finished.id).catch((err) =>
        console.warn('Cloud training delete warning:', err)
      );
    }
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
        {demoLoaded && ['dashboard', 'stats', 'heatmap', 'history', 'training', 'leaderboard'].includes(currentPage) && (
          <DemoBanner language={settings.language} onRemove={handleRemoveDemo} />
        )}
        <Suspense fallback={<p className="py-12 text-center text-stone-400">{settings.language === 'en' ? 'Loading…' : 'Ladataan…'}</p>}>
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
            onLoadDemo={canLoadDemo ? () => loadDemoData(profile) : undefined}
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
            inviteCode={pendingInvite}
            onInviteHandled={() => {
              clearPendingInvite();
              setPendingInvite(null);
            }}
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
            matches={matchHistory}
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
            trainingHistory={trainingHistory}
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
        </Suspense>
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

