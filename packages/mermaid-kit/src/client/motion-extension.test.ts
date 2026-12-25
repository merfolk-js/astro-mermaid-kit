// @vitest-environment happy-dom
// Draws real flowcharts with Mermaid, which needs no browser to make an SVG, and reads the result.
import { createMermaid } from 'mermaid';
import { describe, expect, it } from 'vitest';
import {
  hasMotion,
  HEAD_CLASS,
  LIT_CLASS,
  litTimeline,
  motionExtension,
  motionHooks,
  parseRoute,
  PULSE_CLASS,
} from './motion-extension.js';

const LIGHT = { nodeBorder: '#4a63c9', critBorderColor: '#cf222e' };
const DARK = { nodeBorder: '#8da2fb', critBorderColor: '#ff7b72' };

/** A story of three steps, with a branch that fails at step 2, and two `animate` edges. */
const STORY = `flowchart LR
  client[Client] e1@--> gateway{Gateway}
  gateway e2@--> api[API]
  api e3@--> db[(Database)]
  gateway e4@--> down[Rejected]:::fail
  api e5@-.-> queue([Queue])
  queue e6@--> worker[Worker]
  e1@{ step: 1 }
  e2@{ step: 2 }
  e3@{ step: 3 }
  e4@{ step: 2 }
  e5@{ animate: true }
  e6@{ animation: slow }
`;
const PLAIN = 'flowchart LR\n  A[Write] --> B[Review] -.-> C[Ship]\n';
const SEQUENCE = 'sequenceDiagram\n  Alice->>Bob: Hello\n  Bob-->>Alice: Hi\n';

interface DrawOptions {
  reduced?: boolean;
  themeVariables?: Record<string, string>;
  /** One of Mermaid's own themes, with no theme variables: what `palette: 'mermaid'` gives. */
  theme?: 'default' | 'dark';
  /** Draw with stock Mermaid, without the extension. */
  stock?: boolean;
}

async function draw(text: string, options: DrawOptions = {}): Promise<string> {
  const mermaid = createMermaid();
  if (!options.stock) {
    await mermaid.registerPlugins([
      motionExtension({ reducedMotion: () => options.reduced ?? false }),
    ]);
  }
  mermaid.initialize(
    options.theme
      ? { theme: options.theme }
      : { theme: 'base', themeVariables: options.themeVariables ?? LIGHT },
  );
  return (await mermaid.render('diagram', text)).svg;
}

const parse = (svg: string) =>
  new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
const all = (root: Element, selector: string) => [...root.querySelectorAll(selector)];
const edge = (root: Element, id: string) => root.querySelector(`g.edge[data-id="${id}"]`)!;
const node = (root: Element, id: string) => root.querySelector(`g.node[data-id="${id}"]`)!;
/** The light on a node: a group that holds a ring, then the outline over a tint. */
const lit = (root: Element, id: string) => node(root, id).querySelector(`.${LIT_CLASS}`);
const shapes = (light: Element) => [...light.children].filter((el) => el.tagName !== 'animate');
const ring = (root: Element, id: string) => shapes(lit(root, id)!)[0]!;
const outlineOf = (root: Element, id: string) => shapes(lit(root, id)!)[1]!;
const heads = (root: Element, id: string) => all(edge(root, id), `.${HEAD_CLASS}`);
const numbers = (list: string | null) => (list ?? '').split(';').map(Number);
/** An element's opacity timeline as `[keyTime, value]` pairs, the times rounded to thousandths. */
const timeline = (shape: Element | null) => {
  const animate = shape!.querySelector(':scope > animate')!;
  const values = numbers(animate.getAttribute('values'));
  return numbers(animate.getAttribute('keyTimes')).map((time, i) => [
    Math.round(time * 1000) / 1000,
    values[i],
  ]);
};

describe('hasMotion', () => {
  it('is true for a model with an animate, animation or step edge', () => {
    expect(hasMotion({ edges: [{}, { animate: true }] })).toBe(true);
    expect(hasMotion({ edges: [{ animation: 'slow' }] })).toBe(true);
    expect(hasMotion({ edges: [{ step: 2 }] })).toBe(true);
  });

  it('is false for every other model, whatever its shape', () => {
    expect(hasMotion({ edges: [{}, { animate: false, step: 0 }] })).toBe(false);
    expect(hasMotion({ edges: [{ step: '1' }, null] })).toBe(false);
    expect(hasMotion({ edges: 'none' })).toBe(false);
    expect(hasMotion({})).toBe(false);
    expect(hasMotion(undefined)).toBe(false);
    expect(hasMotion(null)).toBe(false);
  });
});

