import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
export const GET: APIRoute = () => {
  const key = (env as { TURNSTILE_SITE_KEY?: string }).TURNSTILE_SITE_KEY;
  return Response.json(key ? { siteKey: key } : { available: false }, {
    status: key ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
};
