import { execFile, type ExecFileOptions } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cp, mkdir, rename, rm, rmdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** The folder in each fixture where astroBuild() builds before moving the output out. */
const BUILDS = '.test-builds';

/**
 * Runs `astro build --force` in a fixture and leaves the output at `env.MERMAID_KIT_OUT`. Any
 * number of builds of one fixture can run at once, as long as each has its own
 * `MERMAID_KIT_CACHE`.
 *
 * When `outDir` is outside the project, Astro writes its prerender chunks to the project's
 * `.astro/.prerender/` instead, which every build of the fixture would share: builds running at
 * once then fail with "Cannot find module .../.astro/.prerender/chunks/...". So the build goes
 * to a folder of its own inside the fixture, and its output is moved to `MERMAID_KIT_OUT` after,
 * whether the build passed or failed.
 */
export async function astroBuild(options: ExecFileOptions & { cwd: string }) {
  const out = options.env?.MERMAID_KIT_OUT;
  if (!out) throw new Error('astroBuild: set MERMAID_KIT_OUT');
  const inside = join(resolve(options.cwd), BUILDS, randomUUID());
  try {
    return await run('pnpm', ['exec', 'astro', 'build', '--force'], {
      ...options,
      env: { ...options.env, MERMAID_KIT_OUT: join(inside, 'dist') },
      encoding: 'utf8',
    });
  } finally {
    await moveOut(join(inside, 'dist'), out);
    await rm(inside, { recursive: true, force: true });
    // The last build of this fixture to finish removes the folder; while others run, it stays.
    await rmdir(dirname(inside)).catch(() => {});
  }
}

async function moveOut(from: string, to: string) {
  await mkdir(dirname(to), { recursive: true });
  try {
    await rename(from, to);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    // No output: a build that failed before writing any.
    if (code === 'ENOENT') return;
    // The system temp folder on another file system.
    if (code !== 'EXDEV') throw error;
    await cp(from, to, { recursive: true });
  }
}
