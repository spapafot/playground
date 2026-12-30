import { defineConfig } from 'vitest/config';
import { NO_AWS_ACCOUNT } from './vitest.aws-env.js';

// Calls go to a real emulator, and a first request can be slow while it warms up
const LIVE_TIMEOUT_MS = 30_000;

export default defineConfig({
  test: {
    include: ['src/**/*.live.test.ts'],
    testTimeout: LIVE_TIMEOUT_MS,
    hookTimeout: LIVE_TIMEOUT_MS,
    // Live files share one emulator, so running them one at a time keeps counts predictable
    fileParallelism: false,
    // AWS_ENDPOINT_URL stays as it is, because it can be the address of the emulator
    env: NO_AWS_ACCOUNT,
  },
});
