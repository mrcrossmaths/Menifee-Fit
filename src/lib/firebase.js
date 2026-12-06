import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
  clearIndexedDbPersistence,
  waitForPendingWrites,
} from "firebase/firestore";

// Use the Vercel same-origin auth proxy when hosted on production domains
// so iOS Safari, Chrome/Firefox on iPhone, and Home Screen PWAs aren't blocked by ITP.
const SAME_ORIGIN_AUTH_HOSTS = new Set([
  "menifee-fit.crosstechnow.com",
  "menifee-fit.vercel.app",
]);

const resolvedAuthDomain =
  typeof window !== "undefined" &&
  SAME_ORIGIN_AUTH_HOSTS.has(window.location.hostname)
    ? window.location.hostname
    : import.meta.env.VITE_FIREBASE_AUTH_DOMAIN;

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: resolvedAuthDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    !String(firebaseConfig.apiKey).includes("your_api_key") &&
    !String(firebaseConfig.projectId).includes("your_project_id")
);

let app = null;
let auth = null;
let db = null;

if (isFirebaseConfigured) {
  app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  try {
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    db = getFirestore(app);
  }
  auth = getAuth(app);
}

/**
 * Checks whether all local Firestore writes have synced to the cloud before signing out.
 * Prevents wiping unsynced offline PE/FitnessGram scores when a device has no Wi-Fi/cellular signal.
 */
export async function checkPendingCloudSync(timeoutMs = 3000) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { synced: false, reason: "offline" };
  }
  if (!db) return { synced: true };
  try {
    let timerId = null;
    const result = await Promise.race([
      waitForPendingWrites(db).then(() => ({ synced: true })),
      new Promise((resolve) => {
        timerId = setTimeout(
          () => resolve({ synced: false, reason: "pending_writes" }),
          timeoutMs
        );
      }),
    ]);
    if (timerId) clearTimeout(timerId);
    return result;
  } catch {
    return { synced: false, reason: "pending_writes" };
  }
}

/**
 * Clears locally cached Firestore IndexedDB data on Sign Out.
 * Protects student rosters on shared school PE iPads / Chromebooks.
 */
export async function clearOfflineFirestoreCache() {
  if (db) {
    try {
      await terminate(db);
    } catch {
      // ignore if already terminated
    }
    try {
      await clearIndexedDbPersistence(db);
    } catch {
      // ignore if another tab holds an open lock
    }
  }
  try {
    if (
      typeof window !== "undefined" &&
      window.indexedDB &&
      typeof window.indexedDB.databases === "function"
    ) {
      const dbs = await window.indexedDB.databases();
      await Promise.all(
        (dbs || [])
          .filter((entry) =>
            String(entry?.name || "")
              .toLowerCase()
              .includes("firestore")
          )
          .map(
            (entry) =>
              new Promise((resolve) => {
                try {
                  const req = window.indexedDB.deleteDatabase(entry.name);
                  req.onsuccess = () => resolve();
                  req.onerror = () => resolve();
                  req.onblocked = () => resolve();
                } catch {
                  resolve();
                }
              })
          )
      );
    }
  } catch {
    // ignore browser IndexedDB enumeration restrictions
  }
}

export { app, auth, db };
