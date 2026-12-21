import { describe, expect, it } from 'vitest';
import { accessibleText, diagramMeta, diagramName, spokenText } from './diagram-meta.js';

describe('diagramMeta', () => {
  it('resolves a mindmap', () => {
    expect(diagramMeta('mindmap\n  root')).toEqual({
      label: 'mindmap',
      docUrl: 'https://mermaid.js.org/syntax/mindmap.html',
      article: 'A',
      labelArticle: 'A',
      before: '',
      keyword: 'mindmap',
      after: '',
    });
  });

  it('resolves a sequence diagram', () => {
    expect(diagramMeta('sequenceDiagram\n  A->>B: hi')).toEqual({
      label: 'sequence diagram',
      docUrl: 'https://mermaid.js.org/syntax/sequenceDiagram.html',
      article: 'A',
      labelArticle: 'A',
      before: '',
      keyword: 'sequenceDiagram',
      after: '',
    });
  });

  it('keeps the exact keyword and adds descriptive words around it', () => {
    expect(diagramMeta('kanban\n  todo')).toMatchObject({
      label: 'kanban board',
      keyword: 'kanban',
      after: ' board',
    });
    expect(diagramMeta('journey\n  title J')).toMatchObject({
      before: 'user ',
      keyword: 'journey',
    });
  });

  it('uses "An" before a vowel sound', () => {
    expect(diagramMeta('erDiagram\n  A ||--o{ B : x').article).toBe('An');
    expect(diagramMeta('journey\n  title J').article).toBe('A');
  });

  it('knows the types Mermaid 13 added to its own package', () => {
    expect(diagramMeta('venn\n  set A')).toMatchObject({
      label: 'Venn diagram',
      docUrl: 'https://mermaid.js.org/syntax/venn.html',
      article: 'A',
      keyword: 'venn',
      after: ' diagram',
    });
    // The part before the first `-` is the key, so every railroad grammar is one entry.
    expect(diagramMeta('railroad-ebnf\n  a = "b" ;')).toMatchObject({
      label: 'railroad diagram',
      docUrl: 'https://mermaid.js.org/syntax/railroad.html',
      keyword: 'railroad-ebnf',
    });
    expect(diagramMeta('treeView-beta\n  "a"')).toMatchObject({
      label: 'tree view',
      docUrl: 'https://mermaid.js.org/syntax/treeView.html',
      keyword: 'treeView-beta',
    });
    // "A use case", not "An": the first letter misleads.
    expect(diagramMeta('usecase\n  actor A')).toMatchObject({ article: 'A', labelArticle: 'A' });
    expect(diagramMeta('yaml\n  a: 1').docUrl).toBe('https://mermaid.js.org/syntax/json.html');
    expect(diagramMeta('wardley\n  title T')).toMatchObject({
      label: 'Wardley map',
      after: ' map',
    });
  });

  it('has no keyword for an unknown type', () => {
    expect(diagramMeta('madeUp\n  x')).toMatchObject({ label: 'diagram', keyword: '' });
  });

  it('handles empty and comment-only source, and CRLF', () => {
    expect(diagramMeta('').label).toBe('diagram');
    expect(diagramMeta('%% just a comment').label).toBe('diagram');
    expect(diagramMeta('flowchart LR\r\n  A-->B').keyword).toBe('flowchart');
  });

  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty'])(
    'gives the unknown meta for a fence starting with %s',
    (name) => {
      expect(diagramMeta(`${name}\n  x`)).toEqual(diagramMeta('madeUp\n  x'));
    },
  );

  it('skips a leading YAML frontmatter block', () => {
    expect(diagramMeta('---\ntitle: X\n---\nflowchart LR\n  A-->B').keyword).toBe('flowchart');
    expect(
      diagramMeta('\n---\r\ntitle: X\r\nconfig:\r\n  theme: base\r\n---\r\nkanban\r\n  todo')
        .keyword,
    ).toBe('kanban');
  });

  it('gives the unknown meta for an unterminated frontmatter block', () => {
    expect(() => diagramMeta('---\ntitle: X\nflowchart LR\n  A-->B')).not.toThrow();
    expect(diagramMeta('---\ntitle: X\nflowchart LR\n  A-->B')).toEqual(diagramMeta('madeUp'));
  });
});

describe('accessibleText', () => {
  it('reads accTitle and accDescr', () => {
    expect(
      accessibleText('flowchart LR\n  accTitle: Login flow\n  accDescr: User signs in\n  A-->B'),
    ).toBe('Login flow. User signs in');
    expect(accessibleText('flowchart LR\n  accTitle: Login flow\n  A-->B')).toBe('Login flow');
    expect(
      accessibleText('flowchart LR\n  accDescr {\n    Two lines\n    of text\n  }\n  A-->B'),
    ).toBe('Two lines of text');
    expect(accessibleText('flowchart LR\n  A-->B')).toBeUndefined();
  });

  it('reads accTitle with a frontmatter block present', () => {
    expect(
      accessibleText('---\ntitle: X\n---\nflowchart LR\n  accTitle: Login flow\n  A-->B'),
    ).toBe('Login flow');
  });
});

describe('spokenText', () => {
  it.each([
    ['sequenceDiagram\n  A->>B: hi', 'A sequence diagram'],
    ['xychart-beta\n  bar [1, 2]', 'An XY chart'],
    ['xychart\n  bar [1, 2]', 'An XY chart'],
    ['journey\n  title x', 'A user journey'],
    ['kanban\n  todo', 'A kanban board'],
    ['erDiagram\n  A ||--o{ B : has', 'An entity-relationship diagram'],
    ['flowchart LR', 'A flowchart'],
    ['madeUp', 'A diagram'],
  ])('names %j as %j', (source, text) => {
    expect(spokenText(diagramMeta(source))).toBe(text);
  });
});

describe('diagramName', () => {
  it('is the type, capitalised, when there is no written caption', () => {
    expect(diagramName('sequence diagram')).toBe('Sequence diagram');
    expect(diagramName('XY chart', '  ')).toBe('XY chart');
  });

  it('puts the written caption first, then the type', () => {
    expect(diagramName('sequence diagram', 'Login flow')).toBe('Login flow, sequence diagram');
    expect(diagramName('Gantt chart', '  Release \n plan ')).toBe('Release plan, Gantt chart');
  });

  it('does not double punctuation after the caption', () => {
    expect(diagramName('flowchart', 'Is it done?')).toBe('Is it done? Flowchart');
    expect(diagramName('flowchart', 'Sign-in.')).toBe('Sign-in. Flowchart');
    expect(diagramName('flowchart', 'Steps:')).toBe('Steps, flowchart');
    expect(diagramName('flowchart', 'Steps ;:,')).toBe('Steps, flowchart');
  });

  it('takes linear time on long runs of commas', () => {
    const start = performance.now();
    expect(diagramName('flowchart', `a${',;'.repeat(100_000)}x`)).toBe(
      `a${',;'.repeat(100_000)}x, flowchart`,
    );
    expect(diagramName('flowchart', ','.repeat(200_000))).toBe(', flowchart');
    expect(performance.now() - start).toBeLessThan(200);
  });
});
