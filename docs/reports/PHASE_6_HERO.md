# Phase 6 hero review

The first chapter pairs Yoge’s monochrome portrait with a cream folded-paper
sculpture. An orange cut edge follows the outer pleats. The sculpture slowly
rises and settles. On a desktop, moving the pointer across the hero gently
changes the viewing angle. On a phone, the sculpture moves without access to
device sensors. [Review the homepage](https://yoge-site-preview.yoge-site.workers.dev/).

## Review on a laptop and phone

Check the size of the paper against the portrait, the shape of the folds, and
the pace of the movement. In the footer, switch **Website motion** off, return to the
top, and reload to see the still version. The next checkpoint is approval of
this hero before building the remaining scroll chapters.

## Rendering decisions

- A React Three Fiber root renders one mesh with 18 paper faces on high quality
  and 14 on medium. Shared geometry includes the backs and contrasting cut edge.
  A deterministic 32 × 32 bump texture provides the grain. The lights and the
  geometry are built locally. Device tiers cap pixel ratios at 1.75 and 1.25.
- The page includes a 640 × 640 transparent WebP exported from the same scene.
  The portrait, HTML headline, two links and poster are present before the renderer
  loads. The renderer waits for the portrait and fonts to settle, browser paint,
  visibility and idle time. At phone widths the reader initially sees a still
  image. The renderer starts when at least 80% of the paper is visible.
  Reduced motion, data saving, unavailable WebGL and
  low device capacity select the poster. Leaving the viewport pauses rendering.
- Supported phones render the same scene on an OffscreenCanvas in a dedicated
  Web Worker. This moves graphics startup and rendering off the page’s main
  thread. A phone without canvas transfer support uses the regular renderer.
  Switching off motion terminates the worker and restores the poster.
- The scoped hero canvas sits over the lower left of the portrait. The
  subsequent chapters, cross-chapter scroll choreography and full-scene frame
  and memory profiling belong to the next part of Phase 6.
- The build pins Three.js 0.187.0, React Three Fiber 9.8.2, and the development
  types for Three.js 0.187.0. Their npm manifests list the MIT license. The hero
  uses core lighting and geometry and fetches no external visual assets.
  [Three.js](https://github.com/mrdoob/three.js) and
  [React Three Fiber custom roots](https://r3f.docs.pmnd.rs/api/canvas).

## Checks

| Command                                                             | Observed result                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run check`                                                     | Astro checked 152 files with zero errors, warnings or hints. ESLint and Prettier passed, as did 4 deployment guard tests, 44 contrast checks and the local build.                                                                                                                                                                                                              |
| `node tests/integration/hero.mjs --export-poster`                   | The local browser exported a 19,032-byte transparent WebP from the actual WebGL scene. Rebuild to include a newly exported poster in the static assets.                                                                                                                                                                                                                        |
| `npm run test:hero`                                                 | 3,497 bytes of initial compressed JavaScript including inline scripts. The separately loaded renderer was 186,162 bytes on desktop and 186,967 bytes on a phone. Both are within the 300 KB budget. The test measures the browser’s actual script requests and gzips their compiled contents.                                                                                  |
| `npm run test:hero` lifecycle checks                                | Tested continuing draws when visible, pausing offscreen, persisted motion choice, released WebGL context after switching off, context loss, Save-Data response, ten return visits, reduced motion, JavaScript disabled, WebGL unavailable and a phone-size viewport. No page errors. Chromium used software WebGL, so these checks do not establish physical phone frame rate. |
| `npm run build:preview` and `node scripts/deploy.mjs preview check` | Preview build completed and the deployment guard validated `yoge-site-preview` with its own D1 binding.                                                                                                                                                                                                                                                                        |
| `npm run deploy:preview`                                            | Cloudflare published version `4403d8e3-cfb1-48ca-bb97-3603576f7b8d` of the preview Worker.                                                                                                                                                                                                                                                                                     |
| `npm run smoke -- https://yoge-site-preview.yoge-site.workers.dev`  | Passed on 11 public pages and the published Lab guide, plus the D1 health check, admin redirect, feeds, sitemap, headers and share image.                                                                                                                                                                                                                                      |
| Hosted Chromium and axe                                             | The deployed poster matched the original export byte for byte. Live WebGL rendered at 390 and 1280 px. Both scans reported zero accessibility violations and the browser reported zero page errors. The footer switch kept the chosen setting after reload.                                                                                                                    |

Each build now has its own public page cache key, shared by the public routes
and the admin’s cache invalidation. This keeps cached HTML paired with the
JavaScript assets from the same build. `npm run test:public` passed 16 routes
and the form checks. `node tests/integration/admin.mjs` confirmed that a saved
setting refreshed both the homepage and About page.

### Hosted mobile measurements

At 430 × 932, the paper was visible on first load. All three visits fetched
the WebGL worker and scored **89, 88 and 86** for performance (median **88**).
Accessibility was **100** throughout. Largest Contentful Paint ranged from
**1.30 to 1.44 seconds** and layout shift stayed below **0.00001**. The median
before moving rendering to the worker was **78** on this viewport.

Three Lighthouse visits at 412 × 823 scored **99, 99 and 98** for performance
(median **99**) and **100** for accessibility. Largest Contentful Paint
ranged from **1.45 to 1.46 seconds**, with layout shift below **0.00001** on all three
visits. The visible part of the paper used the 19 KB poster at first paint.
The browser checks separately scrolled the sculpture into view and verified
that the live renderer started.

The static asset build prints a Vite warning for an uncompressed chunk larger
than 500 kB. The lazy 3D code is measured above using the compressed transfer
budget in §12. The existing Astro syntax-highlighting warning is also present.
