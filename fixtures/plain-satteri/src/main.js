import { start } from '@merfolk-js/astro-mermaid-kit/client';
import '@merfolk-js/astro-mermaid-kit/styles.css';
import { kit } from './kit.js';

const runtime = start(kit.clientConfig);

document.querySelector('#toggle').addEventListener('click', () => {
  document.documentElement.classList.toggle('dark');
});

// Client-side navigation at its smallest: the other page's content, without a reload.
document.querySelector('#swap').addEventListener('click', async () => {
  const response = await fetch('/sequence-diagram/');
  const next = new DOMParser().parseFromString(await response.text(), 'text/html');
  document.querySelector('main').replaceWith(next.querySelector('main'));
  await runtime.refresh();
});
