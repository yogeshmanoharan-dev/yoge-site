import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import {
  cookieOptions,
  createSession,
  getAdminConfig,
  getGitHubIdentity,
  loginOrigin,
  oauthCode,
  oauthCookie,
  sessionCookie,
  verifyOAuthState,
} from '../../lib/admin/auth';

export const GET: APIRoute = async ({ cookies, request, url, redirect }) => {
  const transaction = cookies.get(oauthCookie)?.value;
  cookies.delete(oauthCookie, cookieOptions);
  const config = getAdminConfig(env);
  if (!config) return new Response('Admin sign-in is being configured.', { status: 503 });
  const code = oauthCode.safeParse(url.searchParams.get('code'));
  const verifier = await verifyOAuthState(
    config.SESSION_SECRET,
    transaction,
    url.searchParams.get('state'),
  );
  if (!code.success || !verifier || url.origin !== loginOrigin(config))
    return new Response(
      'This sign-in request expired or was cancelled. Return to /admin/login to try again.',
      { status: 400 },
    );
  let userId: string;
  try {
    userId = await getGitHubIdentity(config, code.data, verifier);
  } catch {
    return new Response(
      'GitHub sign-in could not be completed. Return to /admin/login to try again.',
      { status: 502 },
    );
  }
  const session = await createSession(config, userId, request.headers.get('User-Agent') ?? '');
  if (!session)
    return new Response('This GitHub account does not have admin access.', { status: 403 });
  cookies.set(sessionCookie, session.token, { ...cookieOptions, expires: session.expires });
  return redirect('/admin', 303);
};
