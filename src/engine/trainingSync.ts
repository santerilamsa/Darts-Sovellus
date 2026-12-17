/** @file Harjoituspelien pilvisynkronointi: mitkä pelit kuuluvat pilveen, yhdistäminen ja lähetysjono. */
import type { TrainingGameId, TrainingSession } from '../types/darts';
import { StorageService } from './storage';
import { isDemoId } from './guestMatches';

/** Pilvidokumentin yläraja tavuina. Firestore sallii 1 MiB; pisimmätkin harjoitukset ovat alle kymmenesosan. */
export const MAX_TRAINING_BYTES = 200_000;

/** Pelityypit, jotka säännöt sallivat (pidä samana kuin firestore.rules ja TrainingGameId). */
export const TRAINING_GAME_IDS: TrainingGameId[] = [
  'bobs27', 'checkout121', 'atc', 'catch40', 'halveit', 'shanghai_practice', 'jdc', 'doubles'
];

/** Käynnissä olevat lähetykset, ettei samaa harjoitusta lähetetä yhtä aikaa kahdesti. */
const inFlight = new Set<string>();

/**
 * Kuuluuko harjoitus käyttäjän pilveen: päättynyt, käyttäjän oma (ei kaverin) eikä esimerkkidataa.
 * Ehdot vastaavat firestore.rules-tiedoston trainingSessions-sääntöä, jottei jonoon päädy hylättäviä kirjoituksia.
 */
export function isCloudTraining(session: TrainingSession, userId: string): boolean {
  return (
    !isDemoId(session.id) &&
    session.isFinished === true &&
    session.playerId === userId &&
    TRAINING_GAME_IDS.includes(session.game) &&
    JSON.stringify(session).length <= MAX_TRAINING_BYTES
  );
}

/** Pilveen kirjoitettava muoto: undefined-kentät pois (Firestore hylkää ne). */
export function toCloudTraining(session: TrainingSession): TrainingSession {
  return JSON.parse(JSON.stringify(session)) as TrainingSession;
}

/** Yhdistää harjoituslistat tunnuksen perusteella (aiempi lista voittaa) ja järjestää uusimmasta vanhimpaan. */
export function mergeTraining(...lists: TrainingSession[][]): TrainingSession[] {
  const byId = new Map<string, TrainingSession>();
  lists.flat().forEach((s) => {
    if (!byId.has(s.id)) byId.set(s.id, s);
  });
  return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
}

/** Lisää harjoituksen lähetysjonoon, jos se kuuluu pilveen. */
export function queueTrainingUpload(userId: string, session: TrainingSession): void {
  if (isCloudTraining(session, userId)) StorageService.addPendingTraining(userId, session.id);
}

/**
 * Ennen pilvisynkronointia pelatut harjoitukset ovat vain tällä laitteella. Lisää ne, joita pilvessä ei vielä ole,
 * jonoon kerran; myöhemmin ei, jottei muualla tyhjennetty historia palaisi.
 */
export function queueMissingTraining(userId: string, cloud: TrainingSession[]): void {
  if (StorageService.isTrainingBackfillDone(userId)) return;
  const inCloud = new Set(cloud.map((s) => s.id));
  StorageService.getTrainingHistory()
    .filter((s) => !inCloud.has(s.id))
    .forEach((s) => queueTrainingUpload(userId, s));
  StorageService.markTrainingBackfillDone(userId);
}

/**
 * Lähettää käyttäjän jonossa olevat harjoitukset. Onnistunut lähetys poistaa harjoituksen jonosta,
 * epäonnistunut jää odottamaan. Jonosta pudotetaan harjoitus, jota ei enää ole historiassa (tyhjennetty tai avattu uudelleen).
 */
export async function flushPendingTraining(
  userId: string,
  upload: (session: TrainingSession, userId: string) => Promise<void>
): Promise<void> {
  const history = StorageService.getTrainingHistory();
  await Promise.all(
    StorageService.getPendingTraining(userId).map(async (id) => {
      const session = history.find((s) => s.id === id);
      if (!session || !isCloudTraining(session, userId)) {
        StorageService.removePendingTraining(userId, id);
        return;
      }
      const key = `${userId}_${id}`;
      if (inFlight.has(key)) return;
      inFlight.add(key);
      try {
        await upload(session, userId);
        StorageService.removePendingTraining(userId, id);
      } catch (err) {
        console.warn('Training cloud save warning:', err);
      } finally {
        inFlight.delete(key);
      }
    })
  );
}
