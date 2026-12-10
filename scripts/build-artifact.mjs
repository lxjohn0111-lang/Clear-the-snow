// Builds an unbundled copy of the game for hosting as a Claude artifact.
// Hosted pages may only load scripts from a few CDNs and fonts from Google Fonts,
// so three.js comes from jsDelivr through an import map, the fonts from Google Fonts,
// and the CrazyGames SDK tag is dropped (the game runs standalone without it).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'artifact-dist');
const three = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/three/package.json'), 'utf8')).version;

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'src'), { recursive: true });

for (const f of fs.readdirSync(path.join(root, 'src'))) {
  if (!/\.(js|css)$/.test(f) || f === 'fonts.css') continue;
  let s = fs.readFileSync(path.join(root, 'src', f), 'utf8');
  if (f.endsWith('.js')) s = s.replace(/^import '(@fontsource\/[^']+|\.\/fonts\.css)';\n/gm, '');
  fs.writeFileSync(path.join(out, 'src', f), s);
}

const sdkTag = '    <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n';
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
if (!html.includes(sdkTag)) throw new Error('SDK script tag not found in index.html');
html = html.replace(
  sdkTag,
  `    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lilita+One&family=Nunito:wght@700;800;900&display=swap" />
    <script type="importmap">
      {
        "imports": {
          "three": "https://cdn.jsdelivr.net/npm/three@${three}/build/three.module.js",
          "three/examples/jsm/": "https://cdn.jsdelivr.net/npm/three@${three}/examples/jsm/"
        }
      }
    </script>
`,
);
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log(`artifact-dist/ written (three@${three})`);
