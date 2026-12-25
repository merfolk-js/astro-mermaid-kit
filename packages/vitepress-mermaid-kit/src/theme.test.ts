// @vitest-environment happy-dom
import { createApp, defineComponent, h, nextTick, ref } from 'vue';
import type { EnhanceAppContext } from 'vitepress';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const kit = vi.hoisted(() => ({ start: vi.fn(), refresh: vi.fn() }));
vi.mock('@merfolk-js/astro-mermaid-kit/client', () => ({ start: kit.start }));

// The part of VitePress's client the theme entry uses. Its real entry is source for Vite.
const vitepress = vi.hoisted(() => ({ inBrowser: true, updated: [] as Array<() => void> }));
vi.mock('vitepress', () => ({
  get inBrowser() {
    return vitepress.inBrowser;
  },
  onContentUpdated: (callback: () => void) => vitepress.updated.push(callback),
}));

import { clientConfig } from 'virtual:vitepress-mermaid-kit';
import { enhanceAppWithMermaidKit } from './theme.js';

const contentUpdated = () => vitepress.updated.forEach((callback) => callback());

beforeEach(() => {
  vi.clearAllMocks();
  kit.start.mockReturnValue({ refresh: kit.refresh });
  vitepress.inBrowser = true;
  vitepress.updated = [];
});

/** An app with nested components, as a page is, that re-renders when `count` changes. */
function mount() {
  const count = ref(0);
  const Leaf = defineComponent(() => () => h('p', count.value));
  const app = createApp(defineComponent(() => () => h('main', [h(Leaf), h(Leaf)])));
  enhanceAppWithMermaidKit({ app } as unknown as EnhanceAppContext);
  const mounted = () => app.mount(document.createElement('div'));
  return { app, count, mounted };
}

it('starts nothing before the page is mounted', () => {
  const { mounted } = mount();
  expect(vitepress.updated).toHaveLength(0);
  mounted();
  expect(kit.start).not.toHaveBeenCalled();
});

it('starts the runtime once the content is in the page, and draws new content after that', () => {
  mount().mounted();
  contentUpdated();
  expect(kit.start).toHaveBeenCalledExactlyOnceWith(clientConfig);

  contentUpdated();
  // start() returns the same handle for a second call; refresh() is what draws the new page.
  expect(kit.refresh).toHaveBeenCalled();
});

it('listens once, however many components the page has and however often they render', async () => {
  const { count, mounted } = mount();
  mounted();
  count.value++;
  await nextTick();
  expect(vitepress.updated).toHaveLength(1);
});

it('does nothing in the server build', () => {
  vitepress.inBrowser = false;
  const { app } = mount();
  expect(app._context.mixins).toEqual([]);
});
