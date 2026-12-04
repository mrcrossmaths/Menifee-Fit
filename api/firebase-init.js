export default function handler(req, res) {
  const apiKey = process.env.VITE_FIREBASE_API_KEY || "";
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID || "";
  const storageBucket = process.env.VITE_FIREBASE_STORAGE_BUCKET || "";
  const messagingSenderId = process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "";
  const appId = process.env.VITE_FIREBASE_APP_ID || "";

  // Match the exact host serving /__/auth/handler so same-origin auth works
  // on both menifee-fit.crosstechnow.com and menifee-fit.vercel.app
  const forwardedHost = String(
    req.headers["x-forwarded-host"] || req.headers.host || ""
  )
    .split(",")[0]
    .trim()
    .replace(/:\d+$/, "");

  const authDomain =
    forwardedHost ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VITE_FIREBASE_AUTH_DOMAIN ||
    (projectId ? `${projectId}.firebaseapp.com` : "");

  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  return res.status(200).json({
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
  });
}
