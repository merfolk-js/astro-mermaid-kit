// Builds dist/styles.css, the stylesheet the package exports, from src/styles.css with
// mermaid-lightbox's stylesheet inlined in place of its `@import`. A site that imports the
// kit's stylesheet through its own CSS pipeline (Tailwind, say) resolves a bare `@import` from
// its own folders, not from the kit's dependencies, and can silently get another version of
// mermaid-lightbox or none. The built file has no `@import`, so what the kit ships is what the
// site gets. The built file also carries vendor prefixes: a site that lets the kit inject the
// stylesheet does not run it through an autoprefixer of its own. Run by `pnpm build`.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import autoprefixer from 'autoprefixer';
import postcss from 'postcss';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIGHTBOX_IMPORT = "@import '@merfolk-js/mermaid-lightbox/style.css';";
/** The import and the source's note on it, which the built file replaces. */
const LIGHTBOX_IMPORT_WITH_NOTE =
  /(?:\/\*[^]*?in place of this import\. \*\/\n)?@import '@merfolk-js\/mermaid-lightbox\/style\.css';/;

/**
 * The browsers the built stylesheet is prefixed for, as a Browserslist query: Vite 7's default
 * build target (Chrome and Edge 107, Firefox 104), and Safari back to 15.4, the first with the
 * `<dialog>` the lightbox opens. Chrome and Edge before 120 and Safari before 15.4 read CSS
 * masks, which draw the buttons' icons, only as `-webkit-mask`. The README states this target.
 */
export const BROWSER_TARGETS = [
  'chrome >= 107',
  'edge >= 107',
  'firefox >= 104',
  'safari >= 15.4',
  'ios_saf >= 15.4',
];

/**
 * `css` with the vendor-prefixed declarations BROWSER_TARGETS need, and nothing else changed.
 * Throws on any Autoprefixer warning, so a declaration it cannot handle fails the build.
 */
function withPrefixes(css) {
  // Autoprefixer is synchronous, so reading the result runs it. It keeps comments and layout.
  const result = postcss([autoprefixer({ overrideBrowserslist: BROWSER_TARGETS })]).process(css, {
    from: undefined,
  });
  const built = result.css;
  const warnings = result.warnings();
  if (warnings.length > 0) {
    throw new Error(`build-styles: Autoprefixer warned:\n${warnings.join('\n')}`);
  }
  return built;
}

/** The folder holding the package.json of the package `file` belongs to. */
function packageRoot(file) {
  let dir = dirname(file);
  while (!existsSync(join(dir, 'package.json'))) {
    const parent = dirname(dir);
    if (parent === dir) throw new Error(`build-styles: no package.json above ${file}`);
    dir = parent;
  }
  return dir;
}

/**
 * The built stylesheet's text, the mermaid-lightbox version it inlines, and `unprefixed`, the
 * text before Autoprefixer ran.
 */
export function buildStyles() {
  const source = readFileSync(join(ROOT, 'src', 'styles.css'), 'utf8');
  if (source.split(LIGHTBOX_IMPORT).length !== 2) {
    throw new Error(`build-styles: src/styles.css must hold ${LIGHTBOX_IMPORT} exactly once`);
  }
  // Resolved from the kit's own dependencies, as installed for this build.
  const lightboxFile = createRequire(join(ROOT, 'package.json')).resolve(
    '@merfolk-js/mermaid-lightbox/style.css',
  );
  const { version } = JSON.parse(
    readFileSync(join(packageRoot(lightboxFile), 'package.json'), 'utf8'),
  );
  const lightbox = readFileSync(lightboxFile, 'utf8').trim();
  if (/@import\b/.test(lightbox)) {
    throw new Error('build-styles: mermaid-lightbox/style.css has an @import to inline too');
  }
  const unprefixed =
    `/* @merfolk-js/mermaid-kit's stylesheet, built from its src/styles.css. It inlines mermaid-lightbox ${version}'s\n` +
    `   style.css first, where the source imports it, so it loads nothing else. */\n` +
    source.replace(
      LIGHTBOX_IMPORT_WITH_NOTE,
      `/* mermaid-lightbox ${version}, style.css */\n${lightbox}\n/* end of mermaid-lightbox ${version} */`,
    );
  return { css: withPrefixes(unprefixed), version, unprefixed };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { css, version } = buildStyles();
  mkdirSync(join(ROOT, 'dist'), { recursive: true });
  writeFileSync(join(ROOT, 'dist', 'styles.css'), css);
  console.log(`build-styles: wrote dist/styles.css with mermaid-lightbox ${version} inlined`);
}
