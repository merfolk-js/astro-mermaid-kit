// The `motion` option's drawing: a Mermaid extension that edits a flowchart's SVG while Mermaid
// draws it, so the motion is part of the drawing the kit already manages. It survives a redraw
// for the other colour mode and is copied into the lightbox with the rest of the SVG.
//
// Mermaid 13 has two kinds of motion in its flowchart syntax, and this builds on both:
// - `e1@{ animate: true }` (or `animation: fast | slow`) draws marching dashes. Here the edge
//   keeps its own line and two small pulses travel it, half a lap apart.
// - `e1@{ step: 1 }` plays edges in order: a dot travels each step's edge while a highlight shows
//   it. Here the dot and the highlight take the palette's accent, the highlight is a solid line
//   with its arrowhead in the same colour, and each node lights as the story reaches it: an
//   edge's source for the whole of its step, its target for the second half. A node with the
//   class `fail` lights in the palette's critical colour.
//
// Everything drawn here has hard edges: solid strokes and flat tints, and no blur or shadow.
//
// A reader who asked for reduced motion gets a still: no pulses, no lit nodes or arrowheads, no
// marching dashes, and no step dot or highlight. Mermaid's own style sheet only hides those two for
// such a reader, so a copy of the drawing saved as a file (a feed image) would play them again.
//
// Mermaid checks what a hook wrote against its allow-list and fails the diagram on anything else,
// so every value written here is a number, a list of numbers, a keyword, a `#hex` colour, or a
// string Mermaid wrote into this drawing itself. Loaded only on a site with `motion` on.
import type { ExtensionPlugin, LazyExtension } from 'mermaid';

type SvgTree = Parameters<NonNullable<ExtensionPlugin['postRender']>>[0];
type SvgNode = SvgTree['root'];
type Attrs = NonNullable<Parameters<SvgTree['append']>[2]>;
type AttrName = Parameters<SvgTree['getAttr']>[1];

export const PULSE_CLASS = 'mermaid-motion-pulse';
/** The light on a node or subgraph of a step story: a group holding a ring and a tinted outline. */
export const LIT_CLASS = 'mermaid-motion-lit';
/** The arrowhead of a step edge, in the colour of its highlight, shown with it. */
export const HEAD_CLASS = 'mermaid-motion-head';

export interface MotionOptions {
  /** Whether the reader asked for reduced motion. Read each time a diagram is drawn. */
  reducedMotion: () => boolean;
}

/** Mermaid's ids for the flowchart: `request.diagram` and `ctx.diagram`. */
const FLOWCHART = 'flowchart';
const PULSE_RADIUS = 3;
/** Pulses travel at this many px a second, within these seconds a lap. */
const PULSE_SPEED = 110;
const PULSE_SECONDS = { min: 1.4, max: 4 };
/** How long Mermaid's dashes take for `animate: true` and `animation: fast`; `slow` takes 50. */
const FAST_DASH_SECONDS = 20;
/** Mermaid's dash pattern for a dotted edge (`-.->`), which its marching dashes replaced. */
const DOTTED_DASH = '2';
/** Mermaid draws the step highlight 4px wide at 60%: a soft band. Here it is a solid line. */
const HIGHLIGHT_WIDTH = 2.5;
/** A lit node: a solid outline over a flat tint, inside a wider, fainter ring. No blur. */
const LIT = { outline: 2, tint: 0.14, ring: 7, ringOpacity: 0.28 };
/** What draws a node's or a subgraph's outline, and the attributes that place and size it. */
const OUTLINE_TAGS = new Set(['rect', 'polygon', 'path', 'circle', 'ellipse']);
/** Of `GEOMETRY`, what gives an outline its form: the same on every sheet of a stacked shape. */
const FORM: AttrName[] = ['width', 'height', 'rx', 'ry', 'r', 'points', 'd'];
const GEOMETRY: AttrName[] = [
  'x',
  'y',
  'width',
  'height',
  'rx',
  'ry',
  'cx',
  'cy',
  'r',
  'points',
  'd',
  'transform',
];

