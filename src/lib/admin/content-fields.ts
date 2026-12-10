import { z } from 'zod';
import { platforms } from '../../db/schema';
import { brand } from '../brand';
import { safeExternalUrl, safeResourcePath } from '../redirect';
import { resourceFiles } from './resources';

export const heroHeadlines = [
  'AI, tested and explained.',
  brand.heroHeadline,
  'Building AI-powered products & sharing AI-driven content.',
] as const;

export const sectionTables = {
  'social-links': 'social_links',
  projects: 'projects',
  'project-updates': 'project_updates',
  content: 'content_items',
  resources: 'resources',
  now: 'now_entries',
  'kind-words': 'testimonials',
} as const;
export type RecordSection = keyof typeof sectionTables;
export type ContentSection = RecordSection | 'settings';
export const contentSections = [...Object.keys(sectionTables), 'settings'] as ContentSection[];
export type ContentRow = Record<string, string | number | null>;
export const recordId = z.uuid({ error: 'This record could not be identified.' });
const required = (max: number) => z.string().trim().min(1, 'Enter a value.').max(max);
const text = (max: number) => z.string().trim().max(max).default('');
const nullable = (max: number) => text(max).transform((v) => v || null);
const checkbox = z
  .enum(['on', '1', 'true', '', '0', 'false'])
  .optional()
  .transform((v) => (v === 'on' || v === '1' || v === 'true' ? 1 : 0));
const order = z.coerce.number().int().min(0).max(1_000_000).default(0);
const publication = { is_published: checkbox, sort_order: order };
const optionalUrl = text(2048)
  .refine((s) => !s || safeExternalUrl(s), 'Enter an HTTPS URL.')
  .transform((s) => s || null);
const date = z
  .union([z.iso.date({ error: 'Enter a valid date.' }), z.literal('')])
  .optional()
  .transform((s) => s || null);
const imagePath = text(500)
  .refine(
    (s) => !s || (s.startsWith('/') && !!safeResourcePath('/resources' + s)),
    'Enter a local image path, starting with /.',
  )
  .transform((s) => s || null);
const slug = text(120).refine(
  (s) => !s || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s),
  'Use lowercase letters, numbers and hyphens.',
);

export function slugFromTitle(title: string) {
  return title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 120)
    .replace(/^-+|-+$/g, '');
}
function list(separator: RegExp) {
  return text(6000)
    .transform((s) =>
      s
        .split(separator)
        .map((v) => v.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.string().max(240)).max(50))
    .transform((items) => JSON.stringify(items));
}
function fillSlug<T extends { slug: string; title: string }>(row: T, ctx: z.RefinementCtx) {
  const value = row.slug || slugFromTitle(row.title);
  if (!value) ctx.addIssue({ code: 'custom', path: ['slug'], message: 'Enter a URL slug.' });
  return { ...row, slug: value };
}
const social = z
  .object({
    ...publication,
    platform: z.enum(platforms),
    label: required(100),
    handle: nullable(160),
    url: text(2048),
    is_primary: checkbox,
    show_on_links_page: checkbox,
  })
  .superRefine((row, ctx) => {
    if ((row.url || row.is_published) && !safeExternalUrl(row.url, row.platform))
      ctx.addIssue({
        code: 'custom',
        path: ['url'],
        message: 'Enter a valid HTTPS URL for this platform.',
      });
  });
const project = z
  .object({
    ...publication,
    title: required(180),
    slug,
    tagline: required(300),
    summary: required(12000),
    problem: nullable(16000),
    approach: nullable(16000),
    status: z.enum(['idea', 'researching', 'in_development', 'prototype', 'live', 'paused']),
    stack: list(/,|\n/),
    ai_assistance_note: nullable(3000),
    repo_url: optionalUrl,
    demo_url: optionalUrl,
    cover_image: imagePath,
    is_featured: checkbox,
    started_at: date,
  })
  .transform(fillSlug);
const update = z.object({
  ...publication,
  project_id: recordId,
  title: required(180),
  body_md: required(32000),
});
const content = z.object({
  ...publication,
  type: z.enum(['video', 'short', 'article_external', 'post', 'podcast']),
  platform: required(100),
  title: required(200),
  description: nullable(6000),
  url: required(2048).refine((s) => !!safeExternalUrl(s), 'Enter an HTTPS URL.'),
  thumbnail_url: optionalUrl,
  published_at: date,
  is_featured: checkbox,
});
function resource(files: Readonly<Record<string, number>>) {
  return z
    .object({
      ...publication,
      slug,
      title: required(180),
      description: required(12000),
      audience: nullable(4000),
      what_inside: list(/\n/),
      format: required(60),
      version: required(60),
      preview_image: imagePath,
      related_url: optionalUrl,
      file_path: required(2048)
        .transform((s) => safeResourcePath(s) ?? '')
        .refine((s) => Object.hasOwn(files, s), 'Select a file included in this deployment.'),
    })
    .transform(fillSlug)
    .transform((r) => ({ ...r, file_size_bytes: files[r.file_path]! }));
}
const now = z.object({
  ...publication,
  month: z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/, 'Enter a month in YYYY-MM format.'),
  body_md: required(32000),
});
const testimony = z
  .object({
    ...publication,
    quote: required(8000),
    author_name: required(150),
    author_context: nullable(300),
    source_platform: z.enum(['fiverr', 'upwork', 'other']),
    source_url: optionalUrl,
    permission_confirmed: checkbox,
  })
  .superRefine((r, ctx) => {
    if ((r.source_url || r.is_published) && !safeExternalUrl(r.source_url ?? '', r.source_platform))
      ctx.addIssue({
        code: 'custom',
        path: ['source_url'],
        message: 'Enter the HTTPS source URL for this review.',
      });
    if (r.is_published && !r.permission_confirmed)
      ctx.addIssue({
        code: 'custom',
        path: ['permission_confirmed'],
        message: 'Confirm permission before publishing.',
      });
  });

const placeholders = /TODO\s*\(\s*yoge\s*\)|DEMO\s*[—–-]/i;
export const settingsSchema = z
  .object({
    hero_headline: z.enum(heroHeadlines),
    hero_eyebrow: required(180),
    hero_subline: required(1500),
    about_short: required(12000),
    primary_cta: required(100),
    secondary_cta: required(100),
    availability_note: text(1000),
    seo_title: required(160),
    seo_description: required(500),
    newsletter_emails_enabled: checkbox,
    kind_words_enabled: checkbox,
  })
  .superRefine((r, ctx) => {
    for (const [field, v] of Object.entries(r))
      if (typeof v === 'string' && placeholders.test(v))
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: 'Replace the placeholder before saving.',
        });
  });

export function parseRecord(section: RecordSection, input: unknown, files = resourceFiles) {
  const schemas = {
    'social-links': social,
    projects: project,
    'project-updates': update,
    content,
    resources: resource(files),
    now,
    'kind-words': testimony,
  };
  return schemas[section]
    .superRefine((r, ctx) => {
      if (!r.is_published) return;
      for (const [field, v] of Object.entries(r))
        if (typeof v === 'string' && placeholders.test(v))
          ctx.addIssue({
            code: 'custom',
            path: [field],
            message: 'Replace the placeholder before publishing.',
          });
    })
    .safeParse(input);
}
