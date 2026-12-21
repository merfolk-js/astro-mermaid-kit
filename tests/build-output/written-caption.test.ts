import { describe, expect, it } from 'vitest';
import { FIXTURES, page, parse } from './fixtures.js';

/** A caption paragraph as HTML, without the classes a fixture adds (Starlight's `not-content`). */
const html = (caption: Element): string => caption.innerHTML.replace(/\s+/g, ' ');

const LINK = 'target="_blank" rel="noreferrer noopener"';
const FLOWCHART =
  `A <a href="https://mermaid.js.org/syntax/flowchart.html" ${LINK}><code>flowchart</code></a>` +
  ` in <a href="https://mermaid.js.org/intro/" ${LINK}>Mermaid</a>`;
const type = (generated: string) => `<span class="mermaid-caption-type">${generated}</span>`;
const text = (written: string) => `<span class="mermaid-caption-text">${written}</span>`;
const separator = (value: string) => `<span class="mermaid-caption-separator">${value}</span>`;

describe.each(FIXTURES)('written captions on $name', (fixture) => {
  const doc = parse(page(fixture, 'written-caption'));
  const captions = (id: string) => [...doc.querySelectorAll(`#${id} p.mermaid-caption`)];

  it('joins the written caption and the generated one, each in its own span', () => {
    const [plain] = captions('markdown');
    expect(html(plain!)).toBe(text('Login flow') + separator('. ') + type(FLOWCHART));
    expect(plain!.textContent).toBe('Login flow. A flowchart in Mermaid');
  });

  it('reads the caption as inline Markdown, and keeps HTML in it as text', () => {
    const rich = captions('markdown')[1]!;
    const written = rich.querySelector('.mermaid-caption-text')!;
    expect(written.innerHTML).toBe(
      'From the <a href="/specs/auth">auth spec</a>, a <strong>draft</strong> with ' +
        '<em>open</em> <code>TODO</code> items &amp; &lt;b&gt;no&lt;/b&gt; HTML',
    );
    expect(written.querySelector('b')).toBeNull();
  });

  it("drops the separator's full stop after a caption that ends in punctuation", () => {
    expect(captions('markdown')[2]!.textContent).toBe('Is it done? A sequenceDiagram in Mermaid');
  });

  it('keeps the generated caption, unwrapped, on a fence without one', () => {
    const generated = captions('markdown')[3]!;
    expect(html(generated)).toBe(FLOWCHART);
  });

  it('gives <MermaidDiagram> the same captions from its caption prop', () => {
    expect(captions('component').map(html)).toEqual(captions('markdown').map(html));
    expect(captions('component')).toHaveLength(4);
    for (const caption of captions('component')) {
      expect(caption.classList.contains('not-content')).toBe(fixture.starlight);
    }
  });

  it("puts the caption slot's HTML in place of the string", () => {
    const [caption] = captions('slot');
    expect(caption!.querySelector('.mermaid-caption-text')!.innerHTML).toBe(
      'Any <abbr title="HyperText Markup Language">HTML</abbr>, with a ' +
        '<a href="/specs/auth" class="spec">link</a>',
    );
    expect(caption!.textContent).toBe('Any HTML, with a link. A flowchart in Mermaid');
  });

  it('shows no caption with caption={false}, slot or not', () => {
    expect(doc.querySelector('#off .mermaid-figure')).not.toBeNull();
    expect(captions('off')).toHaveLength(0);
    expect(doc.getElementById('off')!.textContent).not.toContain('Not shown');
  });

  it('names each diagram after its written caption and its type, for the runtime', () => {
    const names = (id: string) =>
      [...doc.querySelectorAll(`#${id} pre.mermaid`)].map((pre) => pre.getAttribute('data-name'));
    const expected = [
      'Login flow, flowchart',
      'From the auth spec, a draft with open TODO items & <b>no</b> HTML, flowchart',
      'Is it done? Sequence diagram',
      'Flowchart',
    ];
    expect(names('markdown')).toEqual(expected);
    expect(names('component')).toEqual(expected);
    expect(names('slot')).toEqual(['Any HTML, with a link, flowchart']);
    expect(names('off')).toEqual(['Flowchart']);
  });

  it('leaves the Enlarge label named after the diagram type', () => {
    for (const button of doc.querySelectorAll('.mermaid-enlarge')) {
      expect(button.getAttribute('aria-label')).toMatch(/^Enlarge (flowchart|sequence diagram)$/);
    }
  });
});
