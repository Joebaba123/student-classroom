import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // Files share one server when TEST_DATABASE_URL is set, so they take turns.
    fileParallelism: !process.env.TEST_DATABASE_URL,
    hookTimeout: 60_000,
    testTimeout: 20_000,
  },
});