/**
 * Attributes as Mermaid's tree takes them. Its types want branded strings that only Mermaid's
 * own constructors make; at run time they are plain strings, checked after the hook.
 */
const attrs = (values: Record<string, string | number | readonly number[] | undefined>) =>
  values as unknown as Attrs;

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const hex = (value: unknown): string | undefined =>
  typeof value === 'string' && HEX.test(value) ? value : undefined;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
/** Two decimals, and never `-0`. */
const round = (value: number) => Math.round(value * 100) / 100 + 0;

const isStep = (step: unknown) =>
  typeof step === 'number' && Number.isSafeInteger(step) && step > 0;

/** Whether a parsed flowchart has an edge with `animate`, `animation` or `step`. */
export function hasMotion(model: unknown): boolean {
  const edges = (model as { edges?: unknown } | null | undefined)?.edges;
  return (
    Array.isArray(edges) &&
    edges.some((edge: { animate?: unknown; animation?: unknown; step?: unknown } | null) =>
      Boolean(edge && (edge.animate || edge.animation || isStep(edge.step))),
    )
  );
}

/** An edge's line, moved so it starts at the origin, for an `<animateMotion>` on a mark at `x`, `y`. */
export interface Route {
  x: number;
  y: number;
  path: string;
  /** Roughly: the straight distances between the ends of its segments. */
  length: number;
}

const ROUTE = /^[MLCQAZ\d\s,.eE+-]*$/;
const SEGMENT = /([MLCQAZ])([^MLCQAZ]*)/g;
const NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
const NUMBERS: Record<string, number> = { M: 2, L: 2, C: 6, Q: 4, A: 7, Z: 0 };

/**
 * Reads path data as Mermaid writes an edge: absolute `M`, `L`, `C`, `Q`, `A` and `Z`, one set
 * of numbers each. Undefined for anything else, and for a line with no length.
 */
export function parseRoute(d: string): Route | undefined {
  if (!ROUTE.test(d)) return undefined;
  let origin: [number, number] | undefined;
  let last: [number, number] | undefined;
  let length = 0;
  let path = '';
  for (const [, command, rest] of d.matchAll(SEGMENT)) {
    const n = (rest!.match(NUMBER) ?? []).map(Number);
    if (n.length !== NUMBERS[command!] || n.some((value) => !Number.isFinite(value))) {
      return undefined;
    }
    if (!origin) {
      if (command !== 'M') return undefined;
      origin = [n[0]!, n[1]!];
    }
    if (command === 'Z') {
      path += 'Z';
      continue;
    }
    const [x0, y0] = origin;
    const point = (i: number) => `${round(n[i]! - x0)},${round(n[i + 1]! - y0)}`;
    path +=
      command === 'A'
        ? `A${round(n[0]!)},${round(n[1]!)} ${round(n[2]!)} ${n[3] ? 1 : 0},${n[4] ? 1 : 0} ${point(5)}`
        : command + Array.from({ length: n.length / 2 }, (_, i) => point(i * 2)).join(' ');
    const end: [number, number] = [n.at(-2)!, n.at(-1)!];
    if (last) length += Math.hypot(end[0] - last[0], end[1] - last[1]);
    last = end;
  }
  return origin && length > 0 ? { x: origin[0], y: origin[1], path, length } : undefined;
}

/** A stretch of one loop of the step story, as fractions of it: from `[0]` up to `[1]`. */
export type Span = readonly [number, number];

/**
 * The `values` and `keyTimes` of a discrete opacity `<animate>` that shows its element during
 * `spans` and hides it otherwise.
 */
export function litTimeline(spans: readonly Span[]): { values: number[]; keyTimes: number[] } {
  const cuts = [...new Set([0, ...spans.flat()])].filter((cut) => cut < 1).sort((a, b) => a - b);
  const values: number[] = [];
  const keyTimes: number[] = [];
  for (const cut of cuts) {
    const value = spans.some(([from, to]) => cut >= from && cut < to) ? 1 : 0;
    if (value === values.at(-1)) continue;
    values.push(value);
    keyTimes.push(cut);
  }
  return { values, keyTimes };
}

