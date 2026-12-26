/** Tells the launcher what is out of date: exit code 1 the packages, 2 the build, 0 nothing. */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')); const at = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
const newest = (d) => fs.readdirSync(d, { recursive: true, withFileTypes: true }).reduce((n, e) => (e.isFile() ? Math.max(n, at(path.join(e.parentPath, e.name))) : n), 0);
if (at('package-lock.json') > at('node_modules/.package-lock.json') || !fs.existsSync('node_modules/react')) process.exit(1);
const built = at('dist/app/package.json'); process.exit(['src', 'engine', 'electron', 'shared', 'art', 'scripts'].some((d) => newest(d) > built) || at('package.json') > built ? 2 : 0);
