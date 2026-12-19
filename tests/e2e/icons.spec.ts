import { KIT_ICON_COLOUR, KITREMOTE_ICON_COLOUR } from '../../fixtures/shared/icon-packs.js';
import { collectErrors, expect, expectDiagramsRendered, setMode, test } from './helpers.js';

// Every fixture registers `kit` inline and `kitremote` from /icons/kitremote.json. Each icon is a
// flat shape in one colour; Mermaid's placeholder for a missing icon is a blue box with "?".
const inlineIcon = `pre.mermaid > svg rect[fill="${KIT_ICON_COLOUR}"]`;
const urlIcon = `pre.mermaid > svg circle[fill="${KITREMOTE_ICON_COLOUR}"]`;
const placeholder = 'pre.mermaid > svg rect[fill="#087ebf"]';
const PACK_URL = /\/icons\/kitremote\.json$/;

for (const route of ['architecture-icons', 'icon-shapes']) {
  test(`${route} draws icons from the inline pack and the URL pack`, async ({ page }) => {
    const errors = collectErrors(page);
    const packRequests: string[] = [];
    page.on('request', (request) => {
      if (PACK_URL.test(request.url())) packRequests.push(request.url());
    });
    await page.goto(`/${route}/`);
    await expectDiagramsRendered(page);
    await expect(page.locator(inlineIcon).first()).toBeVisible();
    await expect(page.locator(urlIcon).first()).toBeVisible();
    await expect(page.locator(placeholder)).toHaveCount(0);
    // Fetched once, however many icons the diagram takes from it.
    expect(packRequests).toHaveLength(1);
    expect(errors).toEqual([]);
  });
}

test('icons are drawn again after a change of colour mode', async ({ page, fixture }) => {
  await page.goto('/architecture-icons/');
  await expectDiagramsRendered(page);
  await setMode(page, fixture, 'dark');
  await expect(page.locator(`${inlineIcon}, ${urlIcon}`)).toHaveCount(3);
  await expect(page.locator(placeholder)).toHaveCount(0);
});

test('a page whose diagrams use no icons does not fetch the URL pack', async ({ page }) => {
  const packRequests: string[] = [];
  page.on('request', (request) => {
    if (PACK_URL.test(request.url())) packRequests.push(request.url());
  });
  await page.goto('/flowchart/');
  await expectDiagramsRendered(page);
  await page.waitForLoadState('networkidle');
  expect(packRequests).toEqual([]);
});

test('a pack that fails to load logs one error and stops no diagram', async ({ page }) => {
  await page.route(PACK_URL, (route) => route.fulfill({ status: 404, body: 'missing' }));
  const errors = collectErrors(page);
  await page.goto('/architecture-icons/');
  await expectDiagramsRendered(page);
  // The inline pack still draws; the failed pack's icon is Mermaid's placeholder.
  await expect(page.locator(inlineIcon).first()).toBeVisible();
  await expect(page.locator(placeholder)).toHaveCount(1);
  await expect
    .poll(() => errors.filter((error) => error.startsWith('[astro-mermaid-kit]')))
    .toEqual([
      expect.stringMatching(/^\[astro-mermaid-kit\] Icon pack "kitremote" failed to load/),
    ]);
});
