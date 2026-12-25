// The tags that load the kit's browser assets, and where they go in a page.

/** The assets every page with a diagram loads, relative to `assetsPath`. */
export const STYLESHEET = 'styles.css';
export const SCRIPT = 'main.js';

/**
 * `assetsPath` with a slash at both ends. Throws when it is not a plain path from the site's root:
 * the assets are written to it in the output folder, and `..` would leave that folder.
 */
export function normaliseAssetsPath(path: string): string {
  // The URL parser resolves `..` and `//host`, takes `?` and `#` off, and escapes what a URL
  // cannot hold, so a plain path is one it gives back unchanged. It also leaves `%20` as it is, but
  // a server decodes that, and the folder on disk would have the name undecoded.
  if (
    typeof path !== 'string' ||
    !path.startsWith('/') ||
    path.includes('%') ||
    new URL(path, 'http://localhost').pathname !== path
  ) {
    throw new Error(
      `eleventy-mermaid-kit: assetsPath must be a path from the site's root, like ` +
        `"/_mermaid-kit/" (got ${JSON.stringify(path)})`,
    );
  }
  return path.endsWith('/') ? path : `${path}/`;
}

/** The stylesheet link and the module script, for assets served under the URL `base`. */
export const assetTags = (base: string): string =>
  `<link rel="stylesheet" href="${base}${STYLESHEET}">\n` +
  `<script type="module" src="${base}${SCRIPT}"></script>\n`;

/**
 * Matches each of the two tags by the URL it loads, the stylesheet's first. Another transform may
 * have changed the rest of the tag: a minifier drops quotes and reorders attributes, and a feed's
 * filter may have put the site's origin on the URL.
 */
function tagPatterns(base: string): [RegExp, RegExp] {
  const withUrl = (attribute: string, file: string) => {
    const url = `(?:(?:https?:)?//[^/\\s"'>]+)?${(base + file).replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}`;
    return `[^>]*[\\s"']${attribute}=(?:"${url}"|'${url}'|${url}(?=\\s|/?>))[^>]*>`;
  };
  return [
    new RegExp(`<link\\b${withUrl('href', STYLESHEET)}\\n?`, 'gi'),
    new RegExp(`<script\\b${withUrl('src', SCRIPT)}\\s*</script\\s*>\\n?`, 'gi'),
  ];
}

/** `html` without the tags for assets served under the URL `base`. */
export const removeTags = (html: string, base: string): string =>
  tagPatterns(base).reduce((rest, pattern) => rest.replace(pattern, ''), html);

/** A figure's own tag, not its class name in text. A minifier may have taken the quotes off. */
const FIGURE = /<div\b[^>]*\sclass=(?:"[^"]*|'[^']*)?(?<![\w-])mermaid-figure(?![\w-])/i;

/**
 * `html` with the tags for assets served under the URL `base` at the end of its head, if it has a
 * figure and not the tags already. A page may leave out `</head>`, `<body>` or both; the browser puts
 * the tags in the head all the same.
 */
export function injectTags(html: string, base: string): string {
  if (!FIGURE.test(html) || tagPatterns(base).every((pattern) => pattern.test(html))) return html;
  let at = html.search(/<\/head\s*>/i);
  if (at === -1) at = html.search(/<body[\s>]/i);
  if (at === -1) at = /^\s*(?:<!doctype[^>]*>\s*)?(?:<html\b[^>]*>)?/i.exec(html)![0].length;
  return html.slice(0, at) + assetTags(base) + html.slice(at);
}
