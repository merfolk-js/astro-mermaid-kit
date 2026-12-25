import { fileURLToPath } from 'node:url';
import type {
  Custom,
  MdastContent,
  MdastPluginDefinition,
  MdastPluginEntry,
  MdastPluginInstance,
  MdastVisitorContext,
  PluginFactoryContext,
} from 'satteri';
import { parseFenceMeta, planFence } from '../fence-meta.js';
import { buildFigure } from '../figure.js';
import {
  adapterOptions,
  figureOptions,
  invalidFenceError,
  isDiagramFence,
  lineInFile,
  slotsFor,
  warnInvalid,
} from './shared.js';
import type { AdapterInput, InvalidFenceInfo, ResolvedAdapterInput } from './shared.js';

export { SOURCE_COPY_META } from './shared.js';
export type { AdapterInput, AdapterOptions, InvalidFenceInfo } from './shared.js';

/** Sätteri's `code` node. */
type Code = Parameters<NonNullable<MdastPluginInstance['code']>>[0];

/**
 * The Sätteri Markdown plugin: turns each ```mermaid fence, or a fence in another of `langs`,
 * into the kit's figure. A fence with `code` after its language stays a code block, and with
 * `fences: 'marked'` so does every fence without `diagram`. Registered
 * as a factory so validation can name the file being compiled.
 */
export function satteriMermaid(
  options: AdapterInput | ResolvedAdapterInput = {},
): MdastPluginEntry {
  const o = adapterOptions(options, 'satteriMermaid');
  const { validate, isValid } = o;
  const figure = figureOptions(o);
  const slots = slotsFor(o.sourceView);
  const onInvalid = o.onInvalid ?? warnInvalid;

  /**
   * The meta to draw the fence with, without `code` and `diagram`, or undefined for a fence that
   * is not drawn. One in `langs` that is left as code loses those words here, so the highlighter
   * does not read them.
   */
  const metaToDraw = (node: Readonly<Code>, ctx: MdastVisitorContext): string | undefined => {
    if (!isDiagramFence(node, o.langs)) return undefined;
    const plan = planFence(node.meta, o.fences);
    if (plan.draw) return plan.meta;
    if (plan.changed) ctx.setField(node, 'meta', plan.meta);
    return undefined;
  };

  const replace = (node: Readonly<Code>, meta: string, ctx: MdastVisitorContext): void => {
    const nodes = buildFigure(node.value, figure, slots, parseFenceMeta(meta));
    ctx.replaceNode(node, nodes as Custom[] as MdastContent[]);
  };

  return ({ fileURL, source }: PluginFactoryContext): MdastPluginDefinition => {
    if (validate === false || isValid === undefined) {
      return {
        name: 'astro-mermaid-kit',
        code(node, ctx) {
          const meta = metaToDraw(node, ctx);
          if (meta !== undefined) replace(node, meta, ctx);
        },
      };
    }
    const file = fileURL ? fileURLToPath(fileURL) : undefined;
    return {
      name: 'astro-mermaid-kit',
      options: { position: true },
      async code(node, ctx) {
        const meta = metaToDraw(node, ctx);
        if (meta === undefined) return;
        if (await isValid(node.value)) {
          replace(node, meta, ctx);
          return;
        }
        const info: InvalidFenceInfo = {};
        if (file !== undefined) info.file = file;
        const line = node.position?.start.line;
        if (line !== undefined) {
          info.line = file !== undefined ? lineInFile(file, source, line) : line;
        }
        if (validate.onInvalid === 'error') throw invalidFenceError(info);
        onInvalid(info);
      },
    };
  };
}
