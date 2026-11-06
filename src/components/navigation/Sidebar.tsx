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
  LogOut
} from 'lucide-react';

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
        {
          id: 'active_game',
          label: isFi ? 'Peli' : 'Active Game',
          icon: Target,
          badge: hasActiveGame ? (isFi ? 'Käynnissä' : 'Live') : undefined,
          pulse: hasActiveGame
        },
        {
          id: 'multiplayer',
          label: isFi ? 'Verkkomoninpeli' : 'Multiplayer',
          icon: Globe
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
    <aside className="hidden md:flex flex-col w-64 bg-[#0B0F17] border-r border-[#192233] p-5 shrink-0 min-h-screen select-none">
      {/* Brand */}
      <div
        className="flex items-center gap-3 px-2 py-1 mb-6 cursor-pointer group"
        onClick={() => onNavigate('dashboard')}
      >
        <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#00A87D] via-[#00C896] to-[#4EEDB8] flex items-center justify-center text-[#090B0F] font-black shadow-lg shadow-[#00C896]/20 group-hover:scale-105 transition-transform">
          <Target className="w-6 h-6 stroke-[2.5]" />
        </div>
        <div>
          <span className="text-xl font-black tracking-tight text-white block">
            DARTS <span className="text-[#00C896]">PRO</span>
          </span>
          <span className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider block -mt-1">
            {isFi ? 'Pistelaskuri Dartsiin' : 'Tournament System'}
          </span>
        </div>
      </div>

      {/* Kirjaudu sisään -painike vierailijalle */}
      {isGuest && onLogin && (
        <button
          type="button"
          onClick={onLogin}
          className="w-full flex items-center justify-center gap-2 mb-5 px-3.5 py-2.5 rounded-xl bg-[#00C896] text-[#090B0F] text-xs font-black min-h-[40px] shadow-lg shadow-[#00C896]/20 hover:brightness-110 transition-all"
        >
          <LogIn className="w-4 h-4 stroke-[2.5]" />
          {isFi ? 'Kirjaudu sisään' : 'Sign in'}
        </button>
      )}

      {/* Nav List with Sections */}
      <nav className="flex-1 space-y-5 overflow-y-auto pr-1">
        {sections.map((section) => (
          <div key={section.title} className="space-y-1">
            <div className="px-3 text-[10px] font-extrabold uppercase tracking-widest text-zinc-400 mb-1.5">
              {section.title}
            </div>
            <div className="space-y-1">
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = currentPage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all min-h-[40px] ${
                      isActive
                        ? 'bg-[#00C896] text-[#090B0F] shadow-lg shadow-[#00C896]/20 font-black'
                        : 'text-zinc-400 hover:text-white hover:bg-[#141B28]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-[#090B0F] stroke-[2.5]' : 'text-zinc-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>

                    {item.badge && (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-black uppercase tracking-wider ${
                          isActive
                            ? 'bg-[#090B0F] text-[#00C896]'
                            : 'bg-[#00C896]/20 text-[#00C896] border border-[#00C896]/30 animate-pulse'
                        }`}
                      >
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
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold text-zinc-400 hover:text-white hover:bg-[#141B28] min-h-[40px] transition-all"
          >
            <LogOut className="w-4 h-4 shrink-0 text-zinc-400" />
            <span className="truncate">{isFi ? 'Kirjaudu ulos' : 'Sign out'}</span>
          </button>
        )}
      </nav>

      {/* Footer Info */}
      <div className="pt-4 mt-2 border-t border-[#192233] px-2 text-[11px] text-zinc-400 flex items-center justify-between">
        <span>v1.2 • Darts Pro</span>
        <span className="flex items-center gap-1.5 text-[#00C896] font-semibold text-[11px]">
          <span className="w-2 h-2 rounded-full bg-[#00C896] inline-block animate-ping" />
          {isGuest ? (isFi ? 'Vierailija' : 'Guest') : (isFi ? 'Synkronoitu' : 'Cloud Sync')}
        </span>
      </div>
    </aside>
  );
};