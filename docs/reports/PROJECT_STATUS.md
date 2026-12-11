# Website progress and redesign options

**11 December 2026 · Owner review on preview**

The public pages, database and private dashboard are working on preview. Yoge approved phases 0–5. Phase 6 reached the hero review, where Yoge chose an unobstructed portrait. The revised homepage opens with the monochrome portrait. Its second section pairs the About copy with an AI-generated working pose based on Yoge’s new black-turtleneck profile picture. [Homepage](https://yoge-site-preview.yoge-site.workers.dev/) · [Second section](https://yoge-site-preview.yoge-site.workers.dev/#about).

## What is built

| Area               | Delivered                                                                                                                                                                                                                                                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundation         | A public GitHub repository, Windows and Linux build checks, and a Cloudflare preview with a separate database from production. [Phase 0](PHASE_0.md) · [Phase 1](PHASE_1.md)                                                                                                                                                       |
| Visual system      | Approved Instrument Serif and Geist typography, JetBrains Mono labels, hero headline and core copy, responsive components, keyboard focus styles and contrast checks. [Phase 2](PHASE_2.md)                                                                                                                                        |
| Database and forms | A 14-table Cloudflare D1 schema, migrations, published-content queries, validated contact and newsletter forms, Turnstile spam protection, redirects and scheduled cleanup. A real contact submission reached preview D1. [Phase 3](PHASE_3.md)                                                                                    |
| Owner dashboard    | GitHub sign-in restricted to Yoge, content editing and publication, inbox, subscribers, social links, settings, audit history and cache refresh after edits. [Phase 4](PHASE_4.md)                                                                                                                                                 |
| Public site        | Home, About, AI Lab, Content, Resources, Links, Now, Uses, Contact, Newsletter and Privacy, plus article/detail views, search and sharing metadata, RSS and sitemaps. The first Lab guide is approved for preview. Contact uses the form and the published GitHub, LinkedIn, Instagram and YouTube profiles. [Phase 5](PHASE_5.md) |
| Phase 6 revision   | The folded-paper graphic, still fallback and dedicated 3D renderer were removed. The new working portrait has three responsive WebP sizes. The hero, working portrait and links work as ordinary HTML. The original prototype is documented in the [historical hero review](PHASE_6_HERO.md).                                      |

## What remains

1. **Choose the visual direction.** Review the revised homepage on phone and laptop. If the site still feels too conventional, use the next design checkpoint for a homepage and one representative content page before applying the direction site-wide. Decide separately which scroll effects are worth building.
2. **Select launch content.** Choose which real projects, resources, Now/Uses entries and articles should be public. The dashboard supports publishing as material becomes ready. The preview-only Lab guide needs a separate decision for production.
3. **Polish and harden.** Complete the agreed motion and interaction work, check real devices and multiple browser engines, run accessibility and performance checks on the final design, and review outstanding dependency advisories. The previous production-dependency audit recorded five moderate and four high findings. [Phase 5 checks](PHASE_5.md).
4. **Launch.** Configure production bindings, secrets, GitHub login and form verification, prepare the production database, and run the launch checklist. Production deployment requires Yoge’s explicit **“yes, deploy”**. Verify the live pages and forms, sitemap and indexing after launch. [Build plan](../BUILD_SPEC.md) · [Runbook](../RUNBOOK.md).
5. **Optional later.** A custom domain and verified email delivery can follow. Preview currently records newsletter interest as pending. Sending newsletters requires configuring delivery, confirmation and unsubscribe end to end.

## Can the website be redesigned later?

**Yes.** The page layouts and styles live in Astro components and CSS. D1 holds the structured records. The private dashboard edits those records, and the public pages read them through the query layer. Articles also use MDX files. A new visual design can reuse all of these.

For example, the AI Lab can change from a list to an image-led magazine layout while reading the same published project titles, statuses and links. Adding a new editorial field such as a project cover image may call for an additive database migration and dashboard control. Changing the grid, portraits, navigation, typography or motion is frontend work.

A future redesign can be built on a separate Git branch and tested on preview against the existing content. Preserve public URLs or redirect any that change. Recheck forms, admin access, mobile layouts and accessibility before launch. This revision required no database migration or reseeding.

## Verification of this revision

- `npm run check` checked 146 files with zero type errors, warnings or hints. ESLint, Prettier, four deployment guard tests, 44 contrast tests and the local build passed. The build generated two share images.
- `npm run test:hero` loaded both portraits at 390 and 1280 pixels, checked the layout and saved motion preference, and recorded 791 bytes of compressed homepage JavaScript at each width. Both hero links and the working portrait also loaded with JavaScript disabled.
- `npm run test:public` passed 16 routes and the local D1 checks for published content, forms, consent, RSS and sitemaps. Its error-page scenario deliberately returned HTTP 500.
- `npm run build:preview` and `npm run deploy:preview` published the revised site to the preview Worker, version `0aef907a-4921-4a27-8b78-10341f0131ec`.
- `npm run test:hero -- https://yoge-site-preview.yoge-site.workers.dev` passed at 390 and 1280 pixels and with JavaScript disabled. An initial check caught the desktop grid displaying without its page styles immediately after deployment. A fresh browser loaded the stylesheet and both layouts passed. The resulting screenshots show the clear hero and the new working portrait with the approved About copy.
- `npm run smoke -- https://yoge-site-preview.yoge-site.workers.dev` passed 11 public pages, the published Lab guide, D1 health, the admin redirect, feeds, sharing metadata and the 404 page.
