import { existsSync, readFileSync } from 'node:fs';
export function readCardIndex(environment) {
  const path = '.cache/share-' + environment + '.json';
  if (!existsSync(path)) return {};
  const index = JSON.parse(readFileSync(path, 'utf8'));
  if (
    !index ||
    typeof index !== 'object' ||
    Array.isArray(index) ||
    !Object.entries(index).every(
      ([id, title]) =>
        /^(lab|resources)\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) &&
        typeof title === 'string' &&
        title.length > 0,
    )
  )
    throw Error('Invalid public share-card index.');
  return index;
}
