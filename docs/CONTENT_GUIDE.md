# Content guide

Use the private dashboard to edit site copy and database content. Native articles
and the Uses page are scheduled for Phase 5.

## Identity and claims

Use specification §2 as the only source for personal claims. The approved name
is Yogesh Manoharan, creator name Yoge, based in India. Yoge approved hero B,
the sub-line, About paragraphs and call-to-action labels in Phase 2.

Never invent achievements, projects, reviews, statistics, job titles, clients,
results, or profile addresses. The banned descriptions are listed in `AGENTS.md`.

## Publication rules

- Social profiles other than the verified GitHub and LinkedIn URLs start
  unpublished until Yoge supplies the real links.
- Project statuses are Idea, Researching, In development, Prototype, Live, or
  Paused. Describe unfinished functionality as planned work.
- Keep placeholders marked `TODO(yoge)` unpublished. Development-only demo
  records may not be seeded into production.
- Hide empty homepage sections. Dedicated collection pages may explain that
  content is coming soon without inventing example items.
- Publish testimonials only with permission and a real source URL.
- Use a real, unaltered headshot supplied by Yoge when one is available.

## Editing in the dashboard

Open **Social links** in the dashboard to add a profile. Choose the platform,
enter its display name and full HTTPS profile URL, and save. Use **Test link** to
check the destination. Select **Published** when the profile is ready. The Up
and Down controls work with a keyboard. The drag handle also reorders profiles.

In **Projects**, select the current status and list planned functionality as
plans. Open a saved project to add a dated update. **Now** entries and project
updates have a Markdown preview. Save an entry with **Published** cleared to keep
it as a draft. For **Kind words**, record the source URL and permission before
publishing.

Use **Settings** for homepage text, search defaults and feature flags. The brand
statement headline requires a published live project. Saving changes refreshes
the homepage. Content for future public collection pages can be prepared as drafts.

## Articles and resource files

Articles will use MDX content collections. The eventual template must include
real publication/update dates, a description, and optional original canonical
URL. Preview every article before merging and deploying it.

Resource files will be committed under `public/resources/`. Keep each file
within the verified static asset size limit, use a stable filename, document
its license, and create its database metadata through admin after deployment.
Do not upload private or unlicensed material.

## Newsletter and contact

Until newsletter delivery is implemented and enabled, use the specified copy:
"You're on the list. I'll email you when the newsletter launches."
Do not promise a confirmation email that the system cannot send.

A public contact email must be explicitly supplied by Yoge. The private alert
email, subscriber addresses, contact messages, and consent records are not
public content and must not enter this repository.