describe('parseRoute', () => {
  it('moves a line to start at the origin and keeps where it started', () => {
    expect(parseRoute('M10,20L40,20')).toEqual({ x: 10, y: 20, path: 'M0,0L30,0', length: 30 });
  });

  it('reads the curves and rounded corners Mermaid draws edges with', () => {
    const route = parseRoute('M636.4,96.1L656.4,96.1A5,5 0 0,1 661.4,101.1L661.4,132.03Z');
    expect(route).toMatchObject({ x: 636.4, y: 96.1 });
    expect(route!.path).toBe('M0,0L20,0A5,5 0 0,1 25,5L25,35.93Z');
    expect(parseRoute('M0,0C10,0 20,10 30,10Q40,10 50,0')!.path).toBe(
      'M0,0C10,0 20,10 30,10Q40,10 50,0',
    );
  });

  it('gives a length close to the distance travelled', () => {
    expect(parseRoute('M0,0L30,0L30,40')!.length).toBe(70);
  });

  it('is undefined for path data it cannot place', () => {
    // Relative commands, a command with the wrong count of numbers, no start, and no length.
    for (const d of ['M0,0l10,0', 'M0,0H10', 'M0,0L10', 'L10,10', 'M5,5', 'M5,5L5,5', '', 'x']) {
      expect(parseRoute(d), d).toBeUndefined();
    }
  });
});

describe('litTimeline', () => {
  it('turns lit spans into the values and keyTimes of a discrete animation', () => {
    expect(litTimeline([[0, 0.25]])).toEqual({ values: [1, 0], keyTimes: [0, 0.25] });
    expect(litTimeline([[0.5, 0.75]])).toEqual({ values: [0, 1, 0], keyTimes: [0, 0.5, 0.75] });
    expect(litTimeline([[0.5, 1]])).toEqual({ values: [0, 1], keyTimes: [0, 0.5] });
  });

  it('joins spans that touch or overlap', () => {
    expect(
      litTimeline([
        [0.125, 0.25],
        [0.25, 0.5],
        [0.25, 0.5],
      ]),
    ).toEqual({ values: [0, 1, 0], keyTimes: [0, 0.125, 0.5] });
  });

  it('is one value for a shape that is always or never lit', () => {
    expect(litTimeline([[0, 1]])).toEqual({ values: [1], keyTimes: [0] });
    expect(litTimeline([])).toEqual({ values: [0], keyTimes: [0] });
  });
});

