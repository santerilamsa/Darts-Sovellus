/** @file Displays player details and handles profile and account actions. Code provenance requires author verification. */

import React, { useState } from 'react';
import { UserProfile, PlayerStats } from '../../types/darts';
import { getSkillLevel } from '../../engine/playerStats';
import { MIN_PASSWORD_LENGTH } from '../../engine/validation';
import { changeUserPassword, deleteUserAccount } from '../../firebase/auth';
import { StorageService } from '../../engine/storage';
import { EmailVerificationCard } from './EmailVerificationCard';
import { Calendar, Edit3, Shield, KeyRound, Trash2, AlertTriangle, CheckCircle2, Lock } from 'lucide-react';

interface ProfileViewProps {
  profile: UserProfile;
  stats: PlayerStats;
  onUpdateProfile: (updated: UserProfile) => void;
  currentUser?: import('firebase/auth').User | null;
  onLogin?: () => void;
  onLogout?: () => void;
  language?: 'fi' | 'en';
  // [A] Pääkäyttäjä-merkki näytetään vain oikeille ylläpitäjille.
  isAdmin?: boolean;
}

const COLOR_OPTIONS = ['#5DB283', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4'];

/** Converts authentication errors into localized profile feedback.  @remarks Code provenance requires author verification. */
function getAuthErrorMessage(err: unknown, isFi: boolean): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return isFi ? 'Nykyinen salasana on väärin.' : 'Current password is incorrect.';
    case 'auth/weak-password':
      return isFi
        ? `Uusi salasana on liian heikko (vähintään ${MIN_PASSWORD_LENGTH} merkkiä).`
        : `New password is too weak (at least ${MIN_PASSWORD_LENGTH} characters).`;
    case 'auth/requires-recent-login':
      return isFi
        ? 'Tämä toiminto vaatii tuoreen kirjautumisen. Kirjaudu ulos ja takaisin sisään ennen yrittämistä.'
        : 'This action requires a recent login. Please log out and sign in again before trying.';
    case 'auth/too-many-requests':
      return isFi ? 'Liian monta virheellistä yritystä. Yritä hetken kuluttua uudelleen.' : 'Too many failed attempts. Try again later.';
    case 'auth/network-request-failed':
      return isFi ? 'Verkkoyhteys epäonnistui.' : 'Network request failed.';
    default:
      return err instanceof Error && err.message
        ? err.message
        : (isFi ? 'Toiminto epäonnistui. Yritä uudelleen.' : 'Action failed. Please try again.');
  }
}

