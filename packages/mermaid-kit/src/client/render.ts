// Renders every `pre.mermaid` on the page for one colour mode. This file holds no colours
// of its own: the client config carries the ready `mermaid.initialize()` object for each
// mode.
import { registerIconPacks } from './icons.js';
import type { ClientConfig } from './index.js';
import { registerLayouts } from './layouts.js';
import { registerMotion } from './motion.js';

export type Mode = 'light' | 'dark';

/**
 * With Mermaid's own look (`palette: 'mermaid'`), what marks a diagram and its drawing. The
 * stylesheet's rules for the inside of a drawing (label weight, subgraph titles, the halo behind
 * sequence messages, step badges) skip a marked one, so Mermaid's theme is all that styles it.
 */
export const PALETTE_ATTRIBUTE = 'data-palette';

export function currentMode(darkSelector: string): Mode {
  return document.documentElement.matches(darkSelector) ? 'dark' : 'light';
}

export interface Renderer {
  /**
   * Render the page's diagrams for `mode`. Resolves when this request is done; a request
   * that is queued behind a running render resolves at once.
   */
  render(mode: Mode): Promise<void>;
  /**
   * For a page that may have new diagrams: render for `mode`, but only if a diagram is
   * neither rendered nor being rendered.
   */
  refresh(mode: Mode): Promise<void>;
  /**
   * Render the page's diagrams for `mode` again, though they may already be drawn in it: for a
   * change that is not the mode's. One that arrives during a render is applied afterwards.
   */
  redraw(mode: Mode): Promise<void>;
}

/**
 * Mermaid 12 drew a Gantt chart as wide as its container. Mermaid 13 measures no element in
 * `run()` and draws the chart 1200 px wide, which a narrower column then scales down, text
 * included. So a page with a Gantt chart gets `gantt.useWidth`: the content width of its first
 * one. The site's own `gantt.useWidth` wins, and a chart with no width yet (hidden) changes
 * nothing.
 */
export function withGanttWidth(
  base: Record<string, unknown>,
  nodes: readonly HTMLElement[],
  sources: readonly string[],
): Record<string, unknown> {
  const gantt = (base.gantt ?? {}) as Record<string, unknown>;
  if (gantt.useWidth !== undefined) return base;
  const first = nodes.find((_, i) => /^\s*gantt\s*$/m.test(sources[i] ?? ''));
  if (!first) return base;
  const style = getComputedStyle(first);
  const width = Math.floor(
    first.clientWidth -
      (parseFloat(style.paddingLeft) || 0) -
      (parseFloat(style.paddingRight) || 0),
  );
  return width > 0 ? { ...base, gantt: { ...gantt, useWidth: width } } : base;
}

/**
 * Mermaid draws a diagram as `<svg role="img">` and names it only when the source declares
 * `accTitle` (then the SVG has `aria-labelledby` and a `<title>`). Otherwise a screen reader
 * says just "image". This gives such an SVG the name the figure carries as `data-name` (see
 * `diagramName` in src/diagram-meta.ts), or "Diagram" on a `pre.mermaid` that has none. Mermaid
 * draws a new SVG on every render, so this runs after every render. The lightbox's enlarged copy
 * is cloned from this SVG when it opens, so it has the name too.
 */
export function nameDiagram(pre: Element): void {
  const svg = pre.querySelector('svg');
  if (!svg) return;
  if (
    svg.hasAttribute('aria-labelledby') ||
    svg.hasAttribute('aria-label') ||
    svg.querySelector(':scope > title')
  ) {
    return;
  }
  svg.setAttribute('aria-label', pre.getAttribute('data-name')?.trim() || 'Diagram');
}

/**
 * Serializes renders: `mermaid.run()` mutates the diagram nodes, so two overlapping calls
 * (for example fast theme toggles) corrupt each other's input and throw "Syntax error in
 * text". Only one render runs at a time; a request that arrives mid-render is coalesced,
 * and the last one is applied afterwards.
 */
