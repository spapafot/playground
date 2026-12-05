import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // dist holds compiled copies of the tests; live tests need a running emulator and run
    // through vitest.live.config.ts instead
    exclude: [...configDefaults.exclude, 'dist/**', '**/*.live.test.ts'],
  },
});
