import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { exportSubscribers, subscriberStatus } from '../../../lib/admin/audience';
export const GET: APIRoute = async ({ locals, url }) => {
  if (!locals.admin) return new Response('Sign in to continue.', { status: 401 });
  const status = subscriberStatus.optional().safeParse(url.searchParams.get('status') || undefined);
  if (!status.success) return new Response('Invalid status.', { status: 400 });
  return new Response(await exportSubscribers(env.DB, status.data), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="yoge-subscribers.csv"',
      'Cache-Control': 'private, no-store',
    },
  });
};
