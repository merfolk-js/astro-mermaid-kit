import { createHash } from 'node:crypto';
import { mermaidInitConfig } from '../options.js';
import type { ResolvedOptions } from '../options.js';

/**
 * Where the build writes a diagram's feed image, relative to the site's base:
 * `_mermaid/<hash>.<format>`. The feed helper links to it and the build hook writes it, so
 * both name it the same way. The hash covers everything that changes the picture: the
 * source, the light palette, the merged Mermaid config, the format, the scale and the `motion`
 * option when it is on (off, a name is what it was before the option existed). Feed images are
 * always drawn light, so the dark palette is left out. With `palette: 'mermaid'` there is no
 * palette, and its name stands in for one.
 */
export function diagramImagePath(
  source: string,
  o: ResolvedOptions,
  format: 'png' | 'svg',
): string {
  const scale = o.feed ? o.feed.scale : null;
  const input = JSON.stringify([
    source,
    o.palette === 'mermaid' ? o.palette : o.palette.light,
    mermaidInitConfig(o, 'light'),
    format,
    scale,
    ...(o.motion ? ['motion'] : []),
  ]);
  const hash = createHash('sha256').update(input).digest('hex').slice(0, 16);
  return `_mermaid/${hash}.${format}`;
}

/** `/`, `/docs/`: the site's base as a path that starts and ends with a slash. */
export function normaliseBase(base: string): string {
  const trimmed = base.replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}
