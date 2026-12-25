// Palette types. Every colour is a hex string: Mermaid's colour engine (khroma)
// cannot parse oklch() or CSS custom properties.

export type Mode = 'light' | 'dark';

/**
 * One mode's colours. Every value is a hex colour: Mermaid's colour engine
 * (khroma) cannot parse `oklch()` or CSS custom properties.
 */
export interface MermaidPalette {
  /** The page behind the diagrams: pie slice strokes, git and tag label backgrounds. */
  page: string;
  /** Labels, node text, titles and Gantt task text. */
  text: string;
  /** Arrows and edges. */
  line: string;
  /** Node fill: flowchart nodes, sequence actors, classes, Gantt tasks. */
  node: string;
  /** Accent border on nodes, subgraphs and Gantt tasks. */
  accent: string;
  /** Mermaid's secondary fill and border; also the active Gantt task fill. */
  secondary: string;
  secondaryBorder: string;
  /** Mermaid's tertiary fill and border. */
  tertiary: string;
  tertiaryBorder: string;
  /** Background behind edge labels. */
  edgeLabel: string;
  /** Subgraph and cluster fill. */
  cluster: string;
  /**
   * Subgraph title text, on `cluster`. Page CSS only (through the
   * `--mermaid-cluster-title` variable): it is often a darker `accent`, since
   * small uppercase titles need 4.5:1 contrast with the subgraph fill.
   */
  clusterTitle: string;
  /** Gantt section bands, which alternate. */
  band: string;
  bandAlt: string;
  /** Gantt grid lines. */
  grid: string;
  /** Gantt done tasks. */
  done: string;
  doneBorder: string;
  /** Border of active Gantt tasks (their fill is `secondary`). */
  activeBorder: string;
  /** Gantt critical tasks. */
  critical: string;
  criticalBorder: string;
  /** Gantt excluded days, such as weekends. */
  excluded: string;
  /** Gantt "today" line. */
  today: string;
  /** Note fill in sequence, state and class diagrams. */
  note: string;
  /** ER attribute rows, which alternate. */
  rowOdd: string;
  rowEven: string;
  /** Eight distinct hues for pie slices, git branches and xychart plots. */
  series: readonly string[];
  /** Text drawn on a series colour: pie slice labels, git branch labels. */
  onSeries: string;
}

/** Light and dark colours for one palette. */
export interface PalettePair {
  light: MermaidPalette;
  dark: MermaidPalette;
}

export type PresetName = 'neutral' | 'rose-teal';

/** A preset name, or a preset (default `neutral`) with per-role overrides. */
export type PaletteOption =
  | PresetName
  | {
      preset?: PresetName;
      light?: Partial<MermaidPalette>;
      dark?: Partial<MermaidPalette>;
    };
