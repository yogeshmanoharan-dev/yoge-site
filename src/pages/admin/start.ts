import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import {
  beginOAuth,
  cookieOptions,
  getAdminConfig,
  loginOrigin,
  oauthCookie,
  oauthSeconds,
} from '../../lib/admin/auth';

export const GET: APIRoute = async ({ cookies, redirect, url }) => {
  const config = getAdminConfig(env);
  if (!config) return new Response('Admin sign-in is being configured.', { status: 503 });
  const origin = loginOrigin(config);
  if (url.origin !== origin) return redirect(origin + '/admin/start', 302);
  const flow = await beginOAuth(config);
  cookies.set(oauthCookie, flow.cookie, { ...cookieOptions, maxAge: oauthSeconds });
  return redirect(flow.url.toString(), 302);
};
