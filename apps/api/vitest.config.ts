import { configDefaults, defineConfig } from 'vitest/config';
import { NO_AWS_ACCOUNT, UNREACHABLE_ENDPOINT } from './vitest.aws-env.js';

export default defineConfig({
  test: {
    // dist holds compiled copies of the tests; live tests need a running emulator and run
    // through vitest.live.config.ts instead
    exclude: [...configDefaults.exclude, 'dist/**', '**/*.live.test.ts'],
    // One worker per CPU core, the default, slows down everything else on the computer
    maxWorkers: 4,
    env: { ...NO_AWS_ACCOUNT, AWS_ENDPOINT_URL: UNREACHABLE_ENDPOINT },
  },
});
