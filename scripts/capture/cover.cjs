// Renders the CrazyGames cover images (title only, no other text) from the running dev server.
//   node scripts/capture/cover.cjs <outDir> [landscape|portrait|square ...]
// landscape 1920x1080 (16:9), portrait 1080x1620 (2:3, scaled to 800x1200 afterwards), square 1200x1200 (scaled to 800x800).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [, , outDir = 'covers', ...want] = process.argv;
const URL = process.env.GAME_URL || 'http://127.0.0.1:5173/';
const DSF = +(process.env.DSF || 1.5);
const SHAPES = {
  landscape: { width: 1280, height: 720 },
  portrait: { width: 720, height: 1080 },
  square: { width: 800, height: 800 },
};
// camera and cast per shape: plow truck coming head-on down Main Street, Grandma Mabel and Mr. Pickles cheering
const DEFAULT_OPTS = {
  time: 0.66,
  tx: -58,
  cam: [-26.5, 1.3, -4.6],
  look: [-40, 2.2, -3.2],
  mabel: [-30.2, -5.9, 1.27],
  picklesAt: [-32.8, 0.6, 1.9],
  portrait: { cam: [-27.3, 1.1, -5.1], look: [-38, 3.0, -3.9], picklesAt: [-32.4, -0.4, 1.9] },
  square: { cam: [-25.9, 1.3, -4.5], look: [-39, 2.3, -4.5], picklesAt: [-33.6, -0.2, 1.9] },
};
const OPTS = process.env.COVER_OPTS ? JSON.parse(process.env.COVER_OPTS) : DEFAULT_OPTS;
const FRAMES = +(process.env.FRAMES || 110);

const TITLE_CSS = `
#capTitle { position: fixed; left: 0; right: 0; text-align: center; font-family: 'Lilita One', sans-serif; pointer-events: none; z-index: 99;
  line-height: 0.92; letter-spacing: 0.01em; color: #fff; }
#capTitle .a { display: block; }
#capTitle .a span { color: var(--orange); }
#capTitle .b { display: block; color: var(--gold); }
#capTitle .a, #capTitle .b { text-shadow: 0 0.04em 0 var(--ink), 0.04em 0 0 var(--ink), -0.04em 0 0 var(--ink), 0 -0.04em 0 var(--ink),
  0.04em 0.04em 0 var(--ink), -0.04em 0.04em 0 var(--ink), 0.04em -0.04em 0 var(--ink), -0.04em -0.04em 0 var(--ink), 0 0.1em 0 var(--ink), 0 0.16em 0.12em rgba(0,0,0,0.35); }
`;

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const shapes = want.length ? want : Object.keys(SHAPES);
  for (const shape of shapes) {
    // a fresh browser per shape: several WebGL contexts in one software-GL browser can crash it
    const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const view = SHAPES[shape];
    const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: DSF });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
    await page.route('https://sdk.crazygames.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    await page.clock.install();
    await page.goto(URL);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 180000 });
    await page.evaluate(() => localStorage.clear());
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 300);
    await page.addScriptTag({ path: path.join(__dirname, 'director.js') });
    const o = { ...OPTS, ...(OPTS[shape] || {}) };
    await page.evaluate((o) => {
      window.__coverOpts = o;
      window.__dir.setup('cover');
    }, o);
    for (let f = 0; f < FRAMES; f++) {
      await page.clock.runFor(f % 3 === 2 ? 34 : 33);
      await page.evaluate(([f, n, r]) => window.__dir.step(f, n, r), [f, FRAMES, f >= FRAMES - 2]);
    }
    if (process.env.NO_TITLE !== '1') {
      await page.addStyleTag({ content: TITLE_CSS });
      await page.evaluate((shape) => {
        const t = document.createElement('div');
        t.id = 'capTitle';
        t.innerHTML = '<span class="a">SNOW <span>BIZ</span></span><span class="b">TYCOON</span>';
        const vw = innerWidth,
          vh = innerHeight;
        const size = shape === 'landscape' ? vh * 0.2 : shape === 'portrait' ? vw * 0.2 : vw * 0.15;
        t.style.fontSize = size + 'px';
        t.style.top = (shape === 'landscape' ? vh * 0.07 : shape === 'portrait' ? vh * 0.06 : vh * 0.06) + 'px';
        document.body.appendChild(t);
      }, shape);
      await page.evaluate(() => document.fonts.ready);
    }
    await page.screenshot({ path: path.join(outDir, `cover_${shape}.png`), type: 'png' });
    console.log('cover', shape);
    await browser.close();
  }
})();
