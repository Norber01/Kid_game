// After `next build`: list every build file so the service worker can keep
// them all on the phone at install, including chunks a page loads later.
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const out = new URL('../out/', import.meta.url).pathname;
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.push('/' + relative(out, p).split('\\').join('/'));
  }
};
walk(join(out, '_next/static'));
writeFileSync(join(out, 'precache.json'), JSON.stringify(files));
console.log(`precache.json: ${files.length} build files`);
