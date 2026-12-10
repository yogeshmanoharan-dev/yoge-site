import { defineAction, ActionError } from 'astro:actions';
import { env } from 'cloudflare:workers';
import { audienceInput, changeAudience } from '../lib/admin/audience';

export const audienceAction = defineAction({
  accept: 'form',
  input: audienceInput,
  handler: async (data, { locals, request }) => {
    if (!locals.admin)
      throw new ActionError({ code: 'UNAUTHORIZED', message: 'Sign in to continue.' });
    if (request.headers.get('origin') !== new URL(request.url).origin)
      throw new ActionError({ code: 'FORBIDDEN', message: 'Submit this form from the dashboard.' });
    try {
      const changed = await changeAudience(env.DB, locals.admin.userId, data);
      return { changed };
    } catch {
      console.error('Admin audience operation failed.', { requestId: locals.requestId });
      throw new ActionError({
        code: 'SERVICE_UNAVAILABLE',
        message: 'Reload this entry to check its current status.',
      });
    }
  },
});
