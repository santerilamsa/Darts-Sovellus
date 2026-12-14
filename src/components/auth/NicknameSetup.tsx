/** @file Nimimerkin valinta ensimmäisellä Google-kirjautumisella, ennen kuin profiili näkyy muille pelaajille. */

import React, { useState } from 'react';
import { BrandMark } from '../navigation/BrandMark';
import { HeroBoard } from '../dashboard/HeroBoard';

export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 40;

interface NicknameSetupProps {
  language: 'fi' | 'en';
  /** Tallentaa nimimerkin. Hylätty lupaus näytetään virheenä, ja käyttäjä voi yrittää uudelleen. */
  onSubmit: (nickname: string) => Promise<void>;
  onLogout: () => void;
}

export const NicknameSetup: React.FC<NicknameSetupProps> = ({ language, onSubmit, onLogout }) => {
  const isFi = language === 'fi';
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nickname.trim();
    if (trimmed.length < NICKNAME_MIN_LENGTH) {
      setError(
        isFi
          ? `Nimimerkissä pitää olla vähintään ${NICKNAME_MIN_LENGTH} merkkiä.`
          : `The nickname must be at least ${NICKNAME_MIN_LENGTH} characters.`
      );
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onSubmit(trimmed);
    } catch {
      setError(isFi ? 'Tallennus epäonnistui. Tarkista verkkoyhteys ja yritä uudelleen.' : 'Saving failed. Check your connection and try again.');
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden text-stone-100 flex items-center justify-center px-4 py-10">
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <HeroBoard className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[46rem] h-[46rem] opacity-50 [mask-image:radial-gradient(circle,#000_30%,transparent_68%)]" />
        <div className="absolute left-1/4 top-1/4 w-80 h-80 rounded-full bg-accent/20 blur-[110px]" />
      </div>
      <div className="relative w-full max-w-md bg-panel border border-line ring-gradient rounded-2xl p-6 md:p-8 animate-page-in">
        <BrandMark size="sm" />
        <h1 className="text-4xl font-display font-bold uppercase leading-none mt-8 mb-2">
          {isFi ? 'Valitse nimimerkki' : 'Choose a nickname'}
        </h1>
        <p className="text-sm text-stone-400 mb-6">
          {isFi
            ? 'Nimimerkki näkyy muille pelaajille verkkopeleissä ja tulostaulussa. Oikea nimesi ja sähköpostisi eivät näy.'
            : 'Your nickname is shown to other players in online games and on the leaderboard. Your real name and email are not shown.'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label className="text-xs font-medium text-stone-400 uppercase tracking-wider block mb-1.5" htmlFor="setupNickname">
              {isFi ? 'Nimimerkki' : 'Nickname'}
            </label>
            <input
              id="setupNickname"
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={NICKNAME_MAX_LENGTH}
              autoComplete="nickname"
              autoFocus
              className="w-full bg-ink border border-line rounded-lg px-4 py-3 text-sm text-stone-100 placeholder-stone-600 focus:outline-none focus:border-stone-400"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full bg-chalk text-black font-medium rounded-lg py-3 disabled:opacity-60"
          >
            {busy ? (isFi ? 'Tallennetaan...' : 'Saving...') : isFi ? 'Jatka' : 'Continue'}
          </button>
        </form>

        <button
          type="button"
          onClick={onLogout}
          className="w-full mt-4 text-sm text-stone-400 hover:text-stone-200"
        >
          {isFi ? 'Kirjaudu ulos' : 'Sign out'}
        </button>
      </div>
    </div>
  );
};