/** Displays player details and handles profile and account actions.  @remarks Code provenance requires author verification. */
export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  stats,
  onUpdateProfile,
  currentUser,
  onLogin,
  onLogout,
  language = 'fi',
  isAdmin = false // [A]
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [nickname, setNickname] = useState(profile.nickname || profile.firstName);
  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName);
  const [avatarColor, setAvatarColor] = useState(profile.avatarColor || '#5DB283');
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Salasanan vaihto
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSuccess, setPwdSuccess] = useState(false);

  // Tilin poisto
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const isFi = language === 'fi';
  const skill = getSkillLevel(stats.threeDartAvg);

  // Onko käyttäjällä ainoastaan Google-kirjautuminen (ei salasanaa)
  const isGoogleOnly =
    Boolean(currentUser?.providerData?.some((p) => p.providerId === 'google.com')) &&
    !Boolean(currentUser?.providerData?.some((p) => p.providerId === 'password'));

  /** Submits the edited profile details.  @remarks Code provenance requires author verification. */
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: UserProfile = {
      ...profile,
      nickname: nickname.trim() || firstName,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      avatarColor
    };
    onUpdateProfile(updated);
    setIsEditing(false);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  /** Submits the password change and displays validation or service errors.  @remarks Code provenance requires author verification. */
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    setPwdSuccess(false);

    if (!currentPassword) {
      setPwdError(isFi ? 'Syötä nykyinen salasana.' : 'Please enter your current password.');
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setPwdError(
        isFi
          ? `Uudessa salasanassa on oltava vähintään ${MIN_PASSWORD_LENGTH} merkkiä.`
          : `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError(isFi ? 'Uudet salasanat eivät täsmää.' : 'New passwords do not match.');
      return;
    }

    setPwdBusy(true);
    try {
      await changeUserPassword(currentPassword, newPassword);
      setPwdSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPwdSuccess(false), 3500);
    } catch (err) {
      setPwdError(getAuthErrorMessage(err, isFi));
    } finally {
      setPwdBusy(false);
    }
  };

  /** Requests account deletion with the required reauthentication.  @remarks Code provenance requires author verification. */
  const handleDeleteAccount = async () => {
    setDeleteError(null);
    if (!isGoogleOnly && !deletePassword) {
      setDeleteError(isFi ? 'Syötä nykyinen salasana vahvistaaksesi poiston.' : 'Enter your current password to confirm deletion.');
      return;
    }

    setDeleteBusy(true);
    try {
      const deletedUserId = currentUser?.uid;
      await deleteUserAccount(!isGoogleOnly ? deletePassword : undefined);
      // [AI] Poistetun tilin lähettämättömiä otteluita, harjoituksia ja Cricket-pelejä ei säilytetä laitteella.
      if (deletedUserId) StorageService.removeAccountData(deletedUserId);
      setShowDeleteModal(false);
      if (onLogout) {
        await onLogout();
      }
    } catch (err) {
      setDeleteError(getAuthErrorMessage(err, isFi));
      setDeleteBusy(false);
    }
  };

  const joinDate = new Date(profile.joinedAt).toLocaleDateString(
    isFi ? 'fi-FI' : 'en-US',
    { month: 'long', year: 'numeric' }
  );

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 pb-16">
      {/* Profile Header Card */}
      <div className="relative overflow-hidden rounded-xl bg-panel border border-line p-6 sm:p-8 md:p-9">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 relative z-10">
          {/* Avatar circle */}
          <div
            className="w-24 h-24 rounded-xl flex items-center justify-center text-3xl font-display font-bold text-ink ring-4 ring-line"
            style={{ backgroundColor: profile.avatarColor || '#5DB283' }}
          >
            {profile.nickname ? profile.nickname.charAt(0).toUpperCase() : 'A'}
          </div>

          <div className="flex-1 text-center sm:text-left space-y-2">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <h1 className="text-3xl sm:text-4xl md:text-5xl break-words font-display font-bold uppercase text-chalk leading-none">
                {profile.nickname}
              </h1>
              <span className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${skill.color}`}>
                {isFi ? skill.titleFi : skill.titleEn}
              </span>
              {isAdmin && (
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-raised text-stone-300 font-medium flex items-center gap-1 border border-line-strong">
                  <Shield className="w-3 h-3 text-stone-500" />
                  {isFi ? 'Pääkäyttäjä' : 'Main Admin'}
                </span>
              )}
            </div>

            <p className="text-sm text-stone-400">
              {profile.firstName} {profile.lastName} • {profile.email}
            </p>

            <div className="text-xs text-stone-500 flex items-center justify-center sm:justify-start gap-2 pt-1">
              <Calendar className="w-3.5 h-3.5" />
              <span>{isFi ? 'Liittynyt' : 'Joined'} {joinDate}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-2">
            <button
              type="button"
              onClick={() => setIsEditing(!isEditing)}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-raised hover:bg-raised-2 text-stone-200 transition-colors border border-line-strong min-h-[44px]"
            >
              <Edit3 className="w-3.5 h-3.5" />
              {isEditing ? (isFi ? 'Sulje' : 'Close') : (isFi ? 'Muokkaa profiilia' : 'Edit Profile')}
            </button>

            {currentUser ? (
              <button
                type="button"
                onClick={onLogout}
                className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-red-950/40 hover:bg-red-900/60 text-red-300 border border-red-500/30 transition-colors min-h-[44px]"
              >
                {isFi ? 'Kirjaudu ulos' : 'Sign Out'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onLogin}
                className="px-5 py-2.5 rounded-lg text-xs font-semibold bg-chalk hover:bg-chalk-hi text-ink transition-colors min-h-[44px]"
              >
                {isFi ? 'Kirjaudu sisään' : 'Sign In'}
              </button>
            )}
          </div>
        </div>
      </div>

      {savedSuccess && (
        <div className="bg-accent/20 border border-accent/50 text-accent px-4 py-2.5 rounded-lg text-xs font-medium text-center">
          {isFi ? 'Profiili päivitetty onnistuneesti!' : 'Profile updated successfully!'}
        </div>
      )}

      {/* Sähköpostin vahvistus näkyy aina, ei vain muokkaustilassa. Google-tilin osoite on valmiiksi vahvistettu,
          joten kortti on vain salasanatileille. */}
      {currentUser && !isGoogleOnly && currentUser.email && <EmailVerificationCard user={currentUser} isFi={isFi} />}

      {/* Edit Form & Account Management */}
      {isEditing && (
        <div className="space-y-6">
          {/* Perustietojen muokkaus */}
          <form onSubmit={handleSave} className="bg-panel border border-line rounded-xl p-6 sm:p-7 space-y-4">
            <h3 className="eyebrow mb-2">
              {isFi ? 'Muokkaa tietoja' : 'Edit Details'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-stone-400 uppercase tracking-wider block mb-1.5">
                  {isFi ? 'Nimimerkki (näkyy pelissä)' : 'Nickname (shown in game)'}
                </label>
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  maxLength={40}
                  required
                  className="w-full bg-raised border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-stone-400 uppercase tracking-wider block mb-1.5">
                  {isFi ? 'Etunimi' : 'First Name'}
                </label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                  className="w-full bg-raised border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-stone-400 uppercase tracking-wider block mb-1.5">
                  {isFi ? 'Sukunimi' : 'Last Name'}
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full bg-raised border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-stone-400 uppercase tracking-wider block mb-1.5">
                  {isFi ? 'Tunnusväri' : 'Avatar Color'}
                </label>
                <div className="flex items-center gap-2 pt-1">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAvatarColor(c)}
                      className={`w-8 h-8 rounded-full transition-transform ${
                        avatarColor === c ? 'scale-125 ring-2 ring-white' : 'opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-4 py-2.5 rounded-lg text-xs font-medium text-stone-400 hover:text-chalk min-h-[44px]"
              >
                {isFi ? 'Peruuta' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-lg text-xs font-semibold bg-chalk hover:bg-chalk-hi text-ink transition-colors min-h-[44px]"
              >
                {isFi ? 'Tallenna muutokset' : 'Save Changes'}
              </button>
            </div>
          </form>

          {/* Tilinhallinta: Salasanan vaihto (kirjautuneille käyttäjille) */}
          {currentUser && (
            <div className="bg-panel border border-line rounded-xl p-6 sm:p-7 space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-accent" />
                <h3 className="eyebrow">
                  {isFi ? 'Salasanan vaihto' : 'Change Password'}
                </h3>
              </div>

              {isGoogleOnly ? (
                <p className="text-xs text-stone-400 leading-relaxed">
                  {isFi
                    ? 'Olet kirjautunut sisään Google-tilillä. Voit hallita salasanaasi ja suojaustietojasi Googlen omassa tilinhallinnassa.'
                    : 'You are signed in with Google. You can manage your password in your Google account settings.'}
                </p>
              ) : (
                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-xs font-medium text-stone-400 uppercase tracking-wider block mb-1.5">
                        {isFi ? 'Nykyinen salasana' : 'Current Password'}
                      </label>
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        autoComplete="current-password"
                        required
                        className="w-full bg-raised border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-stone-400 uppercase tracking-wider block mb-1.5">
                        {isFi ? 'Uusi salasana' : 'New Password'}
                      </label>
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                        minLength={MIN_PASSWORD_LENGTH}
                        className="w-full bg-raised border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-stone-400 uppercase tracking-wider block mb-1.5">
                        {isFi ? 'Uusi salasana uudelleen' : 'Confirm New Password'}
                      </label>
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        required
                        minLength={MIN_PASSWORD_LENGTH}
                        className="w-full bg-raised border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-chalk focus:outline-none focus:border-stone-400 min-h-[44px]"
                      />
                    </div>
                  </div>

                  {pwdError && (
                    <div role="alert" className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3.5 py-2.5">
                      {pwdError}
                    </div>
                  )}

                  {pwdSuccess && (
                    <div className="flex items-center gap-2 text-xs text-accent bg-accent/15 border border-accent/40 rounded-lg px-3.5 py-2.5">
                      <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />
                      <span>{isFi ? 'Salasana vaihdettu onnistuneesti!' : 'Password changed successfully!'}</span>
                    </div>
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={pwdBusy}
                      className="px-5 py-2.5 rounded-lg text-xs font-semibold bg-raised hover:bg-raised-2 text-chalk border border-line-strong transition-colors disabled:opacity-50 min-h-[44px]"
                    >
                      {pwdBusy ? (isFi ? 'Päivitetään...' : 'Updating...') : (isFi ? 'Vaihda salasana' : 'Update Password')}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Tilinhallinta: Tilin poisto (kirjautuneille käyttäjille) */}
          {currentUser && (
            <div className="bg-panel border border-red-900/40 rounded-xl p-6 sm:p-7 space-y-4">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-400" />
                <h3 className="eyebrow text-red-400">
                  {isFi ? 'Tilin poistaminen' : 'Delete Account'}
                </h3>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <p className="text-xs text-stone-400 max-w-xl leading-relaxed">
                  {isFi
                    ? 'Tilin poistaminen poistaa pysyvästi käyttäjätilisi ja pilveen tallennetut profiilitietosi. Toimintoa ei voi peruuttaa.'
                    : 'Deleting your account permanently removes your user profile and cloud account data. This action cannot be undone.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setDeletePassword('');
                    setShowDeleteModal(true);
                  }}
                  className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-red-950/40 hover:bg-red-900/60 text-red-300 border border-red-500/30 transition-colors whitespace-nowrap min-h-[44px]"
                >
                  {isFi ? 'Poista tili...' : 'Delete account...'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modal for Account Deletion */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-panel border border-red-500/40 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-page-in">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-lg font-display font-bold uppercase text-chalk">
                {isFi ? 'Haluatko varmasti poistaa tilisi?' : 'Permanently Delete Account?'}
              </h3>
            </div>

            <p className="text-xs text-stone-300 leading-relaxed">
              {isFi
                ? 'Tämä toiminto poistaa käyttäjätunnuksesi ja kaikki profiilitietosi järjestelmästä. Toiminto on peruuttamaton.'
                : 'This action will permanently remove your login account and profile data from the system. It cannot be reversed.'}
            </p>

            {!isGoogleOnly && (
              <div className="pt-2">
                <label className="text-xs font-medium text-stone-400 uppercase tracking-wider block mb-1.5 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  {isFi ? 'Vahvista nykyisellä salasanalla' : 'Confirm with current password'}
                </label>
                <input
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder={isFi ? 'Nykyinen salasana' : 'Current password'}
                  autoComplete="current-password"
                  className="w-full bg-raised border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-chalk focus:outline-none focus:border-red-400 min-h-[44px]"
                />
              </div>
            )}

            {deleteError && (
              <div role="alert" className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3.5 py-2.5">
                {deleteError}
              </div>
            )}

            <div className="pt-3 flex justify-end gap-3">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeletePassword('');
                  setDeleteError(null);
                }}
                className="px-4 py-2.5 rounded-lg text-xs font-medium text-stone-300 hover:text-chalk min-h-[44px]"
              >
                {isFi ? 'Peruuta' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={handleDeleteAccount}
                className="px-5 py-2.5 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors disabled:opacity-50 min-h-[44px]"
              >
                {deleteBusy
                  ? (isFi ? 'Poistetaan...' : 'Deleting...')
                  : (isFi ? 'Vahvista ja poista tili' : 'Confirm and Delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Career Milestones */}
      <div className="bg-panel border border-line rounded-xl p-6 space-y-4">
        <h3 className="eyebrow">
          {isFi ? 'Uran saavutukset' : 'Career Milestones'}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 bg-sunk rounded-lg border border-line text-center">
            <div className="text-2xl font-display font-bold text-chalk">{stats.threeDartAvg}</div>
            <div className="text-[10px] text-stone-400 font-medium mt-1">{isFi ? 'Uran 3 tikan ka' : 'Career Avg'}</div>
          </div>
          <div className="p-4 bg-sunk rounded-lg border border-line text-center">
            <div className="text-2xl font-display font-bold text-chalk">{stats.bestCheckout || '-'}</div>
            <div className="text-[10px] text-stone-400 font-medium mt-1">{isFi ? 'Paras lopetus' : 'Best Finish'}</div>
          </div>
          <div className="p-4 bg-sunk rounded-lg border border-line text-center">
            <div className="text-2xl font-display font-bold text-red-400">{stats.count180}</div>
            <div className="text-[10px] text-stone-400 font-medium mt-1">{isFi ? '180 heitot' : 'Total 180s'}</div>
          </div>
          <div className="p-4 bg-sunk rounded-lg border border-line text-center">
            <div className="text-2xl font-display font-bold text-blue-400">{stats.totalDarts}</div>
            <div className="text-[10px] text-stone-400 font-medium mt-1">{isFi ? 'Tikkoja heitetty' : 'Darts Thrown'}</div>
          </div>
        </div>
      </div>
    </div>
  );
};
