/** @file Initializes Firebase and exposes authentication and database helpers. Code provenance requires author verification. */

import { initializeApp, getApps } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import rawConfig from '../../firebase-applet-config.json';

// Resolves configuration from firebase-applet-config.json with optional VITE_* env overrides
export const activeFirebaseConfig = {
  projectId: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_FIREBASE_PROJECT_ID) || rawConfig.projectId,
  appId: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_FIREBASE_APP_ID) || rawConfig.appId,
  apiKey: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_FIREBASE_API_KEY) || rawConfig.apiKey,
  authDomain: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN) || rawConfig.authDomain,
  firestoreDatabaseId: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_FIREBASE_FIRESTORE_DATABASE_ID) || rawConfig.firestoreDatabaseId,
  storageBucket: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_FIREBASE_STORAGE_BUCKET) || rawConfig.storageBucket,
  messagingSenderId: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_FIREBASE_MESSAGING_SENDER_ID) || rawConfig.messagingSenderId,
};

const app = getApps().length === 0 ? initializeApp(activeFirebaseConfig) : getApps()[0];

// CRITICAL: Must pass firestoreDatabaseId
export const db = getFirestore(app, activeFirebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Kahden tilin e2e-testit (npm run test:e2e:emulator) ajetaan paikallisia emulaattoreita vasten, jotta oikeaan
// tietokantaan ei synny testitilejä eikä -huoneita. Tuotantokäännöksessä muuttuja puuttuu, eikä tämä tee mitään.
const env = typeof import.meta !== 'undefined' ? import.meta.env : undefined;
const firestoreEmulatorPort =
  env?.VITE_USE_FIREBASE_EMULATORS === 'true' ? Number(env.VITE_FIRESTORE_EMULATOR_PORT || 8080) : null;
if (firestoreEmulatorPort !== null) {
  connectAuthEmulator(auth, `http://127.0.0.1:${env?.VITE_AUTH_EMULATOR_PORT || 9099}`, { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', firestoreEmulatorPort);
}

/** Firestoren REST-osoite dokumenteille (välilehden sulkemisen keepalive-pyyntö), emulaattoritilassa emulaattoriin. */
export const firestoreRestBase = () =>
  (firestoreEmulatorPort !== null ? `http://127.0.0.1:${firestoreEmulatorPort}` : 'https://firestore.googleapis.com') +
  `/v1/projects/${activeFirebaseConfig.projectId}` +
  `/databases/${activeFirebaseConfig.firestoreDatabaseId || '(default)'}/documents`;

export const googleProvider = new GoogleAuthProvider();
// Google kysyy aina tilin: uloskirjautumisen jälkeen voi vaihtaa toiseen Google-tiliin.
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

/** Reports database failures with the operation and authentication context.  @remarks Code provenance requires author verification. */
export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map((provider) => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
    operationType,
    path,
  };
  // [AI] Konsoliin vain käyttäjätunnus ilman sähköpostia, ja käyttäjälle näytetään pelkkä virheteksti
  // (aiemmin virheilmoitus sisälsi sähköpostin ja UID:n ja näkyi käyttöliittymässä).
  console.error('Firestore Error: ', JSON.stringify({ ...errInfo, authInfo: { userId: errInfo.authInfo.userId } }));
  throw new Error(errInfo.error);
}

// Validate connection on boot
export async function validateFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore offline check:', error.message);
      return false;
    }
    // Non-offline errors (such as permission denied on /test/connection) confirm the server is reachable
    return true;
  }
}

/**
 * Google-kirjautuminen ponnahdusikkunassa. Jos selain estää ikkunan (esim. osa mobiiliselaimista tai asennettu
 * sovellus), kirjaudutaan uudelleenohjauksella: sivu siirtyy Googleen ja palaa takaisin kirjautuneena.
 * Kummassakin tapauksessa App huomaa kirjautumisen onAuthStateChanged-kuuntelijassa (useAuthSync).
 */
export async function loginWithGoogle(): Promise<void> {
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, googleProvider);
      return;
    }
    throw error;
  }
}

/** Signs the current user out of Firebase Authentication.  @remarks Code provenance requires author verification. */
export async function logoutUser() {
  await signOut(auth);
}
