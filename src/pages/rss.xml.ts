import type { APIRoute } from 'astro';
import { publicArticles, escapeXml } from '../lib/publication';
export const prerender = true;
export const GET: APIRoute = async ({ site }) => {
  const items = (await publicArticles()).map((a) => {
    const link = escapeXml(new URL('/articles/' + a.id, site).href);
    return (
      '<item><title>' +
      escapeXml(a.data.title) +
      '</title><link>' +
      link +
      '</link><guid>' +
      link +
      '</guid><description>' +
      escapeXml(a.data.description) +
      '</description><pubDate>' +
      a.data.published.toUTCString() +
      '</pubDate></item>'
    );
  });
  return new Response(
    '<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel><title>Articles by Yoge</title><link>' +
      escapeXml(new URL('/content', site).href) +
      '</link><description>Articles from Yogesh Manoharan.</description><language>en</language>' +
      items.join('') +
      '</channel></rss>',
    { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } },
  );
};
