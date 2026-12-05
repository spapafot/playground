import { defineConfig } from 'vitest/config';

// Calls go to a real emulator, and a first request can be slow while it warms up
const LIVE_TIMEOUT_MS = 30_000;

export default defineConfig({
  test: {
    include: ['src/**/*.live.test.ts'],
    testTimeout: LIVE_TIMEOUT_MS,
    hookTimeout: LIVE_TIMEOUT_MS,
    // Live files share one emulator, so running them one at a time keeps counts predictable
    fileParallelism: false,
  },
});
