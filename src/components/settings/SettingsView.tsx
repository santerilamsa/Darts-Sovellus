import React, { useState } from 'react';
import { AppSettings, FinishRule, GameMode } from '../../types/darts';
import { sounds } from '../../engine/audio';
import {
  Settings,
  Volume2,
  Globe,
  Trash2,
  Check,
  ShieldCheck,
  Info
} from 'lucide-react';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (updated: AppSettings) => void;
  onClearData: () => void;
  language?: 'fi' | 'en';
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onClearData,
  language = 'fi'
}) => {
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const isFi = language === 'fi';

  const handleLanguageChange = (lang: 'fi' | 'en') => {
    onUpdateSettings({ ...settings, language: lang });
  };

  const handleSoundToggle = () => {
    const nextState = !settings.soundEnabled;
    sounds.enabled = nextState;
    onUpdateSettings({ ...settings, soundEnabled: nextState });
  };

  const handleTestSound = () => {
    sounds.play180Call();
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 pb-16">
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 shadow-xl">
        <div className="flex items-center gap-2 mb-1">
          <Settings className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-black uppercase tracking-wider text-emerald-400">
            {isFi ? 'Konfiguraatio' : 'Configuration'}
          </span>
        </div>
        <h1 className="text-2xl md:text-3xl font-black text-white">
          {isFi ? 'Asetukset' : 'Settings'}
        </h1>
        <p className="text-xs text-zinc-400 mt-1">
          {isFi
            ? 'Mukauta kieli, äänet ja oletuspelin säännöt.'
            : 'Customize language, audio, and default match parameters.'}
        </p>
      </div>

      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 shadow-xl space-y-6">
        {/* Language selector */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-6 border-b border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-zinc-800 text-zinc-300 flex items-center justify-center">
              <Globe className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">
                {isFi ? 'Sovelluksen kieli' : 'Application Language'}
              </div>
              <div className="text-xs text-zinc-400">
                {isFi ? 'Valitse käyttöliittymän kieli' : 'Choose interface language'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleLanguageChange('fi')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                settings.language === 'fi'
                  ? 'bg-emerald-500 text-zinc-950 shadow-md ring-2 ring-emerald-300'
                  : 'bg-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              Suomi (FI)
            </button>
            <button
              type="button"
              onClick={() => handleLanguageChange('en')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                settings.language === 'en'
                  ? 'bg-emerald-500 text-zinc-950 shadow-md ring-2 ring-emerald-300'
                  : 'bg-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              English (EN)
            </button>
          </div>
        </div>

        {/* Audio settings */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-6 border-b border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-zinc-800 text-zinc-300 flex items-center justify-center">
              <Volume2 className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">
                {isFi ? 'Ääniefektit' : 'Sound Effects'}
              </div>
              <div className="text-xs text-zinc-400">
                {isFi ? 'Tikan osumaäänet, bust-hälytys ja voittofanfaarit' : 'Board hit sounds, bust alarms & victory fanfare'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleTestSound}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors"
            >
              {isFi ? 'Testaa ääntä' : 'Test Sound'}
            </button>
            <button
              type="button"
              onClick={handleSoundToggle}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                settings.soundEnabled
                  ? 'bg-emerald-500 text-zinc-950 shadow-md'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              {settings.soundEnabled ? (isFi ? 'Päällä' : 'Enabled') : (isFi ? 'Pois' : 'Disabled')}
            </button>
          </div>
        </div>

        {/* Default Game Rules */}
        <div className="space-y-4 pb-6 border-b border-zinc-800">
          <div className="text-sm font-bold text-white">
            {isFi ? 'Oletussäännöt uusille otteluille' : 'Default Match Rules'}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block mb-1.5">
                {isFi ? 'Oletuspelimuoto' : 'Default Game Mode'}
              </label>
              <select
                value={settings.defaultMode}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    defaultMode: Number(e.target.value) as GameMode
                  })
                }
                className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-emerald-500"
              >
                <option value={501}>501 Darts</option>
                <option value={301}>301 Darts</option>
                <option value={101}>101 Darts</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block mb-1.5">
                {isFi ? 'Oletuslopetus' : 'Default Finish'}
              </label>
              <select
                value={settings.defaultFinishRule}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    defaultFinishRule: e.target.value as FinishRule
                  })
                }
                className="w-full bg-zinc-800 border border-zinc-700 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="double_out">Double Out</option>
                <option value="straight_out">Straight Out</option>
              </select>
            </div>
          </div>
        </div>

        {/* Data Management */}
        <div className="space-y-3">
          <div className="text-sm font-bold text-white">
            {isFi ? 'Tietojen hallinta' : 'Data Management'}
          </div>

          {!showClearConfirm ? (
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-red-950/40 text-red-400 border border-red-500/30 hover:bg-red-900/50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {isFi ? 'Tyhjennä tallennettu otteluhistoria' : 'Clear match records'}
            </button>
          ) : (
            <div className="p-4 rounded-2xl bg-red-950/40 border border-red-500/50 space-y-3">
              <p className="text-xs text-red-200 font-bold">
                {isFi
                  ? 'Haluatko varmasti poistaa kaikki pelatut ottelut ja nollata tilastot?'
                  : 'Are you sure you want to delete all saved matches and reset statistics?'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-zinc-800 text-zinc-300 hover:text-white"
                >
                  {isFi ? 'Peruuta' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearData();
                    setShowClearConfirm(false);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-500 text-white shadow-md"
                >
                  {isFi ? 'Kyllä, poista kaikki' : 'Yes, delete all'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
