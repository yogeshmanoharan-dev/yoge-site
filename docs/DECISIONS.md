# Decisions and implementation questions

## 2026-11-14 — source of truth and phase boundaries

- Preserve `BUILD_SPEC.md` exactly as supplied. Record clarifications here rather
  than silently rewriting it.
- `AGENTS.md` and `CLAUDE.md` contain the specification's agent rules.
- The request to start building authorizes the Phase 0 setup. The next phase
  still requires the review gate in specification §17.
- Use this existing workspace and the owner's own Cloudflare deployment flow.
  No Sites-hosted project or alternative hosting service is being provisioned.
- Never use R2, Zero Trust/Access, paid plans, or a credit card.
- Production deployment always requires the explicit phrase "yes, deploy".

## Environment verification

The installed tools and their actual command outputs are recorded in
[the Phase 0 report](reports/PHASE_0.md). Versions shown by a website are not
treated as locally installed or executable versions. Reconcile any difference
before choosing the Phase 1 toolchain.

The official release index confirmed Node 26.13.1 (Lithium LTS), published
2026-11-10, with npm 11.20.0. A project-local copy was installed and verified;
`.node-version` records that version. The machine's global Node was not changed.
Wrangler 4.162.0 was released 2026-11-13 and its npm metadata identifies the
license as MIT OR Apache-2.0. It was executed from an exact-version `npx` package
for Phase 0; the Phase 1 manifest will pin a checked local development dependency.

## Questions to resolve in their implementation phases

1. **Admin changes and static pages (resolved in Phase 5).** The Worker inserts
   current D1 content into prerendered About, Contact and Content pages before
   returning HTML. Lab, Links, Resources, Now and Home render from D1. Git-owned
   articles, Uses and Privacy are static. See the Phase 5 decisions below.
2. **Newsletter tokens (resolved in Phase 3).** Subscribers have separate
   indexed confirmation and unsubscribe hashes. Consuming a confirmation clears
   the hash and its expiry in the same conditional update.
3. **Admin entry points (Phase 4).** `/admin/login` and `/admin/callback` need
   narrowly defined exceptions to the blanket `/admin/**` guard. Keep all data
   routes and mutations protected, and enumerate them in tests.
4. **Email social links (resolved for Phase 3).** The local seed leaves the
   email slot unpublished. The public redirect route accepts HTTPS
   destinations, and the alert inbox stays private.
5. **Resource path overlap (Phases 3 and 5).** Static files and detail pages both
   use `/resources/`. Reserve distinct file paths (for example a file extension
   or an assets subdirectory) so Worker routing cannot shadow a detail page.
6. **GitHub production approval (before launch).** Required environment reviewers
   are supported for this public repository. Allow owner self-review so a sole
   owner can release, while retaining the exact "yes, deploy" gate. Phase 1 tests
   the local deployment guard; the actual GitHub deployment environment, credentials,
   PR comments, migrations, and approval rehearsal remain to be configured before
   launch. The Phase 1 acceptance checks are CI and a live preview hello page.
7. **Workers Free CPU budget (Phases 3 and 8).** The current limits page lists
   10 ms CPU per request. Measure server rendering, validation, and authentication
   rather than assuming request-count limits alone prove free-tier suitability.
8. **GSAP licensing (Phase 6).** Verify the current official license and record
   free commercial-use permission before installing. Do not equate free-to-use
   automatically with an OSI-approved open-source license.

## 2026-11-14 — Phase 1 implementation choices

- Pin Astro 7.4.12, Cloudflare adapter 14.4.8, React integration 7.1.9, React/React
  DOM 19.3.1, and Wrangler 4.162.0 after checking official docs and npm metadata.
  Direct package versions are exact and the lockfile is committed. Their licenses
  allow free commercial use (MIT; Wrangler MIT OR Apache-2.0).
- Use TypeScript 6.0.3 (Apache-2.0), the latest compatible version checked at setup.
  TypeScript 7.0.2 was available, but the installed Astro checker supports ^5/^6
  and typescript-eslint requires <6.1. Do not force an unsupported major version.
- Set the Cloudflare image service to `compile` and disable Astro sessions for
  now. This avoids automatic Images/KV provisioning. Admin sessions will use D1.
  No R2, KV, paid Images binding, or Zero Trust service was created.
- Keep local, preview, and production bindings explicit. The adapter reads
  `CLOUDFLARE_ENV` at build time. Generated configuration plus a successful-build
  marker must match the requested target before a deployment can start.