const numbers = (list: string | undefined) => (list ?? '').split(';').map(Number);

/** The edge and node elements of one drawing, and what its config says about colours. */
function reader(tree: SvgTree) {
  const classes = (node: SvgNode) => (tree.getAttr(node, 'class') ?? '').split(/\s+/);
  const child = (node: SvgNode, test: (child: SvgNode) => boolean) =>
    tree.children(node).find(test);
  const positive = (node: SvgNode | undefined, name: AttrName) => {
    const value = node === undefined ? Number.NaN : Number(tree.getAttr(node, name));
    return Number.isFinite(value) && value > 0 ? value : undefined;
  };
  return { classes, child, positive };
}

/** The pulses on `animate` edges, or just their plain lines when `still`. */
function drawPulses(tree: SvgTree, accent: string | undefined, still: boolean): void {
  const { classes, child, positive } = reader(tree);
  for (const group of tree.find({ tag: 'g', class: 'edge' })) {
    const dashes = child(
      group,
      (node) =>
        tree.tag(node) === 'animate' && tree.getAttr(node, 'attributeName') === 'stroke-dashoffset',
    );
    const line = child(
      group,
      (node) => tree.tag(node) === 'path' && tree.getAttr(node, 'class') === undefined,
    );
    const route = line === undefined ? undefined : parseRoute(tree.getAttr(line, 'd') ?? '');
    // Not an edge this can read: it keeps Mermaid's marching dashes.
    if (dashes === undefined || line === undefined || !route) continue;

    tree.remove(dashes);
    const dotted = classes(group).includes('edge-pattern-dotted');
    tree.setAttr(line, 'stroke-dasharray', (dotted ? DOTTED_DASH : undefined) as never);
    // Mermaid draws a dotted edge with butt caps: the group's round ones close a 2px gap.
    if (dotted) tree.setAttr(line, 'stroke-linecap', 'butt');
    if (still) continue;

    const parent = tree.parent(group);
    const fill =
      accent ??
      (parent === undefined ? undefined : tree.getAttr(parent, 'stroke')) ??
      'currentColor';
    const lap = clamp(route.length / PULSE_SPEED, PULSE_SECONDS.min, PULSE_SECONDS.max);
    const dur = round((lap * (positive(dashes, 'dur') ?? FAST_DASH_SECONDS)) / FAST_DASH_SECONDS);
    // `begin` is not on Mermaid's allow-list, so the second pulse starts half way along instead.
    for (const lead of [0, 0.5]) {
      const pulse = tree.append(
        group,
        'circle',
        attrs({
          class: PULSE_CLASS,
          'aria-hidden': 'true',
          // Where the line starts, so a pulse that cannot move sits on its edge.
          cx: route.x,
          cy: route.y,
          r: PULSE_RADIUS,
          fill,
          stroke: 'none',
          'pointer-events': 'none',
        }),
      );
      tree.append(
        pulse,
        'animateMotion',
        attrs({
          path: route.path,
          keyPoints: lead ? [lead, 1, 0, lead] : [0, 1],
          keyTimes: lead ? [0, 1 - lead, 1 - lead, 1] : [0, 1],
          calcMode: 'linear',
          dur,
          repeatCount: 'indefinite',
        }),
      );
    }
  }
}

/** The `values`, `keyTimes` and `dur` of an element's opacity `<animate>`, to give to another. */
function timingOf(tree: SvgTree, node: SvgNode) {
  const animate = tree
    .children(node)
    .find(
      (child) =>
        tree.tag(child) === 'animate' && tree.getAttr(child, 'attributeName') === 'opacity',
    );
  if (animate === undefined) return undefined;
  const dur = Number(tree.getAttr(animate, 'dur'));
  const values = numbers(tree.getAttr(animate, 'values'));
  const keyTimes = numbers(tree.getAttr(animate, 'keyTimes'));
  const sound =
    dur > 0 &&
    values.length > 0 &&
    values.length === keyTimes.length &&
    [...values, ...keyTimes].every((value) => value >= 0 && value <= 1);
  return sound ? { values, keyTimes, dur } : undefined;
}

