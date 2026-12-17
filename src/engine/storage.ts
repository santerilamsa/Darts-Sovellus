/** @file Persists settings, profiles and matches with an in-memory fallback. Code provenance requires author verification. */

import { AppSettings, CricketState, MatchState, Player, TrainingSession, UserProfile } from '../types/darts';
import { compactMatch, hydrateMatch } from './matchCompact';
import type { ShanghaiState } from './shanghai';
import type { KillerState } from './killer';
import type { TrainingDuelState } from './trainingDuel';
import { GUEST_PLAYER_ID, isLocalPlayerId, withoutDemo } from './guestMatches';

/** Lähetysjonon rivi. match on mukana, kun ottelu on otettu talteen käyttäjän tietoja tyhjennettäessä. */
interface PendingUpload {
  userId: string;
  matchId: string;
  match?: MatchState;
}

/** Onko pelaaja tämän laitteen paikallinen pelaaja (kaveri, botti tai vierailija) eikä kirjautunut tili. */
const isLocalToDevice = (id: string) => id === GUEST_PLAYER_ID || isLocalPlayerId(id);

/** Keskeneräinen seurapeli. */
export type PartyGameState = ShanghaiState | KillerState;
import { DEFAULT_SETTINGS, sanitizeSettings } from './settings'; // [A]

// [A] Oletusasetukset määritellään nyt tiedostossa settings.ts; viedään edelleen täältä vanhoja importteja varten.
export { DEFAULT_SETTINGS };

const SETTINGS_KEY = 'darts_pro_settings_v1';
const PROFILE_KEY = 'darts_pro_profile_v1';
const MATCH_HISTORY_KEY = 'darts_pro_history_v1';
const ACTIVE_MATCH_KEY = 'darts_pro_active_match_v1';
const PLAYERS_KEY = 'darts_pro_players_v1';
const GUEST_KEY = 'darts_pro_guest_v1';
// [AI] Ottelut, joiden pilvitallennusta ei ole vielä vahvistettu.
const PENDING_UPLOADS_KEY = 'darts_pro_pending_uploads_v1';
// [AI] Käyttäjät, joiden aiemmat 701/1001-ottelut on jo lisätty lähetysjonoon.
const LONG_BACKFILL_KEY = 'darts_pro_long_backfill_v1';
// [AI] Harjoituspelit (esim. Bob's 27) omissa avaimissaan, erillään otteluhistoriasta.
const TRAINING_HISTORY_KEY = 'darts_pro_training_history_v1';
const ACTIVE_TRAINING_KEY = 'darts_pro_active_training_v1';
// Harjoituspelit, joiden pilvitallennusta ei ole vielä vahvistettu (käyttäjä + peli), ja käyttäjät, joiden
// laitteella jo olleet harjoitukset on lisätty jonoon kerran.
const PENDING_TRAINING_KEY = 'darts_pro_pending_training_v1';
const TRAINING_BACKFILL_KEY = 'darts_pro_training_backfill_v1';
// Keskeneräinen harjoitus kaverin kanssa samalla laitteella.
const ACTIVE_TRAINING_DUEL_KEY = 'darts_pro_active_training_duel_v1';
// [AI] Cricket-pelit omissa avaimissaan: eivät sekoitu x01-otteluhistoriaan eikä niitä synkronoida pilveen.
const CRICKET_HISTORY_KEY = 'darts_pro_cricket_history_v1';
const ACTIVE_CRICKET_KEY = 'darts_pro_active_cricket_v1';
// Keskeneräinen seurapeli (Shanghai tai Killer). Seurapelejä ei tallenneta historiaan.
const ACTIVE_PARTY_KEY = 'darts_pro_active_party_v1';

