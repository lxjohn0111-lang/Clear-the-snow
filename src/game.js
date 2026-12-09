// The business: state, economy, objectives, interactions, saving – and the glue between all systems.
import * as THREE from 'three';
import * as DATA from './data.js';
import { JOBS, TOOLS, UPGRADES, CREW_COST, QUESTS, SNOWMAN_SPOTS, PRESTIGE_MIN } from './data.js';
import { Player } from './player.js';
import { Vehicles } from './vehicles.js';
import { Jobs, DONE_AT } from './jobs.js';
import { Crew } from './crew.js';
import { Events } from './events.js';
import { Balls, Pedestrians } from './npc.js';
import { MAT } from './mk.js';
import * as P from './props.js';
import { CG } from './sdk.js';

export const RANKS = [
  [0, 'Rookie Shoveler'],
  [120, 'Driveway Hero'],
  [500, 'Snow Hustler'],
  [1800, 'Sidewalk Sheriff'],
  [5000, 'Plow Pro'],
  [14000, 'Blizzard Boss'],
  [40000, 'Snow Tycoon'],
  [120000, 'Frostbrook Legend'],
  [350000, 'Winter Emperor'],
  [1000000, 'Lord of the Flakes'],
];

export function defaultState() {
  return {
    v: 1,
    money: 0,
    lifetime: 0,
    up: {},
    tools: { shovel: true },
    done: {},
    crew: 0,
    quest: 0,
    qbase: { snowballs: 0, pees: 0 },
    stats: { snowballs: 0, pees: 0, snowmen: 0, tosses: 0, hits: 0, cleared: 0, jobs: 0, peeTime: 0, dogs: 0, sledTop: 0 },
    snowmen: [],
    stars: 0,
    bladder: 0.3,
    time: 0.62,
    rank: 0,
    settings: { sens: 1, invertY: false, sfx: 0.9, music: 0.45, quality: 'auto' },
    flags: {},
    lastSeen: 0,
    player: null,
  };
}

const NPC_OUCH = ['Hey!', 'Oof!', 'Not funny!', 'Ha! Okay, okay!', 'My hat!', 'Brrr, right down my collar!'];
const CLIENT_OUCH = {
  mabel: ['Young one! I have a hip!', 'Oh! Well, I never!'],
  pickles: ['DISRESPECTFUL!', "I'm writing a letter!"],
  mayor: ['That is assault on a public… snowman. Fine.', 'Not the hair!'],
};

export class Game {
  constructor(ctx) {
    Object.assign(this, ctx); // renderer, scene, camera, input, audio, ui, sky, fx, world
    this.data = DATA;
    this.time = 0;
    this.ready = false;
    this.paused = false;
    this.adPaused = false;
    this.dynCircles = [];
    this.npcCircles = [];
    this.dynExtra = [];
    this.hitTargets = [];
    this.extraTargets = [];
    this.interactables = [];
    this.camShake = 0;
    this.reliefT = 0;
    this.adBoostT = 0;
    this.saveT = 10;
    this.lastAdAt = -200;
    this.peeReactT = 0;
    this.holdT = 0;
    this.holdTarget = null;
    this.questTarget = null;
    this.snowmanObjs = [];
    this.chimT = 0;
    this.fmt = fmt;
  }

  get stats() {
    return this.state.stats;
  }
  get settings() {
    return this.state.settings;
  }
  get controls() {
    return this.ready && !this.paused && !this.adPaused && !this.ui.modalOpen && (this.input.locked || this.input.touch);
  }

