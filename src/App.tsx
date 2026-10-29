import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  MatchState,
  UserProfile,
  AppSettings,
  Player,
  PlayerStats
} from './types/darts';
import {
  StorageService,
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  DEFAULT_PLAYERS
} from './engine/storage';
import {
  aggregatePlayerStats,
  initializeMatch
} from './engine/scoring';
import { runScoringTests } from './engine/scoring.test';
import { auth, validateFirestoreConnection, loginWithGoogle, logoutUser } from './firebase/config';
import { FirestoreService } from './firebase/service';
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
import { MultiplayerView } from './components/multiplayer/MultiplayerView';
import { sounds } from './engine/audio';

export default function App() {
  const [currentPage, setCurrentPage] = useState<string>('dashboard');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile>(StorageService.getProfile());
  const [settings, setSettings] = useState<AppSettings>(StorageService.getSettings());
  const [players, setPlayers] = useState<Player[]>(StorageService.getSavedPlayers());
  const [activeMatch, setActiveMatch] = useState<MatchState | null>(StorageService.getActiveMatch());
  const [matchHistory, setMatchHistory] = useState<MatchState[]>(StorageService.getMatchHistory());
  const [isNewGameModalOpen, setIsNewGameModalOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Synchronize audio setting
  useEffect(() => {
    sounds.enabled = settings.soundEnabled;
  }, [settings.soundEnabled]);

  // Run internal verification test on launch and test Firestore connection
  useEffect(() => {
    const testOutcome = runScoringTests();
    if (testOutcome.allPassed) {
      console.log('Darts Pro: Scoring engine unit tests passed (100%).');
    }
    validateFirestoreConnection().then((connected) => {
      console.log('Darts Pro: Firestore connection verified:', connected);
    });
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        try {
          const syncedProfile = await FirestoreService.syncUserProfile(user, profile);
          setProfile(syncedProfile);
          StorageService.saveProfile(syncedProfile);

          // Sync cloud matches
          const cloudMatches = await FirestoreService.getMatches();
          if (cloudMatches && cloudMatches.length > 0) {
            // Merge with local matches by ID
            const localMatches = StorageService.getMatchHistory();
            const existingIds = new Set(localMatches.map((m) => m.id));
            const merged = [...localMatches];
            cloudMatches.forEach((cm) => {
              if (!existingIds.has(cm.id)) {
                merged.push(cm);
                existingIds.add(cm.id);
              }
            });
            merged.sort((a, b) => b.createdAt - a.createdAt);
            setMatchHistory(merged);
            localStorage.setItem('darts_pro_history_v1', JSON.stringify(merged));
          }
        } catch (err) {
          console.warn('Firebase profile/match sync warning:', err);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  // Compute stats for current profile
  const userStats: PlayerStats = aggregatePlayerStats(
    matchHistory,
    profile.id,
    profile.nickname || profile.firstName
  );

  // Handlers
  const handleStartNewMatch = (newMatch: MatchState) => {
    setActiveMatch(newMatch);
    StorageService.saveActiveMatch(newMatch);
    setIsNewGameModalOpen(false);
    setCurrentPage('active_game');
  };

  const handleUpdateActiveMatch = (updated: MatchState) => {
    setActiveMatch(updated);
    StorageService.saveActiveMatch(updated);
  };

  const handleFinishMatch = async (completedMatch: MatchState) => {
    setActiveMatch(completedMatch);
    StorageService.saveCompletedMatch(completedMatch);
    setMatchHistory(StorageService.getMatchHistory());

    // Save to Firestore if authenticated
    if (currentUser) {
      try {
        await FirestoreService.saveMatch(completedMatch, currentUser.uid);
      } catch (err) {
        console.warn('Cloud save warning:', err);
      }
    }
  };

  const handleUpdateProfile = (updated: UserProfile) => {
    setProfile(updated);
    StorageService.saveProfile(updated);

    // Also update in players list
    const updatedPlayers = players.map((p) =>
      p.id === updated.id
        ? { ...p, name: updated.nickname || updated.firstName, avatarColor: updated.avatarColor }
        : p
    );
    setPlayers(updatedPlayers);
    StorageService.savePlayers(updatedPlayers);
  };

  const handleUpdateSettings = (updated: AppSettings) => {
    setSettings(updated);
    StorageService.saveSettings(updated);
  };

  const handleClearData = () => {
    StorageService.clearHistory();
    setMatchHistory([]);
    setActiveMatch(null);
  };

  const handleNavigate = (page: string) => {
    if (page === 'new_game') {
      setIsNewGameModalOpen(true);
      return;
    }
    if (page === 'active_game' && !activeMatch) {
      setIsNewGameModalOpen(true);
      return;
    }
    setCurrentPage(page);
  };

  return (
    <div className="min-h-screen bg-[#090B0F] text-zinc-100 flex flex-col md:flex-row antialiased font-sans">
      {/* Desktop Sidebar */}
      <Sidebar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        hasActiveGame={activeMatch !== null && !activeMatch.isFinished}
        language={settings.language}
      />

      {/* Main Content Area */}
      <main className="flex-1 min-h-screen flex flex-col overflow-y-auto px-4 md:px-8 py-6 max-w-7xl mx-auto w-full">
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

        {currentPage === 'active_game' && activeMatch && (
          <ActiveGameView
            match={activeMatch}
            onUpdateMatch={handleUpdateActiveMatch}
            onFinishMatch={handleFinishMatch}
            onExit={() => setCurrentPage('dashboard')}
            language={settings.language}
            celebrationsEnabled={settings.celebrationsEnabled !== false}
          />
        )}

        {currentPage === 'multiplayer' && (
          <MultiplayerView
            currentUser={currentUser}
            profile={profile}
            onFinishMatch={handleFinishMatch}
            language={settings.language}
          />
        )}

        {currentPage === 'stats' && (
          <StatisticsView
            matches={matchHistory}
            players={players}
            language={settings.language}
          />
        )}

        {currentPage === 'heatmap' && (
          <HeatmapView
            matches={matchHistory}
            players={players}
            language={settings.language}
          />
        )}

        {currentPage === 'leaderboard' && (
          <LeaderboardView
            matches={matchHistory}
            players={players}
            language={settings.language}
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
            onLogin={loginWithGoogle}
            onLogout={logoutUser}
            language={settings.language}
          />
        )}

        {currentPage === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onClearData={handleClearData}
            language={settings.language}
          />
        )}
      </main>

      {/* New Game Setup Modal */}
      {isNewGameModalOpen && (
        <NewGameModal
          onStartMatch={handleStartNewMatch}
          onClose={() => setIsNewGameModalOpen(false)}
          defaultPlayers={players}
          language={settings.language}
        />
      )}

      {/* Mobile Bottom Navigation */}
      <MobileNav
        currentPage={currentPage}
        onNavigate={handleNavigate}
        hasActiveGame={activeMatch !== null && !activeMatch.isFinished}
        onOpenMenu={() => setIsMobileMenuOpen(true)}
        language={settings.language}
      />

      {/* Mobile Drawer */}
      <MobileMenuDrawer
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        onNavigate={handleNavigate}
        language={settings.language}
      />
    </div>
  );
}
