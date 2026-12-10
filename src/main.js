// Boot: SDK, renderer + post, world, game loop. Straight into gameplay after loading.
import './fonts.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CG } from './sdk.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { Sky } from './sky.js';
import { World } from './world.js';
import { Particles } from './particles.js';
import { Game } from './game.js';
import { shovelModel, blowerModel, melterModel, truckModel, tractorModel } from './gear.js';

const TIPS = [
  'Tip: hold the mouse to push snow, release to toss it aside!',
  'Tip: wider blades = fewer passes. Upgrade early!',
  'Tip: crews keep earning money even while you are away.',
  'Tip: hit the snowball-throwing kids 3 times to win the fight.',
  'Tip: build snowmen around town – each one boosts all pay!',
  'Tip: the Heat Blaster melts ice that shovels can’t scrape.',
  'Tip: when nature calls, hold F. Try not to get caught…',
];

const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

async function boot() {
  const ui = new UI();
  ui.setLoad(0.03, TIPS[Math.floor(Math.random() * TIPS.length)]);
  // SDK: init must finish before the save is read (the data module preloads during init)
  await CG.init();
  CG.loadingStart();
  ui.setLoad(0.1);

  const canvas = document.getElementById('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 900);
  // portrait screens: widen the vertical FOV so the horizontal view doesn't become a keyhole
  const fitFov = () => {
    const a = camera.aspect;
    camera.fov = a >= 1 ? 72 : Math.min(95, Math.max(72, (2 * Math.atan(Math.tan((31 * Math.PI) / 180) / a) * 180) / Math.PI));
    camera.updateProjectionMatrix();
  };
  fitFov();
  scene.add(camera);

  const input = new Input(canvas, CG.deviceType);
  const audio = new Audio();
  await frame();
  ui.setLoad(0.18, 'Shaping snowflakes…');
  const sky = new Sky(scene, renderer);
  await frame();
  ui.setLoad(0.3, 'Building Frostbrook…');
  const world = new World(scene);
  world.build();
  await frame();
  ui.setLoad(0.62, 'Waking up the neighbours…');
  const fx = new Particles(scene);
  const game = new Game({ renderer, scene, camera, input, audio, ui, sky, fx, world });
  window.__game = game;
  window.__three = { renderer, scene, camera };
  // test hook: advance the simulation without rendering
  window.__sim = (n, dt = 1 / 60, each) => {
    for (let i = 0; i < n; i++) {
      if (each) each(i);
      game.update(dt);
      input.endFrame();
    }
    return true;
  };
  const saved = CG.load();
  game.init(saved);
  await frame();
  ui.setLoad(0.75, 'Polishing shovels…');
  ui.icons = renderIcons();
  ui.attach(game);
  audio.setVolumes(game.state.settings.sfx, game.state.settings.music);

  // ---------- post processing + quality ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.3, 0.45, 0.82);
  composer.addPass(bloom);
  window.__bloom = bloom;
  composer.addPass(new OutputPass());
  let quality = 'high';
  let useComposer = true;
  const applyQuality = (q) => {
    quality = q;
    const pr = Math.min(devicePixelRatio, q === 'high' ? 1.75 : q === 'medium' ? 1.25 : 0.9);
    renderer.setPixelRatio(pr);
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setPixelRatio(pr);
    composer.setSize(innerWidth, innerHeight);
    useComposer = q !== 'low';
    bloom.enabled = q !== 'low';
    const ms = q === 'high' ? 2048 : 1024;
    if (sky.sun.shadow.mapSize.x !== ms) {
      sky.sun.shadow.mapSize.set(ms, ms);
      if (sky.sun.shadow.map) {
        sky.sun.shadow.map.dispose();
        sky.sun.shadow.map = null;
      }
    }
    renderer.shadowMap.enabled = true;
    fx.setScale(renderer.getDrawingBufferSize(new THREE.Vector2()).y * 1.1);
    sky.snowU.uScale.value = 150 * pr * (innerHeight / 720);
  };
  const userQ = game.state.settings.quality || 'auto';
  applyQuality(userQ === 'auto' ? (input.touch ? 'medium' : 'high') : userQ);
  ui.onQuality = (q) => applyQuality(q === 'auto' ? 'high' : q);

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    fitFov();
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
    fx.setScale(renderer.getDrawingBufferSize(new THREE.Vector2()).y * 1.1);
    sky.snowU.uScale.value = 150 * renderer.getPixelRatio() * (innerHeight / 720);
  });

  // warm up shaders so the first seconds don't stutter
  ui.setLoad(0.85, 'Warming up the cocoa…');
  game.update(1 / 60);
  try {
    if (renderer.compileAsync) await Promise.race([renderer.compileAsync(scene, camera), new Promise((r) => setTimeout(r, 6000))]);
    else renderer.compile(scene, camera);
  } catch (e) {
    /* non fatal */
  }
  ui.setLoad(1, 'Let it snow!');
  await frame();
  composer.render();
  ui.hideLoader();
  window.__ready = true;
  CG.loadingStop();
  CG.gameplayStart();

  // ---------- SDK / lifecycle hooks ----------
  const applyMute = () => audio.setMuted(CG.muteAudio || CG.adPlaying || document.hidden);
  CG.onSettings(applyMute);
  CG.onAd((playing) => {
    game.adPaused = playing;
    applyMute();
    if (playing) input.exitLock();
  });
  document.addEventListener('visibilitychange', applyMute);
  applyMute();
  const unlockAudio = () => {
    audio.init();
    applyMute();
  };
  addEventListener('pointerdown', unlockAudio);
  addEventListener('keydown', unlockAudio);
  addEventListener('touchstart', unlockAudio);
  addEventListener('touchend', unlockAudio); // iOS resumes an interrupted AudioContext only from a gesture

  input.onLockChange = (locked) => {
    if (locked) {
      ui.started = true;
      ui.setPaused(false);
      game.paused = false;
      CG.gameplayStart();
    } else if (!ui.modalOpen && ui.started) {
      ui.setPaused(true);
      game.paused = true;
      game.save();
      CG.gameplayStop();
    }
  };
  if (input.touch) ui.started = true;

  // greet returning players / offline earnings
  if (game.pendingOffline) {
    const { amt, secs } = game.pendingOffline;
    ui.offline(amt, secs, (mult) => {
      game.earn(amt * mult, null, 10, true);
      game.save();
    });
  } else if (!game.returning) {
    setTimeout(() => {
      const m = game.jobs.get('mabel');
      ui.bubble(m.client, 'Yoo-hoo! Over here, dear! My driveway is buried!', 4.5);
      m.client.setState('wave', 2.5);
      ui.hint('Walk to Grandma Mabel’s driveway [WASD]', 4);
    }, 1200);
  } else {
    ui.toast('❄ It snowed overnight! Your clients need you again.', 'info');
  }

  addEventListener('beforeunload', () => game.save());

  // ---------- loop ----------
  let last = performance.now();
  let fpsAcc = 0,
    fpsN = 0,
    fpsT = 0,
    downgraded = 0;
  const step = (dt, beforeRender) => {
    input.tick(dt);
    game.update(dt);
    if (beforeRender) beforeRender(camera);
    // bloom only when it is dark: snow in daylight is far above any threshold
    const nf = sky.nightFactor;
    bloom.enabled = quality !== 'low' && nf > 0.06;
    bloom.strength = 0.55 * nf;
    if (useComposer) composer.render();
    else renderer.render(scene, camera);
    input.endFrame();
  };
  // capture hook (trailer/cover rendering): with window.__capturing set, the page clock is
  // driven from outside and each __frame call advances and renders exactly one frame
  window.__frame = (dt = 1 / 30, beforeRender) => step(dt, beforeRender);
  const loop = () => {
    requestAnimationFrame(loop);
    const now = performance.now();
    let dt = (now - last) / 1000;
    last = now;
    if (window.__capturing) return;
    if (dt > 0.25) dt = 0.016; // tab was hidden
    dt = Math.min(dt, 1 / 20);
    step(dt);
    // automatic quality: step down if the device struggles
    if ((game.state.settings.quality || 'auto') === 'auto' && !document.hidden) {
      fpsAcc += dt;
      fpsN++;
      fpsT += dt;
      if (fpsT > 4) {
        const fps = fpsN / fpsAcc;
        if (fps < 38 && downgraded < 2) {
          downgraded++;
          applyQuality(quality === 'high' ? 'medium' : 'low');
        }
        fpsAcc = fpsN = fpsT = 0;
      }
    }
  };
  loop();
}

