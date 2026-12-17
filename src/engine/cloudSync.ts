// [AI] Pilveen lähettämistä odottavat ottelut. Ottelu pysyy selaimen muistissa olevassa jonossa, kunnes pilvi
// on vahvistanut tallennuksen. Näin ilman verkkoa pelattu ottelu ei häviä, vaikka sovellus suljetaan.
import { MatchState } from '../types/darts';
import { StorageService } from './storage';
import { isDemoId } from './guestMatches';

/** Käynnissä olevat lähetykset, ettei samaa ottelua lähetetä yhtä aikaa kahdesti. */
const inFlight = new Set<string>();

/** Pilveen tallennetaan vain pelimuodot, jotka Firestore-säännöt sallivat; harjoitusottelut jäävät laitteelle. */
export function isCloudMatch(match: MatchState): boolean {
  // Esimerkkidata ei koskaan lähde pilveen.
  return !isDemoId(match.id) && !match.practice && [101, 301, 501, 701, 1001].includes(match.mode);
}

/** Yhdistää ottelulistat tunnuksen perusteella (aiempi lista voittaa) ja järjestää uusimmasta vanhimpaan. */
export function mergeMatches(...lists: MatchState[][]): MatchState[] {
  const byId = new Map<string, MatchState>();
  lists.flat().forEach((m) => {
    if (!byId.has(m.id)) byId.set(m.id, m);
  });
  return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
}

/** Lisää ottelun lähetysjonoon, jos se kuuluu pilveen. */
export function queueMatchUpload(userId: string, match: MatchState): void {
  if (isCloudMatch(match)) StorageService.addPendingUpload(userId, match.id);
}

/**
 * 701- ja 1001-otteluita ei aiemmin lähetetty pilveen. Lisää tällä laitteella vielä olevat käyttäjän ottelut
 * jonoon kerran; myöhemmin ei, jottei muualla tyhjennetty historia palaisi.
 */
export function queueMissingLongMatches(userId: string, cloudMatches: MatchState[]): void {
  if (StorageService.isLongBackfillDone(userId)) return;
  const inCloud = new Set(cloudMatches.map((m) => m.id));
  StorageService.getMatchHistory()
    .filter((m) => m.isFinished && (m.mode === 701 || m.mode === 1001) && !inCloud.has(m.id))
    .filter((m) => m.players.some((p) => p.id === userId))
    .forEach((m) => queueMatchUpload(userId, m));
  StorageService.markLongBackfillDone(userId);
}

/**
 * Lähettää käyttäjän jonossa olevat ottelut. Onnistunut lähetys poistaa ottelun jonosta, epäonnistunut jää
 * odottamaan seuraavaa yritystä. Ilman verkkoa lähetys voi jäädä odottamaan, jolloin ottelu pysyy jonossa.
 */
export async function flushPendingUploads(
  userId: string,
  upload: (match: MatchState, userId: string) => Promise<void>,
): Promise<void> {
  const history = StorageService.getMatchHistory();
  await Promise.all(
    StorageService.getPendingUploads(userId).map(async (matchId) => {
      const match =
        history.find((m) => m.id === matchId) ?? StorageService.getStashedMatches(userId).find((m) => m.id === matchId);
      if (!match) {
        StorageService.removePendingUpload(userId, matchId);
        return;
      }
      const key = `${userId}_${matchId}`;
      if (inFlight.has(key)) return;
      inFlight.add(key);
      try {
        await upload(match, userId);
        StorageService.removePendingUpload(userId, matchId);
      } catch (err) {
        console.warn('Cloud save warning:', err);
      } finally {
        inFlight.delete(key);
      }
    }),
  );
}
