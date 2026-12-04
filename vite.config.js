import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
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
        navigateFallbackDenylist: [/^\/__\/auth/, /^\/__\/firebase/],
      },
    }),
  ],
});
