import React from 'react';
import {
  LayoutDashboard,
  PlayCircle,
  Target,
  BarChart2,
  Menu
} from 'lucide-react';

interface MobileNavProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  hasActiveGame: boolean;
  onOpenMenu: () => void;
  language?: 'fi' | 'en';
}

export const MobileNav: React.FC<MobileNavProps> = ({
  currentPage,
  onNavigate,
  hasActiveGame,
  onOpenMenu,
  language = 'fi'
}) => {
  const isFi = language === 'fi';

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-zinc-950/95 backdrop-blur-lg border-t border-zinc-800 px-3 py-2 flex items-center justify-around">
      <button
        type="button"
        onClick={() => onNavigate('dashboard')}
        className={`flex flex-col items-center gap-1 p-1.5 transition-colors ${
          currentPage === 'dashboard' ? 'text-emerald-400 font-bold' : 'text-zinc-400'
        }`}
      >
        <LayoutDashboard className="w-5 h-5" />
        <span className="text-[10px]">{isFi ? 'Etusivu' : 'Home'}</span>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('new_game')}
        className={`flex flex-col items-center gap-1 p-1.5 transition-colors ${
          currentPage === 'new_game' ? 'text-emerald-400 font-bold' : 'text-zinc-400'
        }`}
      >
        <PlayCircle className="w-5 h-5" />
        <span className="text-[10px]">{isFi ? 'Uusi' : 'New'}</span>
      </button>

      {/* Main active game action button in center */}
      <button
        type="button"
        onClick={() => onNavigate('active_game')}
        className="relative -top-4 flex flex-col items-center"
      >
        <div className="w-13 h-13 rounded-2xl bg-gradient-to-tr from-emerald-500 to-emerald-400 text-zinc-950 flex items-center justify-center shadow-lg shadow-emerald-500/30 active:scale-95 transition-transform">
          <Target className="w-7 h-7 stroke-[2.5]" />
        </div>
        <span className="text-[10px] font-bold text-emerald-400 mt-1">
          {isFi ? 'Peli' : 'Game'}
        </span>
        {hasActiveGame && (
          <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full ring-2 ring-zinc-950 animate-ping" />
        )}
      </button>

      <button
        type="button"
        onClick={() => onNavigate('stats')}
        className={`flex flex-col items-center gap-1 p-1.5 transition-colors ${
          currentPage === 'stats' ? 'text-emerald-400 font-bold' : 'text-zinc-400'
        }`}
      >
        <BarChart2 className="w-5 h-5" />
        <span className="text-[10px]">{isFi ? 'Tilastot' : 'Stats'}</span>
      </button>

      <button
        type="button"
        onClick={onOpenMenu}
        className="flex flex-col items-center gap-1 p-1.5 text-zinc-400 hover:text-white transition-colors"
      >
        <Menu className="w-5 h-5" />
        <span className="text-[10px]">{isFi ? 'Valikko' : 'Menu'}</span>
      </button>
    </nav>
  );
};
