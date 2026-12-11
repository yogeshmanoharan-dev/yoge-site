# Yogesh Manoharan — Yoge

The source repository for Yoge's personal website. The planned experience,
**Paper & Signal**, combines an editorial website with a decorative, scrolling
folded-paper sculpture, a Cloudflare backend, and a private admin dashboard.

## Current status

**Phase 6 — hero review.** The homepage adds a gently moving folded-paper sculpture
beside Yoge’s portrait, a static poster and a footer motion switch.
[Hero review and measurements](docs/reports/PHASE_6_HERO.md).

Visitors can read the
[AI Lab guide](https://yoge-site-preview.yoge-site.workers.dev/articles/how-to-read-the-ai-lab),
browse published work, and reach Yoge through the contact form or his
[social profiles](https://yoge-site-preview.yoge-site.workers.dev/links).
Yoge manages database content through the [private dashboard](https://yoge-site-preview.yoge-site.workers.dev/admin).
Newsletter signups stay pending while email delivery is disabled.

Preview: [yoge-site-preview.yoge-site.workers.dev](https://yoge-site-preview.yoge-site.workers.dev).
This review site is marked `noindex`. Production has not been deployed.

[Component gallery](https://yoge-site-preview.yoge-site.workers.dev/styleguide) ·
[Type A: Fraunces + Inter](https://yoge-site-preview.yoge-site.workers.dev/styleguide/type-a) ·
[Type B: Instrument Serif + Geist](https://yoge-site-preview.yoge-site.workers.dev/styleguide/type-b).
Review routes are omitted from production builds. On 2026-11-14, Yoge selected
**Font B: Instrument Serif + Geist**, with JetBrains Mono for labels, and
**Hero B: "Building with AI. Sharing what actually works."** He also explicitly
approved the §2.3 sub-line, About text, and CTA labels. The selected fonts and hero
copy are applied to the preview and included in the database seed.

Repository: [yogeshmanoharan-dev/yoge-site](https://github.com/yogeshmanoharan-dev/yoge-site).
CI checks type safety, formatting, contrast, backend behavior, deployment guards,
and builds on Windows and Linux. See [GitHub Actions](https://github.com/yogeshmanoharan-dev/yoge-site/actions/workflows/ci.yml).

- [Complete build specification](docs/BUILD_SPEC.md)
- [Agent rules](AGENTS.md)
- [Decisions and open implementation questions](docs/DECISIONS.md)
- [Setup, migrations, preview checks and operations](docs/RUNBOOK.md)
- [Content guide](docs/CONTENT_GUIDE.md)
- [Phase 0 verification report](docs/reports/PHASE_0.md)
- [Phase 1 verification report](docs/reports/PHASE_1.md)
- [Phase 2 verification report](docs/reports/PHASE_2.md)
- [Phase 3 verification report and hosted contact test](docs/reports/PHASE_3.md)
- [Phase 4 dashboard checks and owner review](docs/reports/PHASE_4.md)
- [Phase 5 public pages, test results and device review](docs/reports/PHASE_5.md)
- [Font sources, licenses, and budgets](docs/FONTS.md)

## Product

- A home page, biography, AI Lab, content hub, resources, social links, and Now/Uses pages.
- Real contact messages and newsletter interest stored in Cloudflare D1.
- A private dashboard accessible only to the allowed GitHub account.
- Core HTML content that works without JavaScript or WebGL.
- Motion preferences, responsive layouts, and WCAG 2.2 AA as implementation targets.

## Planned stack

Astro, strict TypeScript, React islands for 3D and complex widgets, Three.js,
GSAP, Lenis, plain CSS, MDX, Cloudflare Workers/D1/Turnstile, Drizzle, Zod,
and GitHub OAuth. Versions and licenses are checked before each dependency
is added; dependencies will use exact versions and a committed lockfile.

Budget: **₹0**, with free services requiring no credit card. R2, Zero Trust,
paid assets, paid fonts, and trials are excluded.

## Working on the project

Use Windows 11, PowerShell, Git, and Node.js LTS. Follow the environment notes
in the [runbook](docs/RUNBOOK.md) before installing dependencies. Application
commands use the Node version in `.node-version` and work in PowerShell or a
Unix shell:

```text
npm ci
npm run setup:local
npm run db:migrate:local
npm run db:seed
npm run dev
```

`npm run dev` starts `http://127.0.0.1:4321/` with local bindings. Visit
`/api/health` to check database readiness or `/styleguide/forms` to exercise the
form handlers. See the [runbook](docs/RUNBOOK.md) for test and deployment commands.

Read `AGENTS.md` and the entire specification before each phase. Follow:
plan → implement → test → self-review → report → owner approval.
Never advance through a review gate automatically. Production deployment
requires Yoge's explicit **"yes, deploy"**.

## Content and privacy

Only facts approved in specification §2 may appear as personal claims.
Unpublished placeholders and development demo rows must never reach production.
Keep secrets in ignored `.dev.vars` files and service secret stores. Database
exports, contact messages, subscriber emails, and private credentials must not
be committed.

## License

Source code is licensed under MIT. Original copy, photos, branding, articles,
and other creative content remain © Yogesh Manoharan and are not covered by
the code license. Third-party assets retain their respective licenses.
