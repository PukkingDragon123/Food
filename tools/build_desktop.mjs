// Build the Windows x64 desktop app: node tools/build_desktop.mjs [--platform=win32] [--arch=x64] [--no-zip]
// 1. production vite build into release/app/dist   2. Electron shell + manifest beside it
// 3. @electron/packager for the target   4. zip for download
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const platform = arg('platform', 'win32'), arch = arg('arch', 'x64');
const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const electronVersion = JSON.parse(readFileSync(path.join(ROOT, 'node_modules/electron/package.json'), 'utf8')).version;
const REL = path.join(ROOT, 'release'), APP = path.join(REL, 'app');

rmSync(APP, { recursive: true, force: true });
mkdirSync(APP, { recursive: true });
execSync(`npx vite build --outDir "${path.join(APP, 'dist')}" --emptyOutDir`, { cwd: ROOT, stdio: 'inherit' });
// baked lightmaps are an opt-in experiment (?lm); the shipped game lights the room live
rmSync(path.join(APP, 'dist/assets/lightmaps'), { recursive: true, force: true });
cpSync(path.join(ROOT, 'desktop/main.cjs'), path.join(APP, 'main.cjs'));
for (const f of ['icon.png']) if (existsSync(path.join(ROOT, 'desktop', f))) cpSync(path.join(ROOT, 'desktop', f), path.join(APP, f));
writeFileSync(path.join(APP, 'package.json'), JSON.stringify({
  name: 'crumbcraft', productName: 'Crumbcraft', version: pkg.version, main: 'main.cjs',
  description: 'Crumbcraft: a cosy cooking sandbox in a Japanese apartment',
}, null, 2));

if (process.argv.includes('--stage-only')) process.exit(0);

const ico = path.join(ROOT, 'desktop/icon.ico');
const [out] = await packager({
  dir: APP, out: REL, overwrite: true, platform, arch, electronVersion,
  name: 'Crumbcraft', executableName: 'Crumbcraft', appVersion: pkg.version, buildVersion: pkg.version,
  asar: false, prune: false, ...(existsSync(ico) ? { icon: ico } : {}),
  appCopyright: 'Crumbcraft', win32metadata: { CompanyName: 'Crumbcraft', FileDescription: 'Crumbcraft', ProductName: 'Crumbcraft', InternalName: 'Crumbcraft' },
});
// Chromium UI strings: the game only needs English and Japanese (saves ~47 MB)
for (const f of readdirSync(path.join(out, 'locales'))) if (!['en-US.pak', 'ja.pak'].includes(f)) rmSync(path.join(out, 'locales', f));
console.log('packaged', out);

if (!process.argv.includes('--no-zip')) {
  const zip = `${out}.zip`;
  rmSync(zip, { force: true });
  const py = 'import os,sys,zipfile\nsrc,dst=sys.argv[1],sys.argv[2]\nbase=os.path.dirname(src)\n' +
    'with zipfile.ZipFile(dst,"w",zipfile.ZIP_DEFLATED,compresslevel=9) as z:\n' +
    ' for d,_,fs in os.walk(src):\n  for f in fs:\n   p=os.path.join(d,f); z.write(p,os.path.relpath(p,base))\n';
  execSync(`python3 -I -c '${py}' "${out}" "${zip}"`, { stdio: 'inherit' });
  console.log('zip', zip);
}
