/**
 * The built stylesheet's text, the mermaid-lightbox version it inlines, and `unprefixed`, the
 * text before Autoprefixer ran.
 */
export function buildStyles(): { css: string; version: string; unprefixed: string };

/** The browsers the built stylesheet is prefixed for, as a Browserslist query. */
export declare const BROWSER_TARGETS: string[];