  init(saved) {
    const st = defaultState();
    if (saved && saved.v === 1) {
      for (const k of Object.keys(st)) if (saved[k] !== undefined) st[k] = typeof st[k] === 'object' && st[k] && !Array.isArray(st[k]) ? { ...st[k], ...saved[k] } : saved[k];
    }
    this.state = st;
    this.sky.time = st.time;
    this.player = new Player(this);
    this.vehicles = new Vehicles(this);
    this.jobs = new Jobs(this);
    this.crew = new Crew(this);
    this.events = new Events(this);
    this.balls = new Balls(this);
    this.peds = new Pedestrians(this);
    this.crew.sync();
    // restore built snowmen
    for (const i of st.snowmen) this._placeSnowman(i, false);
    // player position
    if (st.player && saved) {
      this.player.teleport(st.player.x, st.player.z, st.player.yaw);
      if (st.player.tool && st.tools[st.player.tool]) this.player.tool = st.player.tool;
    } else this.player.teleport(-40.2, -5.6, 0.45);
    this._staticInteractables();
    this.state.rank = this.rankIndex();
    // offline earnings from the crew
    if (saved && st.lastSeen && st.crew > 0) {
      const secs = Math.min(4 * 3600, (Date.now() - st.lastSeen) / 1000);
      if (secs > 90) {
        const amt = Math.round(this.crewRate() * secs * 0.5);
        if (amt > 0) this.pendingOffline = { amt, secs };
      }
    }
    this.returning = !!saved;
    this.ready = true;
  }

  // ---------------- derived stats ----------------
  lvl(id) {
    return this.state.up[id] || 0;
  }
  stat(n) {
    const L = (k) => this.state.up[k] || 0;
    const tier = L('shovelTier');
    switch (n) {
      case 'shovelWidth':
        return (0.55 + 0.09 * L('shovelWidth')) * [1, 1.2, 1.44, 1.87][tier];
      case 'shovelCap':
        return 0.34 * (1 + 0.45 * L('shovelCap')) * [1, 1.25, 1.5, 2][tier];
      case 'walk':
        return (1 + 0.07 * L('boots')) * (this.events && this.events.speedT > 0 ? 1.3 : 1) * (this.reliefT > 0 ? 1.2 : 1);
      case 'pay':
        return (1 + 0.12 * L('payRate')) * (tier >= 3 ? 1.5 : 1) * (1 + 0.25 * this.state.stars) * (1 + 0.03 * this.state.snowmen.length) * (this.events ? this.events.payMult : 1) * (this.adBoostT > 0 ? 2 : 1);
      case 'bladderTime':
        return 200 * (1 + 0.4 * L('bladder'));
      case 'blowerWidth':
        return 0.95 + 0.11 * L('blowerWidth');
      case 'blowerSpeed':
        return 1 + 0.09 * L('blowerSpeed');
      case 'melterRadius':
        return 1.0 + 0.15 * L('melterRadius');
      case 'melterHeat':
        return 0.8 * (1 + 0.2 * L('melterHeat'));
      case 'truckWidth':
        return 2.8 + 0.3 * L('truckWidth');
      case 'truckSpeed':
        return 1 + 0.08 * L('truckSpeed');
      case 'tractorWidth':
        return 3.6 + 0.35 * L('tractorWidth');
      case 'tractorSpeed':
        return 1 + 0.08 * L('tractorSpeed');
      case 'crewSpeed':
        return 1 + 0.15 * L('crewSpeed');
    }
    return 1;
  }

  // rough $/s – used to scale event rewards so they stay meaningful
  incomeRate() {
    let best = 0;
    for (const j of this.jobs.list) if (this.jobs.available(j)) best = Math.max(best, this.jobs.payFor(j));
    return Math.max(0.6, best / 60);
  }
  crewRate() {
    const done = JOBS.filter((j) => this.state.done[j.id] > 0);
    if (!done.length) return 0;
    const avg = done.reduce((s, j) => s + j.pay, 0) / done.length;
    return (this.state.crew * avg * (1 + 0.12 * this.lvl('payRate')) * (1 + 0.15 * this.lvl('crewSpeed'))) / 150;
  }

  rankIndex() {
    let r = 0;
    for (let i = 0; i < RANKS.length; i++) if (this.state.lifetime >= RANKS[i][0]) r = i;
    return r;
  }

