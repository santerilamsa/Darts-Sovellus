import React from 'react';
import {
  X,
  Globe,
  Flame,
  Trophy,
  History,
  User,
  Settings,
  Target
} from 'lucide-react';

interface MobileMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (page: string) => void;
  language?: 'fi' | 'en';
}

export const MobileMenuDrawer: React.FC<MobileMenuDrawerProps> = ({
  isOpen,
  onClose,
  onNavigate,
  language = 'fi'
}) => {
  if (!isOpen) return null;
  const isFi = language === 'fi';

  const menuItems = [
    { id: 'multiplayer', label: isFi ? 'Verkkomoninpeli' : 'Multiplayer', icon: Globe },
    { id: 'heatmap', label: isFi ? 'Lämpökartta' : 'Heatmap', icon: Flame },
    { id: 'leaderboard', label: isFi ? 'Tulostaulu & Parhaat' : 'Leaderboard', icon: Trophy },
    { id: 'history', label: isFi ? 'Pelihistoria' : 'Match History', icon: History },
    { id: 'profile', label: isFi ? 'Profiili & Saavutukset' : 'Profile & Awards', icon: User },
    { id: 'settings', label: isFi ? 'Asetukset' : 'Settings', icon: Settings }
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex justify-end">
      <div className="w-72 bg-zinc-950 h-full p-6 flex flex-col justify-between border-l border-zinc-800 shadow-2xl animate-in slide-in-from-right duration-200">
        <div>
          <div className="flex items-center justify-between pb-6 border-b border-zinc-800">
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-emerald-400" />
              <span className="font-black text-white text-base">Darts Pro</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="py-4 space-y-1.5">
            {menuItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    onClose();
                  }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-bold text-zinc-300 hover:text-white hover:bg-zinc-900 transition-colors"
                >
                  <Icon className="w-4 h-4 text-emerald-400" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="text-center text-xs text-zinc-600 pb-2">
          Darts Pro v1.0 • Tournament System
        </div>
      </div>
    </div>
  );
};
