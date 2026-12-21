import { describe, expect, it } from 'vitest';
import githubDark from 'shiki/themes/github-dark.mjs';
import githubLight from 'shiki/themes/github-light.mjs';
import { codeThemeProps, shikiThemeSettings } from './source-themes.js';

describe('shikiThemeSettings', () => {
  it('keeps the theme settings and drops the rest of shikiConfig', () => {
    const settings = shikiThemeSettings({
      theme: 'github-dark',
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
      wrap: true,
      // Not theme settings: transformers hold functions and can't be saved as JSON.
      ...({ langs: [], transformers: [{ name: 'x' }] } as object),
    });
    expect(settings).toEqual({
      theme: 'github-dark',
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
      wrap: true,
    });
  });

  it('leaves out an empty themes map, as Astro defaults it', () => {
    expect(shikiThemeSettings({ theme: 'github-dark', themes: {} })).toEqual({
      theme: 'github-dark',
    });
  });

  it('is empty without a config', () => {
    expect(shikiThemeSettings(undefined)).toEqual({});
  });
});

describe('codeThemeProps', () => {
  it("falls back to github-dark, Astro's default, when nothing was recorded", async () => {
    expect(await codeThemeProps(undefined)).toEqual({ theme: githubDark });
  });

  it('turns a bundled theme name into its theme object', async () => {
    expect(await codeThemeProps({ theme: 'github-light' })).toEqual({ theme: githubLight });
  });

  it('turns each of a light and a dark theme into objects, with defaultColor and wrap', async () => {
    const props = await codeThemeProps({
      theme: 'github-dark',
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: 'light',
      wrap: true,
    });
    expect(props).toEqual({
      theme: githubDark,
      themes: { light: githubLight, dark: githubDark },
      defaultColor: 'light',
      wrap: true,
    });
  });

  it('passes a custom theme object through, and an unknown name for <Code> to report', async () => {
    const custom = { name: 'my-theme', type: 'dark', colors: {}, tokenColors: [] };
    expect(await codeThemeProps({ theme: custom })).toEqual({ theme: custom });
    expect(await codeThemeProps({ theme: 'no-such-theme' })).toEqual({ theme: 'no-such-theme' });
  });
});
