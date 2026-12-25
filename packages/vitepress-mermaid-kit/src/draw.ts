// The runtime and the styles, apart from src/theme.ts so that theme.d.ts, which a site's type check
// reads, does not import a stylesheet and virtual modules.
import { start } from '@merfolk-js/astro-mermaid-kit/client';
import { clientConfig } from 'virtual:vitepress-mermaid-kit';
// Static imports: VitePress puts them in the stylesheet every page links, so the Enlarge button is
// hidden and the caption is styled before any script runs.
import '@merfolk-js/astro-mermaid-kit/styles.css';
import 'virtual:vitepress-mermaid-kit/styles.css';

/** Starts the runtime the first time, and draws the diagrams added to the page since the last. */
export function draw(): void {
  // A second start() starts nothing and returns the same runtime. refresh() leaves alone what is
  // drawn or being drawn.
  void start(clientConfig).refresh();
}
