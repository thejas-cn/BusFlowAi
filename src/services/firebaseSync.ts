import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getDatabase, ref, onValue, set, update, push, remove, Database } from 'firebase/database';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, Auth, User } from 'firebase/auth';

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyB-B_jrI6DMZph3GEjUnnQCH5znpMQsj_I',
  authDomain: 'busflowai.firebaseapp.com',
  databaseURL: 'https://busflowai-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'busflowai',
  storageBucket: 'busflowai.firebasestorage.app',
  messagingSenderId: '779866347968',
  appId: '1:779866347968:web:71a15bebed2769c1aa5025',
};

const STORAGE_KEY = 'busflowai_firebase_config';

function isValidConfig(cfg: Record<string, string> | null | undefined): boolean {
  return Boolean(
    cfg &&
      cfg.apiKey &&
      cfg.databaseURL &&
      !String(cfg.apiKey).includes('PASTE_') &&
      !String(cfg.databaseURL).includes('PASTE_')
  );
}

export function getSavedFirebaseConfig(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string>;
      if (isValidConfig(parsed)) return parsed;
    }
  } catch {
    // Ignore invalid localStorage data and use default live config
  }
  return DEFAULT_FIREBASE_CONFIG;
}

export function saveFirebaseConfig(configObj: Record<string, string>): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(configObj));
  window.location.reload();
}

export function clearFirebaseConfig(): void {
  localStorage.removeItem(STORAGE_KEY);
  window.location.reload();
}

export function isFirebaseConfigured(): boolean {
  return isValidConfig(getSavedFirebaseConfig());
}

let app: FirebaseApp | null = null;
let db: Database | null = null;
let auth: Auth | null = null;

if (isFirebaseConfigured()) {
  try {
    const cfg = getSavedFirebaseConfig();
    app = getApps().length ? getApps()[0] : initializeApp(cfg);
    db = getDatabase(app);
    auth = getAuth(app);
  } catch (err) {
    console.warn('Firebase init failed, running in local fallback mode:', err);
  }
}

export const firebaseDb = db;
export const firebaseAuth = auth;

// Subscribe to a live path across all connected phones
export function subscribePath<T>(path: string, callback: (val: T | null) => void): () => void {
  if (!db) return () => {};
  const nodeRef = ref(db, `busflowai/${path}`);
  const unsub = onValue(nodeRef, (snap) => {
    callback(snap.exists() ? (snap.val() as T) : null);
  });
  return () => unsub();
}

// Write full value to a live path
export async function writePath(path: string, value: unknown): Promise<boolean> {
  if (!db) return false;
  await set(ref(db, `busflowai/${path}`), value);
  return true;
}

// Partially update a live path
export async function updatePath(path: string, partial: Record<string, unknown>): Promise<boolean> {
  if (!db) return false;
  await update(ref(db, `busflowai/${path}`), partial);
  return true;
}

// Push a timestamped passenger demand vote (auto-expires after 20 minutes)
export async function pushDemandVote(
  stopId: string,
  passengerCount: number,
  routePref: string
): Promise<boolean> {
  if (!db) return false;
  const now = Date.now();
  const expiresAt = now + 20 * 60 * 1000;
  await push(ref(db, `busflowai/votes/${stopId}`), {
    count: passengerCount,
    routePref,
    createdAt: now,
    expiresAt,
  });
  return true;
}

// Remove an expired vote node
export async function removeVote(stopId: string, voteKey: string): Promise<void> {
  if (!db) return;
  await remove(ref(db, `busflowai/votes/${stopId}/${voteKey}`));
}

// Google Sign-In for Depot Portal
export async function signInWithGoogleDepot(): Promise<User | null> {
  if (!auth) throw new Error('Firebase Auth not initialized');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutDepot(): Promise<void> {
  if (auth) await signOut(auth);
}
