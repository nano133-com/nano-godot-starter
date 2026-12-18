import { defineConfig } from "vitest/config";

// The tests cover what must never break: money (the kit's own rules, run on this game's database), sign-in, the headers
// that the Godot page needs, and the line of state that the page sends to the game. No real network and no real money.
export default defineConfig({
  // This folder's own TypeScript settings, by name (vite.config.ts says why): the tests are not in its list of files.
  tsconfig: "tsconfig.json",
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    testTimeout: 30_000,
    hookTimeout: 60_000,
    pool: "forks",
    maxWorkers: 2,
  },
});
