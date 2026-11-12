import React, { useState } from 'react';
import { UserProfile, PlayerStats } from '../../types/darts';
import { getSkillLevel } from '../../engine/scoring';
import { Calendar, Edit3, Shield } from 'lucide-react';

interface ProfileViewProps {
  profile: UserProfile;
  stats: PlayerStats;
  onUpdateProfile: (updated: UserProfile) => void;
  currentUser?: import('firebase/auth').User | null;
  onLogin?: () => void;
  onLogout?: () => void;
  language?: 'fi' | 'en';
  // [AI] Pääkäyttäjä-merkki näytetään vain oikeille ylläpitäjille.
  isAdmin?: boolean;
}

const COLOR_OPTIONS = ['#5DB283', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4'];

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  stats,
  onUpdateProfile,
  currentUser,
  onLogin,
  onLogout,
  language = 'fi',
  isAdmin = false // [AI]
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [nickname, setNickname] = useState(profile.nickname || profile.firstName);
  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName);
  const [avatarColor, setAvatarColor] = useState(profile.avatarColor || '#5DB283');
  const [savedSuccess, setSavedSuccess] = useState(false);

  const isFi = language === 'fi';
  const skill = getSkillLevel(stats.threeDartAvg);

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
              <h1 className="text-4xl md:text-5xl font-display font-bold uppercase text-chalk leading-none">
                {profile.nickname}
              </h1>
              <span className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${skill.color}`}>
                {isFi ? skill.titleFi : skill.titleEn}
              </span>
              {isAdmin && ( // [AI] aiemmin merkki näkyi kaikille käyttäjille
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

      {/* Edit Form */}
      {isEditing && (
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
