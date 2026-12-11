import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type Auth,
  type UserCredential,
} from 'firebase/auth';
import {
  disableNetwork,
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const isConfigured =
  Boolean(firebaseConfig?.projectId) &&
  firebaseConfig.projectId !== 'remixed-project-id' &&
  Boolean(firebaseConfig?.firestoreDatabaseId) &&
  firebaseConfig.firestoreDatabaseId !== 'remixed-firestore-database-id';

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let googleProvider: GoogleAuthProvider | null = null;

if (isConfigured) {
  app = initializeApp(firebaseConfig);
  db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  auth = getAuth(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });

  if (typeof window !== 'undefined' && db) {
    const activeDb = db;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      disableNetwork(activeDb).catch(() => {});
    }
    window.addEventListener('offline', () => {
      disableNetwork(activeDb).catch(() => {});
    });
    window.addEventListener('online', () => {
      enableNetwork(activeDb).catch(() => {});
    });
  }
}

export { auth, db, isConfigured as isFirebaseConfigured };

export async function testFirestoreConnection(): Promise<void> {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function signInWithGooglePopup(): Promise<UserCredential> {
  if (!auth || !googleProvider) {
    throw new Error('Firebase Google Sign-In is not configured.');
  }
  return signInWithPopup(auth, googleProvider);
}

export async function getFreshFirebaseIdToken(): Promise<string | null> {
  if (!auth) return null;
  try {
    await Promise.race([
      auth.authStateReady(),
      new Promise<void>((resolve) => setTimeout(resolve, 1500)),
    ]);
    if (!auth.currentUser) {
      return null;
    }
    return await auth.currentUser.getIdToken(true);
  } catch {
    return null;
  }
}

export async function signOutFirebase(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}
