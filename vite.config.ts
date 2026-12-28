/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { preloadCloud } from "./vite.preload";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd());
  return {
    base: "./", // relative paths so the build works on GitHub Pages
    plugins: [react(), preloadCloud(!!env.VITE_FIREBASE_API_KEY && !!env.VITE_FIREBASE_PROJECT_ID)],
    // Firebase loads lazily, only when the shared page is configured.
    build: { chunkSizeWarningLimit: 800 },
    test: {
      environment: "node",
      include: ["src/**/*.test.ts", "functions/src/**/*.test.ts"],
    },
  };
});
