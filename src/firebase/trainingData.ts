/** @file Kirjautuneen käyttäjän harjoituspelit Firestoressa (users/{uid}/trainingSessions/{peli}). Kutsutaan FirestoreService-julkisivun kautta. */

import { collection, doc, getDocs, getDocsFromServer, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import type { TrainingSession } from '../types/darts';
import { isCloudTraining, toCloudTraining } from '../engine/trainingSync';

/** Poistaa kaikki käyttäjän harjoitukset erissä (yksi erä sallii enintään 500 toimenpidettä). */
export async function deleteAllTrainingSessions(userId: string): Promise<void> {
  const snap = await getDocs(collection(db, 'users', userId, 'trainingSessions'));
  for (let i = 0; i < snap.docs.length; i += 450) {
    const batch = writeBatch(db);
    snap.docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

export const trainingData = {
  /** Tallentaa päättyneen harjoituksen. Sama tunnus ylikirjoittaa itsensä, joten uudelleenlähetys on turvallinen. */
  async uploadTraining(session: TrainingSession, userId: string): Promise<void> {
    const path = `users/${userId}/trainingSessions/${session.id}`;
    try {
      await setDoc(doc(db, 'users', userId, 'trainingSessions', session.id), toCloudTraining(session));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  /**
   * Hakee käyttäjän harjoitukset palvelimelta. Virhe heitetään eteenpäin: ilman verkkoa välimuisti voisi palauttaa
   * tyhjän listan, jolloin paikallinen historia näyttäisi pilveen kuulumattomalta.
   */
  async getTrainingSessions(userId: string): Promise<TrainingSession[]> {
    const path = `users/${userId}/trainingSessions`;
    try {
      const snap = await getDocsFromServer(collection(db, 'users', userId, 'trainingSessions'));
      return snap.docs.map((d) => d.data() as TrainingSession).filter((s) => isCloudTraining(s, userId));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  /** Poistaa yhden harjoituksen (esim. kun valmis peli avataan uudelleen jatkettavaksi). */
  async deleteTraining(userId: string, sessionId: string): Promise<void> {
    const path = `users/${userId}/trainingSessions/${sessionId}`;
    try {
      await deleteDoc(doc(db, 'users', userId, 'trainingSessions', sessionId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  /** Poistaa kaikki käyttäjän harjoitukset pilvestä ("Tyhjennä historia"). */
  async deleteAllTraining(userId: string): Promise<void> {
    try {
      await deleteAllTrainingSessions(userId);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${userId}/trainingSessions`);
    }
  }
};
