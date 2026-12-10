import { platforms } from '../../db/schema';
import type { ContentRow, ContentSection } from './content';
import { heroHeadlines } from './content-fields';
import { resourceFiles } from './resources';

export type EditorRow = ContentRow;
type Choice = { value: string; label: string };
type FieldType =
  'text' | 'area' | 'markdown' | 'url' | 'date' | 'month' | 'number' | 'check' | 'select';
export interface EditorField {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  hint?: string;
  choices?: Choice[];
  initial?: string;
}
interface FieldGroup {
  title: string;
  fields: EditorField[];
}
interface EditorDefinition {
  plural: string;
  singular: string;
  nameKey: string;
  groups: FieldGroup[];
}

const text = (name: string, label: string, required = false): EditorField => ({
  name,
  label,
  type: 'text',
  required,
});
const area = (name: string, label: string, required = false, hint?: string): EditorField => ({
  name,
  label,
  type: 'area',
  required,
  hint,
});
const check = (name: string, label: string, initial?: string): EditorField => ({
  name,
  label,
  type: 'check',
  initial,
});
const url = (name: string, label: string, required = false): EditorField => ({
  name,
  label,
  type: 'url',
  required,
});
const select = (name: string, label: string, choices: Choice[], initial?: string): EditorField => ({
  name,
  label,
  type: 'select',
  required: true,
  choices,
  initial,
});
const choice = (value: string, label: string): Choice => ({ value, label });
const published = check('is_published', 'Published');
const featured = check('is_featured', 'Featured');
const sortOrder: EditorField = {
  name: 'sort_order',
  label: 'Display order',
  type: 'number',
  initial: '0',
  hint: 'Lower numbers appear first.',
};
const slug: EditorField = {
  ...text('slug', 'URL slug'),
  hint: 'Leave blank to generate from the title. Changing a published slug changes its address.',
};
const body: EditorField = {
  name: 'body_md',
  label: 'Body',
  type: 'markdown',
  required: true,
  hint: 'Write in Markdown. Use Preview to check headings, lists, emphasis and links.',
};
const platformNames: Record<(typeof platforms)[number], string> = {
  youtube: 'YouTube',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  x: 'X',
  github: 'GitHub',
  facebook: 'Facebook',
  threads: 'Threads',
  medium: 'Medium',
  reddit: 'Reddit',
  discord: 'Discord',
  fiverr: 'Fiverr',
  upwork: 'Upwork',
  email: 'Email',
  website: 'Website',
  other: 'Other',
};
const date = (name: string, label: string): EditorField => ({ name, label, type: 'date' });
const localImage = (name: string, label: string): EditorField => ({
  ...text(name, label),
  hint: 'Enter the path to an image on this site, starting with /.',
});

