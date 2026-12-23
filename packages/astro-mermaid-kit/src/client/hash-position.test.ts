// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { holdHashPosition } from './hash-position.js';

// happy-dom has no layout, so the page is these numbers: how far it is scrolled, and how far down
// the heading is.
let y: number;
let headingAt: number;
let readyState: DocumentReadyState;
const scrollBy = vi.fn((options: ScrollToOptions) => {
  y += options.top!;
});

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** The page at `#heading`, 80px below the top of a 900px window, as a `scroll-margin-top` puts it. */
beforeEach(() => {
  y = 1920;
  headingAt = 2000;
  readyState = 'complete';
  location.hash = '#heading';
  document.body.innerHTML = '<pre class="mermaid"></pre><h2 id="heading">Heading</h2>';
  const heading = document.getElementById('heading')!;
  heading.getBoundingClientRect = () => ({ top: headingAt - y }) as DOMRect;
  const query = document.querySelector.bind(document);
  vi.spyOn(document, 'querySelector').mockImplementation((selector: string) =>
    selector === ':target' ? heading : query(selector),
  );
  vi.spyOn(document, 'readyState', 'get').mockImplementation(() => readyState);
  vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => y);
  vi.stubGlobal('innerHeight', 900);
  vi.stubGlobal('scrollBy', scrollBy);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  scrollBy.mockClear();
});

describe('holdHashPosition', () => {
  it.each([
    ['taller', 114],
    ['shorter', -58],
  ])('puts the heading back at once when the drawing is %s than its source', (_, shift) => {
    const restore = holdHashPosition();
    headingAt += shift;
    restore();
    expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ top: shift, behavior: 'instant' });
    expect(headingAt - y).toBe(80);
  });

  it('does nothing when the browser has kept the heading in place', () => {
    const restore = holdHashPosition();
    headingAt += 114;
    y += 114;
    restore();
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it('makes up the rest when the browser kept up with only some of the diagrams', () => {
    const restore = holdHashPosition();
    headingAt += 114;
    y += 40;
    restore();
    expect(headingAt - y).toBe(80);
  });

  it('works once, so a theme change never moves the page', () => {
    const restore = holdHashPosition();
    restore();
    headingAt += 114;
    restore();
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it.each(['wheel', 'pointerdown', 'touchstart', 'keydown'])(
    'leaves the page alone after a %s',
    (type) => {
      const restore = holdHashPosition();
      document.body.dispatchEvent(new Event(type, { bubbles: true }));
      headingAt += 114;
      restore();
      expect(scrollBy).not.toHaveBeenCalled();
    },
  );

  it.each([-300, 300])(
    'leaves the page alone when it was scrolled by %i without an event',
    (by) => {
      const restore = holdHashPosition();
      y += by;
      headingAt += 114;
      restore();
      expect(scrollBy).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['above', 5000],
    ['below', 0],
  ])('leaves the page alone when the heading is %s the window', (_, scrolledTo) => {
    y = scrolledTo;
    const restore = holdHashPosition();
    headingAt += 114;
    restore();
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it('leaves the page alone when the hash names nothing on it', () => {
    vi.mocked(document.querySelector).mockImplementation((selector: string) =>
      selector === ':target' ? null : document.getElementsByTagName('pre')[0]!,
    );
    const restore = holdHashPosition();
    headingAt += 114;
    restore();
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it('leaves the page alone when the heading is gone', () => {
    const restore = holdHashPosition();
    document.getElementById('heading')!.remove();
    headingAt += 114;
    restore();
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it('notes the position when the page loads, not before', () => {
    readyState = 'interactive';
    y = 0;
    const restore = holdHashPosition();
    y = 1920;
    window.dispatchEvent(new Event('load'));
    headingAt += 114;
    restore();
    expect(headingAt - y).toBe(80);
  });

  it('follows a browser that scrolls to the heading again just after the load', async () => {
    readyState = 'interactive';
    const restore = holdHashPosition();
    headingAt -= 60;
    window.dispatchEvent(new Event('load'));
    y -= 60;
    await nextFrame();
    headingAt += 114;
    restore();
    expect(headingAt - y).toBe(80);
  });

  it('keeps the first position when a drawing moves the heading just after the load', async () => {
    readyState = 'interactive';
    const restore = holdHashPosition();
    window.dispatchEvent(new Event('load'));
    headingAt += 114;
    await nextFrame();
    restore();
    expect(headingAt - y).toBe(80);
  });

  it('leaves the page to the browser when the diagrams are drawn before it loads', async () => {
    readyState = 'interactive';
    const restore = holdHashPosition();
    headingAt += 114;
    restore();
    window.dispatchEvent(new Event('load'));
    await nextFrame();
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it.each([
    ['has no hash', () => (location.hash = '')],
    ['has no diagram', () => document.querySelector('pre.mermaid')!.remove()],
  ])('does nothing on a page that %s', (_, change) => {
    change();
    const listen = vi.spyOn(window, 'addEventListener');
    const restore = holdHashPosition();
    headingAt += 114;
    restore();
    expect(listen).not.toHaveBeenCalled();
    expect(scrollBy).not.toHaveBeenCalled();
  });
});
