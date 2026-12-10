# Phase 4 private dashboard

The dashboard is running on the preview Worker. Its eleven sections cover the
overview, inbox, subscribers, social profiles, projects, content, resources,
monthly updates, client reviews, settings and audit history. [Open preview admin](https://yoge-site-preview.yoge-site.workers.dev/admin).

Sign-in verifies GitHub's numeric owner ID. GitHub tokens are discarded after the
identity check. D1 stores session hashes and the history of content changes.
The homepage reads published profiles and approved copy from D1. No migration
was needed for Phase 4.

## Recorded checks

| Command                                                            | Result                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                                                    | Astro checked 97 files with zero errors, warnings or hints. ESLint, Prettier, 4 deployment checks, 44 contrast checks and the local build passed.                                                                                                                                                          |
| `npm run test:backend`                                             | 7 test files, 32 tests passed.                                                                                                                                                                                                                                                                             |
| `node tests/integration/admin.mjs`                                 | The compiled Worker rejected the wrong numeric GitHub ID, granted a session to the allowed test ID and guarded all 35 enumerated admin views. CRUD, Markdown preview, publication rules, settings, audience actions, CSV, audit history and logout passed on isolated D1. GitHub responses were simulated. |
| `node tests/integration/backend.mjs`                               | All five public-backend scenarios passed, including forms, redirects and retention.                                                                                                                                                                                                                        |
| `npm run test:admin:browser`                                       | Chromium passed sign-in screen, keyboard navigation, native draft profile creation/edit/deletion and sign-out with JavaScript disabled. Screenshots cover 375, 768, 1280 and 1920 px in `test-results/admin-browser/`.                                                                                     |
| `npm run test:production`                                          | The local production build excluded review routes and draft markers. Astro emitted its existing syntax-highlighting warning.                                                                                                                                                                               |
| `npm run build:preview` and `npm run deploy:preview`               | Deployed dashboard code to `yoge-site-preview`, version `b1db0c62-b12b-4ce5-89d6-9bb3b0591a2e`.                                                                                                                                                                                                            |
| `npm run smoke -- https://yoge-site-preview.yoge-site.workers.dev` | Passed homepage, stylesheet, privacy headers, D1 health and private dashboard redirect.                                                                                                                                                                                                                    |
| `npm audit --omit=dev`                                             | Reported 9 dependency findings, 5 moderate and 4 high, through Astro's SVG build tooling and the Cloudflare development toolchain. Dependency remediation is open.                                                                                                                                         |

The Windows and Ubuntu jobs both passed for dashboard commit `774f8e7`.
The Ubuntu job also uploaded the Chromium screenshots. The dependency audit is
reported separately and does not block CI. [GitHub Actions results](https://github.com/yogeshmanoharan-dev/yoge-site/actions/runs/48612231837).

Browser testing surfaced an HTTP 403 on native form submissions. Management pages
now use the same-origin referrer policy so Chromium supplies the origin on
local saves. OAuth routes suppress referrers, and external writes still fail.

The repository currently contains no downloadable resource files. Unit tests
cover file lookup and size. The compiled application checks that missing files
are rejected. YouTube item titles are entered manually.

## Owner review

On 10 December 2026, GitHub requested access to public data only for **Yoge
Admin Preview**. Signing in with Yoge's account opened **Overview**. The
**Social links** screen showed the GitHub and LinkedIn profiles from §2, both
marked **Published**. The client secret is stored in the preview Worker's
encrypted settings. Local integration tests use a simulated GitHub provider.

The following read-only check returned one `login` at `2026-12-10T18:16:57.466Z`
for the configured owner. The hosted smoke check in the table also passed after
the encrypted setting was saved.

```powershell
npx wrangler d1 execute yoge-site-preview --env preview --config wrangler.jsonc --remote --command "SELECT at, action FROM audit_log WHERE actor='355642230' AND action='login' ORDER BY at DESC LIMIT 1" --json
```

Yoge supplied his Instagram and YouTube URLs. Both were added through the
authenticated dashboard, alongside GitHub and LinkedIn. The preview homepage
showed both new links under **Keep in touch**. Each returned HTTP `302` with
the exact supplied destination. The `HEAD` requests leave click counts intact.

```powershell
curl.exe --silent --show-error --head --output NUL --write-out 'Instagram %{http_code} %{redirect_url}' https://yoge-site-preview.yoge-site.workers.dev/r/social/instagram
# Instagram 302 https://www.instagram.com/yogeshmanoharan_ai/
curl.exe --silent --show-error --head --output NUL --write-out 'YouTube %{http_code} %{redirect_url}' https://yoge-site-preview.yoge-site.workers.dev/r/social/youtube
# YouTube 302 https://www.youtube.com/@Yogeshmanoharan_ai
```

The database recorded a `create` action by the owner and `is_published = 1`
for each profile. [Preview homepage](https://yoge-site-preview.yoge-site.workers.dev/#connect)
and [profile editor](https://yoge-site-preview.yoge-site.workers.dev/admin/social-links).

```powershell
npx wrangler d1 execute yoge-site-preview --env preview --config wrangler.jsonc --remote --command "SELECT s.platform, s.is_published, a.action FROM social_links AS s JOIN audit_log AS a ON a.entity_id=s.id AND a.entity='social_links' WHERE a.actor='355642230' AND s.platform IN ('instagram','youtube') ORDER BY s.platform, a.at" --json
```

Phase 5 begins after Yoge approves this dashboard.
