// `palette: 'mermaid'`: Mermaid draws with its own themes, and the kit sets no colour in a
// drawing. The figure around it still needs three: the page behind the enlarged diagram, and
// the caption's text and links. They are Mermaid's own, copied from the two themes, so the
// figure matches the drawing as it does with a palette of the kit's. mermaid.test.ts draws a
// diagram with the installed Mermaid and fails if one of them has changed.
import type { FigureColours, Mode } from './types.js';

/** The Mermaid theme drawn in each colour mode. */
export const MERMAID_THEMES: Record<Mode, 'default' | 'dark'> = { light: 'default', dark: 'dark' };

/**
 * `page` is the theme's `background`, which Mermaid fills edge labels with and so expects behind
 * a drawing; `text` is its `primaryTextColor` and `line` its `lineColor`, which the two themes
 * set to the same ink.
 */
export const MERMAID_FIGURE: Record<Mode, FigureColours> = {
  light: { page: '#ffffff', text: '#1f2240', line: '#1f2240' },
  dark: { page: '#13141f', text: '#e8e9f7', line: '#e8e9f7' },
};
