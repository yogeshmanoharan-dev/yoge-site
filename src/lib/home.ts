import { getDb } from '../db/client';
import { listSocialLinks } from '../db/queries/public';
import { siteSettings } from '../db/schema';
import { brand } from './brand';
import { safeExternalUrl } from './redirect';
import { z } from 'zod';

const optionalText = z.string().trim().min(1).optional();
const settingsSchema = z.object({
  hero_headline: optionalText,
  hero_subline: optionalText,
  hero_eyebrow: optionalText,
  primary_cta: optionalText,
  secondary_cta: optionalText,
  about_short: z.array(z.string()).optional(),
  availability_note: z.string().optional(),
  kind_words_enabled: z.boolean().optional(),
  seo_defaults: z.object({ title: optionalText, description: optionalText }).optional(),
});
export async function getHomeContent(binding: D1Database) {
  const db = getDb(binding);
  let settings: z.infer<typeof settingsSchema> = {};
  let profiles: Awaited<ReturnType<typeof listSocialLinks>> = [];
  let updated = '';
  try {
    const [rows, socials] = await Promise.all([
      db.select().from(siteSettings).all(),
      listSocialLinks(db),
    ]);
    settings = settingsSchema.parse(Object.fromEntries(rows.map((r) => [r.key, r.value])));
    profiles = socials.filter((row) => safeExternalUrl(row.url, row.platform));
    updated =
      [...rows.map((row) => row.updatedAt), ...profiles.map((row) => row.updatedAt)]
        .sort()
        .at(-1) ?? '';
  } catch {
    console.warn('Could not load homepage content.');
  }
  return {
    headline: settings.hero_headline ?? brand.heroHeadline,
    subline: settings.hero_subline ?? brand.heroSubline,
    eyebrow: settings.hero_eyebrow ?? 'YOGESH MANOHARAN — YOGE',
    primary: settings.primary_cta ?? brand.primaryCta,
    secondary: settings.secondary_cta ?? brand.secondaryCta,
    about: settings.about_short ?? brand.aboutParagraphs,
    availability: settings.availability_note,
    kindWords: settings.kind_words_enabled === true,
    updated,
    profiles,
    title: settings.seo_defaults?.title ?? 'Yoge — Yogesh Manoharan',
    description: settings.seo_defaults?.description ?? brand.heroSubline,
  };
}
