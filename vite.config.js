import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

function firebaseInitJsonPlugin(env) {
  return {
    name: "emit-firebase-init-json",
    generateBundle() {
      // On Vercel, /__/firebase/init.json is served dynamically by /api/firebase-init
      // so authDomain always matches the exact request host (e.g. menifee-fit.crosstechnow.com
      // or menifee-fit.vercel.app). Only emit a static fallback for non-Vercel builds.
      if (process.env.VERCEL) return;

      const apiKey = env.VITE_FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || "";
      const projectId = env.VITE_FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || "";
      if (!apiKey || !projectId) return;

      const initPayload = {
        apiKey,
        authDomain:
          env.VITE_FIREBASE_AUTH_DOMAIN ||
          process.env.VITE_FIREBASE_AUTH_DOMAIN ||
          `${projectId}.firebaseapp.com`,
        projectId,
        storageBucket:
          env.VITE_FIREBASE_STORAGE_BUCKET ||
          process.env.VITE_FIREBASE_STORAGE_BUCKET ||
          "",
        messagingSenderId:
          env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
          process.env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
          "",
        appId: env.VITE_FIREBASE_APP_ID || process.env.VITE_FIREBASE_APP_ID || "",
      };

      this.emitFile({
        type: "asset",
        fileName: "__/firebase/init.json",
        source: JSON.stringify(initPayload, null, 2),
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    plugins: [
      react(),
      tailwindcss(),
      firebaseInitJsonPlugin(env),
      VitePWA({
        registerType: "autoUpdate",
        includeAssets: ["favicon.svg", "pwa-192x192.png", "pwa-512x512.png"],
        manifest: {
          name: "Menifee-Fit PE & FitnessGram Tracker",
          short_name: "Menifee-Fit",
          description:
            "Offline-first PE FitnessGram tracker for rosters across 6 periods, timed runs, and count assessments",
          theme_color: "#0f4c81",
          background_color: "#f8fafc",
          display: "standalone",
          icons: [
            { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
            { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          ],
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,ico,png,svg}"],
          navigateFallbackDenylist: [/^\/__\/auth/, /^\/__\/firebase/, /^\/api\//],
        },
      }),
    ],
  };
});
