import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { cookieOptions, endSession, getAdminConfig, sessionCookie } from '../../lib/admin/auth';

export const POST: APIRoute = async ({ cookies, locals, redirect }) => {
  const token = cookies.get(sessionCookie)?.value;
  const config = getAdminConfig(env);
  if (!locals.admin || !token || !config)
    return new Response('Sign in to continue.', { status: 401 });
  await endSession(config, token, locals.admin.userId);
  cookies.delete(sessionCookie, cookieOptions);
  return redirect('/admin/login', 303);
};
