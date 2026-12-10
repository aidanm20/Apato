// Copies the app's real migrations into the isolated e2e Supabase project.
// - Prepends a bootstrap for `listings` / `units`, which predate the migration
//   history (0001 references listings(id)).
// - Renames files to unique versions: the source folder has two 0005_* and two
//   0006_* files, which the Supabase CLI would reject as duplicate versions.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, '../../supabase/migrations');
const dest = path.resolve(here, '../supabase/migrations');

fs.rmSync(dest, { recursive: true, force: true });
fs.mkdirSync(dest, { recursive: true });

fs.copyFileSync(path.resolve(here, '../sql/bootstrap_listings.sql'), path.join(dest, '20000101000000_bootstrap_listings.sql'));

const files = fs.readdirSync(src).filter((f) => f.endsWith('.sql')).sort();
files.forEach((file, index) => {
  const version = `200001010${String(index + 1).padStart(5, '0')}`;
  fs.copyFileSync(path.join(src, file), path.join(dest, `${version}_${file.replace(/^\d+_/, '').replace(/\.sql$/, '')}.sql`));
});
console.log(`synced ${files.length} migrations (+ bootstrap) into ${dest}`);