export const editorDefinitions: Record<ContentSection, EditorDefinition> = {
  'social-links': {
    plural: 'Social links',
    singular: 'social link',
    nameKey: 'label',
    groups: [
      {
        title: 'Profile',
        fields: [
          select(
            'platform',
            'Platform',
            platforms.map((p) => choice(p, platformNames[p])),
          ),
          text('label', 'Display name', true),
          text('handle', 'Handle'),
          url('url', 'Profile URL'),
        ],
      },
      {
        title: 'Visibility',
        fields: [
          published,
          check('is_primary', 'Primary profile'),
          check('show_on_links_page', 'Show on the links page', 'on'),
        ],
      },
    ],
  },
  projects: {
    plural: 'Projects',
    singular: 'project',
    nameKey: 'title',
    groups: [
      {
        title: 'Project details',
        fields: [
          text('title', 'Title', true),
          slug,
          text('tagline', 'Tagline', true),
          area('summary', 'Summary', true),
          select(
            'status',
            'Project status',
            [
              choice('idea', 'Idea'),
              choice('researching', 'Researching'),
              choice('in_development', 'In development'),
              choice('prototype', 'Prototype'),
              choice('live', 'Live'),
              choice('paused', 'Paused'),
            ],
            'idea',
          ),
          date('started_at', 'Start date'),
        ],
      },
      {
        title: 'How it works',
        fields: [
          area('problem', 'Problem'),
          area('approach', 'Approach'),
          {
            ...text('stack', 'Technology stack'),
            hint: 'Separate each tool or technology with a comma.',
          },
          area('ai_assistance_note', 'AI assistance note'),
        ],
      },
      {
        title: 'Links and cover',
        fields: [
          url('repo_url', 'Repository URL'),
          url('demo_url', 'Demo URL'),
          localImage('cover_image', 'Cover image path'),
        ],
      },
      { title: 'Visibility', fields: [published, featured, sortOrder] },
    ],
  },
  'project-updates': {
    plural: 'Project updates',
    singular: 'project update',
    nameKey: 'title',
    groups: [
      { title: 'Update', fields: [text('title', 'Title', true), body] },
      { title: 'Visibility', fields: [published, sortOrder] },
    ],
  },
  content: {
    plural: 'Content items',
    singular: 'content item',
    nameKey: 'title',
    groups: [
      {
        title: 'Content details',
        fields: [
          text('title', 'Title', true),
          select('type', 'Type', [
            choice('video', 'Video'),
            choice('short', 'Short'),
            choice('article_external', 'External article'),
            choice('post', 'Post'),
            choice('podcast', 'Podcast'),
          ]),
          text('platform', 'Platform', true),
          url('url', 'Content URL', true),
          area('description', 'Description'),
          url('thumbnail_url', 'Thumbnail URL'),
          date('published_at', 'Original publication date'),
        ],
      },
      { title: 'Visibility', fields: [published, featured, sortOrder] },
    ],
  },
  resources: {
    plural: 'Resources',
    singular: 'resource',
    nameKey: 'title',
    groups: [
      {
        title: 'Resource details',
        fields: [
          text('title', 'Title', true),
          slug,
          area('description', 'Description', true),
          text('audience', 'Audience'),
          area('what_inside', 'What’s inside', false, 'Enter one item per line.'),
        ],
      },
      {
        title: 'Download',
        fields: [
          {
            ...select(
              'file_path',
              'Resource file',
              Object.entries(resourceFiles).map(([path, bytes]) =>
                choice(path, `${path} (${bytes.toLocaleString('en')} bytes)`),
              ),
            ),
            hint: Object.keys(resourceFiles).length
              ? 'Only deployed files are listed.'
              : 'Add the file to public/resources/ and deploy it to make it available here.',
          },
          text('format', 'Format', true),
          text('version', 'Version', true),
          localImage('preview_image', 'Preview image path'),
          url('related_url', 'Related URL'),
        ],
      },
      { title: 'Visibility', fields: [published, sortOrder] },
    ],
  },
  now: {
    plural: 'Now entries',
    singular: 'monthly entry',
    nameKey: 'month',
    groups: [
      {
        title: 'Monthly entry',
        fields: [{ name: 'month', label: 'Month', type: 'month', required: true }, body],
      },
      { title: 'Visibility', fields: [published, sortOrder] },
    ],
  },
  'kind-words': {
    plural: 'Kind words',
    singular: 'testimonial',
    nameKey: 'author_name',
    groups: [
      {
        title: 'Testimonial',
        fields: [
          area('quote', 'Quote', true),
          text('author_name', 'Author name', true),
          text('author_context', 'Author context'),
        ],
      },
      {
        title: 'Source and permission',
        fields: [
          select('source_platform', 'Source platform', [
            choice('fiverr', 'Fiverr'),
            choice('upwork', 'Upwork'),
            choice('other', 'Other'),
          ]),
          url('source_url', 'Source URL'),
          check('permission_confirmed', 'I have the author’s permission to publish this quote.'),
        ],
      },
      { title: 'Visibility', fields: [published, sortOrder] },
    ],
  },
  settings: {
    plural: 'Settings',
    singular: 'settings',
    nameKey: '',
    groups: [
      {
        title: 'Homepage',
        fields: [
          text('hero_eyebrow', 'Name above the headline', true),
          {
            ...select(
              'hero_headline',
              'Hero headline',
              heroHeadlines.map((headline, i) =>
                choice(headline, `${['A', 'B', 'C'][i]} · ${headline}`),
              ),
            ),
            hint: 'Option C requires a published, live AI project.',
          },
          area('hero_subline', 'Hero sub-line', true),
          text('primary_cta', 'Primary button label', true),
          text('secondary_cta', 'Secondary button label', true),
        ],
      },
      {
        title: 'About',
        fields: [
          area('about_short', 'Short biography', true, 'Separate paragraphs with a blank line.'),
          text('availability_note', 'Availability note'),
        ],
      },
      {
        title: 'Search previews',
        fields: [
          text('seo_title', 'Default page title', true),
          area('seo_description', 'Default description', true),
        ],
      },
      {
        title: 'Features',
        fields: [
          check('kind_words_enabled', 'Show published testimonials'),
          {
            ...check('newsletter_emails_enabled', 'Enable newsletter emails'),
            hint: 'Delivery requires a configured email provider and a verified sending domain.',
          },
        ],
      },
    ],
  },
};

export function rowLabel(section: ContentSection, row: EditorRow): string {
  return String(row[editorDefinitions[section].nameKey] || editorDefinitions[section].singular);
}
