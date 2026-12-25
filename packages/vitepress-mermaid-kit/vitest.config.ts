import { defineConfig } from 'vitest/config';
import { resolveAssets } from '@merfolk-js/astro-mermaid-kit/setup';
import { assetsModule } from './src/assets-module.js';

export default defineConfig({
  // The virtual modules the theme entry imports.
  plugins: [assetsModule(resolveAssets())],
  test: {
    include: ['src/**/*.test.ts'],
  },
});
