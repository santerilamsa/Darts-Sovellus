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
  LogOut
} from 'lucide-react';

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
        { id: 'multiplayer', label: isFi ? 'Verkkomoninpeli' : 'Multiplayer', icon: Globe }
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
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex justify-end">
      <div className="w-80 max-w-[85vw] bg-[#0B0F17] h-full p-6 flex flex-col justify-between border-l border-[#192233] shadow-2xl overflow-y-auto">
        <div>
          {/* Header */}
          <div className="flex items-center justify-between pb-5 border-b border-[#182030]">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#00A87D] to-[#00C896] text-[#090B0F] flex items-center justify-center font-black">
                <Target className="w-5 h-5 stroke-[2.5]" />
              </div>
              <span className="font-black text-white text-base tracking-tight">
                DARTS <span className="text-[#00C896]">PRO</span>
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-[#141B28] min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors"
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
              className="w-full flex items-center justify-center gap-2 mt-4 px-3 py-2.5 rounded-xl bg-[#00C896] text-[#090B0F] text-sm font-black min-h-[44px] hover:brightness-110 transition-all"
            >
              <LogIn className="w-4 h-4 stroke-[2.5]" />
              {isFi ? 'Kirjaudu sisään' : 'Sign in'}
            </button>
          )}

          {/* Grouped Menu Sections */}
          <div className="py-4 space-y-5">
            {sections.map((section) => (
              <div key={section.title} className="space-y-1">
                <div className="px-2 text-[10px] font-extrabold uppercase tracking-widest text-zinc-400 mb-1">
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
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-zinc-300 hover:text-white hover:bg-[#141B28] min-h-[44px] transition-colors"
                      >
                        <Icon className="w-4 h-4 text-[#00C896] shrink-0" />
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
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-zinc-300 hover:text-white hover:bg-[#141B28] min-h-[44px] transition-colors"
              >
                <LogOut className="w-4 h-4 text-[#00C896] shrink-0" />
                <span>{isFi ? 'Kirjaudu ulos' : 'Sign out'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-[#182030] text-center text-xs text-zinc-400">
          Darts Pro v1.2 • Tournament Edition
        </div>
      </div>
    </div>
  );
};