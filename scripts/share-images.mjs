import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join, dirname } from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { readCardIndex } from './share-index.mjs';

export async function finishPublicAssets(environment) {
  const root = resolve('dist/client');
  const font = await readFile('public/fonts/instrument-serif-latin.woff2');
  const cards = {
    default: 'Building with AI. Sharing what actually works.',
    ...readCardIndex(environment),
  };
  for (const file of await readdir(root, { recursive: true })) {
    if (!file.endsWith('.html')) continue;
    const html = await readFile(join(root, file), 'utf8');
    const slug = html.match(/data-share-slug="([a-z0-9/-]+)"/)?.[1];
    const title = html.match(/data-share-title="([^"]+)"/)?.[1];
    if (slug && title) cards['articles/' + slug] = decodeURIComponent(title);
  }
  const tag = (type, style, children) => ({ type, props: { style, children } });
  for (const [id, title] of Object.entries(cards)) {
    const section = { lab: 'AI Lab', resources: 'Resources', articles: 'Articles' }[
      id.split('/')[0]
    ];
    const label = section ? 'Yoge / ' + section : 'Yogesh Manoharan';
    const tree = tag(
      'div',
      {
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '50px 68px',
        backgroundColor: '#f1f0eb',
        color: '#141312',
        borderBottom: '32px solid #ff5a1f',
      },
      [
        tag('div', { fontSize: 36 }, label),
        tag(
          'div',
          {
            fontSize: title.length > 90 ? 60 : title.length > 55 ? 76 : 92,
            lineHeight: 1.02,
            maxWidth: 1030,
          },
          title,
        ),
        tag('div', { fontSize: 52 }, 'yoge.'),
      ],
    );
    const svg = await satori(tree, {
      width: 1200,
      height: 630,
      fonts: [{ name: 'Instrument Serif', data: font, weight: 400, style: 'normal' }],
    });
    const dest = join(root, 'og', id + '.png');
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, new Resvg(svg).render().asPng());
  }
  if (environment !== 'production') {
    const headersFile = join(root, '_headers');
    const headers = await readFile(headersFile, 'utf8');
    await writeFile(
      headersFile,
      headers.replace(/^\/\*\r?$/m, '/*\n  X-Robots-Tag: noindex, nofollow'),
    );
  }
  console.log(
    'Generated ' +
      Object.keys(cards).length +
      ' share images (1200 × 630) for ' +
      environment +
      '.',
  );
}
