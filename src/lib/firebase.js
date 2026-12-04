import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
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

export { app, auth, db };
