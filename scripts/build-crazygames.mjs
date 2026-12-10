// Builds the CrazyGames upload: ONE self-contained index.html (JS, CSS and fonts inlined),
// zipped on its own as crazygames-upload/snow-biz-tycoon.zip.
// The only external request left is the CrazyGames SDK script, which must load from their CDN.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from 'vite';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = path.join(root, 'build-cg');
const uploadDir = path.join(root, 'crazygames-upload');
const zipPath = path.join(uploadDir, 'snow-biz-tycoon.zip');

await build({
  root,
  configFile: path.join(root, 'vite.config.js'),
  publicDir: false, // dev-only pages (character lab) stay out of the upload
  logLevel: 'warn',
  build: {
    outDir,
    emptyOutDir: true,
    assetsInlineLimit: 100 * 1024 * 1024, // fonts become data: URIs
    cssCodeSplit: false,
    modulePreload: false,
  },
});

const assets = path.join(outDir, 'assets');
let html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
html = html.replace(/\s*<meta name="claude:search"[^>]*>/, ''); // only meaningful for the artifact viewer

// inline the stylesheet(s)
html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/assets\/([^"]+\.css)"[^>]*>/g, (_, f) => {
  const css = fs.readFileSync(path.join(assets, f), 'utf8');
  if (/<\/style/i.test(css)) throw new Error('CSS contains </style');
  return `<style>\n${css}\n</style>`;
});

// inline the module script(s); "</script" inside the code would end the tag early
html = html.replace(/<script type="module"[^>]*src="\.\/assets\/([^"]+\.js)"[^>]*><\/script>/g, (_, f) => {
  let js = fs.readFileSync(path.join(assets, f), 'utf8');
  js = js.replace(/<\/script/gi, '<\\/script');
  if (js.includes('<!--')) throw new Error('JS contains <!-- – needs escaping before inlining');
  // replace() with a function so "$&"-style sequences in the code are not treated as patterns
  return `<script type="module">\n${js}\n</script>`;
});

if (/\.\/assets\//.test(html)) throw new Error('index.html still references ./assets/');
const left = [...html.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map((m) => m[1]);
const allowed = ['https://sdk.crazygames.com/crazygames-sdk-v3.js'];
const stray = left.filter((u) => !allowed.includes(u));
if (stray.length) throw new Error('unexpected external references: ' + stray.join(', '));

const single = path.join(outDir, 'index.html');
fs.writeFileSync(single, html);
fs.rmSync(assets, { recursive: true, force: true });

fs.mkdirSync(uploadDir, { recursive: true });
fs.rmSync(zipPath, { force: true });
// -j: store index.html at the zip root, -X: no extra file attributes
execFileSync('zip', ['-9', '-X', '-j', zipPath, single]);
const kb = (n) => (n / 1024).toFixed(0) + ' KB';
console.log(`index.html ${kb(fs.statSync(single).size)} -> ${path.relative(root, zipPath)} ${kb(fs.statSync(zipPath).size)}`);
