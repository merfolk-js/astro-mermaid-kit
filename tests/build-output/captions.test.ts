import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FIXTURES, figureHtml, page, parse } from './fixtures.js';

const run = promisify(execFile);

// Caption wording from `captions` (fixture-config.ts, MERMAID_KIT_CAPTIONS=custom): flowchart
// reworded with its own docs link, mindmap reworded, a new `wardley` type, and no " in Mermaid".
// Built on both processors: Sätteri and unified (remark).
const fixtures = FIXTURES.filter((f) => ['satteri-shiki', 'unified-shiki'].includes(f.name));

/** This process's environment without the variables Vitest sets for Vite (see feed.test.ts). */
const buildEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) =>
      !['BASE_URL', 'MODE', 'DEV', 'PROD', 'SSR', 'NODE_ENV', 'TEST'].includes(key) &&
      !key.startsWith('VITEST'),
  ),
);

const root = mkdtempSync(join(tmpdir(), 'astro-mermaid-kit-captions-'));
const outDir = (name: string) => join(root, name, 'dist');

beforeAll(async () => {
  for (const fixture of fixtures) {
    await run('pnpm', ['exec', 'astro', 'build', '--force'], {
      cwd: fixture.dir,
      env: {
        ...buildEnv,
        MERMAID_KIT_CAPTIONS: 'custom',
        MERMAID_KIT_OUT: outDir(fixture.name),
        MERMAID_KIT_CACHE: join(root, fixture.name, 'cache'),
      },
      maxBuffer: 64 * 1024 * 1024,
    });
  }
}, 300_000);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

interface Wording {
  text: string;
  href: string;
  label: string;
}

const REWORDED: Record<string, Wording> = {
  flowchart: {
    text: 'A process flowchart',
    href: 'https://example.test/flowcharts',
    label: 'process map',
  },
  'mindmap-indent': {
    text: 'A mindmap of ideas',
    href: 'https://mermaid.js.org/syntax/mindmap.html',
    label: 'idea tree',
  },
};
const NEW_TYPE: Wording = {
  text: 'A wardley-beta map',
  href: 'https://example.test/wardley',
  label: 'Wardley map',
};

/** The caption has the text, one link (no " in Mermaid"), and the Enlarge label matches. */
function check(figure: Element, { text, href, label }: Wording) {
  const caption = figure.nextElementSibling!;
  expect(caption.matches('p.mermaid-caption')).toBe(true);
  expect(caption.textContent).toBe(text);
  const links = caption.querySelectorAll('a');
  expect(links).toHaveLength(1);
  expect(links[0]!.getAttribute('href')).toBe(href);
  expect(figure.querySelector('.mermaid-enlarge')!.getAttribute('aria-label')).toBe(
    `Enlarge ${label}`,
  );
}

describe.each(fixtures)('custom caption wording on $name', (fixture) => {
  const doc = (route: string) => parse(page(fixture, route, outDir(fixture.name)));

  it.each(Object.entries(REWORDED))('rewords the Markdown figure on /%s/', (route, wording) => {
    check(doc(route).querySelector('div.mermaid-figure')!, wording);
  });

  it.each(Object.entries(REWORDED))('rewords the <MermaidDiagram> figure for %s', (id, wording) => {
    check(doc('component').getElementById(id)!.querySelector('div.mermaid-figure')!, wording);
  });

  it('gives the Markdown and component figures the same markup', () => {
    for (const route of Object.keys(REWORDED)) {
      expect(figureHtml(doc('component').getElementById(route)!)).toBe(figureHtml(doc(route).body));
    }
  });

  it('words a new diagram type, as a Markdown fence and as a component', () => {
    const page = doc('new-type');
    for (const id of ['markdown', 'component']) {
      check(page.getElementById(id)!.querySelector('div.mermaid-figure')!, NEW_TYPE);
    }
  });

  it("puts the generated caption first, with the site's separator, as a fence and a component", () => {
    const page = doc('written-caption');
    for (const id of ['markdown', 'component']) {
      const [first, , third] = [...page.querySelectorAll(`#${id} p.mermaid-caption`)];
      expect(first!.textContent).toBe('A process flowchart: Login flow');
      expect([...first!.children].map((part) => part.className)).toEqual([
        'mermaid-caption-type',
        'mermaid-caption-separator',
        'mermaid-caption-text',
      ]);
      // Generated first, so the separator is kept whole after it.
      expect(third!.textContent).toBe('A sequenceDiagram: Is it done?');
    }
  });

  it("names each diagram with the site's label, as a fence and a component", () => {
    const page = doc('written-caption');
    for (const id of ['markdown', 'component']) {
      const [first, , third, fourth] = [...page.querySelectorAll(`#${id} pre.mermaid`)];
      expect(first!.getAttribute('data-name')).toBe('Login flow, process map');
      expect(third!.getAttribute('data-name')).toBe('Is it done? Sequence diagram');
      expect(fourth!.getAttribute('data-name')).toBe('Process map');
    }
  });

  it('leaves graph, a separate entry from flowchart, with its built-in wording', () => {
    check(doc('graph').querySelector('div.mermaid-figure')!, {
      text: 'A graph flowchart',
      href: 'https://mermaid.js.org/syntax/flowchart.html',
      label: 'flowchart',
    });
  });
});
