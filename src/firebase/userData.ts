/** @file Profiilit, ottelut ja tulostaulu Firestoressa. Kutsutaan FirestoreService-julkisivun kautta (service.ts). */

import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  query,
  where,
  deleteDoc,
  deleteField
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './config';
import { MatchState, UserProfile } from '../types/darts';
import { compactMatch, hydrateMatch } from '../engine/matchCompact';
import type { LeaderboardEntry } from '../engine/leaderboard';

export const userData = {
  /**
   * Syncs user profile with Firestore users collection
    @remarks Code provenance requires author verification. */
  async syncUserProfile(user: User, currentProfile?: Partial<UserProfile>): Promise<UserProfile> {
    const userPath = `users/${user.uid}`;
    // Varanimi, jos käyttäjällä ei ole nimeä: sähköpostin alkuosa (ei kenenkään oikeaa nimeä).
    const emailName = user.email?.split('@')[0] || 'Pelaaja';
    try {
      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);

      if (snap.exists()) {
        const data = snap.data();
        // Vanha Google-profiili, jonka nimimerkiksi tuli automaattisesti sähköpostin alkuosa: kysytään kerran oikea.
        const isGoogleOnly =
          user.providerData.some((p) => p.providerId === 'google.com') &&
          !user.providerData.some((p) => p.providerId === 'password');
        const needsNickname =
          data.needsNickname === true || (isGoogleOnly && data.nicknameChosen !== true && data.nickname === emailName);
        return {
          ...(needsNickname ? { needsNickname: true } : {}),
          id: user.uid,
          firstName: data.firstName || currentProfile?.firstName || user.displayName?.split(' ')[0] || emailName,
          lastName: data.lastName || currentProfile?.lastName || user.displayName?.split(' ').slice(1).join(' ') || '',
          // [AI] Lempinimi ei saa olla Googlen koko nimi: se päätyisi julkiseen profiiliin. Varana sähköpostin alkuosa.
          nickname: data.nickname || currentProfile?.nickname || emailName,
          email: user.email || '',
          avatarColor: data.avatarColor || currentProfile?.avatarColor || '#10b981',
          joinedAt: data.createdAt ? new Date(data.createdAt).getTime() : Date.now()
        };
      }

      // Rekisteröitymislomakkeelta tulee nimimerkki. Google-kirjautumisessa sitä ei ole, joten se kysytään
      // ennen kuin profiili näkyy muille: julkista profiilia ei luoda vielä.
      const needsNickname = !currentProfile?.nickname || currentProfile.needsNickname === true;
      const newProfile: UserProfile = {
        id: user.uid,
        firstName: currentProfile?.firstName || user.displayName?.split(' ')[0] || emailName,
        lastName: currentProfile?.lastName || user.displayName?.split(' ').slice(1).join(' ') || '',
        nickname: currentProfile?.nickname || emailName,
        email: user.email || '',
        avatarColor: currentProfile?.avatarColor || '#10b981',
        joinedAt: Date.now(),
        ...(needsNickname ? { needsNickname: true } : {})
      };

      await setDoc(userRef, {
        ...(needsNickname ? { needsNickname: true } : {}),
        id: newProfile.id,
        firstName: newProfile.firstName,
        lastName: newProfile.lastName,
        nickname: newProfile.nickname,
        email: newProfile.email,
        avatarColor: newProfile.avatarColor,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      if (needsNickname) return newProfile;

      // Synchronize sanitized public profile (No email, no real names)
      const publicRef = doc(db, 'publicProfiles', user.uid);
      await setDoc(publicRef, {
        id: newProfile.id,
        nickname: newProfile.nickname,
        avatarColor: newProfile.avatarColor,
        joinedAt: newProfile.joinedAt
      });

      return newProfile;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  },

  /**
   * [AI] Tallentaa muokatun profiilin (nimet, nimimerkki, väri) pilveen.
   * Yksityinen users-dokumentti ja julkinen publicProfiles-dokumentti (ei sähköpostia eikä oikeita nimiä) päivitetään erikseen.
   */
  async updateUserProfile(userId: string, profile: UserProfile): Promise<void> {
    const userPath = `users/${userId}`;
    try {
      const now = new Date().toISOString();
      await setDoc(
        doc(db, 'users', userId),
        {
          id: userId,
          firstName: profile.firstName,
          lastName: profile.lastName,
          nickname: profile.nickname,
          avatarColor: profile.avatarColor,
          // Tallennettu nimimerkki on käyttäjän oma valinta, joten sitä ei enää kysytä.
          needsNickname: deleteField(),
          nicknameChosen: true,
          updatedAt: now
        },
        { merge: true }
      );
      await setDoc(
        doc(db, 'publicProfiles', userId),
        {
          id: userId,
          nickname: profile.nickname,
          avatarColor: profile.avatarColor,
          joinedAt: profile.joinedAt
        },
        { merge: true }
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  },

  /**
   * Fetches public sanitized profile without exposing private PII
    @remarks Code provenance requires author verification. */
  async getPublicProfile(userId: string) {
    try {
      const snap = await getDoc(doc(db, 'publicProfiles', userId));
      if (snap.exists()) return snap.data();
    } catch {
      // fallback
    }
    return null;
  },

  /**
   * Saves completed match to Firestore
    @remarks Code provenance requires author verification. */
  async saveMatch(match: MatchState, userId: string): Promise<void> {
    const matchPath = `matches/${userId}_${match.id}`;
    try {
      // [AI] Jokainen pelaaja tallentaa oman kopionsa (<uid>_<ottelu>), joten verkkopelin kaikki
      // pelaajat saavat ottelun pilveen eikä kukaan voi kirjoittaa toisen historiaan.
      const matchRef = doc(db, 'matches', `${userId}_${match.id}`);
      // Tiivis muoto: legien vuorot ovat jo allTurns-listassa (ks. matchCompact).
      await setDoc(matchRef, {
        ...compactMatch(match),
        createdBy: userId,
        updatedAt: Date.now()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, matchPath);
    }
  },

  /**
   * [AI] Lähetysjonon tallennus. Päättynyttä ottelua ei saa kirjoittaa uudelleen (säännöt estävät),
   * joten jos aiempi yritys ehti perille ilman kuittausta, olemassa oleva kopio tulkitaan onnistumiseksi.
   */
  async uploadMatch(match: MatchState, userId: string): Promise<void> {
    try {
      await userData.saveMatch(match, userId);
    } catch (error) {
      const existing = await getDocFromServer(doc(db, 'matches', `${userId}_${match.id}`)).catch(() => null);
      if (!existing?.exists()) throw error;
    }
  },

  /** [AI] Päivittää pelaajan julkisen tulostaulu-yhteenvedon (vain lasketut luvut). */
  async saveLeaderboardEntry(entry: LeaderboardEntry): Promise<void> {
    const path = `leaderboardStats/${entry.id}`;
    try {
      await setDoc(doc(db, 'leaderboardStats', entry.id), entry);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  /** [AI] Hakee kaikkien pelaajien tulostaulu-yhteenvedot (vaatii kirjautumisen). */
  async getLeaderboardEntries(): Promise<LeaderboardEntry[]> {
    const path = 'leaderboardStats';
    try {
      const snap = await getDocs(collection(db, path));
      return snap.docs.map((d) => d.data() as LeaderboardEntry);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  /**
   * [AI] Poistaa kaikki käyttäjän omat ottelukopiot pilvestä ("Tyhjennä historia").
   * Muiden pelaajien kopiot eivät muutu, koska jokaisella on oma dokumenttinsa.
   */
  async deleteAllMatches(userId: string): Promise<void> {
    const matchesPath = 'matches';
    try {
      const own = await getDocs(query(collection(db, matchesPath), where('createdBy', '==', userId)));
      await Promise.all(own.docs.map((docSnap) => deleteDoc(docSnap.ref)));
      // Tulostaulu-yhteenveto perustuu poistettuun historiaan, joten se poistetaan myös.
      await deleteDoc(doc(db, 'leaderboardStats', userId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, matchesPath);
    }
  },

  /**
   * Loads matches from Firestore
    @remarks Code provenance requires author verification. */
  async getMatches(userId: string): Promise<MatchState[]> {
    const matchesPath = 'matches';
    try {
      // [AI] Vain käyttäjän omat kopiot. Kaikki haetaan (ei limit-rajaa), jotta uusimmat eivät jää pois;
      // järjestys tehdään tässä, koska orderBy toisella kentällä vaatisi erillisen indeksin.
      // [AI] Palvelimelta: ilman verkkoa getDocs voi palauttaa tyhjän välimuistin ilman virhettä,
      // jolloin vajaa historia näyttäisi täydeltä.
      const own = await getDocsFromServer(query(collection(db, matchesPath), where('createdBy', '==', userId)));
      const byId = new Map<string, MatchState>();
      own.docs.forEach((docSnap) => {
        const match = hydrateMatch(docSnap.data() as MatchState);
        byId.set(match.id, match);
      });
      return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, matchesPath);
    }
  },
};
