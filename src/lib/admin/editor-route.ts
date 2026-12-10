import { z } from 'zod';
import type { ContentSection } from './content';

const mainSections = z.enum([
  'social-links',
  'projects',
  'content',
  'resources',
  'now',
  'kind-words',
  'settings',
]);
const recordId = z.uuid();
export interface EditorRoute {
  section: ContentSection;
  mode: 'list' | 'new' | 'edit' | 'delete' | 'settings';
  base: string;
  parentId?: string;
  id?: string;
}

export function parseEditorRoute(path: string): EditorRoute | null {
  const [first, ...segments] = path.split('/');
  const section = mainSections.safeParse(first);
  if (!section.success) return null;
  let route: EditorRoute = { section: section.data, mode: 'list', base: '/admin/' + section.data };
  if (route.section === 'settings')
    return segments.length === 0 ? { ...route, mode: 'settings' } : null;
  if (section.data === 'projects' && segments[1] === 'updates') {
    const parent = recordId.safeParse(segments[0]);
    if (!parent.success) return null;
    route = {
      section: 'project-updates',
      mode: 'list',
      base: '/admin/projects/' + parent.data + '/updates',
      parentId: parent.data,
    };
    segments.splice(0, 2);
  }
  if (!segments.length) return route;
  if (segments.length === 1 && segments[0] === 'new') return { ...route, mode: 'new' };
  const id = recordId.safeParse(segments[0]);
  if (!id.success) return null;
  if (segments.length === 1) return { ...route, mode: 'edit', id: id.data };
  if (segments.length === 2 && segments[1] === 'delete')
    return { ...route, mode: 'delete', id: id.data };
  return null;
}