// 3D-rendered hotbar / shop icons
function renderIcons() {
  const out = {};
  try {
    const size = 160;
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(size, size);
    r.setPixelRatio(1);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight('#ffffff', '#8a9ab8', 2.2));
    const dl = new THREE.DirectionalLight('#ffffff', 2.4);
    dl.position.set(3, 5, 4);
    sc.add(dl);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const make = {
      shovel: () => {
        const m = shovelModel(0);
        m.userData.blade.scale.x = 0.7;
        m.rotation.set(0.2, -0.7, 0);
        return m;
      },
      blower: () => {
        const m = blowerModel();
        m.rotation.set(0.15, 0.6, 0);
        return m;
      },
      melter: () => {
        const m = melterModel();
        m.rotation.set(0.2, -1.1, 0);
        return m;
      },
      truck: () => {
        const m = truckModel();
        m.rotation.set(0.15, 0.75, 0);
        return m;
      },
      tractor: () => {
        const m = tractorModel();
        m.rotation.set(0.15, 0.75, 0);
        return m;
      },
    };
    for (const [k, fn] of Object.entries(make)) {
      const m = fn();
      const holder = new THREE.Group();
      holder.add(m);
      sc.add(holder);
      const box = new THREE.Box3().setFromObject(holder);
      const c = box.getCenter(new THREE.Vector3());
      const s = box.getBoundingSphere(new THREE.Sphere()).radius;
      holder.position.sub(c);
      cam.position.set(0, s * 0.35, s * 3.6);
      cam.lookAt(0, 0, 0);
      r.render(sc, cam);
      out[k] = r.domElement.toDataURL('image/png');
      sc.remove(holder);
    }
    r.dispose();
    r.forceContextLoss();
  } catch (e) {
    console.warn('icon render failed', e);
  }
  return out;
}

boot().catch((e) => {
  console.error(e);
  const t = document.getElementById('loadTip');
  if (t) t.textContent = 'Oops! Something went wrong: ' + e.message;
});
