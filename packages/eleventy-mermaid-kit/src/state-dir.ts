import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

let dir: URL | undefined;

/**
 * The folder for the kit's build-time state, which the feed helpers read: one for this process,
 * removed when it exits. Not in the project, as Eleventy has no cache folder, and two builds of a
 * site running at once must not share it.
 */
export function stateDir(): URL {
  if (!dir) {
    const path = mkdtempSync(join(tmpdir(), 'eleventy-mermaid-kit-'));
    process.once('exit', () => rmSync(path, { recursive: true, force: true }));
    dir = pathToFileURL(path + sep);
  }
  return dir;
}
