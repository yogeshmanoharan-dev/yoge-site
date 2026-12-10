import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const [environment] = process.argv.slice(2);
if (!['local', 'preview', 'production'].includes(environment))
  throw Error('Choose a site environment.');
const args = [
  'd1',
  'execute',
  'DB',
  '--config',
  'wrangler.jsonc',
  ...(environment === 'local' ? ['--local'] : ['--env', environment, '--remote']),
  '--command',
  "SELECT 'lab/'||slug AS path,title FROM projects WHERE is_published=1 UNION ALL SELECT 'resources/'||slug,title FROM resources WHERE is_published=1 ORDER BY path",
  '--json',
];
const run = spawnSync(
  process.execPath,
  [fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url)), ...args],
  { encoding: 'utf8' },
);
if (run.status !== 0)
  throw Error('Unable to read public share-card titles for ' + environment + '.');
const rows = JSON.parse(run.stdout)[0].results;
if (
  !rows.every(
    (r) =>
      /^(lab|resources)\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.path) && typeof r.title === 'string',
  )
)
  throw Error('Invalid public card record.');
mkdirSync('.cache', { recursive: true });
writeFileSync(
  '.cache/share-' + environment + '.json',
  JSON.stringify(Object.fromEntries(rows.map((r) => [r.path, r.title]))),
);
console.log(
  'Read ' + rows.length + ' published project and resource titles for ' + environment + '.',
);
