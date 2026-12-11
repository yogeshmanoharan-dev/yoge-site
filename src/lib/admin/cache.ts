import { pageCacheKey } from '../page-cache';

const collections: Record<string, readonly string[]> = {
  'social-links': ['/links', '/contact', '/about'],
  social: ['/links', '/contact', '/about'],
  projects: ['/lab', '/links', '/sitemap-content.xml'],
  'project-updates': ['/lab'],
  content: ['/content', '/links'],
  resources: ['/resources', '/links', '/sitemap-content.xml'],
  now: ['/now'],
  'kind-words': ['/about'],
  settings: ['/about', '/links', '/contact', '/newsletter'],
};

export async function invalidatePublicContent(
  section: string,
  origin: string,
  previousSlug?: string,
  nextSlug?: string,
) {
  const paths = new Set(['/', ...(collections[section] ?? [])]);
  const base =
    section === 'resources'
      ? '/resources'
      : ['project-updates', 'projects'].includes(section)
        ? '/lab'
        : '';
  for (const slug of [previousSlug, nextSlug]) {
    if (base && slug) paths.add(base + '/' + encodeURIComponent(slug));
  }
  // Saving to D1 is authoritative. Eviction is best effort and the public page reads D1 on request.
  try {
    const cache = (caches as CacheStorage & { default: Cache }).default;
    await Promise.all([...paths].map((path) => cache.delete(pageCacheKey(path, origin))));
  } catch {
    console.warn('Could not evict public page cache entries.');
  }
}