// In-memory fallback cache when window.localStorage is unavailable (Node.js test runners / restricted storage)
const memoryStore: Record<string, string> = {};
// Avaimet, joiden viimeisin tallennus selaimen muistiin epäonnistui (esim. muisti täynnä). Niiden uusin arvo
// on vain memoryStoressa, joten se luetaan sieltä eikä vanhentuneena localStoragesta. Muuten juuri
// päättynyt ottelu katoaisi historiasta heti, kun historia luetaan uudelleen.
const failedKeys = new Set<string>();

/** Reads browser storage with a fallback when storage is unavailable.  @remarks Code provenance requires author verification. */
function safeGetItem(key: string): string | null {
  if (failedKeys.has(key)) return memoryStore[key] ?? null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch {
    // ignore
  }
  return memoryStore[key] || null;
}

/** Writes browser storage and retains a fallback value in memory.  @remarks Code provenance requires author verification. */
function safeSetItem(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    } else if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
    failedKeys.delete(key);
  } catch (err) {
    // Muisti täynnä tai estetty: arvo säilyy tämän istunnon ajan memoryStoressa.
    failedKeys.add(key);
    console.warn(`Tallennus selaimen muistiin epäonnistui (${key}):`, err);
  }
  memoryStore[key] = value;
}

/** Removes the value from browser storage and the fallback store.  @remarks Code provenance requires author verification. */
function safeRemoveItem(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    } else if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
  delete memoryStore[key];
  failedKeys.delete(key);
}

// Oletusprofiilia ja oletuspelaajia ei enää ole: profiili tulee aina kirjautuneelta käyttäjältä.

export class StorageService {
  // Settings
  static getSettings(): AppSettings {
    const data = safeGetItem(SETTINGS_KEY);
    if (data) {
      try {
        // [A] Puhdistus täydentää puuttuvat uudet kentät ja korjaa kelvottomat arvot.
        return sanitizeSettings(JSON.parse(data));
      } catch {
        // ignore
      }
    }
    return DEFAULT_SETTINGS;
  }

