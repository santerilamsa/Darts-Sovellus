import React, { useState } from 'react';
import { AppSettings, ChartLengths, FinishRule, GameMode, ThemeMode } from '../../types/darts';
import { SETTINGS_LIMITS } from '../../engine/settings'; // [AI]
import { NumberSettingRow } from './NumberSettingRow'; // [AI]
import { sounds } from '../../engine/audio';
import { Celebration180 } from '../game/Celebration180';
import {
  Settings,
  Volume2,
  Globe,
  Trash2,
  Sparkles,
  Zap,
  Sun,
  Moon,
  BarChart2
} from 'lucide-react';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (updated: AppSettings) => void;
  onClearData: () => void;
  // Kirjautuneen pelaajan nimi, jota käytetään 180-juhlinnan esikatselussa.
  playerName?: string;
  language?: 'fi' | 'en';
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onClearData,
  playerName = 'Pelaaja',
  language = 'fi'
}) => {
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showCelebrationPreview, setShowCelebrationPreview] = useState(false);
  const isFi = language === 'fi';

  const handleLanguageChange = (lang: 'fi' | 'en') => {
    onUpdateSettings({ ...settings, language: lang });
  };

  const handleSoundToggle = () => {
    const nextState = !settings.soundEnabled;
    sounds.enabled = nextState;
    onUpdateSettings({ ...settings, soundEnabled: nextState });
  };

  const handleCelebrationsToggle = () => {
    const current = settings.celebrationsEnabled !== false;
    onUpdateSettings({ ...settings, celebrationsEnabled: !current });
  };

  // [AI] Teeman vaihto (tumma/vaalea).
  const handleThemeChange = (theme: ThemeMode) => {
    onUpdateSettings({ ...settings, theme });
  };

  // [AI] Yhden kehitysgraafin pituuden muutos.
  const handleChartLengthChange = (key: keyof ChartLengths, value: number) => {
    onUpdateSettings({ ...settings, chartLengths: { ...settings.chartLengths, [key]: value } });
  };

  // [AI] Graafien pituuskentät taulukkona: yksi rivi per graafi.
  const chartFields: { key: keyof ChartLengths; fi: string; en: string }[] = [
    { key: 'firstDart', fi: 'Ensimmäisen tikan graafi', en: 'First dart chart' },
    { key: 'firstThreeDarts', fi: 'Kolmen ensimmäisen tikan graafi', en: 'First three darts chart' },
    { key: 'legAverage', fi: 'Legin keskiarvon graafi', en: 'Leg average chart' },
    { key: 'checkoutDarts', fi: 'Tikkoja katkaisuun -graafi', en: 'Darts to checkout chart' },
    { key: 'checkoutRate', fi: 'Katkaisuprosentin graafi', en: 'Checkout rate chart' }
  ];

  const handleTestSound = () => {
    sounds.play180Call();
  };

  const handlePreviewCelebration = () => {
    sounds.play180Call();
    setShowCelebrationPreview(true);
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 pb-16">
      {showCelebrationPreview && (
        <Celebration180
          playerName={playerName}
          onDismiss={() => setShowCelebrationPreview(false)}
          language={language}
        />
      )}

      <div className="bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl">
        <div className="flex items-center gap-2 mb-1">
          <Settings className="w-4 h-4 text-[#00C896]" />
          <span className="text-xs font-black uppercase tracking-wider text-[#00C896]">
            {isFi ? 'Konfiguraatio' : 'Configuration'}
          </span>
        </div>
        <h1 className="text-2xl md:text-3xl font-black text-white">
          {isFi ? 'Asetukset' : 'Settings'}
        </h1>
        <p className="text-xs text-zinc-400 mt-1">
          {isFi
            ? 'Mukauta kieli, teema, äänet, graafit, tulostaulu ja otteluiden oletussäännöt.'
            : 'Customize language, theme, audio, charts, leaderboard and default match rules.'}
        </p>
      </div>

      <div className="bg-[#111622] border border-[#1C263A] rounded-3xl p-6 shadow-xl space-y-6">
        {/* Language selector */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-6 border-b border-[#1C263A]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#182030] text-zinc-300 flex items-center justify-center">
              <Globe className="w-5 h-5 text-[#00C896]" />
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
              className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all min-h-[44px] ${
                settings.language === 'fi'
                  ? 'bg-[#00C896] text-[#090B0F] shadow-md ring-2 ring-[#00C896]'
                  : 'bg-[#182030] text-zinc-400 hover:text-white'
              }`}
            >
              Suomi (FI)
            </button>
            <button
              type="button"
              onClick={() => handleLanguageChange('en')}
              className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all min-h-[44px] ${
                settings.language === 'en'
                  ? 'bg-[#00C896] text-[#090B0F] shadow-md ring-2 ring-[#00C896]'
                  : 'bg-[#182030] text-zinc-400 hover:text-white'
              }`}
            >
              English (EN)
            </button>
          </div>
        </div>

        {/* [AI] Theme selector */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-6 border-b border-[#1C263A]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#182030] text-zinc-300 flex items-center justify-center">
              {settings.theme === 'light' ? (
                <Sun className="w-5 h-5 text-[#00C896]" />
              ) : (
                <Moon className="w-5 h-5 text-[#00C896]" />
              )}
            </div>
            <div>
              <div className="text-sm font-bold text-white">{isFi ? 'Teema' : 'Theme'}</div>
              <div className="text-xs text-zinc-400">
                {isFi ? 'Tumma tai vaalea ulkoasu' : 'Dark or light appearance'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {(['dark', 'light'] as ThemeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => handleThemeChange(mode)}
                aria-pressed={settings.theme === mode}
                className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all min-h-[44px] ${
                  settings.theme === mode
                    ? 'bg-[#00C896] text-[#090B0F] shadow-md ring-2 ring-[#00C896]'
                    : 'bg-[#182030] text-zinc-400 hover:text-white'
                }`}
              >
                {mode === 'dark' ? (isFi ? 'Tumma' : 'Dark') : isFi ? 'Vaalea' : 'Light'}
              </button>
            ))}
          </div>
        </div>

        {/* Audio settings */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-6 border-b border-[#1C263A]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#182030] text-zinc-300 flex items-center justify-center">
              <Volume2 className="w-5 h-5 text-[#00C896]" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">
                {isFi ? 'Ääniefektit' : 'Sound Effects'}
              </div>
              <div className="text-xs text-zinc-400">
                {isFi
                  ? 'Tikan osumaäänet, tupla/triplakorostukset ja voittofanfaarit'
                  : 'Board hit audio, double/triple cues & victory fanfare'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleTestSound}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#182030] hover:bg-[#202B40] text-zinc-300 transition-colors min-h-[44px]"
            >
              {isFi ? 'Testaa ääntä' : 'Test Sound'}
            </button>
            <button
              type="button"
              onClick={handleSoundToggle}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all min-h-[44px] ${
                settings.soundEnabled
                  ? 'bg-[#00C896] text-[#090B0F] shadow-md'
                  : 'bg-[#182030] text-zinc-400'
              }`}
            >
              {settings.soundEnabled ? (isFi ? 'Päällä' : 'Enabled') : (isFi ? 'Pois' : 'Disabled')}
            </button>
          </div>
        </div>

        {/* 180 Celebration Effect Settings */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-6 border-b border-[#1C263A]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#182030] text-zinc-300 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">
                {isFi ? '180-juhla-animaatio' : '180 Celebration Effect'}
              </div>
              <div className="text-xs text-zinc-400">
                {isFi
                  ? 'Visuaalinen animaatio ja hiukkasefektit maksimipisteistä'
                  : 'Visual celebratory overlay and particles on 180 maximum'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handlePreviewCelebration}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#182030] hover:bg-[#202B40] text-zinc-300 transition-colors min-h-[44px]"
            >
              {isFi ? 'Esikatsele' : 'Preview'}
            </button>
            <button
              type="button"
              onClick={handleCelebrationsToggle}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all min-h-[44px] ${
                settings.celebrationsEnabled !== false
                  ? 'bg-[#00C896] text-[#090B0F] shadow-md'
                  : 'bg-[#182030] text-zinc-400'
              }`}
            >
              {settings.celebrationsEnabled !== false
                ? (isFi ? 'Päällä' : 'Enabled')
                : (isFi ? 'Pois' : 'Disabled')}
            </button>
          </div>
        </div>

        {/* [AI] Game view, leaderboard and chart settings */}
        <div className="pb-6 border-b border-[#1C263A]">
          <div className="text-sm font-bold text-white flex items-center gap-2 mb-1">
            <BarChart2 className="w-4 h-4 text-[#00C896]" />
            {isFi ? 'Pelinäkymä, tulostaulu ja graafit' : 'Game View, Leaderboard & Charts'}
          </div>
          <div className="divide-y divide-[#1C263A]">
            <NumberSettingRow
              id="setting-checkout-alternatives"
              label={isFi ? 'Vaihtoehtoiset checkout-reitit' : 'Alternative checkout routes'}
              help={
                isFi
                  ? 'Montako reittiä näytetään optimaalisen reitin lisäksi'
                  : 'How many routes are shown in addition to the optimal one'
              }
              value={settings.checkoutAlternatives}
              min={SETTINGS_LIMITS.checkoutAlternatives.min}
              max={SETTINGS_LIMITS.checkoutAlternatives.max}
              onCommit={(value) => onUpdateSettings({ ...settings, checkoutAlternatives: value })}
            />
            <NumberSettingRow
              id="setting-leaderboard-size"
              label={isFi ? 'Tulostaulun koko' : 'Leaderboard size'}
              help={isFi ? 'Montako pelaajaa tulostaulussa listataan' : 'How many players the leaderboard lists'}
              value={settings.leaderboardSize}
              min={SETTINGS_LIMITS.leaderboardSize.min}
              max={SETTINGS_LIMITS.leaderboardSize.max}
              onCommit={(value) => onUpdateSettings({ ...settings, leaderboardSize: value })}
            />
            {chartFields.map(({ key, fi, en }) => (
              <NumberSettingRow
                key={key}
                id={`setting-chart-${key}`}
                label={isFi ? fi : en}
                help={isFi ? 'Montako viimeisintä tulosta graafissa näytetään' : 'How many latest results the chart shows'}
                value={settings.chartLengths[key]}
                min={SETTINGS_LIMITS.chartLength.min}
                max={SETTINGS_LIMITS.chartLength.max}
                onCommit={(value) => handleChartLengthChange(key, value)}
              />
            ))}
          </div>
        </div>

        {/* Default Game Rules */}
        <div className="space-y-4 pb-6 border-b border-[#1C263A]">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#00C896]" />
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
                className="w-full bg-[#182030] border border-[#222E44] rounded-xl px-3 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-[#00C896]"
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
                className="w-full bg-[#182030] border border-[#222E44] rounded-xl px-3 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-[#00C896]"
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
              className="flex items-center gap-2 px-4 py-3 rounded-xl text-xs font-black bg-red-950/40 text-red-300 border border-red-500/30 hover:bg-red-900/50 transition-colors min-h-[44px]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {isFi ? 'Tyhjennä paikallinen otteluhistoria' : 'Clear local match records'}
            </button>
          ) : (
            <div className="p-4 rounded-2xl bg-red-950/40 border border-red-500/50 space-y-3">
              <p className="text-xs text-red-200 font-bold">
                {isFi
                  ? 'Haluatko varmasti poistaa paikalliset ottelut ja nollata tilastot?'
                  : 'Are you sure you want to delete local matches and reset statistics?'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#182030] text-zinc-300 hover:text-white min-h-[40px]"
                >
                  {isFi ? 'Peruuta' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearData();
                    setShowClearConfirm(false);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-black bg-red-600 hover:bg-red-500 text-white shadow-md min-h-[40px]"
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
