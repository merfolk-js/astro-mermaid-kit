import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FIXTURES, page, pageScripts, parse, sourceOf } from './fixtures.js';

// The `motion` option is a browser concern: the Markdown adapters treat a flowchart with `animate`
// and `step` edges like any other diagram, and the build only tells the runtime whether it is on.
// The fixtures that use `kitOptions()` set it; tests/e2e/motion.spec.ts checks what is drawn.

/** A class the motion extension writes, so its code is where this string is. */
const EXTENSION_CODE = 'mermaid-motion-pulse';

describe.each(FIXTURES)('motion on $name', (fixture) => {
  const dist = join(fixture.dir, 'dist');

  it('/motion/ has the diagram, unchanged, in a figure', () => {
    const doc = parse(page(fixture, 'motion'));
    const diagrams = doc.querySelectorAll('.mermaid-figure > pre.mermaid');
    expect(diagrams).toHaveLength(1);
    expect(diagrams[0]!.getAttribute('data-diagram')).toBe(sourceOf('motion'));
  });

  it(`tells the runtime that motion is ${fixture.motion ? 'on' : 'off'}`, () => {
    const code = pageScripts(dist, parse(page(fixture, 'motion'))).join('\n');
    // Bundled and minified, so the config is a JS object literal rather than JSON.
    const sent = /\bmotion:\s*(?:!0|true)\b/.test(code);
    expect(sent).toBe(fixture.motion);
  });

  it('keeps the extension out of what loads with the page: it is a chunk of its own', () => {
    const code = pageScripts(dist, parse(page(fixture, 'motion'))).join('\n');
    expect(code).not.toContain(EXTENSION_CODE);
    const chunks = readdirSync(join(dist, '_astro'))
      .filter((file) => file.endsWith('.js'))
      .filter((file) => readFileSync(join(dist, '_astro', file), 'utf8').includes(EXTENSION_CODE));
    expect(chunks).toHaveLength(1);
  });
});
