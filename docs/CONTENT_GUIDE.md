# Content guide

Use the private dashboard for links, projects, resources, monthly updates and site copy.
Articles and the Uses page are edited as Markdown files in Git.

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
affected public pages. Published projects appear in the AI Lab. Published content
links appear in Content alongside articles. Each resource needs both its public
file and its published dashboard record. The homepage hides empty collections.

## Articles and resource files

Create a lowercase, hyphenated `.mdx` file under `src/content/articles/`.
Its filename sets its public address. MDX uses Markdown for the text and a short
block between two `---` lines at the top for publication details.

- Enter `title`, `description` and a real `published` date in YYYY-MM-DD format.
- Set `visibility: draft` while writing. Set `visibility: published` for an approved public article.
- Add `updated` for a substantive revision. Add an HTTPS `canonical` URL if the original edition appeared elsewhere.
- To publish only on preview, put the file in `src/content/articles/preview/` and use `visibility: preview`.

The approved [Lab guide](../src/content/articles/preview/how-to-read-the-ai-lab.mdx)
is a working example. Preview-only articles stay out of the production route list,
RSS, sitemap and sharing images. Publishing this guide in production requires a
separate editorial decision.

The Uses page reads `src/content/uses.mdx`. It currently describes tools verified
in this repository. Add personal software or equipment only when Yoge confirms it.

Commit resource files under `public/resources/` with an extension, for example
`/resources/files/worksheet.pdf`. Keep each file within the static asset size
limit and document its license. In the dashboard, enter the deployed path, exact
size in bytes, format and version. Open the public detail page and download the
file before announcing it. Files committed here are public even if the listing
is still a draft.

## Newsletter and contact

Until newsletter delivery is implemented and enabled, use the specified copy:
"You're on the list. I'll email you when the newsletter launches."
Do not promise a confirmation email that the system cannot send.

Yoge chose the form and published social profiles for contact and privacy
requests. Turnstile requires JavaScript to verify a submission. Readers who
disable it can use the profile directory. Keep the alert inbox, subscriber
addresses, contact messages and consent records private.