/** Shows `node` on a loop: a discrete opacity `<animate>`. The node starts hidden. */
function blink(
  tree: SvgTree,
  node: SvgNode,
  timing: { values: readonly number[]; keyTimes: readonly number[]; dur: number },
): void {
  tree.append(
    node,
    'animate',
    attrs({
      attributeName: 'opacity',
      values: timing.values,
      keyTimes: timing.keyTimes,
      calcMode: 'discrete',
      dur: timing.dur,
      repeatCount: 'indefinite',
    }),
  );
}

/**
 * Mermaid's step dot and highlight in the accent, the highlight as a solid line, and the edge's
 * arrowhead in the highlight's colour while the highlight shows. When `still`, no dot and no
 * highlight at all.
 */
function drawSteps(tree: SvgTree, accent: string | undefined, still: boolean): void {
  const { child, positive } = reader(tree);
  if (still) {
    for (const name of ['edge-step-dot', 'edge-step-highlight']) {
      for (const moving of tree.find({ class: name })) tree.remove(moving);
    }
    return;
  }
  // An edge the author coloured (`linkStyle`) keeps its colour.
  const themed = (node: SvgNode, paint: 'fill' | 'stroke') =>
    accent !== undefined && tree.getAttr(node, paint)?.startsWith('var(');
  for (const dot of tree.find({ class: 'edge-step-dot' })) {
    if (themed(dot, 'fill')) tree.setAttr(dot, 'fill', accent as never);
  }
  for (const highlight of tree.find({ class: 'edge-step-highlight' })) {
    if (themed(highlight, 'stroke')) tree.setAttr(highlight, 'stroke', accent as never);
    const group = tree.parent(highlight);
    if (group === undefined) continue;
    // At least as wide as the edge's own line, which a thick edge (`==>`) draws at 3.5px.
    const line = child(
      group,
      (node) => tree.tag(node) === 'path' && tree.getAttr(node, 'class') === undefined,
    );
    const width = Math.max(HIGHLIGHT_WIDTH, positive(line, 'stroke-width') ?? 0);
    tree.setAttr(highlight, 'stroke-width', width as never);
    tree.setAttr(highlight, 'stroke-opacity', undefined as never);

    const colour = tree.getAttr(highlight, 'stroke');
    const timing = timingOf(tree, highlight);
    // Without a timeline the highlight is always on (a story of one step), and so is the head.
    const hidden = tree.getAttr(highlight, 'opacity') === '0';
    if (colour === undefined || (hidden && timing === undefined)) continue;
    const markers = tree.children(group).filter((node) => tree.getAttr(node, 'class') === 'marker');
    for (const marker of markers) {
      const tag = tree.tag(marker);
      if (tag !== 'path' && tag !== 'circle') continue;
      // An arrow or a circle is filled; a cross (`--x`) is two strokes.
      const paints = (name: 'fill' | 'stroke') => {
        const value = tree.getAttr(marker, name);
        return value !== undefined && value !== 'none';
      };
      const head = tree.append(
        group,
        tag,
        attrs({
          ...Object.fromEntries(GEOMETRY.map((name) => [name, tree.getAttr(marker, name)])),
          class: HEAD_CLASS,
          'aria-hidden': 'true',
          fill: paints('fill') ? colour : 'none',
          stroke: paints('stroke') ? colour : 'none',
          'stroke-width': tree.getAttr(marker, 'stroke-width'),
          opacity: timing ? 0 : undefined,
          'pointer-events': 'none',
        }),
      );
      if (timing) blink(tree, head, timing);
    }
  }
}