  // ---------------- money ----------------
  earn(amount, pos, pitch = 0, big = false) {
    const a = Math.max(1, Math.round(amount));
    this.state.money += a;
    this.state.lifetime += a;
    this.ui.popMoney(a, pos, big);
    if (big) this.audio.kaching();
    else this.audio.coin(1 + Math.min(12, pitch) * 0.055);
    const r = this.rankIndex();
    if (r > this.state.rank) {
      this.state.rank = r;
      setTimeout(() => {
        this.ui.rankUp(RANKS[r][1], r);
        this.audio.fanfare();
        const p = this.player.pos;
        this.fx.confetti(p.x, p.y + 2.5, p.z, 160);
        CG.happytime();
      }, big ? 1600 : 300);
    }
    return a;
  }
  spend(a) {
    if (this.state.money < a) return false;
    this.state.money -= a;
    return true;
  }

  upgradeCost(u) {
    return Math.round(u.base * Math.pow(u.growth, this.lvl(u.id)));
  }
  upgradeVisible(u) {
    if (!u.tool || u.tool === 'shovel') return true;
    if (u.tool === 'crew') return this.state.crew > 0;
    return !!this.state.tools[u.tool];
  }
  toolUnlocked(id) {
    const T = TOOLS[id];
    return !T.unlock || this.state.done[T.unlock] > 0;
  }
  crewUnlocked() {
    return this.state.done.gas > 0;
  }

  buyUpgrade(id) {
    const u = UPGRADES.find((x) => x.id === id);
    if (!u || this.lvl(id) >= u.max) return false;
    const c = this.upgradeCost(u);
    if (!this.spend(c)) {
      this.audio.error();
      return false;
    }
    this.state.up[id] = this.lvl(id) + 1;
    this.audio.upgrade();
    this._celebrateBuy();
    if (id === 'crewGear') this.crew.sync();
    if (id === 'shovelTier') {
      this.ui.toast(`★ ${['', 'Steel Scoop', 'Pro Pusher', 'GOLDEN SHOVEL'][this.lvl(id)]} unlocked!`, 'gold');
      if (this.player.tool !== 'shovel') this.player.equip('shovel');
    }
    this.save();
    return true;
  }

  freeUpgrade() {
    const list = UPGRADES.filter((u) => this.upgradeVisible(u) && this.lvl(u.id) < u.max && u.id !== 'shovelTier' && u.id !== 'crewGear');
    if (!list.length) return null;
    list.sort((a, b) => this.upgradeCost(a) - this.upgradeCost(b));
    const u = list[0];
    this.state.up[u.id] = this.lvl(u.id) + 1;
    this.audio.upgrade();
    this.save();
    return u.name;
  }

  buyTool(id) {
    const T = TOOLS[id];
    if (this.state.tools[id]) {
      this.ui.closeShop();
      if (T.vehicle) this.vehicles.summon(id);
      else this.player.equip(id);
      return true;
    }
    if (!this.toolUnlocked(id)) return false;
    if (!this.spend(T.cost)) {
      this.audio.error();
      return false;
    }
    this.state.tools[id] = true;
    this.audio.fanfare();
    this._celebrateBuy(true);
    this.ui.toast(`🎉 ${T.name} purchased! ${T.vehicle ? `Press [${T.slot}] anytime to call it.` : `Press [${T.slot}] to equip.`}`, 'gold');
    CG.happytime();
    this.save();
    if (!T.vehicle) {
      this.player.toolT = 1;
      this.player.tool = 'shovel';
      this.player.equip(id);
    }
    return true;
  }

  hireCrew() {
    const n = this.state.crew;
    if (!this.crewUnlocked() || n >= CREW_COST.length) return false;
    if (!this.spend(CREW_COST[n])) {
      this.audio.error();
      return false;
    }
    this.state.crew++;
    this.crew.sync();
    this.audio.fanfare();
    this._celebrateBuy();
    this.ui.toast(`👷 Crew member #${n + 1} hired! They'll keep your regular clients happy.`, 'gold');
    this.save();
    return true;
  }

