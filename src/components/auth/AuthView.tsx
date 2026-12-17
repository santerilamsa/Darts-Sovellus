/** @file Provides sign-in, registration, password recovery and guest access. Code provenance requires author verification. */

// [A] Kirjautumis- ja rekisteröitymisnäkymä. Näytetään, kun käyttäjä ei ole kirjautunut.
import React, { useEffect, useState } from 'react';
import { LogIn, UserPlus, KeyRound, ArrowLeft } from 'lucide-react';
import { BrandMark } from '../navigation/BrandMark';
import { HeroBoard } from '../dashboard/HeroBoard';
import { registerWithEmail, loginWithEmail, sendPasswordReset } from '../../firebase/auth';
import { auth, loginWithGoogle } from '../../firebase/config';
import { getRedirectResult } from 'firebase/auth';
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
  // Vierastila valmiilla esimerkkidatalla.
  onTryDemo: () => void;
}

type Mode = 'login' | 'register' | 'forgot_password';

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
        ? 'Tämä kirjautumistapa ei ole käytössä Firebase-projektissa.'
        : 'This sign-in method is not enabled in the Firebase project.';
    case 'auth/account-exists-with-different-credential':
      return isFi
        ? 'Tällä sähköpostilla on jo tili. Kirjaudu sähköpostilla ja salasanalla.'
        : 'An account with this email already exists. Sign in with email and password.';
    case 'auth/unauthorized-domain':
      return isFi
        ? 'Google-kirjautuminen ei ole sallittu tässä osoitteessa.'
        : 'Google sign-in is not allowed on this domain.';
    default:
      return isFi ? 'Jokin meni pieleen. Yritä uudelleen.' : 'Something went wrong. Please try again.';
  }
}

