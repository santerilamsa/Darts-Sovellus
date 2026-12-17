/** @file Kirjautumistilan kuuntelu: profiilin, asetusten ja otteluiden synkronointi pilven kanssa kirjautuessa,
 * vierastilan pelien siirto tilille ja edellisen käyttäjän tietojen siivous. */
import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import type { AppSettings, CricketState, MatchState, Player, TrainingSession, UserProfile } from '../types/darts';
import type { PartyGameState } from '../engine/storage';
import { StorageService } from '../engine/storage';
import { auth } from '../firebase/config';
import { FirestoreService } from '../firebase/service';
import { consumeRegistrationHint } from '../firebase/auth';
import { fetchIsAdmin } from '../firebase/roles';
import type { SettingsSync } from '../engine/settingsSync';
import { GUEST_PLAYER_ID, adoptGuestCricket, adoptGuestMatch, selectGuestMatches, withoutDemo } from '../engine/guestMatches';
import { flushPendingUploads, mergeMatches, queueMatchUpload } from '../engine/cloudSync';
import { flushPendingTraining, queueTrainingUpload } from '../engine/trainingSync';

/** Sovelluksen tila, jota kirjautuminen päivittää. */
export interface AuthSyncActions {
  setCurrentUser: Dispatch<SetStateAction<User | null>>;
  setHistorySyncedFor: Dispatch<SetStateAction<string | null>>;
  setIsAdmin: Dispatch<SetStateAction<boolean>>;
  setProfile: Dispatch<SetStateAction<UserProfile | null>>;
  setAuthReady: Dispatch<SetStateAction<boolean>>;
  setGuestMode: Dispatch<SetStateAction<boolean>>;
  setPlayers: Dispatch<SetStateAction<Player[]>>;
  setActiveMatch: Dispatch<SetStateAction<MatchState | null>>;
  setTrainingHistory: Dispatch<SetStateAction<TrainingSession[]>>;
  setActiveTraining: Dispatch<SetStateAction<TrainingSession | null>>;
  setActiveCricket: Dispatch<SetStateAction<CricketState | null>>;
  setActiveParty: Dispatch<SetStateAction<PartyGameState | null>>;
  setCricketHistory: Dispatch<SetStateAction<CricketState[]>>;
  setMatchHistory: Dispatch<SetStateAction<MatchState[]>>;
  settingsSync: SettingsSync;
  applyCloudSettings: (settings: AppSettings) => void;
  resetAccountSettings: () => void;
  applyCloudMatches: (userId: string, cloudMatches: MatchState[], first?: MatchState[]) => void;
  applyCloudTraining: (userId: string, cloudTraining: TrainingSession[]) => void;
}

