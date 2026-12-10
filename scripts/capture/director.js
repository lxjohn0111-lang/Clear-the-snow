// Page-side director for the CrazyGames preview videos and covers.
// Injected after the game booted; drives the game deterministically, one frame at a time.
(() => {
  const g = window.__game;
  const P = g.player;
  const S = g.state;
  const W = g.world;
  const ui = g.ui;
  const $ = (id) => document.getElementById(id);

  // CSS animations/transitions and Web Animations run on the real clock: pin them to the
  // (frozen) page clock instead, and finish the finite ones on time so their end handlers run
  window.__animSync = () => {
    const now = performance.now();
    for (const a of document.getAnimations()) {
      if (a.__v0 === undefined) {
        a.__v0 = now;
        try {
          a.pause();
        } catch (e) {
          /* ignore */
        }
      }
      const t = now - a.__v0;
      const end = a.effect ? a.effect.getComputedTiming().endTime : Infinity;
      try {
        if (Number.isFinite(end) && t >= end) a.finish();
        else a.currentTime = t;
      } catch (e) {
        /* ignore */
      }
    }
  };

  // toasts scheduled with setTimeout in one scene must not pop up after the cut
  let serial = 0,
    stale = false;
  const setTimeout0 = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms, ...args) => {
    const s = serial;
    return setTimeout0(() => {
      stale = s !== serial;
      try {
        if (typeof fn === 'function') fn(...args);
      } finally {
        stale = false;
      }
    }, ms);
  };
  const toast0 = ui.toast.bind(ui);
  ui.toast = (...a) => {
    if (!stale) toast0(...a);
  };

  // capture mode: no instructions/promo overlays, no random events or ad offers
  window.__capturing = true;
  S.settings.quality = 'high';
  ui.onQuality('high');
  g.input.locked = true;
  ui.started = true;
  g.paused = false;
  ui.hint = () => {};
  $('hint').classList.add('off');
  g.events.t = 1e9;
  g.events.adOfferT = 1e9;
  if (g.events.active) g.events.active.time = 0;

  const ALL_DONE = ['mabel', 'pickles', 'nguyen', 'cafe', 'gas', 'rink', 'library', 'mart', 'main', 'arena'];
  const keys = g.input.keys;
  const release = () => {
    keys.clear();
    g.input.lmb = false;
    g.input.rmb = false;
  };

  function stage(o) {
    release();
    if (P.inVehicle) P.inVehicle = null;
    for (const id of ALL_DONE) S.done[id] = 0;
    for (const id of o.done || []) S.done[id] = 1;
    for (const t of ['blower', 'melter', 'truck', 'tractor']) S.tools[t] = (o.tools || []).includes(t);
    Object.assign(S.up, o.up || {});
    S.money = o.money;
    S.lifetime = o.lifetime;
    S.quest = o.quest;
    S.rank = g.rankIndex();
    S.bladder = 0.25;
    ui.moneyShown = S.money; // no count-up across a cut
    g.sky.time = o.time ?? 0.6;
    g.events.t = 1e9;
    for (const v of g.vehicles.all) {
      v.speed = 0;
      v.third = false;
    }
    // a cut: drop banners, toasts and popups left over from the previous scene
    serial++;
    $('toasts').innerHTML = '';
    for (const c of document.querySelectorAll('.flycoin')) c.remove();
    ui.bannerT = 0;
    $('banner').classList.add('hidden');
    if ($('qdone')) $('qdone').remove();
    for (const b of ui.bubbles) b.el.remove();
    ui.bubbles.length = 0;
    for (const p of ui.pops) p.el.remove();
    ui.pops.length = 0;
  }

  // clear every cell of a lot whose centre lies inside the given world rectangle
  function preClear(id, x0, x1, z0, z1) {
    const j = g.jobs.get(id);
    const f = j.field;
    for (let jj = 0; jj < f.nz; jj++)
      for (let i = 0; i < f.nx; i++) {
        const k = jj * f.nx + i;
        if (f.border[k]) continue;
        const x = f.x - f.w / 2 + i * f.dx;
        const z = f.z + f.d / 2 - jj * f.dz;
        if (x >= x0 && x <= x1 && z >= z0 && z <= z1) {
          f._setDepth(k, 0);
          f.floor[k] = 0;
        }
      }
    f.dirty = true;
    j.milestone = Math.floor(f.progress * 10);
  }

  const pile = (x, z, v) => g.fx.piles.add(x, W.baseHeight(x, z), z, v);

  // ---------- scenes ----------
  const scenes = {
    // 1: golden shovel pushes the last strip of Mabel's driveway -> CLEARED! payout
    shovel: {
      setup() {
        stage({ done: [], tools: [], up: { shovelWidth: 6, shovelCap: 8, shovelTier: 3, boots: 2 }, money: 46, lifetime: 46, quest: 0, time: 0.6 });
        preClear('mabel', -40, -34.05, -40, 40);
        // the strip at the garage door is out of the blade's reach: start it clean
        preClear('mabel', -40, 40, -40, -15.0);
        for (let z = -8.2; z > -16.5; z -= 1.3) pile(-37.4 + Math.sin(z * 3) * 0.25, z, 0.16 + Math.random() * 0.05);
        P.teleport(-33.0, -5.6, 0);
        P.equip('shovel');
        P.pitch = -0.3;
        this.doneT = -1;
      },
      ctl(f) {
        const t = f / 30;
        const st = g.jobs.status(g.jobs.get('mabel'));
        if (this.doneT < 0 && (st === 'finishing' || st === 'cool')) this.doneT = t;
        const pushing = this.doneT < 0 && t > 0.25 && P.pos.z > -15.7;
        // stand still while a full scoop is tossed, so no strip gets skipped
        if (pushing && P.toss < 0 && P.lower > 0.7) keys.add('KeyW');
        else keys.delete('KeyW');
        g.input.lmb = pushing;
        if (this.doneT < 0) {
          P.yaw = 0.04 * Math.sin(t * 1.3);
          P.pitch = -0.3;
        } else {
          // job done: turn to Grandma Mabel cheering beside the clean driveway
          const k = Math.min(1, (t - this.doneT - 0.25) / 1.4);
          const e = k <= 0 ? 0 : k * k * (3 - 2 * k);
          P.yaw = e * 1.25;
          P.pitch = -0.3 + e * 0.22;
        }
      },
    },
    // 2: walk-behind snow blower across Gus's gas station
    blower: {
      setup() {
        stage({ done: ['mabel', 'pickles', 'nguyen', 'cafe'], tools: ['blower'], up: { blowerWidth: 5, blowerSpeed: 3 }, money: 1240, lifetime: 2100, quest: 9, time: 0.62 });
        P.teleport(-17.0, 6.2, Math.PI + 0.1);
        P.equip('blower');
        P.pitch = -0.28;
      },
      ctl(f) {
        const t = f / 30;
        keys.add('KeyW');
        g.input.lmb = true;
        P.yaw = Math.PI + 0.1 - t * 0.06;
      },
    },
    // 3: heat blaster melting the rink down to blue ice
    melter: {
      setup() {
        stage({ done: ['mabel', 'pickles', 'nguyen', 'cafe', 'gas'], tools: ['blower', 'melter'], up: { melterRadius: 5, melterHeat: 5 }, money: 3580, lifetime: 6400, quest: 12, time: 0.64 });
        const rink = g.jobs.get('rink').field;
        for (let x = -1; x <= 5; x += 0.8) rink.melt(x, -27.4, 1.5, 0.6);
        P.teleport(-1.5, -24.0, 0.42);
        P.equip('melter');
        P.pitch = -0.5;
      },
      ctl(f, n) {
        g.input.lmb = f > 3;
        P.yaw = 0.42 - (0.9 * f) / n;
        P.pitch = -0.5 + 0.06 * Math.sin(f / 9);
      },
    },
    // 4: plow truck down Main Street, third-person
    truck: {
      setup() {
        stage({ done: ['mabel', 'pickles', 'nguyen', 'cafe', 'gas', 'rink', 'library', 'mart'], tools: ['blower', 'melter', 'truck'], up: { truckWidth: 3, truckSpeed: 2 }, money: 9870, lifetime: 24000, quest: 16, time: 0.66 });
        const v = g.vehicles.list.truck;
        P.teleport(-58, -2.4, -Math.PI / 2);
        v.pos.set(-55, 0, -2.6);
        v.yaw = Math.PI / 2;
        v.speed = 7;
        v._place(0);
        P.inVehicle = v;
        v.third = true;
        v.camInit = false;
        v.lookYaw = 0.32;
        v.lookPitch = 0.05;
      },
      ctl(f) {
        keys.add('KeyW');
        const v = g.vehicles.list.truck;
        v.lookYaw = 0.32 - f * 0.0025;
      },
    },
    // 5: the Snow Beast tractor blasting the arena lot, third-person
    tractor: {
      setup() {
        stage({ done: ALL_DONE.filter((d) => d !== 'arena'), tools: ['blower', 'melter', 'truck', 'tractor'], up: { tractorWidth: 3, tractorSpeed: 2 }, money: 31250, lifetime: 98000, quest: 19, time: 0.68 });
        // an earlier pass along the far edge, so the first milestone pays out on camera
        preClear('arena', 80, 89.5, 0, 50);
        const v = g.vehicles.list.tractor;
        P.teleport(112, 6, Math.PI);
        v.pos.set(112, 0, 10.5);
        v.yaw = 0;
        v.speed = 5;
        v._place(0);
        P.inVehicle = v;
        v.third = true;
        v.camInit = false;
        v.lookYaw = 1.9;
        v.lookPitch = 0.05;
      },
      ctl(f) {
        keys.add('KeyW');
        const v = g.vehicles.list.tractor;
        v.lookYaw = 1.9 - f * 0.003;
      },
    },
    // key art for the covers (and the first frame of each video): HUD hidden, free camera
    cover: {
      setup() {
        const o = window.__coverOpts || {};
        stage({ done: ['mabel', 'pickles', 'nguyen', 'cafe', 'gas', 'rink', 'library', 'mart'], tools: ['blower', 'melter', 'truck'], up: { truckWidth: 3, truckSpeed: 1 }, money: 0, lifetime: 24000, quest: 16, time: o.time ?? 0.66 });
        const v = g.vehicles.list.truck;
        P.teleport(-50, -2.4, -Math.PI / 2);
        v.pos.set(o.tx ?? -47, 0, -2.6);
        v.yaw = Math.PI / 2;
        v.speed = 6;
        v._place(0);
        P.inVehicle = v;
        v.third = false;
        // Grandma Mabel and Mr. Pickles cheer from the curb
        const place = (id, x, z, yaw, st) => {
          const c = g.jobs.get(id).client;
          c.root.position.set(x, W.baseHeight(x, z), z);
          c.root.rotation.y = yaw;
          c.setState(st, 999);
        };
        place('mabel', ...(o.mabel || [-30.6, -6.3, 2.5]), 'cheer');
        if (o.pickles !== false) place('pickles', ...(o.picklesAt || [-33.6, -7.4, 2.0]), 'wave');
        $('ui').style.visibility = 'hidden';
        $('touch').style.display = 'none';
      },
      ctl() {
        keys.add('KeyW');
        g.vehicles.list.truck.speed = Math.min(g.vehicles.list.truck.speed, 6);
      },
      cam(c) {
        const o = window.__coverOpts || {};
        const [px, py, pz] = o.cam || [-26.8, 1.35, -9.6];
        const [lx, ly, lz] = o.look || [-37, 1.7, -1.8];
        c.position.set(px, py, pz);
        c.lookAt(lx, ly, lz);
        if (o.fov) {
          c.fov = o.fov;
          c.updateProjectionMatrix();
        }
        c.updateMatrixWorld(true);
      },
    },
  };

  let cur = null;
  window.__dir = {
    setup(name) {
      cur = scenes[name];
      cur.setup();
      // let tools / vehicles settle without rendering
      for (let i = 0; i < 12; i++) {
        g.update(1 / 30);
        g.input.endFrame();
      }
      // a scene starts on a cut: HUD panels jump straight to their new state
      for (const a of document.getAnimations()) if (a instanceof CSSTransition) a.finish();
      return true;
    },
    // advance one frame; render only when asked (preview runs skip most renders)
    step(f, n, render) {
      cur.ctl(f, n);
      if (render) window.__frame(1 / 30, cur.cam ? (c) => cur.cam(c, f, n) : undefined);
      else {
        g.update(1 / 30);
        g.input.endFrame();
      }
      window.__animSync();
      return true;
    },
    info() {
      return { money: Math.round(S.money), mabel: g.jobs.get('mabel').field.progress, pos: P.pos.toArray().map((v) => +v.toFixed(1)) };
    },
  };
})();
