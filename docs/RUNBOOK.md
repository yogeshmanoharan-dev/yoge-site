# Setup and operations

Phase 3 adds the D1 schema, form actions, tracked redirects and scheduled
retention cleanup. Local and preview have separate databases. Production
deployment requires the owner's explicit approval at launch.

## Local environment

The workspace is `E:\Codex\Personal Brand Website` on Windows. Open PowerShell
in this directory. The [Phase 0 report](reports/PHASE_0.md) records detected
versions and unresolved setup steps.

```powershell
node --version
npm --version
git --version
```

Node **26.13.1 LTS** is pinned in `.node-version`. Its official Windows archive
was downloaded, verified against Node's SHA-256 manifest, and extracted into the
ignored `.tools/node-v26.13.1-win-x64` directory. The global installation was
left at 24.16.0. In a new PowerShell session, activate the project copy with:

```powershell
$projectNodeDir = Join-Path (Get-Location) '.tools\node-v26.13.1-win-x64'
$env:Path = $projectNodeDir + [System.IO.Path]::PathSeparator + $env:Path
node --version
npm --version
```

Expected output is `v26.13.1` and `11.20.0`. This changes only the current
PowerShell session. On a fresh clone, install the version in `.node-version`
from [Node's official downloads](https://nodejs.org/en/download) or through a
trusted Node version manager. `.tools/` is intentionally not committed.

The project `.npmrc` pins newly added dependencies exactly and keeps npm's cache
in the ignored `.cache/npm` directory. `package-lock.json` is committed.
Use project-local Wrangler and exact versions, not a global installation.

## Create the GitHub repository

The repository was created at
[yogeshmanoharan-dev/yoge-site](https://github.com/yogeshmanoharan-dev/yoge-site).
The following procedure is retained for reference; do not create a duplicate.

1. Sign in as `yogeshmanoharan-dev` and open [New repository](https://github.com/new).
2. Create `yoge-site` as **Public**, as requested in the specification.
3. Leave README, license, and `.gitignore` initialization off because they already
   exist locally.
4. In repository Settings → Security and quality → Advanced Security, verify
   dependency graph, Dependabot alerts/security updates, secret scanning, and
   push protection. Use only the free features available to a public repository.
5. Once the actual repository is created, connect and push the local commit:

```powershell
git remote add origin https://github.com/yogeshmanoharan-dev/yoge-site.git
git push -u origin main
```

Only run `remote add` if no `origin` exists. If authentication is requested,
complete Git Credential Manager's browser flow yourself. Do not paste a personal
access token into chat, a command, a file, or a remote URL.

Confirm the real repository URL at the Phase 0 review gate. A proposed URL is
not evidence that a repository exists or that a push succeeded.

During Phase 0, the browser showed dependency graph, Dependabot alerts, and
Dependabot security updates enabled. Secret Protection and push protection
were already enabled. Monthly version updates are configured in
`.github/dependabot.yml`.

## Secrets and environments

- `.dev.vars.example` documents the local Turnstile test keys and optional mail settings.
- Local secrets belong in ignored `.dev.vars`; production secrets belong in
  Cloudflare's secret store. CI deployment credentials belong in GitHub Actions
  secrets. Never put secrets in public client environment variables.
- Local D1, preview D1, and production D1 must be separate.
- Database exports belong in `backups/` or `exports/`, both ignored by Git.
- The private alert inbox must not be used as the public contact email.

## Develop, migrate and test locally

```powershell
npm ci
npm run setup:local
npm run db:migrate:local
npm run db:seed
npm run dev
```

The setup script fills missing entries in the ignored `.dev.vars` with a random
IP hashing key and Cloudflare's published local test keys. The migration command
uses the local binding. The seed stores ten settings, publishes GitHub and
LinkedIn, and creates thirteen unpublished profile slots with empty URLs.
Running the seed again preserves edits and publication status.

Open `http://127.0.0.1:4321/`. Visit `/api/health` for a database readiness
check and `/styleguide/forms` for the local contact and newsletter forms. Use
the configured origin including its port when submitting. Stop the server with
Ctrl+C. Run the following from the project root.

```powershell
npm run check
npm run test:backend
node tests/integration/backend.mjs
npm run test:production
```

`npm run check` runs the core checks and creates the local Worker build.
Vitest exercises validators, database constraints and published queries,
including queries against an isolated D1. The integration script runs the local
build against a fresh simulated Worker and D1. Run it before
`npm run test:production`, which replaces the build output. For future schema
changes, edit `src/db/schema.ts`, run `npm run db:generate`, review the SQL and
apply it locally. Keep the SQL migration and Drizzle metadata together.

The Cloudflare adapter uses the local Workers runtime. A sandbox that blocks
child processes or loopback networking can prevent type generation, builds, or
smoke checks. Run these in a normal local PowerShell session; do not disable TLS.

## Cloudflare login and D1

```powershell
npm run cf:login
npm run cf:whoami
```

The login uses device authorization: approve the displayed code in Cloudflare
within five minutes. This avoids the localhost callback that failed during
setup. Wrangler stores credentials in its normal user configuration, never in Git.
Only account/user read, Workers write, and D1 write permissions were requested.

The account has **Workers Free active and no payment method on file**, verified
in the Cloudflare billing dashboard on 2026-11-14. The following databases already
exist; do not run `d1 create` again:

| Environment | Database            | ID                                                           |
| ----------- | ------------------- | ------------------------------------------------------------ |
| Local       | `yoge-site-local`   | `00000000-0000-0000-0000-000000000000` (local-only sentinel) |
| Preview     | `yoge-site-preview` | `8733b468-0277-477c-9991-bb56ca04a01e`                       |
| Production  | `yoge-site`         | `c085ce13-8452-434f-a330-e28fe04791f3`                       |

Both remote databases were created in APAC. The following commands list pending
migrations for the two Phase 3 targets.

```powershell
npx --no-install wrangler d1 migrations list yoge-site-local --config wrangler.jsonc --local
npx --no-install wrangler d1 migrations list yoge-site-preview --config wrangler.jsonc --env preview --remote
```

## Preview deployments

First apply the locally tested migration and run the verified seed against
preview. Wrangler lists pending SQL files before applying them. Check that
the displayed database name and ID match the preview row above.

```powershell
npx --no-install wrangler d1 migrations apply yoge-site-preview --config wrangler.jsonc --env preview --remote
npm run db:seed -- preview
```

The first Phase 3 migration executed 35 commands. Preview seeding executed
twelve statements for the ten settings and the two verified profiles. Admin
updates and existing rows are preserved on subsequent runs.

Before opening the hosted forms, create a free Managed Turnstile widget for
`yoge-site-preview.yoge-site.workers.dev` and set its public
`TURNSTILE_SITE_KEY` on the preview Worker. Set the matching
`TURNSTILE_SECRET_KEY` and a random `IP_HASH_SECRET` of at least 32 characters
as preview secrets. Use the Cloudflare dashboard or Wrangler's interactive
secret prompt. Keep secret values out of Git, chat and shell history. The
validator accepts the published testing keypair only in the local environment.
See [Turnstile widget setup](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/).

```powershell
npm run build:preview
node scripts/deploy.mjs preview check
npm run deploy:preview
npm run smoke -- https://yoge-site-preview.yoge-site.workers.dev
```

The stable review URL is
[yoge-site-preview.yoge-site.workers.dev](https://yoge-site-preview.yoge-site.workers.dev).
After the initial preview Worker exists, `npm run upload:preview` uploads a version
with its own review URL. It does not change the stable URL's active version.
Use `npm run deploy:preview` when the stable review URL should be updated.

Check the stable preview after deployment.

1. Open [database health](https://yoge-site-preview.yoge-site.workers.dev/api/health).
   A ready schema returns HTTP 200 with `ok: true`, the package version and
   `db: "ok"`. A binding or schema failure returns HTTP 503.
2. Use the [preview forms](https://yoge-site-preview.yoge-site.workers.dev/styleguide/forms)
   to submit a uniquely named test message. Use synthetic details, complete
   Turnstile, and check the success feedback.
3. Query only that test marker. For example, if you used the subject
   `Phase 3 owner verification 2026-11-21`, run the following in PowerShell.
   A single matching result with status `new` confirms the write. Use a fresh
   marker on the next test.

```powershell
npx --no-install wrangler d1 execute yoge-site-preview --config wrangler.jsonc --env preview --remote --command "SELECT status,created_at FROM messages WHERE subject='Phase 3 owner verification 2026-11-21'"
```

The request ID in the `X-Request-Id` header identifies a failed request in
Worker logs. Contact and newsletter each allow five attempts per hourly window
per hashed IP. Server-side verification checks the widget response before
accepting form data. Visitor IP addresses are hashed with a daily key for rate
limiting. The cleanup trigger runs daily at 03:17 UTC to remove messages older
than twelve months and expired session and rate-limit records.

With delivery disabled, valid newsletter requests store one pending row per
normalized email address, and repeat signups receive the same response. For
future launch with a verified sender domain, configure `EMAIL_FROM`,
`RESEND_API_KEY`, the Worker setting `NEWSLETTER_EMAILS_ENABLED=true`, and the
D1 setting `newsletter_emails_enabled` as JSON `true`. Confirmation links
expire in seven days and are single-use. Unsubscribe links support GET and
POST. Contact alerts additionally require the owner's private `ALERT_EMAIL_TO`.

Build each environment separately. The adapter selects bindings at build time.
The deployment wrapper checks the build marker, generated Worker name, APP_ENV,
and the single expected D1 binding. A failed build removes its deployment marker.
Do not bypass this wrapper with a raw `wrangler deploy` command.

Cloudflare initially needed a few minutes to provision the new workers.dev
hostname. The first HTTPS check failed its handshake; a subsequent check passed
with normal certificate validation. Never turn off TLS verification to work
around provisioning delays.

## Production gate and later automation

Production has an allocated D1 database but no deployed Worker. Running
`npm run deploy:production` requires a production build and an exact
`DEPLOY_APPROVAL` value of `yes, deploy`. Set that value only after Yoge gives
explicit approval for the reviewed version. Never persist it in a secret or
default environment variable: approval belongs to one deployment.

The Phase 1 CI workflow checks every main push and pull request. Deployment is
currently performed through the tested local wrapper with Wrangler OAuth.
GitHub-hosted deployment credentials, PR preview comments, production environment
reviewers, and migration steps from spec §15 are not active yet. Complete and
rehearse those before launch. CI does not need
Cloudflare credentials to typecheck, lint, test, or build.

For the sole-owner repository, the later production environment should require
`yogeshmanoharan-dev` as reviewer and allow the owner to review their own run.
Retain the exact deployment phrase as well as environment approval. Do not enable
automatic production deployment just by merging application code.

## Design system review (Phase 2)

Local and preview builds expose `/styleguide`, `/styleguide/type-a`,
`/styleguide/type-b` and `/styleguide/forms`. The source lives in `src/review/` outside automatic page
routing. `scripts/design-review.mjs` injects it only for local/preview builds.

```powershell
npm run test:contrast
npm run test:production
```

The first command checks actual color tokens and theme aliases. The second builds
production locally and checks its resolved routes and bundles for review pages or
draft markers; it never deploys. After that command, rebuild with
`npm run build:preview` before a preview deployment.

Components live in `src/components/ui/`, with CSS in `src/styles/components.css`.
Import the component you need. Cards use default, `meta`, and `footer` slots;
fields require an id, name, and visible label. `.surface-dark` supplies dark theme
tokens. Modal, Tabs, and Toast provide their own small scripts without React.
Modal content and tab panels remain in the initial HTML. Toasts are optional
enhancements and must never be the only place a required error is communicated.

The gallery holds design specimens. The separate form review page calls the
contact and newsletter backend for the selected environment. Font files,
provenance hashes, and OFL licenses are under
`public/fonts/`; usage and budget details are in `docs/FONTS.md`.

## Private dashboard

The preview OAuth app is **Yoge Admin Preview**, owned by
`yogeshmanoharan-dev`. Its exact callback is
`https://yoge-site-preview.yoge-site.workers.dev/admin/callback`. GitHub's
authorization grants access to the public identity needed to check the numeric
owner ID. The Worker discards the access token after requesting that identity.

Store `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` and a random `SESSION_SECRET`
of at least 32 characters as encrypted secrets on **yoge-site-preview**.
`ADMIN_GITHUB_USER_IDS` in `wrangler.jsonc` contains the verified numeric ID.
To check setup, list the secret names with
`npx wrangler secret list --env preview --config wrangler.jsonc`, then open
the [preview dashboard](https://yoge-site-preview.yoge-site.workers.dev/admin).
If GitHub asks to confirm the app, check that the name is **Yoge Admin Preview**.

For a real local GitHub login, use a separate OAuth app with callback
`http://localhost:4321/admin/callback` and place its client ID and secret in the
ignored `.dev.vars` file. Run `npm run setup:local` to generate the local
session signing secret. Automated tests run against an isolated database with a
simulated GitHub provider and do not need a registered local app.

Sessions expire after seven days. Use during the second half of that window
renews the session. **Sign out** immediately revokes the current session in D1.
To revoke access after losing a device, remove the affected owner's ID from the
allowlist and redeploy the affected environment. With the ID removed, existing
sessions fail the owner check. Before restoring access, revoke the owner's
session rows in that environment and resolve access to the GitHub account.

The **Audit log** records sign-in, sign-out and edits. **Messages** and
**Subscribers** have separate deletion controls. Exported subscriber CSVs
contain personal information and belong in private storage outside the repository.

## Public pages and article publishing

After the local build, use the following checks from the repository root.
They create an isolated database and a temporary asset directory. Test content
stays on the test machine.

```text
npm run build
npm run test:public
npm run test:public:browser
npm run test:public:lighthouse
npm run test:production
```

The browser check scans pages at 375 and 1280 pixels, then tests navigation,
forms and layouts with and without JavaScript. Screenshots and the Lighthouse
measurements are written to `test-results/public-pages/`. Lighthouse runs three
mobile audits on each content route and fails if its median performance score
is below 90. The JSON file preserves every measurement.
The production check builds locally and verifies the exclusion of preview
articles, share images and review routes. Rebuild for preview before deploying.

`npm run build:preview` reads only published project and resource titles from
preview D1. It creates separate 1200 × 630 images for those titles and all
published preview articles. A new or renamed D1 item initially uses the default
image. Rebuild and deploy preview to replace it with its title card. At an
approved production release, refresh its own published titles with
`node scripts/snapshot-cards.mjs production` before building. Each environment
uses a separate local snapshot. Articles, RSS, static sitemap and article cards
update together on a rebuild. The project/resource sitemap reads current D1 rows.

After publishing preview, run `npm run smoke -- https://yoge-site-preview.yoge-site.workers.dev`.
Use a phone and laptop for the owner review. Try the menu, the content filters,
the article, the social directory and a return trip from Privacy to Contact.
See the [content guide](CONTENT_GUIDE.md) for editorial steps.

## Before launch (remaining procedures)

The following procedures are planned, not yet implemented or verified:

- Monthly D1 export, Time Travel restore, and rollback rehearsal (Phases 8–9).
- Prelaunch smoke checks across all pages, admin access and security headers (Phase 8).
- Verify scheduled retention runs in hosted logs (Phase 8).
- Dependency, link, content, and free-tier usage review (Phase 8).

Fill in exact tested commands, outputs, owners, and service URLs as each
procedure is built. Do not label these operational until a rehearsal succeeds.