describe('edges with animate', () => {
  it("takes away Mermaid's marching dashes and keeps the edge's own line", async () => {
    const stock = await draw(STORY, { stock: true });
    expect(stock).toContain('stroke-dashoffset');
    const root = parse(await draw(STORY));
    expect(root.querySelector('animate[attributeName="stroke-dashoffset"]')).toBeNull();
    // e6 is a solid edge, e5 a dotted one (`-.->`), drawn as Mermaid draws a dotted edge.
    const plain = parse(await draw(PLAIN, { stock: true }));
    const dotted = plain.querySelector('g.edge.edge-pattern-dotted > path:not([class])')!;
    const line = (id: string) => edge(root, id).querySelector(':scope > path:not([class])')!;
    expect(line('e6').hasAttribute('stroke-dasharray')).toBe(false);
    expect(line('e5').getAttribute('stroke-dasharray')).toBe(
      dotted.getAttribute('stroke-dasharray'),
    );
    expect(line('e5').getAttribute('stroke-linecap')).toBe(dotted.getAttribute('stroke-linecap'));
  });

  it('puts two pulses on the edge, in the accent, that travel its line half a lap apart', async () => {
    const root = parse(await draw(STORY));
    expect(all(root, `.${PULSE_CLASS}`)).toHaveLength(4);
    const pulses = all(edge(root, 'e5'), `:scope > circle.${PULSE_CLASS}`);
    expect(pulses).toHaveLength(2);
    const d = edge(root, 'e5').querySelector(':scope > path:not([class])')!.getAttribute('d')!;
    const route = parseRoute(d)!;
    for (const pulse of pulses) {
      expect(pulse.getAttribute('fill')).toBe(LIGHT.nodeBorder);
      expect(pulse.getAttribute('aria-hidden')).toBe('true');
      expect(pulse.getAttribute('pointer-events')).toBe('none');
      // At the start of the line, and moved along it from there.
      expect(Number(pulse.getAttribute('cx'))).toBe(route.x);
      expect(Number(pulse.getAttribute('cy'))).toBe(route.y);
      const motion = pulse.querySelector('animateMotion')!;
      expect(motion.getAttribute('path')).toBe(route.path);
      expect(motion.getAttribute('repeatCount')).toBe('indefinite');
      expect(motion.getAttribute('calcMode')).toBe('linear');
      // `begin` would fail Mermaid's check of what an extension wrote.
      expect(motion.hasAttribute('begin')).toBe(false);
    }
    const [first, second] = pulses.map((pulse) => pulse.querySelector('animateMotion')!);
    expect(first!.getAttribute('keyPoints')).toBe('0;1');
    expect(first!.getAttribute('keyTimes')).toBe('0;1');
    expect(second!.getAttribute('keyPoints')).toBe('0.5;1;0;0.5');
    expect(second!.getAttribute('keyTimes')).toBe('0;0.5;0.5;1');
    expect(second!.getAttribute('dur')).toBe(first!.getAttribute('dur'));
  });

  it('moves the pulses of a slow edge two and a half times slower, as Mermaid does its dashes', async () => {
    const root = parse(
      await draw(
        'flowchart LR\n  A e1@--> B\n  A e2@--> B\n  e1@{ animation: fast }\n  e2@{ animation: slow }\n',
      ),
    );
    const dur = (id: string) =>
      Number(edge(root, id).querySelector('animateMotion')!.getAttribute('dur'));
    expect(dur('e1')).toBeGreaterThanOrEqual(1.4);
    expect(dur('e1')).toBeLessThanOrEqual(4);
    expect(dur('e2')).toBeCloseTo(dur('e1') * 2.5, 1);
  });
});