/** When each step edge shows its highlight, read from the `<animate>` Mermaid gave it. */
function stepSpans(tree: SvgTree): Map<string, Span[]> {
  const { classes, child } = reader(tree);
  const byEdge = new Map<string, Span[]>();
  for (const highlight of tree.find({ class: 'edge-step-highlight' })) {
    let group = tree.parent(highlight);
    while (group !== undefined && !classes(group).includes('edge')) group = tree.parent(group);
    const id = group === undefined ? undefined : tree.getAttr(group, 'data-id');
    if (id === undefined) continue;
    const animate = child(highlight, (node) => tree.tag(node) === 'animate');
    const spans: Span[] = [];
    if (animate === undefined) {
      // A story of one step: its highlight is always on.
      spans.push([0, 1]);
    } else {
      const values = numbers(tree.getAttr(animate, 'values'));
      const keyTimes = numbers(tree.getAttr(animate, 'keyTimes'));
      values.forEach((value, i) => {
        const from = keyTimes[i];
        const to = keyTimes[i + 1] ?? 1;
        if (value === 1 && from !== undefined && from >= 0 && to > from) spans.push([from, to]);
      });
    }
    byEdge.set(id, [...(byEdge.get(id) ?? []), ...spans]);
  }
  return byEdge;
}

/** The shape to light on a node or a subgraph, and the `transform` of a group around it. */
interface Outline {
  shape: SvgNode;
  transform: string | undefined;
}

/**
 * The outline of a node or a subgraph: the first shape Mermaid drew in its group. A stacked shape
 * (`st-rect`, `processes`, `docs`, `st-doc`) draws the same sheet several times, the rear one
 * first and, for the two documents, each in a group that moves it: its outline is the front sheet.
 */
function outlineOf(tree: SvgTree, group: SvgNode): Outline | undefined {
  const isShape = (node: SvgNode) => OUTLINE_TAGS.has(tree.tag(node)!);
  const direct = (node: SvgNode): Outline | undefined =>
    isShape(node) ? { shape: node, transform: undefined } : undefined;
  const wrapped = (node: SvgNode): Outline | undefined => {
    const inner = tree.tag(node) === 'g' ? tree.children(node) : [];
    return inner.length === 1 && isShape(inner[0]!)
      ? { shape: inner[0]!, transform: tree.getAttr(node, 'transform') }
      : undefined;
  };
  const children = tree.children(group);
  // A shape of the group's own first: a group of one shape may be something else, such as an icon.
  for (const read of [direct, wrapped]) {
    const start = children.findIndex((node) => read(node) !== undefined);
    if (start === -1) continue;
    let outline = read(children[start]!)!;
    const sameSheet = (other: Outline) =>
      tree.tag(other.shape) === tree.tag(outline.shape) &&
      FORM.every((name) => tree.getAttr(other.shape, name) === tree.getAttr(outline.shape, name));
    for (const node of children.slice(start + 1)) {
      const next = read(node);
      if (next === undefined || !sameSheet(next)) break;
      outline = next;
    }
    return outline;
  }
  return undefined;
}