/** Kuuntelee kirjautumista kerran sovelluksen käynnistyessä (sama toiminta kuin aiemmin App.tsx:ssä). */
export function useAuthSync(actions: AuthSyncActions): void {
  const {
    setCurrentUser,
    setHistorySyncedFor,
    setIsAdmin,
    setProfile,
    setAuthReady,
    setGuestMode,
    setPlayers,
    setActiveMatch,
    setTrainingHistory,
    setActiveTraining,
    setActiveCricket,
    setActiveParty,
    setCricketHistory,
    setMatchHistory,
    settingsSync,
    applyCloudSettings,
    resetAccountSettings,
    applyCloudMatches,
    applyCloudTraining
  } = actions;

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      setHistorySyncedFor(null);
      settingsSync.reset(user?.uid ?? null);
      // [A] Admin-tila nollataan aina ensin; oikeus haetaan vain kirjautuneelle.
      setIsAdmin(false);
      if (user) {
        // Tili on voinut vaihtua haun aikana: vanha vastaus ei saa antaa oikeutta seuraavalle.
        fetchIsAdmin(user.uid).then((admin) => {
          if (auth.currentUser?.uid === user.uid) setIsAdmin(admin);
        });
      }

      // Ei kirjautunutta käyttäjää: nollataan profiili, jolloin näytetään kirjautumisnäkymä.
      if (!user) {
        // Vierailijalla profiili säilyy muistissa; muuten nollataan.
        if (!StorageService.isGuest()) {
          setProfile(null);
        }
        setAuthReady(true);
        return;
      }

      // [AI] Kilpailutilanne: await-kutsujen aikana käyttäjä on voinut kirjautua ulos tai vaihtaa tiliä.
      // Silloin tämän (vanhentuneen) kirjautumisen tuloksia ei saa tallentaa tilaan eikä muistiin.
      const isStale = () => auth.currentUser?.uid !== user.uid;

      // Kirjautuminen päättää vierailijatilan.
      setGuestMode(false);
      StorageService.setGuest(false);

      // Nimivihje tulee rekisteröitymisestä. Se pitää hakea heti, ennen yhtään await-kutsua.
      const registrationHint = consumeRegistrationHint();

      // [AI] Väliaikainen profiili Firebase-tilin tiedoista. Käytetään, jos pilviprofiilia ei saada (esim. ei verkkoa).
      const fallbackProfile: UserProfile = {
        id: user.uid,
        firstName: registrationHint?.firstName || user.displayName?.split(' ')[0] || '',
        lastName: registrationHint?.lastName || user.displayName?.split(' ').slice(1).join(' ') || '',
        // Ei Googlen koko nimeä: lempinimi näkyy julkisesti (tulostaulu, verkkopeli), kuten syncUserProfilessa.
        nickname: registrationHint?.nickname || user.email?.split('@')[0] || '',
        email: user.email || '',
        avatarColor: '#10b981',
        joinedAt: Date.now(),
        // Google-tilillä ei ole rekisteröitymisen nimimerkkiä: se kysytään, vaikka pilviprofiilia ei nyt saataisi.
        ...(!registrationHint?.nickname &&
        user.providerData.some((p) => p.providerId === 'google.com') &&
        !user.providerData.some((p) => p.providerId === 'password')
          ? { needsNickname: true }
          : {})
      };

      // Kirjautunut käyttäjä on aina pelaajalistan ensimmäinen pelaaja.
      const applyOwnPlayer = (p: UserProfile): Player => {
        const ownPlayer: Player = {
          id: p.id,
          name: p.nickname || p.firstName,
          isGuest: false,
          avatarColor: p.avatarColor
        };
        // 'user_testaaja' ja 'player_guest_2' ovat vanhoja oletuspelaajia, jotka voivat olla jäänneinä selaimen muistissa.
        const otherPlayers = StorageService.getSavedPlayers().filter(
          (pl) => pl.id !== ownPlayer.id && pl.id !== 'user_testaaja' && pl.id !== 'player_guest_2'
        );
        const nextPlayers = [ownPlayer, ...otherPlayers];
        setPlayers(nextPlayers);
        StorageService.savePlayers(nextPlayers);
        return ownPlayer;
      };

      // [AI] Profiili ja pelaajalista asetettu oikealle käyttäjälle (ei jää vierasprofiilia virhetilanteessa).
      let profileApplied = false;
      // Paikallinen profiili ennen kirjautumista; catch-haara käyttää sitä, jos se on tämän käyttäjän.
      let baseProfile: UserProfile = fallbackProfile;

      try {
        // Jos selaimen muistissa on toisen käyttäjän tietoja, poistetaan ne,
        // ettei kahden tilin pelit sekoitu keskenään.
        const stored = StorageService.getProfile();
        if (stored?.id === user.uid) baseProfile = stored;
        // Vierastilassa pelatut valmiit ottelut otetaan talteen ennen tyhjennystä ja siirretään tilille.
        const guestMatches =
          stored?.id === GUEST_PLAYER_ID ? selectGuestMatches(StorageService.getMatchHistory()) : [];
        // Esimerkkidata (demo-tila) ei siirry tilille: se poistetaan, ennen kuin vierailijan omat pelit siirretään.
        // Ottelut rajataan pois selectGuestMatchesissa ja tyhjennyksessä.
        StorageService.saveTrainingHistory(withoutDemo(StorageService.getTrainingHistory()));
        StorageService.saveCricketHistory(withoutDemo(StorageService.getCricketHistory()));
        // [AI] Vierastilassa pelatut harjoitukset siirretään samalla tavalla käyttäjän nimiin.
        if (stored?.id === GUEST_PLAYER_ID) {
          const adoptedTraining = StorageService.getTrainingHistory().map((t) =>
            t.playerId === GUEST_PLAYER_ID ? { ...t, playerId: user.uid } : t
          );
          StorageService.saveTrainingHistory(adoptedTraining);
          // Siirretyt harjoitukset jonoon heti, jotta ne eivät jää pelkästään laitteelle, vaikka haku epäonnistuisi.
          adoptedTraining
            .filter((t) => t.playerId === user.uid)
            .forEach((t) => queueTrainingUpload(user.uid, t));
          // [AI] Myös vierastilassa pelatut Cricket-pelit siirretään, muuten ne putoavat tilastoista.
          StorageService.saveCricketHistory(
            StorageService.getCricketHistory().map((g) =>
              adoptGuestCricket(g, user.uid, fallbackProfile.nickname || fallbackProfile.firstName)
            )
          );
        }
        if (stored?.id !== user.uid) {
          // Jos edellinen kirjautuminen päättyi ilman uloskirjautumispainiketta, hänen asetuksensa ovat vielä muistissa.
          if (stored && stored.id !== GUEST_PLAYER_ID) resetAccountSettings();
          StorageService.clearUserData();
          setActiveMatch(null);
          setTrainingHistory(StorageService.getTrainingHistory());
          setActiveTraining(null);
          // [AI] Edellisen käyttäjän keskeneräiset Cricket- ja seurapelit eivät saa jäädä näkyviin.
          setActiveCricket(null);
          setActiveParty(null);
          setCricketHistory(StorageService.getCricketHistory());
          // [AI] Vierasottelut siirretään tilille heti paikallisesti, ennen yhtään verkkokutsua.
          // Näin ne eivät katoa, vaikka profiilin tai otteluiden haku pilvestä epäonnistuisi.
          // Profiili tallennetaan samalla, ettei seuraava kirjautuminen tyhjennä niitä uudelleen.
          const adoptedLocal = guestMatches.map((m) =>
            adoptGuestMatch(m, user.uid, fallbackProfile.nickname || fallbackProfile.firstName)
          );
          StorageService.saveProfile(fallbackProfile);
          // [AI] Mukaan myös tämän käyttäjän aiemmin lähettämättä jääneet ottelut.
          const localHistory = mergeMatches(adoptedLocal, StorageService.getStashedMatches(user.uid));
          StorageService.saveMatchHistory(localHistory);
          adoptedLocal.forEach((m) => queueMatchUpload(user.uid, m));
          setMatchHistory(localHistory);
        }

        const hint = registrationHint ?? (stored?.id === user.uid ? stored : undefined);
        const syncedProfile = await FirestoreService.syncUserProfile(user, hint);
        if (isStale()) return;
        setProfile(syncedProfile);
        StorageService.saveProfile(syncedProfile);

        // [A] Käyttäjän omat asetukset pilvestä: ne seuraavat käyttäjää laitteelta toiselle.
        // Jos pilvessä ei vielä ole asetuksia, tallennetaan sinne tämän selaimen asetukset.
        // Haun epäonnistuessa pilveen ei kirjoiteta; haku yritetään uudelleen seuraavan muutoksen yhteydessä.
        settingsSync
          .sync(user.uid, StorageService.getSettings, applyCloudSettings)
          .catch((err) => console.warn('User settings load failed:', err));

        const ownPlayer = applyOwnPlayer(syncedProfile);
        profileApplied = true;

        // Sync cloud matches
        const cloudMatches = await FirestoreService.getMatches(user.uid); // [AI] vain omat ottelut
        if (isStale()) return;
        // [AI] Vierasottelut siirretään käyttäjän nimiin (tunnus vaihdetaan) ja tallennetaan pilveen.
        const adoptedMatches = guestMatches.map((m) => adoptGuestMatch(m, user.uid, ownPlayer.name));
        // Yhdistetään ID:n perusteella. Vierasottelut ensin, jotta niissä on pilviprofiilin oikea nimi
        // (paikallisesti ne siirrettiin aiemmin väliaikaisella nimellä).
        applyCloudMatches(user.uid, cloudMatches, adoptedMatches);

        // Harjoitukset haetaan omassa try-lohkossaan: haun virhe ei korvaa paikallista dataa eikä kaada otteluiden synkronointia.
        try {
          const cloudTraining = await FirestoreService.getTrainingSessions(user.uid);
          if (isStale()) return;
          applyCloudTraining(user.uid, cloudTraining);
        } catch (trainingErr) {
          console.warn('Training sync warning:', trainingErr);
        }
      } catch (err) {
        console.warn('Firebase profile/match sync warning:', err);
        if (isStale()) return;
        // Jos profiilin haku epäonnistuu (esim. ei verkkoa), käyttäjä on silti kirjautunut.
        // Käytetään tämän käyttäjän paikallista profiilia tai väliaikaista profiilia Firebase-tilin tiedoista,
        // ettei käyttäjä jää lukkoon. [AI] Aiempaa profiilia (esim. vierasprofiilia) ei säilytetä,
        // koska silloin ottelut pelattaisiin väärällä pelaajatunnuksella.
        if (!profileApplied) {
          setProfile(baseProfile);
          StorageService.saveProfile(baseProfile);
          applyOwnPlayer(baseProfile);
        }
      } finally {
        // [AI] Lähetetään odottavat ottelut (vierasottelut ja aiemmin ilman verkkoa pelatut). Tehdään vasta
        // synkronoinnin jälkeen, jotta vierasotteluissa on jo pilviprofiilin nimi. Ei odoteta valmistumista.
        if (!isStale()) {
          void flushPendingUploads(user.uid, FirestoreService.uploadMatch);
          void flushPendingTraining(user.uid, FirestoreService.uploadTraining);
        }
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);
}
