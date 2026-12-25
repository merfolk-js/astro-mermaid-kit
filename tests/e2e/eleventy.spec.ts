import type { Page } from '@playwright/test';
import { neutral } from '@merfolk-js/astro-mermaid-kit/palettes';
import { collectErrors, expect, expectDiagramsRendered, rgb, test } from './helpers.js';

// The Eleventy site (`ELEVENTY` in ../build-output/fixtures.ts): once with the tags the plugin
// injects, and once with `inject: false` and the `mermaidKitAssets` shortcode in the layout. Its
// dark selector is `html.dark`.

for (const post of ['login', 'requests']) {
  test(`/posts/${post}/ draws its diagrams without a console error`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(`/posts/${post}/`);
    await expectDiagramsRendered(page);
    expect(errors).toEqual([]);
  });
}

/** The code of the kit's scripts the page has loaded, kept up to date as more of them load. */
function loadedScripts(page: Page): Promise<string>[] {
  const scripts: Promise<string>[] = [];
  page.on('response', (response) => {
    const { pathname } = new URL(response.url());
    if (/^\/_mermaid-kit\/.*\.js$/.test(pathname)) scripts.push(response.text());
  });
  return scripts;
}

test('a flowchart does not load the code for other types of diagram', async ({ page }) => {
  const scripts = loadedScripts(page);
  await page.goto('/posts/login/');
  await expectDiagramsRendered(page);
  await page.waitForLoadState('networkidle');
  const { length } = (await Promise.all(scripts)).join('');
  // Mermaid's core and its flowcharts. All of it is over 4 MB.
  expect(length).toBeGreaterThan(100_000);
  expect(length).toBeLessThan(1_000_000);
});

test('a page without a diagram does not load Mermaid', async ({ page }) => {
  const errors = collectErrors(page);
  const scripts = loadedScripts(page);
  await page.goto('/posts/no-diagram/', { waitUntil: 'networkidle' });
  await expect(page.locator('main p').first()).toHaveText('This post has code and no diagram.');
  // Its `mermaid` fence has the word `code`, so it is a code block and nothing draws it.
  await expect(page.locator('pre.language-mermaid')).toContainText('Shown --> AsCode');
  await expect(page.locator('.mermaid-figure')).toHaveCount(0);
  // With the shortcode in the layout, this page has the runtime too.
  expect((await Promise.all(scripts)).join('').length).toBeLessThan(50_000);
  expect(errors).toEqual([]);
});

test('toggling the dark selector redraws the diagram and changes the palette', async ({ page }) => {
  await page.goto('/posts/login/');
  await expectDiagramsRendered(page);
  const node = page.locator('pre.mermaid > svg g.node rect').first();
  const caption = page.locator('p.mermaid-caption');
  await expect(node).toHaveCSS('fill', rgb(neutral.light.node));
  await expect(caption).toHaveCSS('color', rgb(neutral.light.line));

  await page.locator('#toggle').click();
  await expect(node).toHaveCSS('fill', rgb(neutral.dark.node));
  await expect(caption).toHaveCSS('color', rgb(neutral.dark.line));
});

test('Enlarge opens the lightbox, and the source button shows the highlighted source', async ({
  page,
}) => {
  await page.goto('/posts/login/');
  await expectDiagramsRendered(page);

  await page.locator('.mermaid-enlarge').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('svg').first()).toBeVisible();
  await dialog.locator('.mermaid-lightbox-close').click();
  await expect(dialog).toBeHidden();

  const source = page.locator('.mermaid-source');
  await expect(source).toBeHidden();
  await page.locator('.mermaid-source-toggle').click();
  await expect(source).toBeVisible();
  await expect(source).toContainText('B -->|Yes| C[Home]');
  await expect(source.locator('.token.keyword')).toHaveText('flowchart');
});
