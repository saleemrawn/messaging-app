import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Wins over .env, so tests never touch a real bucket.
    env: { STORAGE_DRIVER: "local" },
  },
});
