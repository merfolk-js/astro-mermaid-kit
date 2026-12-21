import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  interface ProvidedContext {
    /** Where build.ts keeps one lock folder per fixture being built. New for every run. */
    buildLockDir: string;
  }
}

export default function setup(project: TestProject) {
  const dir = mkdtempSync(join(tmpdir(), 'astro-mermaid-kit-locks-'));
  project.provide('buildLockDir', dir);
  return () => rmSync(dir, { recursive: true, force: true });
}
