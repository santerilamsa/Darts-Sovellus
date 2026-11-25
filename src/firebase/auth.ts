/** @file Handles registration, sign-in, password changes and account deletion. Code provenance requires author verification. */

// [A] Sähköposti/salasana-kirjautuminen ja tilinhallinta Firebase Authenticationilla.
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  deleteUser,
  updateProfile,
  User
} from 'firebase/auth';
import { doc, deleteDoc } from 'firebase/firestore';
import { auth, db } from './config';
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
  @remarks Code provenance requires author verification. */
let registrationHint: Partial<UserProfile> | null = null;

/** Hakee vihjeen ja tyhjentää sen, jotta sitä ei käytetä kahdesti.  @remarks Code provenance requires author verification. */
export function consumeRegistrationHint(): Partial<UserProfile> | null {
  const hint = registrationHint;
  registrationHint = null;
  return hint;
}

/** Luo uuden käyttäjätilin sähköpostilla ja salasanalla.  @remarks Code provenance requires author verification. */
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

/** Kirjaa olemassa olevan käyttäjän sisään sähköpostilla ja salasanalla.  @remarks Code provenance requires author verification. */
export async function loginWithEmail(email: string, password: string): Promise<User> {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

/**
 * Lähettää salasanan palautusviestin annettuun sähköpostiosoitteeseen.
  @remarks Code provenance requires author verification. */
export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

/**
 * Vaihtaa kirjautuneen käyttäjän salasanan.
 * Todentaa ensin nykyisellä salasanalla tietoturvan takaamiseksi.
  @remarks Code provenance requires author verification. */
export async function changeUserPassword(currentPassword: string, newPassword: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Ei kirjautunutta käyttäjää.');
  }
  if (!user.email) {
    throw new Error('Käyttäjällä ei ole sähköpostiosoitetta.');
  }

  // Uudelleentodennus nykyisellä salasanalla
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);

  // Uuden salasanan asetus
  await updatePassword(user, newPassword);
}

/**
 * Poistaa kirjautuneen käyttäjän tilin ja Firestore-profiilitiedot.
 * Jos salasana on annettu (sähköpostikäyttäjät), todennetaan ensin.
  @remarks Code provenance requires author verification. */
export async function deleteUserAccount(password?: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Ei kirjautunutta käyttäjää.');
  }

  // Jos käyttäjällä on sähköpostikirjautuminen ja salasana on annettu, suoritetaan uudelleentodennus
  if (password && user.email) {
    const credential = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, credential);
  }

  const uid = user.uid;

  // Poistetaan Firestore-dokumentit (käyttäjäprofiili ja julkinen profiili)
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    console.warn('users-dokumentin poisto epäonnistui:', err);
  }
  try {
    await deleteDoc(doc(db, 'publicProfiles', uid));
  } catch (err) {
    console.warn('publicProfiles-dokumentin poisto epäonnistui:', err);
  }

  // Poistetaan käyttäjätili Firebase Authenticationista
  await deleteUser(user);
}