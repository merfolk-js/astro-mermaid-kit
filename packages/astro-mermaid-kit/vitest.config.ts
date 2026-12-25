import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The core package imports it and integration.test.ts mocks it. pnpm may give the two packages
  // different versions, and a mock of one does not replace the other.
  resolve: { dedupe: ['@mermaid-lint/core'] },
  test: {
    include: ['src/**/*.test.ts'],
    passWithNoTests: true,
  },
});
