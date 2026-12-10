import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const articles = defineCollection({
  loader: glob({
    pattern: process.env.CLOUDFLARE_ENV === 'production' ? ['**/*.mdx', '!preview/**'] : '**/*.mdx',
    base: './src/content/articles',
    generateId: ({ entry }) => entry.replace(/^preview\//, '').replace(/\.mdx$/, ''),
  }),
  schema: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    published: z.coerce.date(),
    updated: z.coerce.date().optional(),
    canonical: z.url({ protocol: /^https$/ }).optional(),
    visibility: z.enum(['draft', 'preview', 'published']).default('draft'),
  }),
});
export const collections = { articles };
