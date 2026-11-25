/** @file Provides the fixed mobile navigation controls. Code provenance requires author verification. */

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

/** Provides the fixed mobile navigation controls.  @remarks Code provenance requires author verification. */
export const MobileNav: React.FC<MobileNavProps> = ({
  currentPage,
  onNavigate,
  hasActiveGame,
  onOpenMenu,
  language = 'fi'
}) => {
  const isFi = language === 'fi';

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-ink/70 backdrop-blur-2xl border-t border-line px-2 py-1 flex items-center justify-around safe-area-bottom">
      {/* Etusivu */}
      <button
        type="button"
        onClick={() => onNavigate('dashboard')}
        className={`flex flex-col items-center justify-center min-w-[48px] min-h-[48px] p-1.5 transition-colors ${
          currentPage === 'dashboard' ? 'text-accent font-semibold' : 'text-stone-400 hover:text-stone-200'
        }`}
      >
        <LayoutDashboard className="w-5 h-5" />
        <span className="text-[10px] mt-0.5">{isFi ? 'Etusivu' : 'Home'}</span>
      </button>

      {/* Uusi peli */}
      <button
        type="button"
        onClick={() => onNavigate('new_game')}
        className={`flex flex-col items-center justify-center min-w-[48px] min-h-[48px] p-1.5 transition-colors ${
          currentPage === 'new_game' ? 'text-accent font-semibold' : 'text-stone-400 hover:text-stone-200'
        }`}
      >
        <PlayCircle className="w-5 h-5" />
        <span className="text-[10px] mt-0.5">{isFi ? 'Uusi' : 'New'}</span>
      </button>

      {/* Main active game action button in center */}
      <button
        type="button"
        onClick={() => onNavigate('active_game')}
        className="relative -top-3.5 flex flex-col items-center justify-center min-w-[54px] min-h-[54px]"
        aria-label={isFi ? 'Aktiivinen peli' : 'Active Game'}
      >
        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-accent to-accent-hi text-ink flex items-center justify-center active:scale-95 transition-transform ring-4 ring-ink shadow-[0_8px_24px_-6px_var(--color-accent)]">
          <Target className="w-6 h-6" />
        </div>
        <span className="text-[10px] font-medium text-chalk mt-0.5">
          {isFi ? 'Peli' : 'Game'}
        </span>
        {hasActiveGame && (
          <span className="absolute top-0 right-1 w-3 h-3 bg-signal rounded-full ring-2 ring-ink live-dot" />
        )}
      </button>

      {/* Tilastot */}
      <button
        type="button"
        onClick={() => onNavigate('stats')}
        className={`flex flex-col items-center justify-center min-w-[48px] min-h-[48px] p-1.5 transition-colors ${
          currentPage === 'stats' ? 'text-accent font-semibold' : 'text-stone-400 hover:text-stone-200'
        }`}
      >
        <BarChart2 className="w-5 h-5" />
        <span className="text-[10px] mt-0.5">{isFi ? 'Tilastot' : 'Stats'}</span>
      </button>

      {/* Valikko */}
      <button
        type="button"
        onClick={onOpenMenu}
        className="flex flex-col items-center justify-center min-w-[48px] min-h-[48px] p-1.5 text-stone-400 hover:text-chalk transition-colors"
      >
        <Menu className="w-5 h-5" />
        <span className="text-[10px] mt-0.5">{isFi ? 'Valikko' : 'Menu'}</span>
      </button>
    </nav>
  );
};
