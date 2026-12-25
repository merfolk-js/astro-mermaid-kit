import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const kit = (file: string) =>
  fileURLToPath(new URL(`../astro-mermaid-kit/src/${file}`, import.meta.url));

export default defineConfig({
  // The kit's source, so the tests do not need the kit built first.
  resolve: {
    alias: {
      '@merfolk-js/astro-mermaid-kit/grammar': kit('grammar.ts'),
      '@merfolk-js/astro-mermaid-kit/mermaid-config': kit('mermaid-config.ts'),
      '@merfolk-js/astro-mermaid-kit/palettes': kit('palettes/index.ts'),
      '@merfolk-js/astro-mermaid-kit': kit('index.ts'),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
