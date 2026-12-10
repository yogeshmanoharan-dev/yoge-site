import { getCollection, type CollectionEntry } from 'astro:content';
import { z } from 'zod';
import { safeExternalUrl } from './redirect';
import type { listContent } from '../db/queries/public';

export const statusLabels = {
  idea: 'Idea',
  researching: 'Researching',
  in_development: 'In development',
  prototype: 'Prototype',
  live: 'Live',
  paused: 'Paused',
} as const;
export const statusInput = z.enum([
  'idea',
  'researching',
  'in_development',
  'prototype',
  'live',
  'paused',
]);
export const slugInput = z
  .string()
  .max(160)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const typeLabels = {
  article: 'Article',
  article_external: 'External article',
  video: 'Video',
  short: 'Short',
  post: 'Post',
  podcast: 'Podcast',
} as const;
export type Article = CollectionEntry<'articles'>;
export async function publicArticles() {
  const entries = await getCollection(
    'articles',
    ({ data }) =>
      data.visibility === 'published' ||
      (data.visibility === 'preview' && __YOGE_ENV__ !== 'production'),
  );
  return entries.sort(
    (a, b) => b.data.published.valueOf() - a.data.published.valueOf() || a.id.localeCompare(b.id),
  );
}
export type ReadingItem = {
  title: string;
  description?: string | null;
  href: string;
  type: keyof typeof typeLabels;
  platform: string;
  date?: string | null;
  featured: boolean;
};
export function readingItems(
  articles: Article[],
  external: Awaited<ReturnType<typeof listContent>>,
): ReadingItem[] {
  return [
    ...articles.map((a): ReadingItem => ({
      title: a.data.title,
      description: a.data.description,
      href: '/articles/' + a.id,
      type: 'article',
      platform: 'Yoge',
      date: a.data.published.toISOString(),
      featured: false,
    })),
    ...external
      .filter((item) => safeExternalUrl(item.url))
      .map((item): ReadingItem => ({
        title: item.title,
        description: item.description,
        href: '/r/content/' + encodeURIComponent(item.id),
        type: item.type,
        platform: item.platform,
        date: item.publishedAt,
        featured: item.isFeatured,
      })),
  ].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.title.localeCompare(b.title));
}
export function displayDate(iso: string | Date, monthOnly = false) {
  const date = new Date(typeof iso === 'string' && iso.length === 7 ? iso + '-01' : iso);
  return new Intl.DateTimeFormat('en-GB', {
    year: 'numeric',
    month: 'long',
    ...(monthOnly ? {} : { day: 'numeric' }),
    timeZone: 'UTC',
  }).format(date);
}
export function sizeLabel(bytes: number) {
  if (bytes < 1024) return bytes + ' B';
  return bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.round(bytes / 1024) + ' KB';
}
export function escapeXml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}
