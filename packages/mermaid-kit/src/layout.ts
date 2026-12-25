// One diagram's width and alignment, from its fence line (`width="400" align="left"`) or
// `<MermaidDiagram>`'s props. Checked here, and turned into the attributes the figure and its
// caption carry; styles.css does the rest. Imports nothing.

export type Align = 'left' | 'center' | 'right';

const ALIGN: readonly string[] = ['left', 'center', 'right'];
/** A number of pixels, or a length in one of the units a figure's width is likely to use. */
const LENGTH = /^(\d+(?:\.\d+)?|\.\d+)(px|rem|em|ch|%|vw)?$/;

/**
 * The attributes for a figure and its caption with this width and alignment, or none when both
 * are left out. `width` is the most the figure takes: a number of pixels (`400`, `"400"`) or a
 * CSS length (`"30rem"`, `"60%"`). A figure with a width and no alignment is centred, as every
 * figure is. Throws on a value it cannot use, naming it.
 */
export function layoutAttributes(layout: {
  width?: string | number | undefined;
  align?: string | undefined;
}): Record<string, string> {
  const { width, align } = layout;
  if (width === undefined && align === undefined) return {};
  const attributes: Record<string, string> = {};
  if (width !== undefined) {
    const match = LENGTH.exec(String(width).trim());
    if (!match || Number(match[1]) === 0) {
      throw new Error(
        `astro-mermaid-kit: width=${JSON.stringify(width)} on a diagram must be a number of ` +
          'pixels or a CSS length, like 400, 30rem or 60%',
      );
    }
    attributes.style = `--mermaid-width:${match[1]}${match[2] ?? 'px'}`;
  }
  if (align !== undefined && !ALIGN.includes(align)) {
    throw new Error(
      `astro-mermaid-kit: align=${JSON.stringify(align)} on a diagram must be left, center or right`,
    );
  }
  attributes['data-align'] = align ?? 'center';
  return attributes;
}
