import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ClientConfig } from '@merfolk-js/mermaid-kit/setup';
import { build } from 'esbuild';
import { SCRIPT, STYLESHEET } from './tags.js';

/**
 * Writes what the pages load into the folder `dir`: the kit's stylesheet followed by the palette, and
 * the browser runtime, started with `config`. Eleventy has no bundler, so esbuild bundles the runtime
 * here. Split into chunks, so a page loads Mermaid only when it has a diagram, and then only the
 * code for the types of diagram on it.
 */
export async function writeAssets(
  dir: string,
  config: ClientConfig,
  paletteCss: string,
): Promise<void> {
  await mkdir(dir, { recursive: true });
  const styles = fileURLToPath(import.meta.resolve('@merfolk-js/mermaid-kit/styles.css'));
  await Promise.all([
    writeFile(join(dir, STYLESHEET), `${await readFile(styles, 'utf8')}\n${paletteCss}\n`),
    build({
      stdin: {
        contents:
          `import { start } from '@merfolk-js/mermaid-kit/client';\n` +
          `start(${JSON.stringify(config)});`,
        // From here, not from the site: under pnpm a site cannot resolve the core by name.
        resolveDir: import.meta.dirname,
      },
      outdir: dir,
      entryNames: SCRIPT.replace(/\.js$/, ''),
      chunkNames: 'chunks/[name]-[hash]',
      bundle: true,
      splitting: true,
      format: 'esm',
      minify: true,
      // An error is thrown, and Eleventy reports it.
      logLevel: 'silent',
    }),
  ]);
}
