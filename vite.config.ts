/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./", // relative paths so the build works on GitHub Pages
  plugins: [react()],
  // Firebase loads lazily, only when the shared page is configured.
  build: { chunkSizeWarningLimit: 800 },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "functions/src/**/*.test.ts"],
  },
});
