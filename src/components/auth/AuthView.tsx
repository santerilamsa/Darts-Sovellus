// [AI] Kirjautumis- ja rekisteröitymisnäkymä. Näytetään, kun käyttäjä ei ole kirjautunut.
import React, { useState } from 'react';
import { Target, LogIn, UserPlus } from 'lucide-react';
import { registerWithEmail, loginWithEmail } from '../../firebase/auth';
import {
  validateRegistration,
  RegistrationError,
  MIN_PASSWORD_LENGTH
} from '../../engine/validation';

interface AuthViewProps {
  language: 'fi' | 'en';
  onLanguageChange: (lang: 'fi' | 'en') => void;
  // Kutsutaan, kun käyttäjä valitsee pelaamisen ilman kirjautumista.
  onContinueAsGuest: () => void;
}

type Mode = 'login' | 'register';

// Muuttaa oman validoinnin virhekoodin käyttäjälle näytettäväksi tekstiksi.
function validationMessage(code: RegistrationError, isFi: boolean): string {
  switch (code) {
    case 'missing_fields':
      return isFi ? 'Täytä kaikki kentät.' : 'Please fill in all fields.';
    case 'invalid_email':
      return isFi ? 'Sähköpostiosoite ei ole kelvollinen.' : 'The email address is not valid.';
    case 'weak_password':
      return isFi
        ? `Salasanassa pitää olla vähintään ${MIN_PASSWORD_LENGTH} merkkiä.`
        : `The password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
    case 'password_mismatch':
      return isFi ? 'Salasanat eivät täsmää.' : 'The passwords do not match.';
  }
}

// Muuttaa Firebasen virhekoodin (esim. "auth/email-already-in-use") luettavaksi tekstiksi.
function firebaseMessage(error: unknown, isFi: boolean): string {
  const code = (error as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/email-already-in-use':
      return isFi ? 'Tällä sähköpostilla on jo tili.' : 'An account with this email already exists.';
    case 'auth/invalid-email':
      return isFi ? 'Sähköpostiosoite ei ole kelvollinen.' : 'The email address is not valid.';
    case 'auth/weak-password':
      return isFi ? 'Salasana on liian heikko.' : 'The password is too weak.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return isFi ? 'Sähköposti tai salasana on väärin.' : 'Incorrect email or password.';
    case 'auth/too-many-requests':
      return isFi ? 'Liian monta yritystä. Yritä hetken päästä uudelleen.' : 'Too many attempts. Try again later.';
    case 'auth/network-request-failed':
      return isFi ? 'Verkkoyhteys epäonnistui.' : 'Network request failed.';
    case 'auth/operation-not-allowed':
      return isFi
        ? 'Sähköpostikirjautuminen ei ole käytössä Firebase-projektissa.'
        : 'Email sign-in is not enabled in the Firebase project.';
    default:
      return isFi ? 'Jokin meni pieleen. Yritä uudelleen.' : 'Something went wrong. Please try again.';
  }
}

export const AuthView: React.FC<AuthViewProps> = ({ language, onLanguageChange, onContinueAsGuest }) => {
  const isFi = language === 'fi';
  const [mode, setMode] = useState<Mode>('login');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); // Estetään sivun uudelleenlataus lomakkeen lähetyksessä.
    setError(null);

    if (mode === 'register') {
      // Tarkistetaan kentät ennen kuin Firebaseen tehdään yhtään pyyntöä.
      const problem = validateRegistration({
        firstName, lastName, nickname, email, password, passwordConfirm
      });
      if (problem) {
        setError(validationMessage(problem, isFi));
        return;
      }
    } else if (!email.trim() || !password) {
      setError(validationMessage('missing_fields', isFi));
      return;
    }

    setBusy(true);
    try {
      if (mode === 'register') {
        await registerWithEmail({ firstName, lastName, nickname, email, password });
      } else {
        await loginWithEmail(email, password);
      }
      // Onnistuessa App.tsx:n onAuthStateChanged-kuuntelija huomaa kirjautumisen
      // ja vaihtaa näkymän itse, joten tässä ei tarvitse tehdä mitään.
    } catch (err) {
      setError(firebaseMessage(err, isFi));
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    'w-full bg-[#0B0F17] border border-[#1C263A] rounded-xl px-4 py-3 text-sm text-zinc-100 ' +
    'placeholder-zinc-600 focus:outline-none focus:border-[#00C896]';
  const labelClass = 'text-xs font-bold text-zinc-400 uppercase tracking-wider block mb-1.5';

  return (
    <div className="min-h-screen bg-[#090B0F] text-zinc-100 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-[#111622] border border-[#1C263A] rounded-3xl p-6 md:p-8 shadow-xl">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Target className="w-6 h-6 text-[#00C896]" />
            <span className="text-lg font-bold">Darts Pro</span>
          </div>
          <div className="flex gap-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => onLanguageChange('fi')}
              className={`px-2.5 py-1 rounded-lg ${isFi ? 'bg-[#00C896] text-black' : 'text-zinc-400'}`}
            >
              FI
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange('en')}
              className={`px-2.5 py-1 rounded-lg ${!isFi ? 'bg-[#00C896] text-black' : 'text-zinc-400'}`}
            >
              EN
            </button>
          </div>
        </div>

        <h1 className="text-2xl font-bold mb-1">
          {mode === 'login'
            ? isFi ? 'Kirjaudu sisään' : 'Sign in'
            : isFi ? 'Luo tili' : 'Create account'}
        </h1>
        <p className="text-sm text-zinc-400 mb-6">
          {mode === 'login'
            ? isFi ? 'Tervetuloa takaisin pelaamaan.' : 'Welcome back, ready to play?'
            : isFi ? 'Rekisteröidy aloittaaksesi pelaamisen.' : 'Register to start playing.'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {mode === 'register' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass} htmlFor="firstName">{isFi ? 'Etunimi' : 'First name'}</label>
                  <input id="firstName" className={inputClass} value={firstName}
                    onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" />
                </div>
                <div>
                  <label className={labelClass} htmlFor="lastName">{isFi ? 'Sukunimi' : 'Last name'}</label>
                  <input id="lastName" className={inputClass} value={lastName}
                    onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" />
                </div>
              </div>
              <div>
                <label className={labelClass} htmlFor="nickname">
                  {isFi ? 'Lempinimi (näkyy pelissä)' : 'Nickname (shown in game)'}
                </label>
                <input id="nickname" className={inputClass} value={nickname}
                  onChange={(e) => setNickname(e.target.value)} autoComplete="nickname" />
              </div>
            </>
          )}

          <div>
            <label className={labelClass} htmlFor="email">{isFi ? 'Sähköposti' : 'Email'}</label>
            <input id="email" type="email" className={inputClass} value={email}
              onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>

          <div>
            <label className={labelClass} htmlFor="password">{isFi ? 'Salasana' : 'Password'}</label>
            <input id="password" type="password" className={inputClass} value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          </div>

          {mode === 'register' && (
            <div>
              <label className={labelClass} htmlFor="passwordConfirm">
                {isFi ? 'Salasana uudelleen' : 'Confirm password'}
              </label>
              <input id="passwordConfirm" type="password" className={inputClass} value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)} autoComplete="new-password" />
            </div>
          )}

          {error && (
            <div role="alert" className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full flex items-center justify-center gap-2 bg-[#00C896] text-black font-bold rounded-xl py-3 disabled:opacity-60"
          >
            {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            {busy
              ? isFi ? 'Odota...' : 'Please wait...'
              : mode === 'login'
                ? isFi ? 'Kirjaudu' : 'Sign in'
                : isFi ? 'Rekisteröidy' : 'Register'}
          </button>
        </form>

        <p className="text-sm text-zinc-400 mt-6 text-center">
          {mode === 'login'
            ? isFi ? 'Ei vielä tiliä?' : "Don't have an account?"
            : isFi ? 'Onko sinulla jo tili?' : 'Already have an account?'}{' '}
          <button
            type="button"
            onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
            className="text-[#00C896] font-bold hover:underline"
          >
            {mode === 'login'
              ? isFi ? 'Rekisteröidy' : 'Register'
              : isFi ? 'Kirjaudu' : 'Sign in'}
          </button>
        </p>

        {/* Vierailijatila: pelaaminen ilman tiliä */}
        <div className="mt-6 pt-6 border-t border-[#1C263A] text-center">
          <button
            type="button"
            onClick={onContinueAsGuest}
            className="w-full border border-[#1C263A] hover:bg-[#182030] text-zinc-200 font-bold rounded-xl py-3 text-sm transition-colors"
          >
            {isFi ? 'Pelaa vieraana' : 'Play as guest'}
          </button>
          <p className="text-xs text-zinc-500 mt-2">
            {isFi
              ? 'Pelit tallentuvat vain tähän selaimeen. Verkkomoninpeli ja pilvitallennus vaativat kirjautumisen.'
              : 'Games are saved in this browser only. Online play and cloud saving require an account.'}
          </p>
        </div>
      </div>
    </div>
  );
};