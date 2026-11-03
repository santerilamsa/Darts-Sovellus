// [AI] Sähköposti/salasana-kirjautuminen Firebase Authenticationilla.
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  User
} from 'firebase/auth';
import { auth } from './config';
import { UserProfile } from '../types/darts';

export interface RegistrationInput {
  firstName: string;
  lastName: string;
  nickname: string;
  email: string;
  password: string;
}

/**
 * Rekisteröitymisen nimitiedot talteen muistiin.
 *
 * Miksi: heti kun tili on luotu, Firebase kutsuu App.tsx:n onAuthStateChanged-
 * kuuntelijaa, joka luo Firestore-profiilin. Kuuntelija ei tiedä etu- ja
 * sukunimeä, koska Firebase-tili sisältää vain sähköpostin ja näyttönimen.
 * Siksi nimet annetaan kuuntelijalle tämän "vihjeen" kautta.
 */
let registrationHint: Partial<UserProfile> | null = null;

/** Hakee vihjeen ja tyhjentää sen, jotta sitä ei käytetä kahdesti. */
export function consumeRegistrationHint(): Partial<UserProfile> | null {
  const hint = registrationHint;
  registrationHint = null;
  return hint;
}

/** Luo uuden käyttäjätilin sähköpostilla ja salasanalla. */
export async function registerWithEmail(input: RegistrationInput): Promise<User> {
  // Asetetaan vihje ENNEN tilin luontia, koska kuuntelija laukeaa heti sen jälkeen.
  registrationHint = {
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    nickname: input.nickname.trim()
  };
  try {
    const credential = await createUserWithEmailAndPassword(auth, input.email.trim(), input.password);
    // Tallennetaan lempinimi myös Firebase-tilin näyttönimeksi.
    await updateProfile(credential.user, { displayName: input.nickname.trim() });
    return credential.user;
  } catch (error) {
    registrationHint = null; // Rekisteröinti epäonnistui, vihjettä ei tarvita.
    throw error;
  }
}

/** Kirjaa olemassa olevan käyttäjän sisään sähköpostilla ja salasanalla. */
export async function loginWithEmail(email: string, password: string): Promise<User> {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}