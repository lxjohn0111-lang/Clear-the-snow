// Renders the CrazyGames preview video frames (and preview stills) from the running dev server.
//   node scripts/capture/render.cjs <landscape|portrait> <outDir> [--preview]
// Landscape: 1920x1080 (16:9). Portrait: 1080x1620 (2:3) – the sizes CrazyGames asks for.
// The page clock is frozen and advanced exactly 1/30 s per frame, so the footage plays at real speed.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [, , mode = 'landscape', outDir = 'frames', flag] = process.argv;
const preview = flag === '--preview';
const URL = process.env.GAME_URL || 'http://127.0.0.1:5173/';
const VIEW = mode === 'portrait' ? { width: 720, height: 1080 } : { width: 1280, height: 720 };
const ALL_SCENES = [
  ['shovel', 150],
  ['blower', 90],
  ['melter', 80],
  ['truck', 105],
  ['tractor', 112],
];
const ONLY = process.env.SCENES ? process.env.SCENES.split(',') : null;
const SCENES = ONLY ? ALL_SCENES.filter(([n]) => ONLY.includes(n)) : ALL_SCENES;

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1.5 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.route('https://sdk.crazygames.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await page.clock.install();
  await page.goto(URL);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 180000 });
  // fresh game: no save from earlier runs
  await page.evaluate(() => localStorage.clear());
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 300);
  await page.addScriptTag({ path: path.join(__dirname, 'director.js') });

  let idx = 0;
  const t0 = Date.now();
  for (const [name, n] of SCENES) {
    await page.evaluate((s) => window.__dir.setup(s), name);
    const shots = preview ? new Set((process.env.SHOTS || '0.15,0.5,0.92').split(',').map((x) => Math.floor(n * +x))) : null;
    for (let f = 0; f < n; f++) {
      const ms = Math.round(((idx + 1) * 1000) / 30) - Math.round((idx * 1000) / 30);
      await page.clock.runFor(ms);
      const render = !preview || shots.has(f);
      await page.evaluate(([f, n, r]) => window.__dir.step(f, n, r), [f, n, render]);
      if (render) {
        const file = preview ? `${name}_${String(f).padStart(3, '0')}.png` : `f_${String(idx).padStart(4, '0')}.png`;
        await page.screenshot({ path: path.join(outDir, file), type: 'png' });
      }
      idx++;
      if (!preview && idx % 30 === 0) console.log(`${mode}: ${idx} frames, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    console.log(name, JSON.stringify(await page.evaluate(() => window.__dir.info())));
  }
  console.log('done', idx, 'frames in', ((Date.now() - t0) / 1000).toFixed(0), 's');
  await browser.close();
})();
