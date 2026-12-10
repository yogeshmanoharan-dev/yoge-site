import { ActionError, defineAction } from 'astro:actions';
import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { contentSections, mutateContent } from '../lib/admin/content';

export const contentAction = defineAction({
  accept: 'form',
  handler: async (form, { request, locals }) => {
    if (!locals.admin)
      throw new ActionError({ code: 'UNAUTHORIZED', message: 'Please sign in to continue.' });
    if (request.headers.get('Origin') !== new URL(request.url).origin) {
      throw new ActionError({ code: 'FORBIDDEN', message: 'Submit the form from the dashboard.' });
    }
    const section = z.enum(contentSections).safeParse(form.get('section'));
    if (!section.success)
      throw new ActionError({ code: 'BAD_REQUEST', message: 'Unknown content section.' });
    try {
      return await mutateContent({
        db: env.DB,
        actor: locals.admin.userId,
        origin: env.PUBLIC_SITE_URL,
        section: section.data,
        form,
      });
    } catch {
      console.error('Admin content operation failed.', { requestId: locals.requestId });
      throw new ActionError({
        code: 'SERVICE_UNAVAILABLE',
        message:
          'The dashboard could not confirm this change. Reload the section to check before saving again.',
      });
    }
  },
});