/** Provides sign-in, registration, password recovery and guest access.  @remarks Code provenance requires author verification. */
export const AuthView: React.FC<AuthViewProps> = ({ language, onLanguageChange, onContinueAsGuest, onTryDemo }) => {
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
  const [resetSent, setResetSent] = useState(false);

  // Uudelleenohjauksella tehdyn Google-kirjautumisen virhe saadaan vasta, kun sivu palaa Googlesta.
  // Onnistunut kirjautuminen näkyy App:lle onAuthStateChanged-kuuntelijassa, joten tässä käsitellään vain virheet.
  useEffect(() => {
    getRedirectResult(auth).catch((err) => setError(firebaseMessage(err, isFi)));
    // Ajetaan vain kerran avattaessa; kielen vaihto ei hae tulosta uudelleen.
  }, []);

  /** Google-kirjautuminen. Ikkunan sulkeminen ei ole virhe, joten siitä ei näytetä ilmoitusta. */
  const handleGoogle = async () => {
    setError(null);
    setBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setError(firebaseMessage(err, isFi));
      }
    } finally {
      setBusy(false);
    }
  };

  /** Changes the authentication form mode and clears outdated feedback.  @remarks Code provenance requires author verification. */
  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setResetSent(false);
  };

  /** Requests a password-reset email and displays the result.  @remarks Code provenance requires author verification. */
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = email.trim();
    if (!trimmed) {
      setError(isFi ? 'Syötä sähköpostiosoite.' : 'Please enter your email address.');
      return;
    }

    setBusy(true);
    try {
      await sendPasswordReset(trimmed);
      setResetSent(true);
    } catch (err) {
      setError(firebaseMessage(err, isFi));
    } finally {
      setBusy(false);
    }
  };

  /** Validates and submits the selected authentication form.  @remarks Code provenance requires author verification. */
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
        await registerWithEmail({ firstName, lastName, nickname, email, password, language });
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
    'w-full bg-ink border border-line rounded-lg px-4 py-3 text-sm text-stone-100 ' +
    'placeholder-stone-600 focus:outline-none focus:border-stone-400';
  const labelClass = 'text-xs font-medium text-stone-400 uppercase tracking-wider block mb-1.5';

  return (
    <div className="relative min-h-screen overflow-hidden text-stone-100 flex items-center justify-center px-4 py-10">
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <HeroBoard className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[46rem] h-[46rem] opacity-50 [mask-image:radial-gradient(circle,#000_30%,transparent_68%)]" />
        <div className="absolute left-1/4 top-1/4 w-80 h-80 rounded-full bg-accent/20 blur-[110px]" />
        <div className="absolute right-1/4 bottom-1/4 w-80 h-80 rounded-full bg-signal/15 blur-[110px]" />
      </div>
      <div className="relative w-full max-w-md bg-panel border border-line ring-gradient rounded-2xl p-6 md:p-8 animate-page-in">
        <div className="flex items-center justify-between mb-8">
          <BrandMark size="sm" />
          <div className="flex gap-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => onLanguageChange('fi')}
              className={`px-2.5 py-1 rounded-lg ${isFi ? 'bg-chalk text-black' : 'text-stone-400'}`}
            >
              FI
            </button>
            <button
              type="button"
              onClick={() => onLanguageChange('en')}
              className={`px-2.5 py-1 rounded-lg ${!isFi ? 'bg-chalk text-black' : 'text-stone-400'}`}
            >
              EN
            </button>
          </div>
        </div>

        <h1 className="text-4xl font-display font-bold uppercase leading-none mb-2">
          {mode === 'login'
            ? isFi ? 'Kirjaudu sisään' : 'Sign in'
            : mode === 'register'
              ? isFi ? 'Luo tili' : 'Create account'
              : isFi ? 'Salasana unohtunut' : 'Forgot password'}
        </h1>
        <p className="text-sm text-stone-400 mb-6">
          {mode === 'login'
            ? isFi ? 'Tervetuloa takaisin pelaamaan.' : 'Welcome back, ready to play?'
            : mode === 'register'
              ? isFi ? 'Rekisteröidy aloittaaksesi pelaamisen.' : 'Register to start playing.'
              : isFi
                ? 'Syötä sähköpostiosoitteesi, niin lähetämme sinulle linkin salasanan vaihtamiseksi.'
                : 'Enter your email address and we will send you a reset link.'}
        </p>

        {mode === 'forgot_password' ? (
          resetSent ? (
            <div className="space-y-4">
              <div className="p-4 bg-accent/15 border border-accent/40 rounded-lg text-sm text-stone-100">
                <p className="font-semibold text-accent mb-1">
                  {isFi ? 'Palautuslinkki lähetetty!' : 'Reset link sent!'}
                </p>
                <p className="text-stone-300 text-xs leading-relaxed">
                  {isFi
                    ? `Olemme lähettäneet salasanan palautuslinkin osoitteeseen ${email}. Tarkista sähköpostisi ja seuraa ohjeita.`
                    : `We sent a password reset link to ${email}. Please check your inbox and follow the instructions.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="w-full flex items-center justify-center gap-2 bg-chalk text-black font-medium rounded-lg py-3 text-sm hover:bg-chalk-hi transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                {isFi ? 'Palaa kirjautumiseen' : 'Back to sign in'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4" noValidate>
              <div>
                <label className={labelClass} htmlFor="resetEmail">{isFi ? 'Sähköposti' : 'Email'}</label>
                <input
                  id="resetEmail"
                  type="email"
                  className={inputClass}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="name@example.com"
                  required
                />
              </div>

              {error && (
                <div role="alert" className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 bg-chalk text-black font-medium rounded-lg py-3 text-sm disabled:opacity-60 hover:bg-chalk-hi transition-colors"
              >
                <KeyRound className="w-4 h-4" />
                {busy
                  ? isFi ? 'Lähetetään...' : 'Sending...'
                  : isFi ? 'Lähetä palautuslinkki' : 'Send reset link'}
              </button>

              <button
                type="button"
                onClick={() => switchMode('login')}
                className="w-full flex items-center justify-center gap-2 text-stone-400 hover:text-stone-200 py-2 text-xs transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {isFi ? 'Takaisin kirjautumiseen' : 'Back to sign in'}
              </button>
            </form>
          )
        ) : (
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
                    onChange={(e) => setNickname(e.target.value)} maxLength={40} autoComplete="nickname" />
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
              {mode === 'login' && (
                <div className="flex justify-end pt-1.5">
                  <button
                    type="button"
                    onClick={() => switchMode('forgot_password')}
                    className="text-xs text-stone-400 hover:text-accent transition-colors"
                  >
                    {isFi ? 'Salasana unohtunut?' : 'Forgot password?'}
                  </button>
                </div>
              )}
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
              <div role="alert" className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full flex items-center justify-center gap-2 bg-chalk text-black font-medium rounded-lg py-3 disabled:opacity-60"
            >
              {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {busy
                ? isFi ? 'Odota...' : 'Please wait...'
                : mode === 'login'
                  ? isFi ? 'Kirjaudu' : 'Sign in'
                  : isFi ? 'Rekisteröidy' : 'Register'}
            </button>

            <div className="flex items-center gap-3 text-xs text-stone-500" aria-hidden="true">
              <span className="h-px flex-1 bg-line" />
              {isFi ? 'tai' : 'or'}
              <span className="h-px flex-1 bg-line" />
            </div>

            {/* Google-tili toimii sekä kirjautumiseen että rekisteröitymiseen: tili luodaan ensimmäisellä kerralla. */}
            <button
              type="button"
              onClick={handleGoogle}
              disabled={busy}
              className="w-full flex items-center justify-center gap-3 border border-line-strong bg-raised hover:bg-panel text-stone-100 font-medium rounded-lg py-3 text-sm disabled:opacity-60 transition-colors"
            >
              <svg viewBox="0 0 48 48" className="w-4 h-4" aria-hidden="true">
                <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
              </svg>
              {isFi ? 'Jatka Google-tilillä' : 'Continue with Google'}
            </button>
          </form>
        )}

        {mode !== 'forgot_password' && (
          <p className="text-sm text-stone-400 mt-6 text-center">
            {mode === 'login'
              ? isFi ? 'Ei vielä tiliä?' : "Don't have an account?"
              : isFi ? 'Onko sinulla jo tili?' : 'Already have an account?'}{' '}
            <button
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
              className="text-accent font-medium hover:underline"
            >
              {mode === 'login'
                ? isFi ? 'Rekisteröidy' : 'Register'
                : isFi ? 'Kirjaudu' : 'Sign in'}
            </button>
          </p>
        )}

        {/* Vierailijatila: pelaaminen ilman tiliä */}
        <div className="mt-6 pt-6 border-t border-line text-center">
          <button
            type="button"
            onClick={onContinueAsGuest}
            className="w-full border border-line hover:bg-raised text-stone-200 font-medium rounded-lg py-3 text-sm transition-colors"
          >
            {isFi ? 'Pelaa vieraana' : 'Play as guest'}
          </button>
          <button
            type="button"
            onClick={onTryDemo}
            className="w-full mt-2 text-accent hover:underline font-medium py-2 text-sm"
          >
            {isFi ? 'Kokeile esimerkkidatalla' : 'Try with sample data'}
          </button>
          <p className="text-xs text-stone-500 mt-2">
            {isFi
              ? 'Pelit tallentuvat vain tähän selaimeen. Verkkomoninpeli ja pilvitallennus vaativat kirjautumisen.'
              : 'Games are saved in this browser only. Online play and cloud saving require an account.'}
          </p>
        </div>
      </div>
    </div>
  );
};