describe('edges with step', () => {
  it("gives Mermaid's travelling dot and edge highlight the accent", async () => {
    const stock = parse(await draw(STORY, { stock: true }));
    expect(stock.querySelector('.edge-step-dot')!.getAttribute('fill')).toMatch(/^var\(/);
    const root = parse(await draw(STORY));
    const dots = all(root, 'circle.edge-step-dot');
    const highlights = all(root, 'path.edge-step-highlight');
    expect(dots).toHaveLength(4);
    expect(highlights).toHaveLength(4);
    for (const dot of dots) expect(dot.getAttribute('fill')).toBe(LIGHT.nodeBorder);
    for (const path of highlights) expect(path.getAttribute('stroke')).toBe(LIGHT.nodeBorder);
  });

  it('draws the highlight as a solid line, as wide as a thick edge needs', async () => {
    const stock = parse(await draw(STORY, { stock: true }));
    expect(stock.querySelector('.edge-step-highlight')!.getAttribute('stroke-opacity')).toBe('0.6');
    const root = parse(
      await draw('flowchart LR\n  A e1@--> B\n  B e2@==> C\n  e1@{ step: 1 }\n  e2@{ step: 2 }\n'),
    );
    const highlight = (id: string) => edge(root, id).querySelector('.edge-step-highlight')!;
    expect(highlight('e1').hasAttribute('stroke-opacity')).toBe(false);
    expect(highlight('e1').getAttribute('stroke-width')).toBe('2.5');
    expect(highlight('e2').getAttribute('stroke-width')).toBe('3.5');
  });

  it("shows each step edge's arrowhead in the highlight's colour, with the highlight", async () => {
    const root = parse(await draw(STORY));
    for (const id of ['e1', 'e2', 'e3', 'e4']) {
      const [head, ...rest] = heads(root, id);
      const marker = edge(root, id).querySelector('.marker')!;
      const highlight = edge(root, id).querySelector('.edge-step-highlight')!;
      expect(rest).toHaveLength(0);
      expect(head!.tagName).toBe('path');
      expect(head!.getAttribute('d')).toBe(marker.getAttribute('d'));
      expect(head!.getAttribute('fill')).toBe(LIGHT.nodeBorder);
      expect(head!.getAttribute('opacity')).toBe('0');
      expect(head!.getAttribute('aria-hidden')).toBe('true');
      expect(timeline(head!)).toEqual(timeline(highlight));
      // The edge's own head is left as Mermaid drew it.
      expect(marker.getAttribute('fill')).toMatch(/^var\(/);
    }
    // An `animate` edge has no step, so no coloured head.
    expect(heads(root, 'e5')).toHaveLength(0);
  });

  it('colours a circle, a cross and both heads of a two-way edge, and adds none to an open edge', async () => {
    const root = parse(
      await draw(
        'flowchart LR\n  A e1@--o B\n  B e2@--x C\n  C e3@<--> D\n  D e4@--- E\n' +
          '  e1@{ step: 1 }\n  e2@{ step: 2 }\n  e3@{ step: 3 }\n  e4@{ step: 4 }\n',
      ),
    );
    const [circle] = heads(root, 'e1');
    expect(circle!.tagName).toBe('circle');
    expect(circle!.getAttribute('fill')).toBe(LIGHT.nodeBorder);
    expect(circle!.getAttribute('r')).toBe(
      edge(root, 'e1').querySelector('.marker')!.getAttribute('r'),
    );
    // A cross is two strokes, not a filled shape.
    const [cross] = heads(root, 'e2');
    expect(cross!.getAttribute('fill')).toBe('none');
    expect(cross!.getAttribute('stroke')).toBe(LIGHT.nodeBorder);
    expect(cross!.getAttribute('stroke-width')).toBe('2');
    expect(heads(root, 'e3')).toHaveLength(2);
    expect(heads(root, 'e4')).toHaveLength(0);
  });

  it("lights each node as the story reaches it, on Mermaid's own loop", async () => {
    const root = parse(await draw(STORY));
    const loop = root.querySelector('.edge-step-dot animateMotion')!.getAttribute('dur');
    // Three steps: a source is lit for its step's third, a target for the second half of it.
    expect(timeline(lit(root, 'client'))).toEqual([
      [0, 1],
      [0.333, 0],
    ]);
    expect(timeline(lit(root, 'gateway'))).toEqual([
      [0, 0],
      [0.167, 1],
      [0.667, 0],
    ]);
    expect(timeline(lit(root, 'api'))).toEqual([
      [0, 0],
      [0.5, 1],
    ]);
    expect(timeline(lit(root, 'db'))).toEqual([
      [0, 0],
      [0.833, 1],
    ]);
    for (const shape of all(root, `.${LIT_CLASS}`)) {
      const animate = shape.querySelector(':scope > animate')!;
      expect(animate.getAttribute('attributeName')).toBe('opacity');
      expect(animate.getAttribute('calcMode')).toBe('discrete');
      expect(animate.getAttribute('dur')).toBe(loop);
      expect(animate.getAttribute('repeatCount')).toBe('indefinite');
      // Dark until its time comes, and where SMIL does not run.
      expect(shape.tagName).toBe('g');
      expect(shape.getAttribute('opacity')).toBe('0');
      expect(shape.getAttribute('aria-hidden')).toBe('true');
      expect(shape.getAttribute('pointer-events')).toBe('none');
    }
    // Nodes that only `animate` edges join are not part of the story.
    expect(lit(root, 'queue')).toBeNull();
    expect(lit(root, 'worker')).toBeNull();
  });

  it("draws the light as a copy of the node's own outline, whatever its shape", async () => {
    const root = parse(await draw(STORY));
    for (const [id, tag, geometry] of [
      ['client', 'rect', ['x', 'y', 'width', 'height']],
      ['gateway', 'polygon', ['points']],
      ['db', 'path', ['d']],
    ] as const) {
      const outline = node(root, id).firstElementChild!;
      expect(outline.tagName).toBe(tag);
      expect(shapes(lit(root, id)!)).toHaveLength(2);
      for (const light of [ring(root, id), outlineOf(root, id)]) {
        expect(light.tagName).toBe(tag);
        for (const name of geometry) {
          expect(light.getAttribute(name), `${id} ${name}`).toBe(outline.getAttribute(name));
        }
      }
    }
  });

  it('draws the light with hard edges: a solid outline over a tint, inside a fainter ring', async () => {
    const root = parse(await draw(STORY));
    for (const id of ['client', 'gateway', 'api', 'db', 'down']) {
      const outer = ring(root, id);
      const inner = outlineOf(root, id);
      const colour = inner.getAttribute('stroke');
      expect(outer.getAttribute('fill')).toBe('none');
      expect(outer.getAttribute('stroke')).toBe(colour);
      expect(Number(outer.getAttribute('stroke-width'))).toBeGreaterThan(
        Number(inner.getAttribute('stroke-width')),
      );
      expect(Number(outer.getAttribute('stroke-opacity'))).toBeLessThan(0.5);
      expect(inner.getAttribute('stroke-width')).toBe('2');
      expect(inner.hasAttribute('stroke-opacity')).toBe(false);
      expect(inner.getAttribute('fill')).toBe(colour);
      expect(Number(inner.getAttribute('fill-opacity'))).toBeLessThan(0.25);
    }
    // Nothing the extension draws is blurred or shadowed.
    expect(root.querySelector('[filter]')).toBeNull();
    expect(root.querySelector('filter')).toBeNull();
  });

  it("lights a node with the class fail in the palette's critical colour, the others in the accent", async () => {
    const root = parse(await draw(STORY));
    expect(outlineOf(root, 'down').getAttribute('stroke')).toBe(LIGHT.critBorderColor);
    expect(ring(root, 'down').getAttribute('stroke')).toBe(LIGHT.critBorderColor);
    expect(timeline(lit(root, 'down'))).toEqual([
      [0, 0],
      [0.5, 1],
      [0.667, 0],
    ]);
    for (const id of ['client', 'gateway', 'api', 'db']) {
      expect(outlineOf(root, id).getAttribute('stroke')).toBe(LIGHT.nodeBorder);
    }
  });

  it('lights a subgraph an edge points at', async () => {
    const root = parse(
      await draw(
        'flowchart LR\n  A e1@--> group\n  subgraph group[Workers]\n    B[Worker]\n  end\n  A e2@--> C\n  e1@{ step: 1 }\n  e2@{ step: 2 }\n',
      ),
    );
    const cluster = root.querySelector('g.cluster[data-id="group"]')!;
    const [outer, inner] = shapes(cluster.querySelector(`.${LIT_CLASS}`)!);
    for (const light of [outer!, inner!]) {
      expect(light.tagName).toBe('rect');
      expect(light.getAttribute('width')).toBe(cluster.firstElementChild!.getAttribute('width'));
    }
  });

  it('keeps the source of a story with one step lit all the time', async () => {
    const root = parse(await draw('flowchart LR\n  A e1@--> B\n  e1@{ step: 1 }\n'));
    const source = lit(root, 'A')!;
    expect(source.querySelector('animate')).toBeNull();
    expect(source.hasAttribute('opacity')).toBe(false);
    // The edge's highlight is always on, and so is its coloured head.
    const [head] = heads(root, 'e1');
    expect(head!.querySelector('animate')).toBeNull();
    expect(head!.hasAttribute('opacity')).toBe(false);
    expect(timeline(lit(root, 'B'))).toEqual([
      [0, 0],
      [0.5, 1],
    ]);
  });
});

describe('colours', () => {
  it("uses the dark palette's accent and critical colour when Mermaid is drawn dark", async () => {
    const root = parse(await draw(STORY, { themeVariables: DARK }));
    expect(root.querySelector(`.${PULSE_CLASS}`)!.getAttribute('fill')).toBe(DARK.nodeBorder);
    expect(root.querySelector('.edge-step-dot')!.getAttribute('fill')).toBe(DARK.nodeBorder);
    expect(root.querySelector('.edge-step-highlight')!.getAttribute('stroke')).toBe(
      DARK.nodeBorder,
    );
    expect(outlineOf(root, 'client').getAttribute('stroke')).toBe(DARK.nodeBorder);
    expect(outlineOf(root, 'client').getAttribute('fill')).toBe(DARK.nodeBorder);
    expect(outlineOf(root, 'down').getAttribute('stroke')).toBe(DARK.critBorderColor);
    expect(heads(root, 'e1')[0]!.getAttribute('fill')).toBe(DARK.nodeBorder);
  });

  it.each(['default', 'dark'] as const)(
    "takes the drawing's own colours in Mermaid's %s theme, where the kit passes no theme variables",
    async (theme) => {
      const root = parse(await draw(STORY, { theme }));
      expect(all(root, `.${PULSE_CLASS}`)).toHaveLength(4);
      expect(all(root, `.${LIT_CLASS}`)).toHaveLength(5);
      expect(all(root, `.${HEAD_CLASS}`)).toHaveLength(4);
      // Mermaid's own paint for the dot and the highlight, and each light in its node's outline.
      expect(root.querySelector('.edge-step-dot')!.getAttribute('fill')).toMatch(/^var\(/);
      expect(root.querySelector('.edge-step-highlight')!.getAttribute('stroke')).toMatch(/^var\(/);
      for (const id of ['client', 'down']) {
        const light = outlineOf(root, id);
        expect(light.getAttribute('stroke')).toMatch(/^var\(/);
        expect(light.getAttribute('fill')).toBe('none');
      }
      // No colour of a palette's anywhere in it.
      for (const colour of [LIGHT.nodeBorder, LIGHT.critBorderColor, DARK.nodeBorder]) {
        expect(root.outerHTML).not.toContain(colour);
      }
    },
  );

  it('still draws when a theme colour is not a plain hex colour', async () => {
    // Mermaid fails a diagram whose extension wrote a value it does not allow.
    const root = parse(
      await draw(STORY, {
        themeVariables: { nodeBorder: 'var(--brand, red)', critBorderColor: 'url(x)' },
      }),
    );
    expect(all(root, `.${PULSE_CLASS}`)).toHaveLength(4);
    expect(all(root, `.${LIT_CLASS}`)).toHaveLength(5);
    expect(all(root, `.${HEAD_CLASS}`)).toHaveLength(4);
    // Without a palette colour a light has no tint, and takes the colours the diagram has.
    expect(outlineOf(root, 'client').getAttribute('fill')).toBe('none');
    expect(root.querySelector('.edge-step-dot')!.getAttribute('fill')).toMatch(/^var\(/);
  });
});

describe('stacked shapes', () => {
  const stacked = (shape: string) =>
    `flowchart LR\n  A@{ shape: ${shape}, label: "Reports" } e1@--> B[End]\n  e1@{ step: 1 }\n`;
  /** The sheets Mermaid drew for the node, rear first, without the light. */
  const sheets = (root: Element, tag: string) =>
    all(node(root, 'A'), tag).filter((sheet) => !sheet.closest(`.${LIT_CLASS}`));

  it.each(['st-rect', 'processes'])('lights the front sheet of %s', async (shape) => {
    const root = parse(await draw(stacked(shape)));
    const rects = sheets(root, 'rect');
    expect(rects).toHaveLength(3);
    const front = rects.at(-1)!;
    expect(front.getAttribute('x')).not.toBe(rects[0]!.getAttribute('x'));
    for (const copy of [ring(root, 'A'), outlineOf(root, 'A')]) {
      expect(copy.tagName).toBe('rect');
      for (const name of ['x', 'y', 'width', 'height']) {
        expect(copy.getAttribute(name)).toBe(front.getAttribute(name));
      }
    }
    expect(lit(root, 'A')!.hasAttribute('transform')).toBe(false);
  });

  it.each(['docs', 'st-doc'])(
    'lights the front sheet of %s, which Mermaid draws in a group',
    async (shape) => {
      const root = parse(await draw(stacked(shape)));
      const paths = sheets(root, 'path');
      expect(paths).toHaveLength(3);
      const front = paths.at(-1)!;
      const moved = front.parentElement!.getAttribute('transform');
      expect(moved).toMatch(/^translate\(/);
      expect(moved).not.toBe(paths[0]!.parentElement!.getAttribute('transform'));
      // The light is the node's own child, moved as the front sheet's group is.
      expect(lit(root, 'A')!.parentElement).toBe(node(root, 'A'));
      expect(lit(root, 'A')!.getAttribute('transform')).toBe(moved);
      for (const copy of [ring(root, 'A'), outlineOf(root, 'A')]) {
        expect(copy.tagName).toBe('path');
        expect(copy.getAttribute('d')).toBe(front.getAttribute('d'));
      }
    },
  );

  it('still lights the outer outline of a shape with a second line inside it', async () => {
    for (const [shape, tag] of [
      ['dbl-circ', 'circle'],
      ['cyl', 'path'],
      ['lin-rect', 'rect'],
    ] as const) {
      const root = parse(await draw(stacked(shape)));
      const first = sheets(root, tag)[0]!;
      const copy = outlineOf(root, 'A');
      for (const name of ['r', 'd', 'x', 'width']) {
        expect(copy.getAttribute(name)).toBe(first.getAttribute(name));
      }
    }
  });
});

describe('reduced motion', () => {
  it('adds nothing that moves or blinks, and stops the marching dashes', async () => {
    const root = parse(await draw(STORY, { reduced: true }));
    expect(all(root, `.${PULSE_CLASS}`)).toHaveLength(0);
    expect(all(root, `.${LIT_CLASS}`)).toHaveLength(0);
    expect(all(root, `.${HEAD_CLASS}`)).toHaveLength(0);
    expect(root.querySelector('animate[attributeName="stroke-dashoffset"]')).toBeNull();
  });

  it("takes Mermaid's step dot and highlight out, so a saved copy of the drawing is a still too", async () => {
    // Mermaid's style sheet hides them only where the reader asked for reduced motion: a feed
    // image in SVG is drawn for such a reader and then shown to any.
    const stock = parse(await draw(STORY, { stock: true }));
    expect(stock.querySelector('style')!.textContent).toMatch(
      /prefers-reduced-motion:\s*reduce[^}]*\{[^}]*\.edge-step-dot/,
    );
    expect(all(stock, '.edge-step-dot, .edge-step-highlight')).toHaveLength(8);

    const root = parse(await draw(STORY, { reduced: true }));
    expect(all(root, '.edge-step-dot, .edge-step-highlight')).toHaveLength(0);
    expect(all(root, 'animate, animateMotion')).toHaveLength(0);
    // The edges themselves are all there, each with its line and its arrowhead.
    expect(all(root, 'g.edge > path:not([class])')).toHaveLength(6);
    expect(all(root, 'g.edge > .marker')).toHaveLength(6);
  });

  it('reads the setting at every drawing', async () => {
    let reduced = false;
    const mermaid = createMermaid();
    await mermaid.registerPlugins([motionExtension({ reducedMotion: () => reduced })]);
    mermaid.initialize({ theme: 'base', themeVariables: LIGHT });
    expect((await mermaid.render('a', STORY)).svg).toContain(PULSE_CLASS);
    reduced = true;
    expect((await mermaid.render('a', STORY)).svg).not.toContain(PULSE_CLASS);
  });
});

describe('what it leaves alone', () => {
  it('draws a flowchart without animate or step exactly as Mermaid does', async () => {
    expect(await draw(PLAIN)).toBe(await draw(PLAIN, { stock: true }));
  });

  it('draws another kind of diagram exactly as Mermaid does', async () => {
    expect(await draw(SEQUENCE)).toBe(await draw(SEQUENCE, { stock: true }));
  });

  it('does not touch another kind of diagram even when its hooks do run', async () => {
    const mermaid = createMermaid();
    await mermaid.registerPlugins([motionHooks({ reducedMotion: () => false })]);
    mermaid.initialize({ theme: 'base', themeVariables: LIGHT });
    expect((await mermaid.render('diagram', SEQUENCE)).svg).toBe(
      await draw(SEQUENCE, { stock: true }),
    );
    expect((await mermaid.render('diagram', PLAIN)).svg).toBe(await draw(PLAIN, { stock: true }));
  });

  it('adds no attribute to the root <svg>', async () => {
    const attributes = (svg: string) =>
      [...parse(svg).attributes].map((attribute) => `${attribute.name}=${attribute.value}`);
    expect(attributes(await draw(STORY))).toEqual(attributes(await draw(STORY, { stock: true })));
  });

  it("keeps an edge's own colour on the dot and highlight of an edge the author coloured", async () => {
    const text =
      'flowchart LR\n  A e1@--> B\n  B e2@--> C\n  e1@{ step: 1 }\n  e2@{ step: 2 }\n  linkStyle 0 stroke:#ff0000\n';
    const stock = parse(await draw(text, { stock: true }));
    const root = parse(await draw(text));
    const fill = (from: Element, id: string) =>
      edge(from, id).querySelector('.edge-step-dot')!.getAttribute('fill');
    expect(fill(root, 'e1')).toBe(fill(stock, 'e1'));
    expect(fill(stock, 'e1')).not.toMatch(/^var\(/);
    expect(fill(root, 'e2')).toBe(LIGHT.nodeBorder);
    // The coloured head follows the highlight, so it is the author's colour too.
    expect(heads(root, 'e1')[0]!.getAttribute('fill')).toBe(fill(stock, 'e1'));
    expect(heads(root, 'e2')[0]!.getAttribute('fill')).toBe(LIGHT.nodeBorder);
  });
});
