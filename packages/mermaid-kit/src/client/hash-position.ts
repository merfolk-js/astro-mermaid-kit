/** What a reader does to a page. Dragging the scroll bar may send none of these. */
const INTERACTIONS = ['wheel', 'pointerdown', 'touchstart', 'keydown'];

/**
 * Keeps a page opened at a `#heading` there while its diagrams are first drawn. A drawing is
 * seldom as tall as the source it replaces, so a heading below it moves. Browsers can hold the
 * page in place by themselves (scroll anchoring), but on some pages none does, and on others
 * Firefox does only some of the time.
 *
 * Notes where the heading is when the page loads; until then the browser scrolls to it itself.
 * The returned function, called after the first drawing, scrolls by as far as the heading has
 * moved since. That keeps its `scroll-margin-top`, whatever the browser made of it. It does
 * nothing if the reader has used the page, if the heading was out of sight, or when called again.
 */
export function holdHashPosition(): () => void {
  if (!location.hash || !document.querySelector('pre.mermaid')) return () => {};

  let held: { target: Element; top: number; y: number } | undefined;
  const done = new AbortController();
  const { signal } = done;
  const hold = () => {
    // Chromium and WebKit set `:target` only after the page's module scripts have run.
    const target = document.querySelector(':target');
    const top = target?.getBoundingClientRect().top ?? -1;
    held = target && top >= 0 && top < innerHeight ? { target, top, y: scrollY } : undefined;
  };
  for (const type of INTERACTIONS) {
    addEventListener(type, () => done.abort(), { capture: true, passive: true, signal });
  }
  if (document.readyState === 'complete') hold();
  else {
    const onLoad = () => {
      hold();
      // Firefox scrolls to the heading once more right after `load`. If nothing scrolled, a
      // drawing may have moved the heading already, so the first position stands.
      requestAnimationFrame(() => {
        if (!signal.aborted && scrollY !== held?.y) hold();
      });
    };
    addEventListener('load', onLoad, { signal });
  }

  return () => {
    const used = signal.aborted;
    done.abort();
    if (used || !held || !held.target.isConnected) return;
    // Rounded, because WebKit drops the fraction of a distance to scroll.
    const moved = Math.round(held.target.getBoundingClientRect().top - held.top);
    const scrolled = scrollY - held.y;
    // How far the drawings pushed the heading. The browser scrolls by some or all of that to
    // hold the page; any other distance was the reader, or the site's own script.
    const pushed = moved + scrolled;
    if (scrolled < Math.min(0, pushed) - 1 || scrolled > Math.max(0, pushed) + 1) return;
    if (moved) scrollBy({ top: moved, behavior: 'instant' });
  };
}
