/** @file [B] Provisional classification. Provides controls for language, audio, display and default game settings. Human edits to the interface have not been verified. */

import React, { useState } from 'react';
import { AppSettings, ChartLengths, FinishRule, GameMode, ThemeMode } from '../../types/darts';
import { SETTINGS_LIMITS } from '../../engine/settings'; // [A]
import { NumberSettingRow } from './NumberSettingRow'; // [A]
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

/** Provides controls for language, audio, display and default game settings.  @remarks Code provenance requires author verification. */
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

  /** Saves the selected interface language.  @remarks Code provenance requires author verification. */
  const handleLanguageChange = (lang: 'fi' | 'en') => {
    onUpdateSettings({ ...settings, language: lang });
  };

  /** Updates the sound setting and the audio controller.  @remarks Code provenance requires author verification. */
  const handleSoundToggle = () => {
    const nextState = !settings.soundEnabled;
    sounds.enabled = nextState;
    onUpdateSettings({ ...settings, soundEnabled: nextState });
  };

  /** Toggles the maximum-score celebration setting.  @remarks Code provenance requires author verification. */
  const handleCelebrationsToggle = () => {
    const current = settings.celebrationsEnabled !== false;
    onUpdateSettings({ ...settings, celebrationsEnabled: !current });
  };

  // [A] Teeman vaihto (tumma/vaalea).
  const handleThemeChange = (theme: ThemeMode) => {
    onUpdateSettings({ ...settings, theme });
  };

  // [A] Yhden kehitysgraafin pituuden muutos.
  const handleChartLengthChange = (key: keyof ChartLengths, value: number) => {
    onUpdateSettings({ ...settings, chartLengths: { ...settings.chartLengths, [key]: value } });
  };

  // [A] Graafien pituuskentät taulukkona: yksi rivi per graafi.
  const chartFields: { key: keyof ChartLengths; fi: string; en: string }[] = [
    { key: 'firstDart', fi: 'Ensimmäisen tikan graafi', en: 'First dart chart' },
    { key: 'firstThreeDarts', fi: 'Kolmen ensimmäisen tikan graafi', en: 'First three darts chart' },
    { key: 'legAverage', fi: 'Legin keskiarvon graafi', en: 'Leg average chart' },
    { key: 'checkoutDarts', fi: 'Tikkoja katkaisuun -graafi', en: 'Darts to checkout chart' },
    { key: 'checkoutRate', fi: 'Katkaisuprosentin graafi', en: 'Checkout rate chart' }
  ];

  /** Plays the maximum-score audio preview.  @remarks Code provenance requires author verification. */
  const handleTestSound = () => {
    sounds.play180Call();
  };

  /** Opens the celebration preview with its sound.  @remarks Code provenance requires author verification. */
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

      <div className="bg-panel border border-line rounded-lg p-6">
        <div className="flex items-center gap-2 mb-1">
          <Settings className="w-4 h-4 text-stone-500" />
          <span className="eyebrow">
            {isFi ? 'Konfiguraatio' : 'Configuration'}
          </span>
        </div>
        <h1 className="text-4xl md:text-5xl font-display font-bold uppercase text-chalk leading-none">
          {isFi ? 'Asetukset' : 'Settings'}
        </h1>
        <p className="text-xs text-stone-400 mt-1">
          {isFi
            ? 'Mukauta kieli, teema, äänet, graafit, tulostaulu ja otteluiden oletussäännöt.'
            : 'Customize language, theme, audio, charts, leaderboard and default match rules.'}
        </p>
      </div>

      <div className="bg-panel border border-line rounded-lg p-6 space-y-6">
        {/* Language selector */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-6 border-b border-line">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-raised text-stone-300 flex items-center justify-center">
              <Globe className="w-5 h-5 text-stone-500" />
            </div>
            <div>
              <div className="text-sm font-medium text-chalk">
                {isFi ? 'Sovelluksen kieli' : 'Application Language'}
              </div>
              <div className="text-xs text-stone-400">
                {isFi ? 'Valitse käyttöliittymän kieli' : 'Choose interface language'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleLanguageChange('fi')}
              className={`px-4 py-2.5 rounded-lg text-xs font-semibold transition-all min-h-[44px] ${
                settings.language === 'fi'
                  ? 'bg-chalk text-ink'
                  : 'bg-raised text-stone-400 hover:text-chalk'
              }`}
            >
              Suomi (FI)
            </button>
            <button
              type="button"
              onClick={() => handleLanguageChange('en')}
              className={`px-4 py-2.5 rounded-lg text-xs font-semibold transition-all min-h-[44px] ${
                settings.language === 'en'
                  ? 'bg-chalk text-ink'
                  : 'bg-raised text-stone-400 hover:text-chalk'
              }`}
            >
              English (EN)
            </button>
          </div>
        </div>

        {/* [A] Theme selector */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-6 border-b border-line">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-raised text-stone-300 flex items-center justify-center">
              {settings.theme === 'light' ? (
                <Sun className="w-5 h-5 text-stone-500" />
              ) : (
                <Moon className="w-5 h-5 text-stone-500" />
              )}
            </div>
            <div>
              <div className="text-sm font-medium text-chalk">{isFi ? 'Teema' : 'Theme'}</div>
              <div className="text-xs text-stone-400">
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
                className={`px-4 py-2.5 rounded-lg text-xs font-semibold transition-all min-h-[44px] ${
                  settings.theme === mode
                    ? 'bg-chalk text-ink'
                    : 'bg-raised text-stone-400 hover:text-chalk'
                }`}
              >
                {mode === 'dark' ? (isFi ? 'Tumma' : 'Dark') : isFi ? 'Vaalea' : 'Light'}
              </button>
            ))}
          </div>
        </div>

        {/* Audio settings */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-6 border-b border-line">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-raised text-stone-300 flex items-center justify-center">
              <Volume2 className="w-5 h-5 text-stone-500" />
            </div>
            <div>
              <div className="text-sm font-medium text-chalk">
                {isFi ? 'Ääniefektit' : 'Sound Effects'}
              </div>
              <div className="text-xs text-stone-400">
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
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-raised hover:bg-raised-2 text-stone-300 transition-colors min-h-[44px]"
            >
              {isFi ? 'Testaa ääntä' : 'Test Sound'}
            </button>
            <button
              type="button"
              onClick={handleSoundToggle}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all min-h-[44px] ${
                settings.soundEnabled
                  ? 'bg-chalk text-ink'
                  : 'bg-raised text-stone-400'
              }`}
            >
              {settings.soundEnabled ? (isFi ? 'Päällä' : 'Enabled') : (isFi ? 'Pois' : 'Disabled')}
            </button>
          </div>
        </div>

        {/* 180 Celebration Effect Settings */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-6 border-b border-line">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-raised text-stone-300 flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="text-sm font-medium text-chalk">
                {isFi ? '180-juhla-animaatio' : '180 Celebration Effect'}
              </div>
              <div className="text-xs text-stone-400">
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
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-raised hover:bg-raised-2 text-stone-300 transition-colors min-h-[44px]"
            >
              {isFi ? 'Esikatsele' : 'Preview'}
            </button>
            <button
              type="button"
              onClick={handleCelebrationsToggle}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all min-h-[44px] ${
                settings.celebrationsEnabled !== false
                  ? 'bg-chalk text-ink'
                  : 'bg-raised text-stone-400'
              }`}
            >
              {settings.celebrationsEnabled !== false
                ? (isFi ? 'Päällä' : 'Enabled')
                : (isFi ? 'Pois' : 'Disabled')}
            </button>
          </div>
        </div>

        {/* [A] Game view, leaderboard and chart settings */}
        <div className="pb-6 border-b border-line">
          <div className="text-sm font-medium text-chalk flex items-center gap-2 mb-1">
            <BarChart2 className="w-4 h-4 text-stone-500" />
            {isFi ? 'Pelinäkymä, tulostaulu ja graafit' : 'Game View, Leaderboard & Charts'}
          </div>
          <div className="divide-y divide-line">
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

        {/* Preferred checkout double */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-6 border-b border-line">
          <div>
            <label htmlFor="setting-preferred-double" className="text-sm font-medium text-chalk block">
              {isFi ? 'Suosikkitupla' : 'Preferred checkout double'}
            </label>
            <div className="text-xs text-stone-400">
              {isFi
                ? 'Suosi valittua tuplaa Double Out -lopetusehdotuksissa'
                : 'Prefer this double in Double Out checkout suggestions'}
            </div>
          </div>
          <select
            id="setting-preferred-double"
            value={settings.preferredDouble ?? ''}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                preferredDouble: e.target.value === '' ? null : Number(e.target.value)
              })
            }
            className="w-full sm:w-40 bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-sm font-medium text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
          >
            <option value="">{isFi ? 'Ei suosikkia' : 'No preference'}</option>
            {Array.from({ length: 20 }, (_, i) => i + 1).map((double) => (
              <option key={double} value={double}>D{double}</option>
            ))}
          </select>
        </div>

        {/* Default Game Rules */}
        <div className="space-y-4 pb-6 border-b border-line">
          <div className="text-sm font-medium text-chalk flex items-center gap-2">
            <Zap className="w-4 h-4 text-stone-500" />
            {isFi ? 'Oletussäännöt uusille otteluille' : 'Default Match Rules'}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-stone-400 uppercase tracking-wider block mb-1.5">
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
                className="w-full bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-sm font-medium text-chalk focus:outline-none focus:border-stone-400"
              >
                <option value={501}>501 Darts</option>
                <option value={301}>301 Darts</option>
                <option value={101}>101 Darts</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-stone-400 uppercase tracking-wider block mb-1.5">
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
                className="w-full bg-raised border border-line-strong rounded-lg px-3 py-2.5 text-sm font-medium text-chalk focus:outline-none focus:border-stone-400"
              >
                <option value="double_out">Double Out</option>
                <option value="straight_out">Straight Out</option>
              </select>
            </div>
          </div>
        </div>

        {/* Data Management */}
        <div className="space-y-3">
          <label className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-4">
            <span className="text-sm text-chalk">
              {isFi ? 'Suosikkitupla' : 'Preferred finishing double'}
              <span className="mt-1 block text-xs text-zinc-400">
                {isFi ? 'Ehdottaa reittiä valitulle tuplalle, kun se on mahdollinen jäljellä olevilla tikoilla.' : 'Suggests a route to this double when reachable with the darts left.'}
              </span>
            </span>
            <select
              value={settings.preferredDouble ?? ''}
              onChange={(event) => onUpdateSettings({
                ...settings,
                preferredDouble: event.target.value ? Number(event.target.value) : null
              })}
              className="min-h-11 rounded-lg border border-white/20 bg-[#182030] px-3 text-white"
            >
              <option value="">{isFi ? 'Ei suosikkia' : 'No preference'}</option>
              {Array.from({ length: 20 }, (_, index) => index + 1).map((double) => (
                <option key={double} value={double}>D{double} ({double * 2})</option>
              ))}
            </select>
          </label>
          <div className="text-sm font-medium text-chalk">
            {isFi ? 'Tietojen hallinta' : 'Data Management'}
          </div>

          {!showClearConfirm ? (
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              className="flex items-center gap-2 px-4 py-3 rounded-lg text-xs font-semibold bg-red-950/40 text-red-300 border border-red-500/30 hover:bg-red-900/50 transition-colors min-h-[44px]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {isFi ? 'Tyhjennä paikallinen otteluhistoria' : 'Clear local match records'}
            </button>
          ) : (
            <div className="p-4 rounded-lg bg-red-950/40 border border-red-500/50 space-y-3">
              <p className="text-xs text-red-200 font-medium">
                {isFi
                  ? 'Haluatko varmasti poistaa paikalliset ottelut ja nollata tilastot?'
                  : 'Are you sure you want to delete local matches and reset statistics?'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium bg-raised text-stone-300 hover:text-chalk min-h-[40px]"
                >
                  {isFi ? 'Peruuta' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearData();
                    setShowClearConfirm(false);
                  }}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-chalk min-h-[40px]"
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
