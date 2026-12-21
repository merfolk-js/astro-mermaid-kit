import { execFile, type ExecFileOptions } from 'node:child_process';
import { mkdir, rmdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { inject } from 'vitest';

const run = promisify(execFile);

/**
 * Runs `astro build --force` in a fixture, once no other test file is building that fixture.
 *
 * The test files run in parallel, but two builds of one fixture would share its `.astro/` folder,
 * where Astro writes prerender chunks. So each build holds a lock on its fixture: a folder named
 * after it under the run's lock folder (global-setup.ts), made with `mkdir`, which fails while
 * another process holds it. Builds of different fixtures still run side by side.
 */
export async function astroBuild(options: ExecFileOptions & { cwd: string }) {
  const lock = join(inject('buildLockDir'), resolve(options.cwd).replaceAll(/[\\/:]/g, '_'));
  for (;;) {
    try {
      await mkdir(lock);
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      await sleep(100);
    }
  }
  try {
    return await run('pnpm', ['exec', 'astro', 'build', '--force'], {
      ...options,
      encoding: 'utf8',
    });
  } finally {
    await rmdir(lock);
  }
}
