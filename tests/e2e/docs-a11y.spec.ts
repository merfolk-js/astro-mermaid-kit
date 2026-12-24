import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { expectDiagramsRendered } from './helpers.js';

// axe on the built docs site, in both themes, and its header, sidebar and search dialog. Runs only in the `docs-site` project, which serves
// `docs-site/dist/` (built by `pnpm build:fixtures`). Any violation fails the test.

const THEMES = ['light', 'dark'] as const;
type Theme = (typeof THEMES)[number];

/** Starlight's page background (`--sl-color-black` in merfolk.css) in each theme. */
const BACKGROUND: Record<Theme, string> = {
  light: 'rgb(255, 255, 255)',
  dark: 'rgb(20, 22, 31)',
};

const PAGES = [
  { name: 'home', path: '/', diagrams: true },
  { name: 'a docs page', path: '/options/', diagrams: false },
  { name: 'a page with a diagram', path: '/getting-started/', diagrams: true },
];

/** Opens `path` in `theme` and waits until fonts, the theme and any diagrams have settled. */
async function open(page: Page, path: string, theme: Theme, diagrams: boolean): Promise<void> {
  // Starlight's head script reads the saved choice before the page paints; the colour scheme
  // covers anything that follows the system setting instead.
  await page.addInitScript((value) => localStorage.setItem('starlight-theme', value), theme);
  await page.emulateMedia({ colorScheme: theme });
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  // The theme attribute alone does not prove the page is drawn in that theme.
  await expect(page.locator('body')).toHaveCSS('background-color', BACKGROUND[theme]);
  if (diagrams) await expectDiagramsRendered(page);
  await page.evaluate(() => document.fonts.ready);
  // Expressive Code makes each code block that scrolls sideways focusable (tabindex="0") from a
  // script that runs when the browser is idle. Before then axe sees a scroll area the keyboard
  // can't reach.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll('.expressive-code pre')].filter(
            (pre) => pre.scrollWidth > pre.clientWidth && !pre.hasAttribute('tabindex'),
          ).length,
      ),
    )
    .toBe(0);
}

/**
 * axe with the exceptions below, each from a dependency or waiting on a design decision. Keep
 * this list short, and say why for each one.
 */
function axe(page: Page): AxeBuilder {
  return (
    new AxeBuilder({ page })
      .disableRules([
        // Expressive Code gives every code block that scrolls `role="region"` with no name, so a
        // page with two such blocks has two landmarks that read the same (a best-practice rule).
        'landmark-unique',
      ])
      // Starlight's search button: its accessible name is "Search", while its visible text also
      // shows the shortcut (⌘K / Ctrl K).
      .exclude('button[data-open-modal]')
  );
}

for (const theme of THEMES) {
  for (const { name, path, diagrams } of PAGES) {
    test(`axe finds no violations on ${name} (${path}), ${theme} theme`, async ({ page }) => {
      await open(page, path, theme, diagrams);
      const { violations } = await axe(page).analyze();
      const summary = violations.map(
        (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`,
      );
      expect(summary).toEqual([]);
    });
  }
}

// The search dialog (docs-site/src/styles/search.css and Search.astro). Its markup is Pagefind's,
// so a Starlight or Pagefind bump can break the styles.
async function openSearch(page: Page) {
  await page.goto('/options/');
  const field = page.locator('.pagefind-ui__search-input');
  // Pagefind draws the field once the browser is idle.
  await expect(field).toBeAttached();
  await page.locator('button[data-open-modal]').click();
  return field;
}

test('the search dialog lists pages to start from until something is typed', async ({ page }) => {
  const field = await openSearch(page);
  const start = page.getByRole('navigation', { name: 'Start here' });
  await expect(start).toBeVisible();
  // Straight from the field to the list: the clear button is not there yet.
  await expect(field).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(start.getByRole('link').first()).toBeFocused();

  await field.fill('palette');
  await expect(page.locator('.pagefind-ui__result').first()).toBeVisible();
  await expect(start).toBeHidden();
  // The words that matched are highlighted, not only bold.
  const mark = page.locator('.pagefind-ui__result-excerpt mark').first();
  await expect(mark).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');

  await page.locator('.pagefind-ui__search-clear').click();
  await expect(start).toBeVisible();
  await start.getByRole('link', { name: 'Palettes' }).click();
  await expect(page).toHaveURL('/palettes/');
});

for (const theme of THEMES) {
  test(`axe finds no violations in the search dialog, ${theme} theme`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('starlight-theme', value), theme);
    const field = await openSearch(page);
    const check = () =>
      new AxeBuilder({ page })
        .include('site-search dialog')
        // Pagefind names its field with a title and a placeholder only.
        .disableRules(['label-title-only'])
        .analyze();
    await expect(page.locator('.search-start')).toBeVisible();
    expect((await check()).violations).toEqual([]);
    await field.fill('palette');
    await expect(page.locator('.pagefind-ui__result').first()).toBeVisible();
    expect((await check()).violations).toEqual([]);
  });
}

// On a wide docs page the header divides as the page does (docs-site/src/styles/header.css).
test('the header lines up with the sidebar and "On this page"', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/options/');
  const left = (selector: string) =>
    page.locator(selector).evaluate((el) => el.getBoundingClientRect().left);
  // Search's icon starts where the page's text does.
  expect(await left('header button[data-open-modal] svg')).toBeCloseTo(await left('h1#_top'), 0);
  // The theme switch's box starts where the "On this page" column does.
  expect(await left('header theme-toggle')).toBeCloseTo(await left('.right-sidebar'), 0);
  // Only the icon and the padding around it are the switch, not the whole column's width.
  const button = await page.locator('header theme-toggle button').boundingBox();
  expect(button!.width).toBeLessThan(80);
  // The logo has as much room before the sidebar's line as before it.
  const logo = await page.locator('header .site-title img:visible').boundingBox();
  const edge = await page
    .locator('.sidebar-pane')
    .evaluate((el) => el.getBoundingClientRect().right);
  expect(edge - (logo!.x + logo!.width)).toBeGreaterThanOrEqual(logo!.x);
  // The current page's row is tinted and reaches the sidebar's edges.
  const row = page.locator('nav.sidebar a[aria-current="page"]');
  await expect(row).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  const pane = await page.locator('.sidebar-pane').evaluate((el) => el.clientWidth);
  expect(await row.evaluate((el) => el.getBoundingClientRect().width)).toBeCloseTo(pane, 0);
});

// The home page hero's drawing stays on a phone, after the buttons, without widening the page.
test('the home page hero art shows on a phone with no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await expect(page.locator('.kit-hero-art')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Get started', exact: true })).toBeInViewport();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