/** The lights on the nodes the step edges join, in step with Mermaid's own loop. */
function drawLights(
  tree: SvgTree,
  ends: ReadonlyMap<string, readonly [string, string]>,
  colours: { accent: string | undefined; critical: string | undefined },
): void {
  const { classes, child, positive } = reader(tree);
  const dot = tree.find({ class: 'edge-step-dot' })[0];
  const dur = positive(
    dot === undefined ? undefined : child(dot, (node) => tree.tag(node) === 'animateMotion'),
    'dur',
  );
  if (dur === undefined) return;

  const lit = new Map<string, Span[]>();
  const light = (id: string, span: Span) => lit.set(id, [...(lit.get(id) ?? []), span]);
  for (const [edge, spans] of stepSpans(tree)) {
    const [source, target] = ends.get(edge) ?? [];
    if (source === undefined || target === undefined) continue;
    for (const [from, to] of spans) {
      light(source, [from, to]);
      light(target, [(from + to) / 2, to]);
    }
  }
  if (lit.size === 0) return;

  // A subgraph an edge points at lights too. A node of the same id wins.
  const places = new Map<string, SvgNode>();
  for (const name of ['cluster', 'node']) {
    for (const group of tree.find({ tag: 'g', class: name })) {
      const id = tree.getAttr(group, 'data-id');
      if (id !== undefined) places.set(id, group);
    }
  }

  for (const [id, spans] of lit) {
    const group = places.get(id);
    const found = group === undefined ? undefined : outlineOf(tree, group);
    if (group === undefined || found === undefined) continue;
    const outline = found.shape;
    const tag = tree.tag(outline)!;
    const failed = classes(group).includes('fail');
    const colour = (failed ? colours.critical : undefined) ?? colours.accent;
    // Without a colour of the palette's, the outline's own, and no tint.
    const stroke = colour ?? tree.getAttr(outline, 'stroke');
    if (stroke === undefined) continue;
    const { values, keyTimes } = litTimeline(spans);
    if (!values.includes(1)) continue;
    const always = values.length === 1;
    const lightGroup = tree.append(
      group,
      'g',
      attrs({
        class: LIT_CLASS,
        'aria-hidden': 'true',
        transform: found.transform,
        opacity: always ? undefined : 0,
        'pointer-events': 'none',
      }),
    );
    const geometry = Object.fromEntries(
      GEOMETRY.map((name) => [name, tree.getAttr(outline, name)]),
    );
    // The ring: a wide stroke, half of it outside the node, at a flat opacity.
    tree.append(
      lightGroup,
      tag,
      attrs({
        ...geometry,
        fill: 'none',
        stroke,
        'stroke-width': LIT.ring,
        'stroke-opacity': LIT.ringOpacity,
        'stroke-linejoin': 'round',
      }),
    );
    // The outline, solid, over a tint of the node.
    tree.append(
      lightGroup,
      tag,
      attrs({
        ...geometry,
        fill: colour ?? 'none',
        'fill-opacity': colour ? LIT.tint : undefined,
        stroke,
        'stroke-width': LIT.outline,
      }),
    );
    if (!always) blink(tree, lightGroup, { values, keyTimes, dur });
  }
}

/** Each drawn edge's source and target ids, from the flowchart's layout. */
function edgeEnds(layout: unknown): Map<string, readonly [string, string]> {
  const edges = (layout as { flow?: { graph?: { edges?: unknown } } } | null | undefined)?.flow
    ?.graph?.edges;
  const ends = new Map<string, readonly [string, string]>();
  if (!Array.isArray(edges)) return ends;
  for (const edge of edges as ({ id?: unknown; source?: unknown; target?: unknown } | null)[]) {
    if (
      edge &&
      typeof edge.id === 'string' &&
      typeof edge.source === 'string' &&
      typeof edge.target === 'string'
    ) {
      ends.set(edge.id, [edge.source, edge.target]);
    }
  }
  return ends;
}

const ENDS = 'ends';

/** The hooks themselves. They do nothing to a diagram that is not a flowchart. */
export function motionHooks(options: MotionOptions): ExtensionPlugin {
  return {
    kind: 'extension',
    id: 'astro-mermaid-kit-motion',
    postLayout(laidOut, ctx) {
      if (ctx.diagram === FLOWCHART) ctx.state[ENDS] = edgeEnds(laidOut.layout);
      return laidOut;
    },
    postRender(tree, ctx) {
      if (ctx.diagram !== FLOWCHART) return;
      const still = options.reducedMotion();
      // The kit sets both from its palette: `accent` and `criticalBorder`.
      const vars = ((ctx.config as { themeVariables?: unknown }).themeVariables ?? {}) as Record<
        string,
        unknown
      >;
      const accent = hex(vars.nodeBorder) ?? hex(vars.primaryBorderColor);
      drawSteps(tree, accent, still);
      drawPulses(tree, accent, still);
      const ends = ctx.state[ENDS];
      if (!still && ends instanceof Map) {
        drawLights(tree, ends as Map<string, readonly [string, string]>, {
          accent,
          critical: hex(vars.critBorderColor),
        });
      }
    },
  };
}

/**
 * The extension to register with Mermaid. Its hooks run only for a flowchart with an `animate`
 * or `step` edge, so every other diagram is drawn exactly as without it.
 */
export function motionExtension(options: MotionOptions): LazyExtension {
  const hooks = motionHooks(options);
  return {
    id: hooks.id,
    needs: (parse, request) =>
      request.format === 'svg' && request.diagram === FLOWCHART && hasMotion(parse.model),
    load: () => Promise.resolve(hooks),
  };
}