export function createRenderer(
  config: ClientConfig,
  afterRender?: () => Promise<void> | void,
): Renderer {
  let rendering: Element[] | null = null;
  let pendingMode: Mode | null = null;
  // Set when a diagram turns up that the running render did not take.
  let pendingNew = false;
  // Set when a redraw is asked for during a render, which may have drawn some diagrams already.
  let pendingRedraw = false;

  async function render(mode: Mode): Promise<void> {
    if (rendering) {
      pendingMode = mode;
      return;
    }
    const nodes = [...document.querySelectorAll<HTMLPreElement>('pre.mermaid')];
    if (nodes.length) {
      rendering = nodes;
      // Restore each diagram's raw source before re-rendering so the toggle can switch
      // themes repeatedly without a page reload. Use textContent (not innerHTML) so arrow
      // syntax like `-->` is never HTML-parsed.
      const sources = nodes.map((el) => el.getAttribute('data-diagram') || el.textContent || '');
      nodes.forEach((el, i) => {
        el.removeAttribute('data-processed');
        el.textContent = sources[i]!;
        // Before the drawing exists, so it is never shown with the kit's own styles.
        if (config.palette) el.setAttribute(PALETTE_ATTRIBUTE, config.palette);
      });
      try {
        // Loaded on demand so pages without diagrams never download the library.
        const { default: mermaid } = await import('mermaid');
        // Before the first run, so the first drawing already has its icons, its layout and,
        // on a site with the `motion` option, its motion.
        await Promise.all([
          registerIconPacks(mermaid, config.iconPacks),
          registerLayouts(mermaid),
          registerMotion(mermaid, config.motion),
        ]);
        mermaid.initialize(
          withGanttWidth(
            mode === 'dark' ? config.dark : config.light,
            nodes,
            sources,
          ) as Parameters<typeof mermaid.initialize>[0],
        );
        // `suppressErrors` keeps one bad diagram from stopping the ones after it. A
        // diagram that fails keeps its source text, and the next render retries it.
        await mermaid.run({
          querySelector: 'pre.mermaid',
          suppressErrors: true,
          // With Mermaid's own look, mark each drawing as soon as it is on the page: the lightbox
          // can copy one while Mermaid is still drawing the others. Mermaid calls this straight
          // after it puts the <svg> in, with the <svg>'s id.
          ...(config.palette
            ? {
                postRenderCallback: (id: string) =>
                  document.getElementById(id)?.setAttribute(PALETTE_ATTRIBUTE, config.palette!),
              }
            : {}),
        });
        // `suppressErrors` also hides which diagrams failed; a drawn one has an <svg>.
        const failed = nodes.filter((el) => !el.querySelector('svg')).length;
        if (failed) {
          console.error(
            `[astro-mermaid-kit] ${failed} of ${nodes.length} diagrams failed to render and show their source instead.`,
          );
        }
      } catch (error) {
        // A failed load or render leaves the source in place; the next render retries.
        console.error('[astro-mermaid-kit] Mermaid failed to load or render.', error);
      }
      // Mermaid empties a diagram before drawing it and leaves it empty when the drawing
      // fails, so put back the source of every diagram that has no drawing.
      nodes.forEach((el, i) => {
        const svg = el.querySelector('svg');
        if (!svg) {
          el.textContent = sources[i]!;
          return;
        }
        nameDiagram(el);
        // On the drawing too: the lightbox shows a copy of it outside this element. Each was
        // marked as it was drawn; this covers one whose id the callback did not find.
        if (config.palette) svg.setAttribute(PALETTE_ATTRIBUTE, config.palette);
      });
      try {
        await afterRender?.();
      } catch (error) {
        // The diagrams are drawn; a failed enhancement must not stop later renders.
        console.error('[astro-mermaid-kit] The lightbox failed to set up.', error);
      }
    }
    rendering = null;
    const next = pendingMode;
    const again = pendingNew || pendingRedraw;
    pendingMode = null;
    pendingNew = false;
    pendingRedraw = false;
    if (again || (next !== null && next !== mode)) void render(next ?? mode);
  }

  function refresh(mode: Mode): Promise<void> {
    const all = document.querySelectorAll('pre.mermaid');
    if (rendering) {
      if ([...all].some((el) => !rendering!.includes(el))) {
        pendingNew = true;
        pendingMode = mode;
      }
      return Promise.resolve();
    }
    if ([...all].some((el) => el.getAttribute('data-processed') !== 'true')) return render(mode);
    return Promise.resolve();
  }

  function redraw(mode: Mode): Promise<void> {
    if (rendering) pendingRedraw = true;
    return render(mode);
  }

  return { render, refresh, redraw };
}
