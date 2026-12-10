import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** List files the static asset deploy will serve, using URL-encoded paths. */
export function resourceManifest(
  directory = fileURLToPath(new URL('../public/resources/', import.meta.url)),
) {
  const files = {};
  function visit(folder, prefix) {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
      const file = join(folder, entry.name);
      const path = prefix + '/' + encodeURIComponent(entry.name);
      if (entry.isDirectory()) visit(file, path);
      else if (entry.isFile()) files[path] = statSync(file).size;
    }
  }
  visit(directory, '/resources');
  return files;
}
