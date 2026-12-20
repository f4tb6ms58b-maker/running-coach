import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["rules-tests/**/*.test.ts"], environment: "node", testTimeout: 15000, fileParallelism: false },
});
