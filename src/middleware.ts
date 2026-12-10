import { defineMiddleware } from 'astro:middleware';
import type { APIContext, MiddlewareNext } from 'astro';
import { env } from 'cloudflare:workers';
import { cookieOptions, getAdminConfig, readSession, sessionCookie } from './lib/admin/auth';

const publicAuth = new Set(['/admin/login', '/admin/start', '/admin/callback']);

async function protectAdmin(
  context: APIContext,
  next: MiddlewareNext,
  path: string,
  action: boolean,
) {
  const read = ['GET', 'HEAD'].includes(context.request.method);
  if (publicAuth.has(path) && read) return next();
  const token = context.cookies.get(sessionCookie)?.value;
  const config = token && getAdminConfig(env);
  const session = token && config ? await readSession(config, token) : null;
  if (!session) {
    if (token) context.cookies.delete(sessionCookie, cookieOptions);
    return read && !action
      ? context.redirect('/admin/login', 302)
      : new Response('Sign in to continue.', { status: 401 });
  }
  if (!read && context.request.headers.get('Origin') !== context.url.origin)
    return new Response('Request origin was not accepted.', { status: 403 });
  context.locals.admin = session.admin;
  if (session.renewal)
    context.cookies.set(sessionCookie, token!, { ...cookieOptions, expires: session.renewal });
  return next();
}

export const onRequest = defineMiddleware(async (context, next) => {
  const requestId = crypto.randomUUID();
  context.locals.requestId = requestId;
  let response: Response;
  let privateRoute = false;
  let oauthRoute = false;
  try {
    const path = decodeURIComponent(context.url.pathname).replace(/\/+$/, '');
    oauthRoute = publicAuth.has(path);
    const action = /^\/_actions\/admin(?:[./]|$)/.test(path);
    privateRoute =
      action || /^\/admin(?:\/|$)/.test(path) || /^\/admin(?:\/|$)/.test(context.routePattern);
    response = privateRoute ? await protectAdmin(context, next, path, action) : await next();
  } catch {
    response =
      context.url.pathname === '/500'
        ? new Response('Temporarily unavailable.', { status: 500 })
        : await context.rewrite('/500');
  }
  if (response.status >= 500)
    console.error('Request failed', { requestId, status: response.status });
  const result = new Response(response.body, response);
  if (env.APP_ENV !== 'production') result.headers.set('X-Robots-Tag', 'noindex, nofollow');
  result.headers.set('X-Request-Id', requestId);
  result.headers.set('X-Content-Type-Options', 'nosniff');
  result.headers.set('X-Frame-Options', 'DENY');
  result.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (!result.headers.has('Referrer-Policy'))
    result.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (context.url.protocol === 'https:')
    result.headers.set('Strict-Transport-Security', 'max-age=31536000');
  // Astro adds the page-specific script and stylesheet hashes. Ancestor restrictions require a header.
  result.headers.append(
    'Content-Security-Policy',
    "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
  );
  if (privateRoute) {
    // Native form posts need the browser's same-origin Origin header for CSRF checks.
    // Auth redirects carry a code or state and must suppress the referrer altogether.
    result.headers.set('Referrer-Policy', oauthRoute ? 'no-referrer' : 'same-origin');
    result.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  if (
    privateRoute ||
    context.url.pathname.startsWith('/_actions/') ||
    context.url.pathname.startsWith('/api/')
  )
    result.headers.set('Cache-Control', 'no-store');
  return result;
});
