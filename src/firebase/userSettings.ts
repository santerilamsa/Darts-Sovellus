/** @file Loads and saves the authenticated user settings in Firestore. Code provenance requires author verification. */

// [A] Kirjautuneen käyttäjän asetusten tallennus Firestoreen (users/{uid}.settings).
// Jokainen käyttäjä lukee ja kirjoittaa vain omaa dokumenttiaan; firestore.rules sallii tämän jo
// (allow get/update: if isOwner(userId)), joten sääntöihin ei tarvita muutoksia.
import { doc, getDocFromServer, setDoc } from 'firebase/firestore';
import { db } from './config';
import { AppSettings } from '../types/darts';
import { sanitizeSettings } from '../engine/settings';

/**
 * [A] Hakee käyttäjän tallennetut asetukset. Palauttaa null, jos niitä ei vielä ole.
 * [AI] Haun virhe heitetään eteenpäin: virhettä ei saa tulkita "ei asetuksia" -tilanteeksi, muuten
 * tämän selaimen (mahdollisesti oletus)asetukset korvaisivat pilveen tallennetut.
 */
export async function fetchUserSettings(uid: string): Promise<AppSettings | null> {
  // Palvelimelta: välimuistin vajaa dokumentti näyttäisi siltä, ettei asetuksia ole.
  const snap = await getDocFromServer(doc(db, 'users', uid));
  const stored = snap.exists() ? snap.data().settings : undefined;
  return stored ? sanitizeSettings(stored) : null;
}

/**
 * [A] Tallentaa asetukset käyttäjän omaan dokumenttiin.
 * merge: true säilyttää profiilin muut kentät; id vaaditaan säännöissä (incoming().id == userId).
 */
export async function saveUserSettings(uid: string, settings: AppSettings): Promise<void> {
  await setDoc(
    doc(db, 'users', uid),
    { id: uid, settings: sanitizeSettings(settings), updatedAt: new Date().toISOString() },
    { merge: true }
  );
}
