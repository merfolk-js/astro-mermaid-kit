import { defineConfig } from 'vitest/config';

// Checks each fixture's built dist/, so it runs after `pnpm build:fixtures`.
export default defineConfig({
  test: {
    include: ['tests/build-output/**/*.test.ts'],
    // Some test files build fixtures again. The files run in parallel; astroBuild() in build.ts
    // locks each fixture, so two builds of one fixture never share its `.astro/` folder.
    globalSetup: ['tests/build-output/global-setup.ts'],
  },
});
