import { AppSettings, MatchState, Player, UserProfile } from '../types/darts';

const SETTINGS_KEY = 'darts_pro_settings_v1';
const PROFILE_KEY = 'darts_pro_profile_v1';
const MATCH_HISTORY_KEY = 'darts_pro_history_v1';
const ACTIVE_MATCH_KEY = 'darts_pro_active_match_v1';
const PLAYERS_KEY = 'darts_pro_players_v1';

// In-memory fallback cache when window.localStorage is unavailable (Node.js test runners / restricted storage)
const memoryStore: Record<string, string> = {};

function safeGetItem(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch {
    // ignore
  }
  return memoryStore[key] || null;
}

function safeSetItem(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    } else if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // ignore
  }
  memoryStore[key] = value;
}

function safeRemoveItem(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    } else if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
  delete memoryStore[key];
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'fi',
  soundEnabled: true,
  defaultMode: 501,
  defaultFinishRule: 'double_out',
  defaultSetsToWin: 1,
  defaultLegsToWin: 2,
  hapticsEnabled: true,
  celebrationsEnabled: true
};

export const DEFAULT_PROFILE: UserProfile = {
  id: 'user_testaaja',
  firstName: 'Testaaja',
  lastName: 'Testaaja',
  nickname: 'Testaaja',
  email: 'admin@example.com',
  avatarColor: '#10b981', // Emerald
  joinedAt: Date.now() - 30 * 24 * 3600 * 1000
};

export const DEFAULT_PLAYERS: Player[] = [
  {
    id: 'user_testaaja',
    name: 'Testaaja',
    isGuest: false,
    avatarColor: '#10b981'
  },
  {
    id: 'player_guest_2',
    name: 'Pelaaja 2',
    isGuest: true,
    avatarColor: '#3b82f6'
  }
];

export class StorageService {
  // Settings
  static getSettings(): AppSettings {
    const data = safeGetItem(SETTINGS_KEY);
    if (data) {
      try {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(data) };
      } catch {
        // ignore
      }
    }
    return DEFAULT_SETTINGS;
  }

  static saveSettings(settings: AppSettings): void {
    safeSetItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  // Profile
  static getProfile(): UserProfile {
    const data = safeGetItem(PROFILE_KEY);
    if (data) {
      try {
        return { ...DEFAULT_PROFILE, ...JSON.parse(data) };
      } catch {
        // ignore
      }
    }
    return DEFAULT_PROFILE;
  }

  static saveProfile(profile: UserProfile): void {
    safeSetItem(PROFILE_KEY, JSON.stringify(profile));
  }

  // Saved Players
  static getSavedPlayers(): Player[] {
    const data = safeGetItem(PLAYERS_KEY);
    if (data) {
      try {
        return JSON.parse(data);
      } catch {
        // ignore
      }
    }
    return DEFAULT_PLAYERS;
  }

  static savePlayers(players: Player[]): void {
    safeSetItem(PLAYERS_KEY, JSON.stringify(players));
  }

  // Active Match
  static getActiveMatch(): MatchState | null {
    const data = safeGetItem(ACTIVE_MATCH_KEY);
    if (data) {
      try {
        return JSON.parse(data);
      } catch {
        // ignore
      }
    }
    return null;
  }

  static saveActiveMatch(match: MatchState | null): void {
    if (match) {
      safeSetItem(ACTIVE_MATCH_KEY, JSON.stringify(match));
    } else {
      safeRemoveItem(ACTIVE_MATCH_KEY);
    }
  }

  // Match History
  static getMatchHistory(): MatchState[] {
    const data = safeGetItem(MATCH_HISTORY_KEY);
    if (data) {
      try {
        return JSON.parse(data);
      } catch {
        // ignore
      }
    }
    return [];
  }

  static saveCompletedMatch(match: MatchState): void {
    const history = this.getMatchHistory();
    const updated = [match, ...history.filter((m) => m.id !== match.id)];
    safeSetItem(MATCH_HISTORY_KEY, JSON.stringify(updated));
    this.saveActiveMatch(null); // clear active match upon completion
  }

  static clearHistory(): void {
    safeRemoveItem(MATCH_HISTORY_KEY);
    safeRemoveItem(ACTIVE_MATCH_KEY);
  }
}
