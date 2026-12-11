import { defineConfig } from 'astro/config';
import { randomUUID } from 'node:crypto';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { unstable_readConfig } from 'wrangler';
import { readCardIndex } from './scripts/share-index.mjs';
import designReview from './scripts/design-review.mjs';
import { resourceManifest } from './scripts/resource-manifest.mjs';

const environment = process.env.CLOUDFLARE_ENV ?? 'local';
const config = unstable_readConfig({ config: 'wrangler.jsonc', env: process.env.CLOUDFLARE_ENV });
const site = config.vars.PUBLIC_SITE_URL;
const publicPaths = [
  '/',
  '/about',
  '/lab',
  '/content',
  '/resources',
  '/links',
  '/now',
  '/uses',
  '/contact',
  '/newsletter',
  '/privacy',
];
export default defineConfig({
  site,
  trailingSlash: 'never',
  output: 'server',
  adapter: cloudflare({ imageService: 'compile' }),
  integrations: [
    react(),
    mdx(),
    sitemap({
      customPages: publicPaths.map((path) => new URL(path, site).href),
      customSitemaps: [new URL('/sitemap-content.xml', site).href],
      filter: (url) =>
        !/^\/(?:admin|api|r|forms|fragments|styleguide|404|500|og)(?:\/|$)/.test(
          new URL(url).pathname,
        ),
    }),
    designReview(),
  ],
  vite: {
    define: {
      __YOGE_PAGE_CACHE_BUILD__: JSON.stringify(randomUUID()),
      __YOGE_RESOURCE_FILES__: JSON.stringify(resourceManifest()),
      __YOGE_ENV__: JSON.stringify(environment),
      __YOGE_UPDATED__: JSON.stringify(
        new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date()),
      ),
      __YOGE_CARDS__: JSON.stringify(readCardIndex(environment)),
    },
  },
  // Admin sessions use D1. Astro's separate session storage is unnecessary.
  session: false,
  security: {
    checkOrigin: true,
    csp: {
      directives: [
        "default-src 'self'",
        'frame-src https://challenges.cloudflare.com',
        "connect-src 'self' https://challenges.cloudflare.com",
      ],
      scriptDirective: { resources: ["'self'", 'https://challenges.cloudflare.com'] },
      styleDirective: {
        resources: [
          { resource: "'self'", kind: 'element' },
          { resource: "'unsafe-inline'", kind: 'attribute' },
        ],
      },
    },
  },
  devToolbar: { enabled: false },
  server: { host: '127.0.0.1', port: 4321 },
});
