// Copies the core's built stylesheet to dist/styles.css, which `./styles.css` exports. A copy and
// not a CSS file that imports the core's: a site's own CSS pipeline resolves a bare `@import` from
// the site's folders, where under pnpm the core is not found. Run by `pnpm build`.
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(import.meta.dirname, '..', 'dist');
mkdirSync(dist, { recursive: true });
copyFileSync(
  fileURLToPath(import.meta.resolve('@merfolk-js/mermaid-kit/styles.css')),
  join(dist, 'styles.css'),
);
console.log("copy-styles: wrote dist/styles.css from the core package's");
