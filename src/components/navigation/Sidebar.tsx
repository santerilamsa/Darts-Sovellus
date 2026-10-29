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
  Globe
} from 'lucide-react';

interface SidebarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  hasActiveGame: boolean;
  language?: 'fi' | 'en';
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onNavigate,
  hasActiveGame,
  language = 'fi'
}) => {
  const isFi = language === 'fi';

  const navItems = [
    { id: 'dashboard', label: isFi ? 'Etusivu' : 'Dashboard', icon: LayoutDashboard },
    { id: 'new_game', label: isFi ? 'Uusi peli' : 'New Game', icon: PlayCircle },
    {
      id: 'active_game',
      label: isFi ? 'Peli' : 'Active Game',
      icon: Target,
      badge: hasActiveGame ? (isFi ? 'Käynnissä' : 'Live') : undefined
    },
    { id: 'multiplayer', label: isFi ? 'Verkkomoninpeli' : 'Multiplayer', icon: Globe },
    { id: 'stats', label: isFi ? 'Tilastot' : 'Statistics', icon: BarChart2 },
    { id: 'heatmap', label: isFi ? 'Lämpökartta' : 'Heatmap', icon: Flame },
    { id: 'leaderboard', label: isFi ? 'Tulostaulu' : 'Leaderboard', icon: Trophy },
    { id: 'history', label: isFi ? 'Pelihistoria' : 'Match History', icon: History },
    { id: 'profile', label: isFi ? 'Profiili' : 'Profile', icon: User },
    { id: 'settings', label: isFi ? 'Asetukset' : 'Settings', icon: Settings }
  ];

  return (
    <aside className="hidden md:flex flex-col w-64 bg-zinc-950 border-r border-zinc-800/80 p-5 shrink-0 min-h-screen">
      {/* Brand */}
      <div className="flex items-center gap-3 px-2 mb-8 cursor-pointer" onClick={() => onNavigate('dashboard')}>
        <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-600 to-emerald-400 flex items-center justify-center text-zinc-950 font-black shadow-lg shadow-emerald-500/20">
          <Target className="w-6 h-6 stroke-[2.5]" />
        </div>
        <div>
          <span className="text-xl font-black tracking-tight text-white block">
            DARTS <span className="text-emerald-400">PRO</span>
          </span>
          <span className="text-[10px] text-zinc-400 font-bold uppercase tracking-widest block -mt-1">
            Tournament System
          </span>
        </div>
      </div>

      {/* Nav List */}
      <nav className="flex-1 space-y-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentPage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs md:text-sm font-bold transition-all ${
                isActive
                  ? 'bg-emerald-500 text-zinc-950 shadow-md font-extrabold'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-4 h-4 ${isActive ? 'text-zinc-950 stroke-[2.5]' : 'text-zinc-400'}`} />
                <span>{item.label}</span>
              </div>
              {item.badge && (
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-black uppercase tracking-wider ${
                    isActive
                      ? 'bg-zinc-950 text-emerald-400'
                      : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 animate-pulse'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer Info */}
      <div className="pt-4 border-t border-zinc-800/80 px-2 text-[11px] text-zinc-500 flex items-center justify-between">
        <span>v1.0 • Finnish Darts</span>
        <span className="flex items-center gap-1 text-emerald-400 font-semibold">
          <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block animate-ping" />
          Pilvisynkronoitu
        </span>
      </div>
    </aside>
  );
};
