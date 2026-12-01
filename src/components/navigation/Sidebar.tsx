/** @file Provides desktop navigation and account actions. Code provenance requires author verification. */

import React from 'react';
import {
  LayoutDashboard,
  PlayCircle,
  Target,
  BarChart2,
  Flame,
  Trophy,
  History,
  User,
  Settings,
  Globe,
  LogIn,
  LogOut,
  Zap
} from 'lucide-react';
import { BrandMark } from './BrandMark';

interface SidebarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  hasActiveGame: boolean;
  // Vierailijalle näytetään kirjautumispainike valikon yläosassa.
  isGuest?: boolean;
  onLogin?: () => void;
  // Kirjautuneelle näytetään uloskirjautumispainike valikon alaosassa.
  onLogout?: () => void;
  language?: 'fi' | 'en';
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  pulse?: boolean;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

/** Provides desktop navigation and account actions.  @remarks Code provenance requires author verification. */
export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onNavigate,
  hasActiveGame,
  isGuest = false,
  onLogin,
  onLogout,
  language = 'fi'
}) => {
  const isFi = language === 'fi';

  const sections: NavSection[] = [
    {
      title: isFi ? 'Päävalikko' : 'Main',
      items: [
        {
          id: 'dashboard',
          label: isFi ? 'Etusivu' : 'Dashboard',
          icon: LayoutDashboard
        }
      ]
    },
    {
      title: isFi ? 'Pelaaminen' : 'Game Modes',
      items: [
        {
          id: 'new_game',
          label: isFi ? 'Uusi ottelu' : 'New Match',
          icon: PlayCircle
        },
        // [AI] Peli-kohta näkyy vain, kun ottelu on käynnissä (ei uuden ottelun rinnalla ilman peliä).
        ...(hasActiveGame
          ? [
              {
                id: 'active_game',
                label: isFi ? 'Peli' : 'Active Game',
                icon: Target,
                badge: isFi ? 'Käynnissä' : 'Live',
                pulse: true
              }
            ]
          : []),
        {
          id: 'multiplayer',
          label: isFi ? 'Verkkomoninpeli' : 'Multiplayer',
          icon: Globe
        },
        {
          id: 'training',
          label: isFi ? 'Harjoittelu' : 'Training',
          icon: Zap
        }
      ]
    },
    {
      title: isFi ? 'Tilastot' : 'Analytics',
      items: [
        {
          id: 'stats',
          label: isFi ? 'Yleiskatsaus' : 'Overview',
          icon: BarChart2
        },
        {
          id: 'heatmap',
          label: isFi ? 'Lämpökartta' : 'Heatmap',
          icon: Flame
        },
        {
          id: 'leaderboard',
          label: isFi ? 'Tulostaulu' : 'Leaderboard',
          icon: Trophy
        },
        {
          id: 'history',
          label: isFi ? 'Pelihistoria' : 'Match History',
          icon: History
        }
      ]
    },
    {
      title: isFi ? 'Käyttäjä' : 'Account',
      items: [
        {
          id: 'profile',
          label: isFi ? 'Profiili & saavutukset' : 'Profile & Awards',
          icon: User
        },
        {
          id: 'settings',
          label: isFi ? 'Asetukset' : 'Settings',
          icon: Settings
        }
      ]
    }
  ];

  return (
    <aside className="hidden md:flex flex-col w-64 bg-ink/40 backdrop-blur-xl border-r border-line p-5 shrink-0 h-screen sticky top-0 select-none">
      {/* Brand */}
      <div
        className="px-2 py-1 mb-8 cursor-pointer"
        onClick={() => onNavigate('dashboard')}
      >
        <BrandMark subtitle={isFi ? 'Pistelaskuri ja tilastot' : 'Scoring & stats'} />
      </div>

      {/* Kirjaudu sisään -painike vierailijalle */}
      {isGuest && onLogin && (
        <button
          type="button"
          onClick={onLogin}
          className="w-full flex items-center justify-center gap-2 mb-5 px-3.5 py-2.5 rounded-lg bg-chalk text-ink text-xs font-semibold min-h-[40px] hover:bg-chalk-hi transition-colors"
        >
          <LogIn className="w-4 h-4 stroke-2" />
          {isFi ? 'Kirjaudu sisään' : 'Sign in'}
        </button>
      )}

      {/* Nav List with Sections */}
      <nav className="flex-1 space-y-6 overflow-y-auto pr-1">
        {sections.map((section) => (
          <div key={section.title} className="space-y-1">
            <div className="px-3 eyebrow mb-2">
              {section.title}
            </div>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = currentPage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={`group relative w-full flex items-center justify-between px-3 py-2 rounded-md text-[13px] transition-colors min-h-[38px] ${
                      isActive
                        ? 'bg-gradient-to-r from-accent/15 via-accent/5 to-transparent text-chalk font-medium before:absolute before:left-0 before:top-2 before:bottom-2 before:w-0.5 before:rounded-full before:bg-accent before:shadow-[0_0_12px_2px_var(--color-accent)]'
                        : 'text-stone-400 hover:text-chalk hover:bg-panel'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-accent drop-shadow-[0_0_6px_var(--color-accent)]' : 'text-stone-500 group-hover:text-stone-300'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>

                    {item.badge && (
                      <span
                        className="flex items-center gap-1.5 text-[11px] font-medium text-signal"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-signal live-dot" />
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Kirjaudu ulos -painike kirjautuneelle käyttäjälle */}
        {!isGuest && onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-[13px] text-stone-400 hover:text-chalk hover:bg-panel min-h-[38px] transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0 text-stone-500" />
            <span className="truncate">{isFi ? 'Kirjaudu ulos' : 'Sign out'}</span>
          </button>
        )}
      </nav>

      {/* Footer Info */}
      <div className="pt-4 mt-2 border-t border-line px-2 text-[11px] text-stone-500 flex items-center justify-between">
        <span>v1.2</span>
        <span className="flex items-center gap-1.5 text-stone-400 text-[11px]">
          <span className={`w-1.5 h-1.5 rounded-full inline-block ${isGuest ? 'bg-stone-500' : 'bg-accent'}`} />
          {isGuest ? (isFi ? 'Vierailija' : 'Guest') : (isFi ? 'Synkronoitu' : 'Cloud Sync')}
        </span>
      </div>
    </aside>
  );
};