- Use a dedicated preview Worker and preview D1. Creating the production D1 is
  authorized setup, not permission to deploy production. All Phase 1 pages are
  marked noindex in both HTML and response headers.
- Use a simple server-rendered hello page with CSS tokens and an original SVG
  fold. System fonts keep Phase 1 independent of the Phase 2 font-selection gate.
  React is integrated but no island is hydrated on this page.
- Use Wrangler device authorization after the localhost OAuth callback expired.
  The owner completed the browser authorization; the CLI reported a successful
  login. This uses the same limited account/user read, Workers write, and D1 write
  scope set as the initial request.
- Phase 1 CI builds on Windows and Linux with official actions pinned to verified
  commit SHAs. Deployment uses Wrangler locally for this gate; Cloudflare API
  tokens have not been placed in GitHub. The full §15 deployment automation must
  be completed and rehearsed before launch.
- Production dependency audit: zero vulnerabilities. The full development audit
  reports seven moderate affected packages rooted in one minimatch advisory,
  [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), through
  typescript-eslint. npm's suggested change downgrades the direct tooling package;
  it was not applied automatically. This dependency is not in the deployed Worker.
  Dependabot is enabled. Review a compatible upstream fix before Phase 8 hardening.

## 2026-11-14 — Phase 2 design system

- Follow the specification's Paper & Signal palette and editorial composition.
  Add semantic light/dark tokens so components can inherit readable colors.
  The 44 contrast checks enumerate supported combinations, including control
  boundaries, focus, errors, badges, and disabled labels; arbitrary color pairs
  are not claimed to pass AA.
- Compare Fraunces + Inter with Instrument Serif + Geist. Each specimen uses
  JetBrains Mono as its third family. All fonts are self-hosted Latin WOFF2 with
  OFL licenses. A weighs 122,204 bytes and B 90,836 bytes. Instrument Serif is
  static upstream; the other files retain variable weight. Fraunces optical size
  is fixed at 144 and Inter at 14 to keep the font budget. See FONTS.md.
- Yoge explicitly selected **Font B** on 2026-11-14: Instrument Serif for display,
  Geist for body/UI, and JetBrains Mono for labels. He also selected **Hero B**:
  "Building with AI. Sharing what actually works." Apply these choices to the
  homepage, design system defaults, and later database seed. He subsequently
  explicitly approved the §2.3 sub-line, both About paragraphs, and CTA labels
  "Explore my work" and "Say hello". These copy approvals are complete and should
  not be requested again.
