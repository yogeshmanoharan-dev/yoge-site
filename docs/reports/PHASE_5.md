# Phase 5 — public pages and content

The [preview website](https://yoge-site-preview.yoge-site.workers.dev/) uses the approved
portrait design, Instrument Serif and Geist. Yoge approved the original
[How to read the AI Lab](https://yoge-site-preview.yoge-site.workers.dev/articles/how-to-read-the-ai-lab)
guide for preview. Visitors can reach him through the contact form or his four
published profiles. Privacy explains how to make a data request through those channels.

## What to review on a phone and laptop

| Pages                                                                                                                                                                                                               | What to look for                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Home](https://yoge-site-preview.yoge-site.workers.dev/) and [About](https://yoge-site-preview.yoge-site.workers.dev/about)                                                                                         | Portrait crops, headline size, mobile menu, and the two homepage calls to action.                                                                                                     |
| [Content](https://yoge-site-preview.yoge-site.workers.dev/content) and [the Lab guide](https://yoge-site-preview.yoge-site.workers.dev/articles/how-to-read-the-ai-lab)                                             | Select Article, apply the filter, open the guide, and follow its link to the Lab.                                                                                                     |
| [AI Lab](https://yoge-site-preview.yoge-site.workers.dev/lab), [Resources](https://yoge-site-preview.yoge-site.workers.dev/resources) and [Now](https://yoge-site-preview.yoge-site.workers.dev/now)                | Each explains what will appear as Yoge publishes entries. The test project and download exist only in isolated test databases.                                                        |
| [Links](https://yoge-site-preview.yoge-site.workers.dev/links) and [Uses](https://yoge-site-preview.yoge-site.workers.dev/uses)                                                                                     | GitHub, LinkedIn, Instagram and YouTube open the supplied destinations. Uses lists the verified tools behind this website.                                                            |
| [Contact](https://yoge-site-preview.yoge-site.workers.dev/contact), [Newsletter](https://yoge-site-preview.yoge-site.workers.dev/newsletter) and [Privacy](https://yoge-site-preview.yoge-site.workers.dev/privacy) | Field labels, verification and the consent wording. The footer signup carries the address to the consent screen in a POST. Newsletter delivery is off and new addresses stay pending. |

## Local verification

| Command                                              | Observed result                                                                                                                                                                                                                                                 |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                                      | Astro checked 143 files with 0 errors, warnings or hints. ESLint, Prettier, 4 deployment guard tests, 44 contrast checks and a local build passed. The build emitted 9 static routes and 2 share images.                                                        |
| `npm run test:backend`                               | Vitest reported 7 files passed and 32 tests passed.                                                                                                                                                                                                             |
| `node tests/integration/backend.mjs`                 | Five groups passed, covering health, form validation and storage, rate limiting, redirects, newsletter tokens and scheduled retention.                                                                                                                          |
| `node tests/integration/admin.mjs`                   | Six groups passed. All 35 private views required an owner session. Saved text appeared on the homepage and an already visited About page.                                                                                                                       |
| `npm run test:admin:browser`                         | Three groups passed, including keyboard navigation and editing a social profile with JavaScript disabled.                                                                                                                                                       |
| `npm run test:public`                                | All 16 page types returned the expected status, one H1 and share metadata. D1 publication, filtering, a 14-byte resource download, dates, CMS copy, consent, receipts, RSS and both sitemaps passed.                                                            |
| `npm run test:public:browser`                        | Axe reported 0 violations on 16 routes at both 375 and 1280 pixels. Layout checks covered 320–1920 pixels. JavaScript-off menu, filters, newsletter handoff and contact alternative passed. Refreshing a local receipt left exactly one stored message.         |
| `npm run test:public:lighthouse`                     | All 14 content routes scored 100 for mobile performance, accessibility and best practices. Largest Contentful Paint was 755–1515 ms and maximum layout shift was 0.0508. Each route had one simulated mobile run.                                               |
| `npm run test:production`                            | The local production build generated one default card. The guide, its sharing image and feed entries, design-review routes and draft markers were excluded.                                                                                                     |
| `npm audit --json` and `npm audit --omit=dev --json` | Including development tools, npm reported 17 moderate, 4 high and 0 critical findings. The runtime dependency tree had 5 moderate and 4 high. The lint tool now resolves the Windows fix in `cross-spawn@7.1.2`. These advisories remain on the hardening list. |

Tests intentionally requested the branded 500 page and the database-unavailable
state. These cases printed a request ID and the expected error status. Local
form tests used a simulated verification response and a disposable D1 database.
A real hosted submission was previously confirmed in the [Phase 3 report](PHASE_3.md).

## Cloudflare preview

`npm run build:preview` read 0 published project/resource titles and generated
the default and article sharing images. `node scripts/deploy.mjs preview check`
validated the preview Worker and its own D1 binding. `npm run deploy:preview`
activated version `025f73b7-e66d-4c84-aedd-5c13664cb37d`, with a compressed
Worker size of 405.38 KiB. This phase required no database migration.

`npm run smoke -- https://yoge-site-preview.yoge-site.workers.dev` passed the
published article, all 11 main pages, CSS, privacy headers, canonical and
sharing metadata, RSS, sitemaps, robots, the default share image, branded 404,
database health and private dashboard redirect.

A separate Chromium pass against the deployed hostname visited 14 pages at
375 and 1280 pixels with WebGL disabled. Axe reported 0 violations across
the 28 visits. The pages had no script errors or horizontal overflow. Four
read-only redirect checks returned HTTP 302 with the exact supplied profile
destinations. With JavaScript disabled a visitor could filter Content, read the
guide, and reach the profile directory from Contact.

The hosted Contact page loaded Cloudflare's real Turnstile script and mounted
the widget on interaction. This check ended at widget display. Form
submissions require JavaScript for verification, and the page offers the four
published profiles as an alternative. No test message or subscriber was added
to the preview database in this phase.

| Hosted mobile page | Performance | Accessibility | Best practices | Largest Contentful Paint |
| ------------------ | ----------- | ------------- | -------------- | ------------------------ |
| Home               | 100         | 100           | 100            | 1.33 s                   |
| Content            | 100         | 100           | 100            | 0.92 s                   |
| Lab guide          | 100         | 100           | 100            | 0.92 s                   |
| Links              | 100         | 100           | 100            | 0.93 s                   |
| Contact            | 100         | 100           | 100            | 0.91 s                   |

Lighthouse CI measured one simulated mobile visit per URL. The highest hosted
layout shift was 0.0029. Preview deliberately sends `noindex`, which lowers
its SEO score to 66–69. Field Core Web Vitals require real visitor measurements.
The build emits an Astro warning about inline syntax-highlighting styles.
The guide uses ordinary article text. The offline production build also reports
that its article collection is empty because the guide is preview-only.

The local copies of hosted screenshots and measurements are under
`test-results/public-preview/`. The reproducible fixture-based checks run in
[GitHub Actions](https://github.com/yogeshmanoharan-dev/yoge-site/actions/workflows/ci.yml).
The first Linux run moved to Ubuntu 26.04 and its package sources lacked
fonts requested by Playwright's system installer. CI now pins Ubuntu 24.04
and installs the pinned Playwright browser on the hosted image.
[Initial run](https://github.com/yogeshmanoharan-dev/yoge-site/actions/runs/48624024628)
and [Ubuntu 24.04 runner contents](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md).
Browser and accessibility checks then passed. Lighthouse's standalone launcher
could not start a sandbox for the downloaded Chromium binary. The Linux
Lighthouse step uses the runner's Chrome Stable installation, covered by
Ubuntu's existing browser security profile.
[Chromium's Ubuntu sandbox notes](https://chromium.googlesource.com/chromium/src/+/main/docs/security/apparmor-userns-restrictions.md).
That runner's first full performance pass scored 88 on Home and 100 on the
other 13 routes. The hosted and local homepage checks both scored 100. The
suite now measures every route three times, saves each score and its blocking
time, and requires a median of at least 90 per page.
[Single-run results](https://github.com/yogeshmanoharan-dev/yoge-site/actions/runs/48625721378)
and [Lighthouse measurement variability](https://developer.chrome.com/docs/lighthouse/performance/variability).
The next approval is Yoge's phone and laptop review before the Phase 6 hero.