  franchiseReady() {
    return this.state.lifetime >= this.franchiseNeed();
  }
  franchiseNeed() {
    return PRESTIGE_MIN * Math.pow(2.2, this.state.stars);
  }
  franchise() {
    if (!this.franchiseReady()) return;
    const ns = defaultState();
    ns.stars = this.state.stars + 1;
    ns.settings = this.state.settings;
    ns.stats = this.state.stats;
    ns.flags = { ...this.state.flags, franchised: true };
    ns.time = this.sky.time;
    ns.quest = QUESTS.length; // skip tutorial chain after the first run
    ns.lastSeen = Date.now();
    CG.save(ns);
    this.ui.flash('#fff');
    setTimeout(() => location.reload(), 400);
  }

  _celebrateBuy(big) {
    const p = this.player.pos;
    this.fx.sparkle(p.x, p.y + 1.4, p.z, big ? 60 : 24, 0.8, [1, 0.85, 0.3]);
    this.ui.flash('rgba(255,220,120,0.35)');
  }

  // ---------------- callbacks from systems ----------------
  onCleared(lot, vol, tool) {
    this.stats.cleared += vol;
    this.jobs.onCleared(lot);
    if (tool !== 'crew' && !this.state.flags.firstClear) {
      this.state.flags.firstClear = true;
    }
  }
  onToss() {
    this.stats.tosses++;
    if (this.stats.tosses === 1) this.ui.hint('Nice toss! Keep pushing → release → toss. 💪', 2.5);
  }
  onSnowballThrown() {
    this.stats.snowballs++;
  }
  onPlayerHit() {
    this.ui.splat();
    this.audio.splat();
    this.player.shake = Math.min(1, this.player.shake + 0.5);
  }
  onPeeStart() {
    this.stats.pees++;
    this.peeReactT = 0.6;
    if (!this.state.flags.peed) {
      this.state.flags.peed = true;
      this.ui.toast('💛 Nature calls… try writing your name in the snow!', 'info');
    }
  }
  onPeeAt(x, y, z, lot, dt) {
    this.stats.peeTime += dt;
    this.peeReactT -= dt;
    if (this.peeReactT <= 0) {
      this.peeReactT = 1.2;
      const j = this.jobs.peeNear(this.player.pos.x, this.player.pos.z, !!lot);
      if (!j) {
        for (const p of this.peds.list) {
          if (Math.hypot(p.x - this.player.pos.x, p.z - this.player.pos.z) < 9 && p.c.state !== 'fall' && !p.saidPee) {
            p.saidPee = true;
            setTimeout(() => (p.saidPee = false), 15000);
            p.c.setState('angry', 1.6);
            this.ui.bubble(p.c, ['Eww! Not here!', 'Don’t eat the yellow snow, kids!', 'I saw NOTHING.'][Math.floor(Math.random() * 3)], 2.4);
            break;
          }
        }
      }
    }
  }
  onPeeEnd(t, amt) {
    if (amt > 0.55) {
      this.reliefT = 25;
      this.audio.ahh();
      this.ui.toast('😌 Ahh… Relieved! +20% walk speed for 25s', 'good');
    }
  }
  onHeatAt() {}
  onSledEnd(sp) {
    const kmh = Math.round(sp * 3.6 * 1.6);
    if (!this.state.flags.sled) {
      this.state.flags.sled = true;
      this.earn(10 + this.incomeRate() * 3, null, 6);
    }
    this.ui.toast(`🛷 Wheee! Top speed ${Math.round((this.stats.sledTop || sp) * 3.6 * 1.6)} km/h`, 'info');
    this.stats.sledTop = 0;
  }
  onJobDone(j, first, byCrew) {
    this.stats.jobs++;
    if (first) {
      // newly available contracts
      const fresh = this.jobs.list.filter((x) => x.def.requires === j.def.id);
      for (const f of fresh) {
        setTimeout(() => {
          if (this.jobs.available(f)) this.ui.toast(`📋 New client: ${f.def.name}! $${fmt(this.jobs.payFor(f) * 1.5)}`, 'gold');
          else this.ui.toast(`📋 ${f.def.name} wants you – ${this.jobs.lockReason(f)}`, 'info');
        }, 2600);
      }
      const tools = Object.entries(TOOLS).filter(([, T]) => T.unlock === j.def.id);
      for (const [, T] of tools) setTimeout(() => this.ui.toast(`🛒 ${T.name} now in the shop! [Tab]`, 'gold'), 4200);
      if (j.def.id === 'gas') setTimeout(() => this.ui.toast('👷 You can now HIRE CREW! [Tab]', 'gold'), 5800);
      CG.happytime();
    }
    this.save();
    // a natural break – the only moment we may show a midgame ad
    if (!byCrew && this.time > 240 && this.time - this.lastAdAt > 190 && !this.player.inVehicle) {
      this.lastAdAt = this.time;
      setTimeout(() => this.showMidgame(), 2600);
    }
  }
  onEvent() {}
  onEnterVehicle() {}
  onHonk(v) {
    for (const p of this.peds.list) if (Math.hypot(p.x - v.pos.x, p.z - v.pos.z) < 15 && p.c.state !== 'fall') p.c.setState('wave', 1.5);
  }
  onPedSlip() {}
  shakeCam(a) {
    this.player.shake = Math.min(1, this.player.shake + a);
    this.camShake = Math.min(1, this.camShake + a);
  }

