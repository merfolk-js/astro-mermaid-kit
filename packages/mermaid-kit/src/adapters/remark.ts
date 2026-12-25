import type { Code, Parent, Root } from 'mdast';
import { parseFenceMeta } from '../fence-meta.js';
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

/**
 * The transformer `remarkMermaid` returns: unified's `Transformer<Root>` in the parts the
 * plugin uses, written out so the published types need no `unified` or `vfile`.
 */
export type RemarkMermaidTransformer = (
  tree: Root,
  file: { path?: string; value?: unknown },
  ...rest: unknown[]
) => Promise<void>;

interface Fence {
  parent: Parent;
  code: Code;
}

/** Every diagram fence under `node`, with the parent that holds it, in document order. */
function collect(node: Root | Parent, langs: readonly string[], found: Fence[] = []): Fence[] {
  for (const child of node.children) {
    if (child.type === 'code') {
      if (isDiagramFence(child, langs)) found.push({ parent: node, code: child });
    } else if ('children' in child) {
      collect(child as Parent, langs, found);
    }
  }
  return found;
}

/**
 * The remark plugin: turns each ```mermaid fence, or a fence in another of `langs`, into the
 * kit's figure. The transformer is
 * async, to ask `isValid` about each fence when `validate` is on.
 */
export function remarkMermaid(
  options: AdapterInput | ResolvedAdapterInput = {},
): RemarkMermaidTransformer {
  const o = adapterOptions(options, 'remarkMermaid');
  const { validate, isValid } = o;
  const figure = figureOptions(o);
  const onInvalid = o.onInvalid ?? warnInvalid;

  return async (tree, file) => {
    const found = collect(tree, o.langs);
    const keep: boolean[] = [];
    // One at a time: each check can load mermaid.js's parser for the diagram's type.
    for (const { code } of found) {
      if (validate === false || isValid === undefined || (await isValid(code.value))) {
        keep.push(true);
        continue;
      }
      keep.push(false);
      const info: InvalidFenceInfo = {};
      if (file.path) info.file = file.path;
      const line = code.position?.start.line;
      if (line !== undefined) {
        info.line = file.path ? lineInFile(file.path, String(file.value ?? ''), line) : line;
      }
      if (validate.onInvalid === 'error') throw invalidFenceError(info);
      onInvalid(info);
    }
    // Last first, so a replacement never moves a node still to be handled.
    for (let i = found.length - 1; i >= 0; i--) {
      if (!keep[i]) continue;
      const { parent, code } = found[i]!;
      const nodes = buildFigure(
        code.value,
        figure,
        slotsFor(o.sourceView),
        parseFenceMeta(code.meta),
      );
      parent.children.splice(parent.children.indexOf(code), 1, ...(nodes as never[]));
    }
  };
}
