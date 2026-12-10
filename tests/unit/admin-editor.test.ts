import { describe, expect, it } from 'vitest';
import { parseEditorRoute } from '../../src/lib/admin/editor-route';
import { markdownBlocks, markdownSpans } from '../../src/lib/admin/markdown';

describe('content editor routing', () => {
  const id = '84b7f4ca-cae5-4418-8501-5d10ff086fbe';
  const entry = '45ad8b3e-b061-4a18-b23d-aad34215b8ce';
  it('ties update actions to the parent project in the route', () => {
    expect(parseEditorRoute('projects/' + id + '/updates/' + entry + '/delete')).toMatchObject({
      section: 'project-updates',
      mode: 'delete',
      parentId: id,
      id: entry,
      base: '/admin/projects/' + id + '/updates',
    });
  });
  it('rejects unrelated sections, malformed record IDs, and extra path components', () => {
    for (const path of [
      'other',
      'settings/new',
      'now/new/delete',
      'projects/bad/updates/new',
      'content/' + id + '/extra',
      'project-updates/new',
      'social-links/' + id + '/delete/extra',
    ]) {
      expect(parseEditorRoute(path)).toBeNull();
    }
  });
});

describe('admin Markdown preview', () => {
  it('groups lines, lists and code without interpreting raw content as HTML', () => {
    const blocks = markdownBlocks(
      '# Progress\r\n\r\nA paragraph\ncontinues.\n- one\n- two\n```\n# inside code\n```\nAnother paragraph',
    );
    expect(blocks).toEqual([
      { type: 'heading', lines: ['Progress'] },
      { type: 'paragraph', lines: ['A paragraph', 'continues.'] },
      { type: 'list', lines: ['one', 'two'] },
      { type: 'code', lines: ['# inside code'] },
      { type: 'paragraph', lines: ['Another paragraph'] },
    ]);
    expect(markdownSpans('<p>Text</p>')).toEqual([{ type: 'text', text: '<p>Text</p>' }]);
  });
  it('renders known marks and only emits HTTPS link targets', () => {
    const spans = markdownSpans(
      'A **bold** and *italic* with `code` and [GitHub](https://github.com).',
    );
    expect(spans.filter((span) => span.type !== 'text')).toEqual([
      { type: 'strong', text: 'bold' },
      { type: 'em', text: 'italic' },
      { type: 'code', text: 'code' },
      { type: 'link', text: 'GitHub', href: 'https://github.com/' },
    ]);
    expect(markdownSpans('[broken](http://example.org)').map((span) => span.type)).toEqual([
      'text',
    ]);
  });
});