  // ---------------- ads ----------------
  async showMidgame() {
    if (CG.adPlaying) return;
    await CG.requestAd('midgame');
  }
  async rewarded(kind) {
    const ok = await CG.requestAd('rewarded');
    if (!ok) {
      this.ui.toast('Ad not available right now – try again later', 'warn');
      return false;
    }
    if (kind === 'boost') {
      this.adBoostT = 180;
      this.ui.toast('📺 ×2 EARNINGS for 3 minutes!', 'gold');
      this.audio.fanfare();
    }
    return true;
  }

  // ---------------- snowmen ----------------
  _placeSnowman(i, animate) {
    const [x, z] = SNOWMAN_SPOTS[i];
    const s = P.snowman(i * 7 + 3);
    s.position.set(x, this.world.baseHeight(x, z), z);
    s.rotation.y = Math.atan2(-x, -z) + (Math.random() - 0.5) * 0.6;
    s.traverse((m) => {
      if (m.isMesh) m.castShadow = true;
    });
    this.scene.add(s);
    this.world.circles.push([x, z, 0.5]);
    const o = { obj: s, i, t: animate ? 0 : 10 };
    this.snowmanObjs.push(o);
    if (this.world.snowmanSpots[i]) this.world.snowmanSpots[i].built = true;
    return o;
  }
  buildSnowman(i) {
    if (this.state.snowmen.includes(i)) return;
    this.state.snowmen.push(i);
    this.stats.snowmen = this.state.snowmen.length;
    this._placeSnowman(i, true);
    const [x, z] = SNOWMAN_SPOTS[i];
    this.fx.confetti(x, 2, z, 70);
    this.fx.puff(x, 0.3, z, 20, 0.8, 1.5, 0.6);
    this.audio.pop();
    const n = this.state.snowmen.length;
    const reward = (20 + this.incomeRate() * 12) * n;
    this.earn(reward, new THREE.Vector3(x, 2.4, z), 8, true);
    this.ui.toast(`⛄ Snowman #${n} built! Town spirit: all pay +${n * 3}%`, 'gold');
    this.save();
  }

