// `@merfolk-js/eleventy-mermaid-kit`: the Eleventy plugin.
import { existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { feedHtml } from '@merfolk-js/mermaid-kit/feed';
import { clientConfig, paletteCss } from '@merfolk-js/mermaid-kit/internal';
import {
  initState,
  renderFeedImages,
  resetManifest,
  resolveOptions,
} from '@merfolk-js/mermaid-kit/internal/build';
import type { MermaidKitOptions } from '@merfolk-js/mermaid-kit/internal/build';
import { markdownItMermaid } from '@merfolk-js/mermaid-kit/markdown-it';
import type {
  MarkdownItInstance,
  MarkdownItMermaidOptions,
} from '@merfolk-js/mermaid-kit/markdown-it';
import { writeAssets } from './assets.js';
import { stateDir } from './state-dir.js';
import { SCRIPT, assetTags, injectTags, normaliseAssetsPath } from './tags.js';

/** Options for the plugin: `eleventyConfig.addPlugin(mermaidKit, options)`. */
export type EleventyKitOptions = Pick<
  MermaidKitOptions,
  | 'palette'
  | 'darkSelector'
  | 'captions'
  | 'lightbox'
  | 'figureClass'
  | 'langs'
  | 'mermaidConfig'
  | 'iconPacks'
  | 'feed'
> &
  Pick<MarkdownItMermaidOptions, 'sourceView'> & {
    /**
     * Whether each HTML page with a diagram gets the stylesheet and the script. Default `true`.
     * With `false`, put them where you want with the `mermaidKitAssets` shortcode.
     */
    inject?: boolean;
    /**
     * Where the stylesheet and the script are, from the site's root. Default `'/_mermaid-kit/'`.
     */
    assetsPath?: string;
  };

/** What Eleventy's build events pass, as far as the plugin reads it. */
interface BuildEvent {
  directories: { output: string };
  runMode: 'build' | 'serve' | 'watch';
  /** `'fs'`, or `'json'` or `'ndjson'` for a build that writes no files. */
  outputMode: string;
}

/**
 * The parts of Eleventy's config the plugin uses, written out because Eleventy 3 has no published
 * types.
 */
export interface EleventyConfig {
  /** Set by the time a plugin runs, `--pathprefix` included. */
  pathPrefix: string;
  logger: { log(message: string): void; warn(message: string): void };
  amendLibrary(name: 'md', callback: (md: MarkdownItInstance) => void): void;
  addTransform(
    name: string,
    callback: (this: { page: { outputPath: string | false } }, content: string) => string,
  ): void;
  addShortcode(name: string, callback: () => string): void;
  addAsyncFilter(name: string, callback: (html: string, url: string) => Promise<string>): void;
  getFilter(name: string): ((url: string) => string) | undefined;
  on(event: string, callback: (event: BuildEvent) => void | Promise<void>): void;
}

/**
 * The Eleventy plugin. ```mermaid fences become figures, pages with one load the stylesheet and the
 * browser runtime, and the `mermaidFeed` filter gives a feed an image of each diagram. Throws on a
 * bad option.
 */
export default function mermaidKit(
  eleventyConfig: EleventyConfig,
  options: EleventyKitOptions = {},
): void {
  const {
    sourceView = 'highlight',
    inject = true,
    assetsPath = '/_mermaid-kit/',
    ...shared
  } = options;
  if (typeof inject !== 'boolean') {
    throw new Error('eleventy-mermaid-kit: inject must be a boolean');
  }
  const assets = normaliseAssetsPath(assetsPath);
  // The highlighter is for the Astro package's source views. The one here is set below.
  const resolved = resolveOptions(shared, { highlighter: 'shiki', starlight: false });

  eleventyConfig.amendLibrary('md', (md) =>
    markdownItMermaid(md, {
      lightbox: resolved.lightbox,
      // Only the lightbox's </> button shows the source view.
      sourceView: resolved.lightbox ? sourceView : false,
      figureClasses: resolved.figureClasses,
      langs: resolved.langs,
      ...(shared.captions === undefined ? {} : { captions: shared.captions }),
    }),
  );

  const url = (path: string) => eleventyConfig.getFilter('url')!(path);

  if (inject) {
    eleventyConfig.addTransform('mermaid-kit', function (content) {
      return String(this.page.outputPath).endsWith('.html')
        ? injectTags(content, assetTags(url(assets)))
        : content;
    });
  }
  eleventyConfig.addShortcode('mermaidKitAssets', () =>
    // Eleventy's HTML base plugin, which adds this filter, puts the pathPrefix on every URL in the
    // page after the layout is rendered. It has run by the time of the transform above.
    assetTags(eleventyConfig.getFilter('htmlBaseUrl') ? assets : url(assets)),
  );

  eleventyConfig.addAsyncFilter('mermaidFeed', (html, pageUrl) =>
    // The content has the tags when the site put it through its own transforms for the feed.
    feedHtml(html.replace(assetTags(url(assets)), ''), { url: pageUrl }),
  );

  eleventyConfig.on('eleventy.before', ({ runMode }) => {
    initState(stateDir(), resolved, {
      base: eleventyConfig.pathPrefix,
      command: runMode === 'build' ? 'build' : 'dev',
    });
    resetManifest();
  });

  // After the build and not before it, when a site may empty its output folder.
  let written = false;
  eleventyConfig.on('eleventy.after', async ({ directories, runMode, outputMode }) => {
    if (outputMode !== 'fs') return;
    const output = resolve(directories.output);
    const dir = join(output, assets);
    // The same on each rebuild of `--serve` and `--watch`: a changed config adds the plugin again.
    if (!written || !existsSync(join(dir, SCRIPT))) {
      await writeAssets(
        dir,
        clientConfig(resolved),
        paletteCss(resolved.palette, resolved.darkSelector),
      );
      written = true;
    }
    // As with `astro dev`, not while the site is being written: an unfinished diagram cannot be
    // drawn, and no feed reader reads the feed.
    if (runMode !== 'build') return;
    await renderFeedImages({
      dir: pathToFileURL(output + sep),
      logger: {
        info: (message) => eleventyConfig.logger.log(message),
        warn: (message) => eleventyConfig.logger.warn(message),
      },
    });
  });
}
