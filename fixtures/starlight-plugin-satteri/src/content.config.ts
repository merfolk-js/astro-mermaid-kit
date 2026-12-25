import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { docsSchema } from '@astrojs/starlight/schema';

// Every fixture builds the same pages, from one copy in fixtures/shared/content.
export const collections = {
  docs: defineCollection({
    loader: glob({ base: '../shared/content', pattern: '*.md' }),
    schema: docsSchema(),
  }),
};