  /** Validates and stores the application settings.  @remarks Code provenance requires author verification. */
  static saveSettings(settings: AppSettings): void {
    safeSetItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  // Profile
  // Palauttaa null, jos profiilia ei ole tallennettu (kukaan ei ole kirjautunut tällä selaimella).
  static getProfile(): UserProfile | null {
    const data = safeGetItem(PROFILE_KEY);
    if (data) {
      try {
        return JSON.parse(data) as UserProfile;
      } catch {
        // ignore
      }
    }
    return null;
  }

  /** Stores the current user profile.  @remarks Code provenance requires author verification. */
  static saveProfile(profile: UserProfile): void {
    safeSetItem(PROFILE_KEY, JSON.stringify(profile));
  }

  // Saved Players
  static getSavedPlayers(): Player[] {
    const data = safeGetItem(PLAYERS_KEY);
    if (data) {
      try {
        return JSON.parse(data);
      } catch {
        // ignore
      }
    }
    return [];
  }

  /** Stores the local player list.  @remarks Code provenance requires author verification. */
  static savePlayers(players: Player[]): void {
    safeSetItem(PLAYERS_KEY, JSON.stringify(players));
  }

  // Vierailijatila: true, jos käyttäjä pelaa ilman kirjautumista.
  // Tieto säilyy selaimen muistissa, jotta sivun päivitys ei pudota käyttäjää pois pelistä.
  static isGuest(): boolean {
    return safeGetItem(GUEST_KEY) === '1';
  }

  /** Persists the guest-session flag.  @remarks Code provenance requires author verification. */
  static setGuest(value: boolean): void {
    if (value) {
      safeSetItem(GUEST_KEY, '1');
    } else {
      safeRemoveItem(GUEST_KEY);
    }
  }

  // Active Match
  static getActiveMatch(): MatchState | null {
    const data = safeGetItem(ACTIVE_MATCH_KEY);
    if (data) {
      try {
        return hydrateMatch(JSON.parse(data));
      } catch {
        // ignore
      }
    }
    return null;
  }

  /** Stores or clears the resumable match.  @remarks Code provenance requires author verification. */
  static saveActiveMatch(match: MatchState | null): void {
    if (match) {
      safeSetItem(ACTIVE_MATCH_KEY, JSON.stringify(compactMatch(match)));
    } else {
      safeRemoveItem(ACTIVE_MATCH_KEY);
    }
  }

  // Match History
  static getMatchHistory(): MatchState[] {
    const data = safeGetItem(MATCH_HISTORY_KEY);
    if (data) {
      try {
        return (JSON.parse(data) as MatchState[]).map(hydrateMatch);
      } catch {
        // ignore
      }
    }
    return [];
  }

  /** Korvaa koko otteluhistorian annetulla listalla. */
  static saveMatchHistory(matches: MatchState[]): void {
    // Tiivis muoto: legien vuorot ovat jo allTurns-listassa, joten niitä ei toisteta (ks. matchCompact).
    safeSetItem(MATCH_HISTORY_KEY, JSON.stringify(matches.map(compactMatch)));
  }

  /** Adds a completed match while replacing an existing entry with the same ID.  @remarks Code provenance requires author verification. */
  static saveCompletedMatch(match: MatchState): void {
    const history = this.getMatchHistory();
    const updated = [match, ...history.filter((m) => m.id !== match.id)];
    this.saveMatchHistory(updated);
    // [AI] Tyhjennetään keskeneräinen peli vain, jos päättynyt ottelu on se itse (ei esim. verkkopeli, joka päättyy paikallisen pelin ollessa kesken).
    if (this.getActiveMatch()?.id === match.id) {
      this.saveActiveMatch(null);
    }
  }

  // [AI] Pilvilähetysjono: avain on käyttäjän ja ottelun tunnus.
  private static readPendingUploads(): PendingUpload[] {
    try {
      const parsed = JSON.parse(safeGetItem(PENDING_UPLOADS_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  /** Käyttäjän pilveen lähettämistä odottavien otteluiden tunnukset. */
  static getPendingUploads(userId: string): string[] {
    return this.readPendingUploads().filter((p) => p.userId === userId).map((p) => p.matchId);
  }

  /** Lisää ottelun lähetysjonoon (kerran). */
  static addPendingUpload(userId: string, matchId: string): void {
    if (this.getPendingUploads(userId).includes(matchId)) return;
    safeSetItem(PENDING_UPLOADS_KEY, JSON.stringify([...this.readPendingUploads(), { userId, matchId }]));
  }

  /** Poistaa ottelun lähetysjonosta. */
  static removePendingUpload(userId: string, matchId: string): void {
    const rest = this.readPendingUploads().filter((p) => p.userId !== userId || p.matchId !== matchId);
    safeSetItem(PENDING_UPLOADS_KEY, JSON.stringify(rest));
  }

  /** Käyttäjän talteen otetut ottelut, joita ei ole vielä saatu pilveen. */
  static getStashedMatches(userId: string): MatchState[] {
    return this.readPendingUploads().flatMap((p) => (p.userId === userId && p.match ? [hydrateMatch(p.match)] : []));
  }

  /** Poistaa kaikki käyttäjän jonossa olevat ottelut (tilin poisto). */
  static removePendingUploadsFor(userId: string): void {
    safeSetItem(PENDING_UPLOADS_KEY, JSON.stringify(this.readPendingUploads().filter((p) => p.userId !== userId)));
  }

  /**
   * Tilin poisto: poistaa laitteelta ne käyttäjän tiedot, jotka uloskirjautuminen jättää talteen
   * (lähetysjono sekä harjoitus- ja Cricket-historia). Muiden pelaajien harjoitukset säilyvät.
   */
  static removeAccountData(userId: string): void {
    this.removePendingUploadsFor(userId);
    this.removePlayerHistory(userId);
  }

  /**
   * Poistaa käyttäjän harjoitukset ja Cricket-pelit. Cricket-pelistä, jossa käyttäjä ei pelannut, poistetaan
   * vain paikallisten pelaajien keskinäiset: toisen tilin pelit säilyvät.
   */
  private static removePlayerHistory(userId: string): void {
    this.saveTrainingHistory(this.getTrainingHistory().filter((s) => s.playerId !== userId));
    // Poistetut harjoitukset eivät saa palata jonosta pilveen.
    this.clearPendingTraining(userId);
    this.saveCricketHistory(
      this.getCricketHistory().filter(
        (g) => !g.players.some((p) => p.id === userId) && g.players.some((p) => !isLocalToDevice(p.id))
      )
    );
  }

  // Harjoitusten pilvilähetysjono: vain tunnukset, itse peli luetaan harjoitushistoriasta lähetettäessä.
  private static readPendingTraining(): { userId: string; id: string }[] {
    try {
      const parsed = JSON.parse(safeGetItem(PENDING_TRAINING_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  /** Käyttäjän pilveen lähettämistä odottavien harjoitusten tunnukset. */
  static getPendingTraining(userId: string): string[] {
    return this.readPendingTraining().filter((p) => p.userId === userId).map((p) => p.id);
  }

  /** Lisää harjoituksen lähetysjonoon (kerran). */
  static addPendingTraining(userId: string, id: string): void {
    if (this.getPendingTraining(userId).includes(id)) return;
    safeSetItem(PENDING_TRAINING_KEY, JSON.stringify([...this.readPendingTraining(), { userId, id }]));
  }

  /** Poistaa harjoituksen lähetysjonosta. */
  static removePendingTraining(userId: string, id: string): void {
    safeSetItem(
      PENDING_TRAINING_KEY,
      JSON.stringify(this.readPendingTraining().filter((p) => p.userId !== userId || p.id !== id))
    );
  }

  /** Tyhjentää käyttäjän (ilman tunnusta kaikkien) harjoitusten lähetysjonon. */
  static clearPendingTraining(userId?: string): void {
    if (!userId) {
      safeRemoveItem(PENDING_TRAINING_KEY);
      return;
    }
    safeSetItem(PENDING_TRAINING_KEY, JSON.stringify(this.readPendingTraining().filter((p) => p.userId !== userId)));
  }

  /** Onko käyttäjän tällä laitteella jo olleet harjoitukset lisätty lähetysjonoon. */
  static isTrainingBackfillDone(userId: string): boolean {
    return (safeGetItem(TRAINING_BACKFILL_KEY) || '').split(',').includes(userId);
  }

  static markTrainingBackfillDone(userId: string): void {
    if (this.isTrainingBackfillDone(userId)) return;
    safeSetItem(TRAINING_BACKFILL_KEY, [safeGetItem(TRAINING_BACKFILL_KEY), userId].filter(Boolean).join(','));
  }

  /** Onko käyttäjän vanhat 701/1001-ottelut jo lisätty lähetysjonoon tällä laitteella. */
  static isLongBackfillDone(userId: string): boolean {
    return (safeGetItem(LONG_BACKFILL_KEY) || '').split(',').includes(userId);
  }

  static markLongBackfillDone(userId: string): void {
    if (this.isLongBackfillDone(userId)) return;
    safeSetItem(LONG_BACKFILL_KEY, [safeGetItem(LONG_BACKFILL_KEY), userId].filter(Boolean).join(','));
  }

  /** Tyhjentää käyttäjän (tai vierailijan) historian. Ilman tunnusta tyhjennetään kaikki (testit). */
  static clearHistory(userId?: string): void {
    // [AI] Keskeneräinen peli ei ole historiaa: se säilyy, kun pelattujen otteluiden historia tyhjennetään.
    safeRemoveItem(MATCH_HISTORY_KEY);
    // [AI] Muiden käyttäjien talteen otetut, lähettämättömät ottelut säilyvät.
    const others = this.readPendingUploads().filter((p) => p.match && p.userId !== userId);
    safeSetItem(PENDING_UPLOADS_KEY, JSON.stringify(others));
    if (userId) {
      this.removePlayerHistory(userId);
    } else {
      safeRemoveItem(TRAINING_HISTORY_KEY);
      this.clearPendingTraining();
      safeRemoveItem(CRICKET_HISTORY_KEY);
    }
  }

  // [AI] Harjoituspelit: keskeneräinen peli ja päättyneiden pelien historia.
  static getActiveTraining(): TrainingSession | null {
    const data = safeGetItem(ACTIVE_TRAINING_KEY);
    if (data) {
      try {
        return JSON.parse(data) as TrainingSession;
      } catch {
        // ignore
      }
    }
    return null;
  }

  /** Tallentaa tai tyhjentää keskeneräisen harjoituspelin. */
  static saveActiveTraining(session: TrainingSession | null): void {
    if (session) {
      safeSetItem(ACTIVE_TRAINING_KEY, JSON.stringify(session));
    } else {
      safeRemoveItem(ACTIVE_TRAINING_KEY);
    }
  }

  /** Keskeneräinen harjoitus kaverin kanssa, tai null. */
  static getActiveTrainingDuel(): TrainingDuelState | null {
    const data = safeGetItem(ACTIVE_TRAINING_DUEL_KEY);
    if (!data) return null;
    try {
      const duel = JSON.parse(data) as TrainingDuelState;
      const valid =
        Array.isArray(duel.sessions) &&
        duel.sessions.length >= 2 &&
        Array.isArray(duel.log) &&
        Number.isInteger(duel.active) &&
        duel.active >= 0 &&
        duel.active < duel.sessions.length &&
        duel.sessions.every((s) => s && s.game === duel.game);
      return valid ? duel : null;
    } catch {
      return null;
    }
  }

  /** Tallentaa tai tyhjentää keskeneräisen harjoituksen kaverin kanssa. */
  static saveActiveTrainingDuel(duel: TrainingDuelState | null): void {
    if (duel) safeSetItem(ACTIVE_TRAINING_DUEL_KEY, JSON.stringify(duel));
    else safeRemoveItem(ACTIVE_TRAINING_DUEL_KEY);
  }

  /** Päättyneet harjoituspelit, uusin ensin. */
  static getTrainingHistory(): TrainingSession[] {
    const data = safeGetItem(TRAINING_HISTORY_KEY);
    if (data) {
      try {
        const parsed = JSON.parse(data);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        // ignore
      }
    }
    return [];
  }

  /** Korvaa koko harjoitushistorian annetulla listalla. */
  static saveTrainingHistory(sessions: TrainingSession[]): void {
    safeSetItem(TRAINING_HISTORY_KEY, JSON.stringify(sessions));
  }

  /** Lisää päättyneen harjoituspelin historiaan ja tyhjentää sen keskeneräisistä. */
  static saveCompletedTraining(session: TrainingSession): void {
    const updated = [session, ...this.getTrainingHistory().filter((s) => s.id !== session.id)];
    this.saveTrainingHistory(updated);
    if (this.getActiveTraining()?.id === session.id) {
      this.saveActiveTraining(null);
    }
  }

  // [AI] Cricket: keskeneräinen peli ja päättyneiden pelien historia.
  static getActiveCricket(): CricketState | null {
    const data = safeGetItem(ACTIVE_CRICKET_KEY);
    if (data) {
      try {
        return JSON.parse(data) as CricketState;
      } catch {
        // ignore
      }
    }
    return null;
  }

  /** Tallentaa tai tyhjentää keskeneräisen Cricket-pelin. */
  static saveActiveCricket(game: CricketState | null): void {
    if (game) {
      safeSetItem(ACTIVE_CRICKET_KEY, JSON.stringify(game));
    } else {
      safeRemoveItem(ACTIVE_CRICKET_KEY);
    }
  }

  /** Keskeneräinen seurapeli, tai null. */
  static getActiveParty(): PartyGameState | null {
    const data = safeGetItem(ACTIVE_PARTY_KEY);
    if (!data) return null;
    try {
      const parsed = JSON.parse(data);
      return parsed && (parsed.game === 'shanghai' || parsed.game === 'killer') && Array.isArray(parsed.darts) ? parsed : null;
    } catch {
      return null;
    }
  }

  /** Tallentaa tai tyhjentää keskeneräisen seurapelin. */
  static saveActiveParty(game: PartyGameState | null): void {
    if (game) {
      safeSetItem(ACTIVE_PARTY_KEY, JSON.stringify(game));
    } else {
      safeRemoveItem(ACTIVE_PARTY_KEY);
    }
  }

  /** Päättyneet Cricket-pelit, uusin ensin. */
  /** [AI] Korvaa koko Cricket-historian (vierailijan pelien siirto kirjautuessa). */
  static saveCricketHistory(games: CricketState[]): void {
    safeSetItem(CRICKET_HISTORY_KEY, JSON.stringify(games));
  }

  static getCricketHistory(): CricketState[] {
    const data = safeGetItem(CRICKET_HISTORY_KEY);
    if (data) {
      try {
        const parsed = JSON.parse(data);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        // ignore
      }
    }
    return [];
  }

  /** Lisää päättyneen Cricket-pelin historiaan ja tyhjentää sen keskeneräisistä. */
  static saveCompletedCricket(game: CricketState): void {
    const updated = [game, ...this.getCricketHistory().filter((g) => g.id !== game.id)];
    safeSetItem(CRICKET_HISTORY_KEY, JSON.stringify(updated));
    if (this.getActiveCricket()?.id === game.id) {
      this.saveActiveCricket(null);
    }
  }

  // Poistaa kaiken käyttäjäkohtaisen tiedon selaimen muistista (uloskirjautuessa
  // tai kun kirjautuja vaihtuu). Asetukset (kieli, äänet) säilyvät.
  static clearUserData(): void {
    // [AI] Pilveen lähettämättömät ottelut otetaan talteen jonoon, muuten uloskirjautuminen tai tilin vaihto
    // hävittäisi ne pysyvästi. Ne palautetaan, kun sama käyttäjä kirjautuu takaisin.
    const history = this.getMatchHistory();
    const stashed = this.readPendingUploads()
      .map((p) => {
        const match = history.find((m) => m.id === p.matchId) ?? p.match;
        return { ...p, match: match && compactMatch(match) };
      })
      .filter((p) => p.match);
    safeRemoveItem(PROFILE_KEY);
    safeRemoveItem(PLAYERS_KEY);
    safeRemoveItem(MATCH_HISTORY_KEY);
    safeSetItem(PENDING_UPLOADS_KEY, JSON.stringify(stashed));
    safeRemoveItem(ACTIVE_MATCH_KEY);
    safeRemoveItem(GUEST_KEY);
    // [AI] Harjoitushistoriaa ei tyhjennetä: näkymä näyttää vain kirjautuneen pelaajan omat tulokset (playerId),
    // ja pilveen lähettämättömät harjoitukset (lähetysjono) luetaan siitä. Keskeneräinen harjoitus poistetaan.
    safeRemoveItem(ACTIVE_TRAINING_KEY);
    safeRemoveItem(ACTIVE_TRAINING_DUEL_KEY);
    safeRemoveItem(ACTIVE_CRICKET_KEY);
    safeRemoveItem(ACTIVE_PARTY_KEY);
    // Esimerkkidata (demo-tila) kuuluu vain vierastilaan: se ei jää seuraavalle käyttäjälle.
    this.saveTrainingHistory(withoutDemo(this.getTrainingHistory()));
    this.saveCricketHistory(withoutDemo(this.getCricketHistory()));
  }
}