- Review source is outside `src/pages` and conditionally injected using Astro's
  [integration API](https://docs.astro.build/en/reference/integrations-reference/).
  Production exclusion is verified in the resolved route list, emitted bundles,
  and actual local production HTTP responses (404 for all three review routes).
  Preview remains public/noindex; it contains no private data and is not an admin
  authentication surface.
- Modal, toast, and tabs use native HTML plus small custom elements. No new app
  dependency was added. Modal focus cycling explicitly handles browser boundary
  behavior observed during keyboard testing. Broader browser/screen-reader audits
  remain scheduled for hardening.
- The small original SVG paper texture is below 10 KB. It is decorative and
  contains no remote resources. Motion-heavy interactions remain in Phase 6/7.

## Privacy notice — to be reviewed before launch

The privacy notice must be reviewed before launch. This project does not claim
legal compliance. Confirm the actual data flows, deletion address, retention,
consent, and third-party services before publishing the notice.

## Primary references checked during setup

- [Node.js downloads](https://nodejs.org/en/download)
- [Node.js release support](https://nodejs.org/en/about/previous-releases)
- [Wrangler installation and requirements](https://developers.cloudflare.com/workers/wrangler/install-and-update/)
- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Workers static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- [D1 limits](https://developers.cloudflare.com/d1/platform/limits/)
- [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)
- [Astro Cloudflare adapter](https://docs.astro.build/en/guides/integrations-guide/cloudflare/)
- [Astro React integration](https://docs.astro.build/en/guides/integrations-guide/react/)
- [Cloudflare version URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)
- [GitHub repository security settings](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-security-and-analysis-settings-for-your-repository)

Recheck service terms and exact dependency versions when each service or library
is introduced. Account setup and no-card availability are not verified by
reading a pricing page alone.

## 2026-11-14: Owner-requested portrait direction

Yoge supplied editorial references and portraits and asked for a more premium,
professional presentation. The Phase 2 homepage now uses his monochrome portrait,
a neutral off-white canvas, an orange horizontal band, and a warm desk photo with
the approved About paragraphs. Font B and Hero B remain selected. The new section
headings and layout are part of this visual revision for owner review.

The supplied references inform composition only; their images and brand assets
are not used. Original portraits stay local and unchanged; optimized WebP files
are versioned. Until the full content/contact routes exist, Explore my work opens
the verified GitHub profile and Say hello leads to the LinkedIn connection section.
See reports/DESIGN_REVISION_2026-11-14.md for the design review and its checks.

## 2026-11-21 — Phase 3 database and backend

Yoge approved the revised design and requested Phase 3. D1 stores the approved
copy and verified profiles. Real widget verification is required for hosted
submissions. The seed leaves newsletter delivery disabled. Scheduled cleanup
runs at 03:17 UTC. See the [runbook](RUNBOOK.md) for local setup and preview
verification.

The following direct dependencies are pinned in the manifest and lockfile.
Release dates come from the npm registry's `time[version]` field. License
identifiers match the installed package manifests. The publication dates and
project repositories provide the maintenance checks for this phase.

| Package                                                            | Version | Published  | License    | Use                                         |
| ------------------------------------------------------------------ | ------- | ---------- | ---------- | ------------------------------------------- |
| [drizzle-orm](https://www.npmjs.com/package/drizzle-orm/v/0.45.4)  | 0.45.4  | 2026-10-08 | Apache-2.0 | Typed SQLite schemas and D1 queries         |
| [drizzle-kit](https://www.npmjs.com/package/drizzle-kit/v/0.31.11) | 0.31.11 | 2026-09-21 | MIT        | Generate and check versioned SQL migrations |
| [zod](https://www.npmjs.com/package/zod/v/4.6.7)                   | 4.6.7   | 2026-10-12 | MIT        | Server input and environment validation     |
| [vitest](https://www.npmjs.com/package/vitest/v/5.1.1)             | 5.1.1   | 2026-11-18 | MIT        | Unit and local D1 integration tests         |

Wrangler applies the checked-in Drizzle SQL. Production remains gated on
Yoge's explicit “yes, deploy”. See the [D1 migration reference](https://developers.cloudflare.com/d1/reference/migrations/)
and [Drizzle D1 guide](https://orm.drizzle.team/docs/get-started/d1-new).

## Phase 4 — dashboard authentication and tests

The specification named Arctic for OAuth. Its maintainer deprecated the package
in July 2026. The Worker uses the GitHub authorization code flow with S256 PKCE
and its built-in Fetch and Web Crypto APIs. Signed state ties the callback to a
short-lived browser cookie. The sole allowlisted account is the verified owner
of this site's GitHub repository. [Arctic maintainer's notice](https://github.com/pilcrowonpaper/arctic)
and [GitHub OAuth documentation](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps).

Playwright 1.65.1 (Apache-2.0) is pinned as a development dependency. The
browser suite uses a disposable profile and database, exercises native HTML
forms with JavaScript disabled, and captures responsive screenshots. The
compiled Worker integration suite separately exercises the OAuth callback.
[Playwright releases](https://github.com/microsoft/playwright/releases).

## Phase 5 — public pages and publication

An ordinary link or GET filter returns a complete HTML document. Supported
browsers add a native cross-document transition, which respects reduced motion.
The mobile menu uses native details and summary elements, with a keyboard focus
loop and Escape handling when scripting is available.
[Astro view transitions](https://docs.astro.build/en/guides/view-transitions/).

The Cloudflare Cache API caches unfiltered public reads for 60 seconds at the
serving location. Dashboard saves evict the relevant URLs there. Filtered views
read D1 directly. Updates at another edge location can take a cache lifetime
to appear. A title or slug change uses the default share image until the next
build generates a matching card. Preview-only articles stay out of the
production build. [Cloudflare cache behavior](https://developers.cloudflare.com/workers/runtime-apis/cache/)
and [Astro content collections](https://docs.astro.build/en/guides/content-collections/).

Yoge approved an original guide to the six Lab statuses for preview and chose
the contact form and social profiles for public inquiries. The form requests
Turnstile only after interaction. A reader with scripting disabled can read
the site, use filters and reach the published social profiles.
[Turnstile rendering](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/).

New pinned build and test tools use free commercial-use licenses. The Astro
MDX (8.1.6) and sitemap (3.7.7) integrations carry MIT licenses. Satori
(0.64.3), resvg-js (2.6.2) and the axe Playwright accessibility runner
(4.14.1) use MPL-2.0. Simple Icons (16.40.0) supplies CC0 icon paths. Lighthouse CI
(0.17.0) uses Apache-2.0. The generated share images reuse the licensed,
self-hosted Instrument Serif font.
