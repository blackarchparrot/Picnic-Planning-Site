import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, type Auth, type User } from 'firebase/auth';
import { getDatabase, ref, get, onValue, off, type Database } from 'firebase/database';

// User-provided Firebase configuration for project ramna-477f6 (Spark plan — RTDB + Anonymous Auth, NO Storage)
export const firebaseConfig = {
  apiKey: 'AIzaSyCH7sYH9rW98PAXKRSH29trEfEk0vCWc2g',
  authDomain: 'ramna-477f6.firebaseapp.com',
  databaseURL: 'https://ramna-477f6-default-rtdb.firebaseio.com',
  projectId: 'ramna-477f6',
  messagingSenderId: '795555149593',
  appId: '1:795555149593:web:221a65a0ebccc0b02e7788',
  measurementId: 'G-Q8PSGLPY0V',
};

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let rtdbInstance: Database | null = null;

try {
  appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  authInstance = getAuth(appInstance);
  rtdbInstance = getDatabase(appInstance);
} catch (err) {
  console.warn('Firebase SDK initialization error:', err);
}

export const app = appInstance;
export const auth = authInstance;
export const rtdb = rtdbInstance;

export async function ensureAnonymousUser(): Promise<User> {
  if (!authInstance) {
    throw new Error('Firebase Authentication is not initialized.');
  }
  if (authInstance.currentUser) {
    return authInstance.currentUser;
  }
  const existing = await new Promise<User | null>((resolve) => {
    const unsub = onAuthStateChanged(authInstance!, (user) => {
      unsub();
      resolve(user);
    });
  });
  if (existing) return existing;
  const cred = await signInAnonymously(authInstance);
  return cred.user;
}

export async function getFreshIdToken(): Promise<string | null> {
  try {
    if (!authInstance?.currentUser) return null;
    return await authInstance.currentUser.getIdToken();
  } catch {
    return null;
  }
}

export async function checkRealtimeDbConnection(): Promise<'connected' | 'denied' | 'offline'> {
  if (!rtdbInstance) return 'offline';
  try {
    await get(ref(rtdbInstance, 'settings/voting_open'));
    return 'connected';
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('denied')) return 'denied';
    return 'offline';
  }
}

export function subscribeRealtimePath<T>(
  path: string,
  onData: (value: T | null) => void,
  onError?: (err: Error) => void,
): () => void {
  if (!rtdbInstance) return () => {};
  const dbRef = ref(rtdbInstance, path);
  onValue(
    dbRef,
    (snapshot) => {
      onData((snapshot.val() as T) ?? null);
    },
    (err) => {
      onError?.(err);
    },
  );
  return () => off(dbRef);
}

const SAFE_UPLOAD_PATH_RE = /^\/api\/uploads\/[a-f0-9-]+\.(jpg|jpeg|png|webp|gif)$/;

export function isValidImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true; // empty URL is allowed (falls back cleanly to emoji/placeholder)
  if (trimmed.startsWith('/src/assets/')) return true;
  if (SAFE_UPLOAD_PATH_RE.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