  // ---------------- interactions ----------------
  _staticInteractables() {
    const g = this;
    this.staticIts = [];
    for (const v of this.vehicles.all) {
      const it = {
        get pos() {
          return new THREE.Vector3(v.pos.x, v.y + 1.2, v.pos.z);
        },
        r: v.kind === 'truck' ? 4 : 4.5,
        get label() {
          return `Drive the ${TOOLS[v.kind].name}`;
        },
        when: () => v.owned && !g.player.inVehicle,
        action: () => v.enter(),
      };
      this.staticIts.push(it);
    }
    SNOWMAN_SPOTS.forEach(([x, z], i) => {
      this.staticIts.push({
        pos: new THREE.Vector3(x, this.world.baseHeight(x, z) + 0.5, z),
        r: 2.3,
        label: 'Build a snowman ⛄',
        hold: 1.8,
        when: () => !this.state.snowmen.includes(i),
        action: () => this.buildSnowman(i),
        holding: (t) => {
          if (Math.random() < 0.3) this.fx.puff(x + (Math.random() - 0.5), 0.2, z + (Math.random() - 0.5), 2, 0.3, 1, 0.3);
        },
      });
    });
    const h = this.world.hill;
    this.staticIts.push({
      pos: new THREE.Vector3(h.x, h.h + 0.6, h.z),
      r: 3.2,
      label: 'Sled down on your shovel 🛷',
      when: () => !this.player.sled,
      action: () => this.player.startSled(),
    });
    this.staticIts.push({
      pos: new THREE.Vector3(-84, 1.4, 14.6),
      r: 3.5,
      label: 'Open Snow Biz HQ (shop)',
      when: () => true,
      action: () => this.ui.openShop(),
    });
    for (const j of this.jobs.list) {
      const c = j.client;
      this.staticIts.push({
        get pos() {
          return new THREE.Vector3(c.root.position.x, c.root.position.y + 1.2, c.root.position.z);
        },
        r: 2.4,
        get label() {
          return `Talk to ${c.o.name}`;
        },
        when: () => true,
        action: () => {
          const st = this.jobs.status(j);
          c.setState('talk', 2);
          if (st === 'locked') this.ui.bubble(c, `I'd hire you… but first: ${this.jobs.lockReason(j)}.`, 3.2);
          else if (st === 'cool' || st === 'snowing') this.ui.bubble(c, j.def.lines.done[Math.floor(Math.random() * j.def.lines.done.length)], 3);
          else this.ui.bubble(c, `${j.def.lines.hello[Math.floor(Math.random() * j.def.lines.hello.length)]} ($${fmt(this.jobs.payFor(j))})`, 3.5);
          this.audio.click();
        },
      });
    }
  }

  _interact(dt) {
    const p = this.player;
    if (p.inVehicle || !this.controls) {
      this.ui.prompt(null);
      this.holdT = 0;
      return;
    }
    const eye = this.camera.position;
    const f = p.forward(new THREE.Vector3());
    let best = null,
      bd = 1e9;
    for (const it of [...this.interactables, ...this.staticIts]) {
      if (it.when && !it.when()) continue;
      const ip = it.pos;
      const d = Math.hypot(ip.x - p.pos.x, ip.z - p.pos.z);
      if (d > it.r) continue;
      const dx = ip.x - eye.x,
        dz = ip.z - eye.z;
      const dl = Math.hypot(dx, dz) || 1;
      const facing = (dx * f.x + dz * f.z) / dl / Math.max(0.2, Math.hypot(f.x, f.z));
      if (facing < -0.1 && d > 1.2) continue;
      const score = d - facing * 1.2;
      if (score < bd) {
        bd = score;
        best = it;
      }
    }
    if (best !== this.holdTarget) {
      this.holdT = 0;
      this.holdTarget = best;
    }
    if (!best) {
      this.ui.prompt(null);
      return;
    }
    if (best.hold) {
      if (this.input.down('KeyE')) {
        this.holdT += dt;
        if (best.holding) best.holding(this.holdT);
        if (this.holdT >= best.hold) {
          this.holdT = 0;
          best.action();
        }
      } else this.holdT = Math.max(0, this.holdT - dt * 2);
      this.ui.prompt(best.label, 'Hold E', this.holdT / best.hold);
    } else {
      this.ui.prompt(best.label, 'E', 0);
      if (this.input.hit('KeyE')) best.action();
    }
  }

