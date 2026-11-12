// [AI] Käyttäjäroolien tarkistus. Ylläpitäjä = dokumentti /admins/{uid} on olemassa.
import { doc, getDoc } from 'firebase/firestore';
import { db } from './config';

/** [AI] Palauttaa true, jos /admins/{uid} on olemassa. Virheessä false (turvallinen oletus). */
export async function fetchIsAdmin(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}
