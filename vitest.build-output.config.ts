import { defineConfig } from 'vitest/config';

// Checks each fixture's built dist/, so it runs after `pnpm build:fixtures`.
export default defineConfig({
  test: {
    include: ['tests/build-output/**/*.test.ts'],
    // Some test files build fixtures again. The files run in parallel, and so do their builds:
    // see astroBuild() in build.ts.
  },
});