  // ---------------- objectives ----------------
  questInfo() {
    const S = this.state;
    const q = QUESTS[S.quest];
    if (!q) {
      const need = this.franchiseNeed();
      return { text: S.stars ? `Grow the franchise: earn $${fmt(need)} total` : `Earn $${fmt(need)} total to open a FRANCHISE ★`, cur: S.lifetime, need, franchise: true };
    }
    let cur = 0,
      need = q.n || 1;
    switch (q.type) {
      case 'job':
        cur = S.done[q.job] > 0 ? 1 : 0;
        need = 1;
        break;
      case 'upgrade':
        cur = this.lvl(q.up);
        break;
      case 'snowball':
        cur = S.stats.snowballs - S.qbase.snowballs;
        break;
      case 'pee':
        cur = S.stats.pees - S.qbase.pees;
        break;
      case 'snowman':
        cur = S.snowmen.length;
        break;
      case 'tool':
        cur = S.tools[q.tool] ? 1 : 0;
        need = 1;
        break;
      case 'crew':
        cur = S.crew;
        break;
      case 'earn':
        cur = S.lifetime;
        break;
    }
    let text = q.text;
    if (q.type === 'job') {
      const j = this.jobs.get(q.job);
      const st = this.jobs.status(j);
      if (st === 'locked') text += ` (${this.jobs.lockReason(j)})`;
      else if (st === 'active') text += ` – ${Math.min(99, Math.floor((j.field.progress / DONE_AT) * 100))}%`;
    }
    return { text, cur: Math.min(cur, need), need, q };
  }

  questTargetPos() {
    if (this.events.active && this.events.active.marker) return this.events.active.marker();
    const q = QUESTS[this.state.quest];
    if (!q) return null;
    if (q.type === 'job') {
      const j = this.jobs.get(q.job);
      if (this.jobs.status(j) === 'locked') return null;
      return j.client.root.position;
    }
    if (q.type === 'snowman') {
      let best = null,
        bd = 1e9;
      SNOWMAN_SPOTS.forEach(([x, z], i) => {
        if (this.state.snowmen.includes(i)) return;
        const d = Math.hypot(x - this.player.pos.x, z - this.player.pos.z);
        if (d < bd) {
          bd = d;
          best = new THREE.Vector3(x, 0, z);
        }
      });
      return best;
    }
    return null;
  }

  _quests() {
    const S = this.state;
    const info = this.questInfo();
    this.ui.setQuest(info, S.quest);
    if (info.franchise || !info.q) return;
    if (info.cur >= info.need) {
      const q = info.q;
      S.quest++;
      S.qbase = { snowballs: S.stats.snowballs, pees: S.stats.pees };
      setTimeout(() => {
        this.earn(q.reward, null, 10, true);
        this.ui.questDone(q.text, q.reward);
        this.audio.jingle();
      }, 900);
      this.save();
    }
  }

