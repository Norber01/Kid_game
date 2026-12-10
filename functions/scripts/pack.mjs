// Make a clean, self-contained folder for `firebase deploy`.
// The monorepo's package.json uses pnpm "workspace:*" links that npm (used by
// Firebase's builders) cannot read, so we ship only the bundle plus its two
// real runtime dependencies, installed with npm so a lockfile is included.
import { execSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, '.deploy');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'lib'), { recursive: true });
copyFileSync(join(root, 'lib', 'index.js'), join(out, 'lib', 'index.js'));
writeFileSync(
  join(out, 'package.json'),
  JSON.stringify({ name: 'funpath-functions', private: true, type: 'module', main: 'lib/index.js', engines: pkg.engines, dependencies: pkg.dependencies }, null, 2),
);
// Settings the functions read at runtime (not secrets: those live in Secret Manager).
writeFileSync(join(out, '.env'), `PLATFORM_ADMIN_EMAILS=${(process.env.PLATFORM_ADMIN_EMAILS ?? '').replace(/[^A-Za-z0-9@._+,-]/g, '')}\n`);
execSync('npm install --omit=dev --no-audit --no-fund --loglevel=error', { cwd: out, stdio: 'inherit' });
console.log('Packed functions into', out);
