/** @file Displays the mobile navigation menu and account actions. Code provenance requires author verification. */

import React from 'react';
import {
  X,
  Globe,
  Flame,
  Trophy,
  History,
  User,
  Settings,
  Target,
  PlayCircle,
  BarChart2,
  LogIn,
  LogOut,
  Dumbbell
} from 'lucide-react';
import { BrandMark } from './BrandMark';

interface MobileMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (page: string) => void;
  // Vierailijalle näytetään kirjautumispainike valikon yläosassa.
  isGuest?: boolean;
  onLogin?: () => void;
  // Kirjautuneelle näytetään uloskirjautumispainike valikon alaosassa.
  onLogout?: () => void;
  language?: 'fi' | 'en';
}

/** Displays the mobile navigation menu and account actions.  @remarks Code provenance requires author verification. */
export const MobileMenuDrawer: React.FC<MobileMenuDrawerProps> = ({
  isOpen,
  onClose,
  onNavigate,
  isGuest = false,
  onLogin,
  onLogout,
  language = 'fi'
}) => {
  if (!isOpen) return null;
  const isFi = language === 'fi';

  const sections = [
    {
      title: isFi ? 'Pelaaminen' : 'Game Modes',
      items: [
        { id: 'new_game', label: isFi ? 'Uusi ottelu' : 'New Match', icon: PlayCircle },
        { id: 'multiplayer', label: isFi ? 'Verkkomoninpeli' : 'Multiplayer', icon: Globe },
        { id: 'training', label: isFi ? 'Harjoittelu' : 'Training', icon: Dumbbell }
      ]
    },
    {
      title: isFi ? 'Tilastot' : 'Analytics',
      items: [
        { id: 'stats', label: isFi ? 'Yleiskatsaus' : 'Overview', icon: BarChart2 },
        { id: 'heatmap', label: isFi ? 'Lämpökartta' : 'Heatmap', icon: Flame },
        { id: 'leaderboard', label: isFi ? 'Tulostaulu' : 'Leaderboard', icon: Trophy },
        { id: 'history', label: isFi ? 'Pelihistoria' : 'Match History', icon: History }
      ]
    },
    {
      title: isFi ? 'Käyttäjä' : 'Account',
      items: [
        { id: 'profile', label: isFi ? 'Profiili & Saavutukset' : 'Profile & Awards', icon: User },
        { id: 'settings', label: isFi ? 'Asetukset' : 'Settings', icon: Settings }
      ]
    }
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex justify-end">
      <div className="w-80 max-w-[85vw] bg-ink/85 backdrop-blur-2xl h-full p-6 flex flex-col justify-between border-l border-line overflow-y-auto">
        <div>
          {/* Header */}
          <div className="flex items-center justify-between pb-5 border-b border-raised">
            <BrandMark size="sm" />
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-stone-400 hover:text-chalk hover:bg-raised min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors"
              aria-label={isFi ? 'Sulje valikko' : 'Close menu'}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Kirjaudu sisään -painike vierailijalle */}
          {isGuest && onLogin && (
            <button
              type="button"
              onClick={() => {
                onLogin();
                onClose();
              }}
              className="w-full flex items-center justify-center gap-2 mt-4 px-3 py-2.5 rounded-lg bg-chalk text-ink text-sm font-semibold min-h-[44px] hover:bg-chalk-hi transition-all"
            >
              <LogIn className="w-4 h-4 stroke-2" />
              {isFi ? 'Kirjaudu sisään' : 'Sign in'}
            </button>
          )}

          {/* Grouped Menu Sections */}
          <div className="py-4 space-y-6">
            {sections.map((section) => (
              <div key={section.title} className="space-y-1">
                <div className="px-2 eyebrow mb-1">
                  {section.title}
                </div>
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onNavigate(item.id);
                          onClose();
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-stone-300 hover:text-chalk hover:bg-raised min-h-[44px] transition-colors"
                      >
                        <Icon className="w-4 h-4 text-stone-500 shrink-0" />
                        <span>{item.label}</span>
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
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-stone-300 hover:text-chalk hover:bg-raised min-h-[44px] transition-colors"
              >
                <LogOut className="w-4 h-4 text-stone-500 shrink-0" />
                <span>{isFi ? 'Kirjaudu ulos' : 'Sign out'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-raised text-center text-xs text-stone-400">
          v1.2
        </div>
      </div>
    </div>
  );
};