  // ---------------- per-frame ----------------
  update(dt) {
    this.time += dt;
    const S = this.state;
    const sim = !this.adPaused;
    if (sim) {
      this.player.update(dt);
      this.vehicles.update(dt);
      if (this.player.inVehicle) this.player.inVehicle.camera(dt);
      this.jobs.update(dt);
      this.crew.update(dt);
      this.peds.update(dt);
      this.events.update(dt);
      this.balls.update(dt);
      this.fx.update(dt);
      this.fx.piles.update(dt);
      this.reliefT = Math.max(0, this.reliefT - dt);
      this.adBoostT = Math.max(0, this.adBoostT - dt);
      this.camShake = Math.max(0, this.camShake - dt * 2);
      // bladder slowly fills while playing
      if (this.controls && !this.player.peeing) {
        const before = S.bladder;
        S.bladder = Math.min(1, S.bladder + dt / this.stat('bladderTime'));
        if (before < 0.85 && S.bladder >= 0.85) {
          this.ui.toast('😬 You REALLY need to go… Hold [F] somewhere discreet!', 'warn');
          this.audio.beep();
        }
      }
      // snowmen pop-in animation & idle wobble
      for (const o of this.snowmanObjs) {
        o.t += dt;
        const t = Math.min(1, o.t / 0.7);
        const el = t < 1 ? 1 - Math.pow(2, -10 * t) * Math.cos(t * 12) : 1;
        o.obj.scale.setScalar(Math.max(0.01, el));
        o.obj.rotation.z = Math.sin(this.time * 1.3 + o.i) * 0.015;
      }
      // chimneys puff, lamps glow at night
      this.chimT -= dt;
      if (this.chimT <= 0) {
        this.chimT = 0.25;
        const cp = this.camera.position;
        for (const c of this.world.chimneys) if (Math.hypot(c.x - cp.x, c.z - cp.z) < 90 && Math.random() < 0.6) this.fx.chimney(c.x, c.y, c.z);
      }
    }
    const wg = this.sky.windowGlow;
    MAT.window().emissiveIntensity = 0.12 + wg * 1.1;
    MAT.shopWindow().emissiveIntensity = 0.3 + wg * 0.9;
    const lamp = MAT.glow('#ffd59a', 1.4);
    lamp.color.setRGB(1, 0.84, 0.6).multiplyScalar(0.6 + wg * 1.4);
    this.sky.update(dt, this.camera.position);
    S.time = this.sky.time;

    // collision helpers for next frame
    const dc = (this.dynCircles = []);
    for (const v of this.vehicles.all) if (v.owned && this.player.inVehicle !== v) for (const c of v.circles()) dc.push(c);
    for (const c of this.dynExtra) dc.push(c);
    const npc = (this.npcCircles = []);
    for (const j of this.jobs.list) npc.push({ x: j.client.root.position.x, z: j.client.root.position.z, r: 0.35, ch: j.client, job: j });
    this.crew.circles(npc);
    this.peds.circles(npc);
    for (const n of npc) {
      dc.push(n);
      n.onBump = () => {
        if (n.ch.state !== 'angry') {
          n.ch.setState('angry', 1.5);
          this.ui.bubble(n.ch, ['Watch it!', 'HEY! Pedestrian!', 'Beep beep, buddy!'][Math.floor(Math.random() * 3)], 2);
          this.audio.honk();
        }
      };
    }
    // snowball targets
    const ht = (this.hitTargets = []);
    for (const n of npc) {
      const ch = n.ch;
      ht.push({
        owner: 'npc',
        x: n.x,
        y: ch.root.position.y + 0.95,
        z: n.z,
        r: 0.5,
        onHit: () => {
          if (ch.state === 'fall') return;
          ch.setState('fall', 2.2);
          this.audio.splat();
          this.ui.hitMarker();
          this.stats.hits++;
          const lines = (n.job && CLIENT_OUCH[n.job.def.client]) || NPC_OUCH;
          this.ui.bubble(ch, lines[Math.floor(Math.random() * lines.length)], 2);
          this.fx.puff(n.x, ch.root.position.y + 1.2, n.z, 10, 0.3, 1.5, 0.3);
        },
      });
    }
    for (const t of this.extraTargets) ht.push(t);

    if (this.ready) {
      this._interact(dt);
      this._quests();
      this.saveT -= dt;
      if (this.saveT <= 0) {
        this.saveT = 12;
        this.save();
      }
    }
    // shop hotkey
    if (this.ready && this.input.hit('Tab')) {
      if (this.ui.shopOpen) this.ui.closeShop();
      else if (!this.paused) this.ui.openShop();
    }
    this.ui.update(dt);
  }

  save() {
    if (!this.ready) return;
    const S = this.state;
    S.lastSeen = Date.now();
    const p = this.player;
    S.player = { x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2), yaw: +p.yaw.toFixed(3), tool: p.tool };
    if (p.inVehicle) {
      S.player.x = p.inVehicle.pos.x;
      S.player.z = p.inVehicle.pos.z + 3;
    }
    CG.save(S);
  }
}

export function fmt(n) {
  n = Math.round(n);
  if (n < 10000) return n.toLocaleString('en-US');
  if (n < 1e6) return (n / 1000).toFixed(n < 1e5 ? 1 : 0).replace(/\.0$/, '') + 'K';
  if (n < 1e9) return (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
  return (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
}
