// First-person player: walking, look, shovel (push → scoop → toss), walk-behind blower,
// heat blaster, two IK arms, snowballs, nature's call and shovel sledding.
import * as THREE from 'three';
import { shovelModel, blowerModel, melterModel, fpArm, solveArm } from './gear.js';
import { snowMaterial } from './snow.js';

export const EYE = 1.62;
const SS = 0.88; // first-person shovel scale
const GRAV = 9.8;
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _e = new THREE.Vector3();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const smooth = (t) => t * t * (3 - 2 * t);
const seg = (t, a, b) => smooth(Math.min(1, Math.max(0, (t - a) / (b - a))));

// lumpy chunk of snow for tossed loads
let chunkGeo = null;
function getChunkGeo() {
  if (chunkGeo) return chunkGeo;
  const g = new THREE.IcosahedronGeometry(1, 3);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _a.fromBufferAttribute(p, i);
    const n = 1 + Math.sin(_a.x * 5.1 + _a.y * 3.3) * 0.12 + Math.sin(_a.z * 7.7 - _a.x * 2.1) * 0.08;
    _a.multiplyScalar(n);
    _a.y *= 0.75;
    p.setXYZ(i, _a.x, _a.y, _a.z);
  }
  g.computeVertexNormals();
  chunkGeo = g;
  return g;
}

export class Player {
  constructor(g) {
    this.g = g;
    this.pos = new THREE.Vector3(-37.6, 0, -6.3);
    this.yaw = 0.35;
    this.pitch = -0.38;
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.grounded = true;
    this.smoothY = 0;
    this.bobPh = 0;
    this.bob = 0;
    this.stepIdx = 0;
    this.tool = 'shovel';
    this.toolT = 1;
    this.load = 0;
    this.toss = -1;
    this.tossDur = 0.55;
    this.lower = 0;
    this.blowerOn = 0;
    this.fire = 0;
    this.peeing = false;
    this.peeTime = 0;
    this.peeStartBladder = 0;
    this.throwT = -1;
    this.throwCd = 0;
    this.sled = null;
    this.inVehicle = null;
    this.shake = 0;
    this.lean = 0;
    this.fullHintT = 0;
    this.lockHintT = 0;
    this.speedNow = 0;
    this.chunks = [];
    this.blowAcc = 0;
    this.blowPileT = 0;
    this.peeAcc = 0;
    this.scrapeLevel = 0;
    this.lastLot = null;

    // body-space rig (follows feet + yaw)
    this.rig = new THREE.Group();
    g.scene.add(this.rig);
    this.armR = fpArm(1);
    this.armL = fpArm(-1);
    this.rig.add(this.armR.group, this.armL.group);

    this.shovelPivot = new THREE.Group();
    this.rig.add(this.shovelPivot);
    this.shovel = null;
    this.shovelTier = -1;
    this.setShovelTier(g.state.up.shovelTier || 0);

    this.blowerHold = new THREE.Group();
    this.rig.add(this.blowerHold);
    this.blower = blowerModel();
    this.blower.rotation.y = Math.PI;
    this.blowerHold.add(this.blower);

    this.melter = melterModel();
    g.camera.add(this.melter);
    this.melter.position.set(0.25, -0.24, -0.52);
    this.melter.scale.setScalar(0.8);
    this.melterGlow = this.melter.userData.glow;
    this.melterGlow.material = this.melterGlow.material.clone();
    this.melter.traverse((m) => {
      if (m.isMesh) m.frustumCulled = false;
    });

    // lawn pee decals
    this.decals = [];
    this.decalIdx = 0;
    const dm = new THREE.MeshBasicMaterial({ color: '#f2cf3a', transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    const dg = new THREE.CircleGeometry(0.11, 10).rotateX(-Math.PI / 2);
    for (let i = 0; i < 90; i++) {
      const m = new THREE.Mesh(dg, dm);
      m.visible = false;
      m.renderOrder = 2;
      g.scene.add(m);
      this.decals.push(m);
    }
    this.lastDecal = new THREE.Vector3(1e9, 0, 0);
  }

  setShovelTier(t) {
    if (t === this.shovelTier) return;
    this.shovelTier = t;
    if (this.shovel) this.shovelPivot.remove(this.shovel);
    this.shovel = shovelModel(t);
    this.shovel.rotation.y = Math.PI;
    this.shovel.scale.setScalar(SS);
    this.shovel.position.set(0, -0.98 * SS, -1.31 * SS);
    this.shovelPivot.add(this.shovel);
    // local frame points used by IK
    const ud = this.shovel.userData;
    ud.shaftBase = new THREE.Vector3(0, 0.06, -0.19);
  }

  get eye() {
    return this.g.camera.position;
  }

  forward(out = new THREE.Vector3()) {
    return out.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  equip(tool) {
    const g = this.g;
    if (tool === this.tool) return;
    if (!g.state.tools[tool]) {
      const T = g.data.TOOLS[tool];
      g.ui.toast(`🔒 ${T.name} – buy it in the shop [Tab]`, 'warn');
      g.audio.error();
      return;
    }
    if (this.toss >= 0) return;
    this.tool = tool;
    this.toolT = 0;
    g.audio.click();
    if (tool !== 'shovel' && this.load > 0) this.load = 0;
  }

  teleport(x, z, yaw) {
    this.pos.set(x, this.g.world.surfaceHeight(x, z), z);
    this.smoothY = this.pos.y;
    this.vel.set(0, 0, 0);
    if (yaw !== undefined) this.yaw = yaw;
  }

  // ------------------------------------------------------------------
  update(dt) {
    const g = this.g;
    const inp = g.input;
    const S = g.state;
    // chunks always simulate
    this._chunks(dt);
    if (this.inVehicle) {
      this.rig.visible = false;
      this.melter.visible = false;
      this._stopLoops();
      return;
    }
    this.rig.visible = true;
    const controls = g.controls;

    // ---------- look ----------
    if (controls) {
      const sens = 0.0021 * (g.settings.sens || 1);
      this.yaw -= inp.mdx * sens;
      this.pitch -= inp.mdy * sens * (g.settings.invertY ? -1 : 1);
      this.pitch = Math.max(-1.45, Math.min(1.3, this.pitch));
    }

    // ---------- tool switching ----------
    if (controls) {
      if (inp.hit('Digit1')) this.equip('shovel');
      if (inp.hit('Digit2')) this.equip('blower');
      if (inp.hit('Digit3')) this.equip('melter');
      if (inp.hit('Digit4')) g.vehicles.summon('truck');
      if (inp.hit('Digit5')) g.vehicles.summon('tractor');
      if (inp.wheel) {
        const list = ['shovel', 'blower', 'melter'].filter((t) => S.tools[t]);
        if (list.length > 1) {
          const i = list.indexOf(this.tool);
          this.equip(list[(i + (inp.wheel > 0 ? 1 : -1) + list.length) % list.length]);
        }
      }
    }
    this.toolT = Math.min(1, this.toolT + dt / 0.35);

    // ---------- sled ----------
    if (this.sled) {
      this._sled(dt, controls);
    } else {
      this._move(dt, controls);
    }

    // ---------- camera ----------
    const cam = g.camera;
    this.smoothY = damp(this.smoothY, this.pos.y, this.grounded ? 16 : 40, dt);
    const sit = this.sled ? -0.75 : 0;
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const sh = this.shake * this.shake;
    const urge = S.bladder > 0.85 && !this.peeing ? (S.bladder - 0.85) * 6.6 : 0;
    cam.position.set(this.pos.x, this.smoothY + EYE + sit + this.bob, this.pos.z);
    cam.rotation.order = 'YXZ';
    const strafe = controls ? inp.axis().x : 0;
    this.lean = damp(this.lean, -strafe * 0.012 + (this.sled ? this.sled.steer * -0.08 : 0), 6, dt);
    cam.rotation.set(
      this.pitch + (Math.random() - 0.5) * sh * 0.05,
      this.yaw + (Math.random() - 0.5) * sh * 0.05,
      this.lean + Math.sin(this.bobPh) * 0.004 + Math.sin(g.time * 2.3) * 0.02 * urge,
    );
    this.rig.position.set(this.pos.x, this.smoothY + sit, this.pos.z);
    this.rig.rotation.y = this.yaw;
    this.rig.updateMatrixWorld(true);
    cam.updateMatrixWorld(true);

    // ---------- tools ----------
    this.throwCd = Math.max(0, this.throwCd - dt);
    if (controls && inp.rmbPressed && this.throwCd <= 0 && !this.peeing) {
      this.throwT = 0;
      this.throwCd = 0.45;
    }
    if (this.throwT >= 0) {
      const before = this.throwT;
      this.throwT += dt / 0.34;
      if (before < 0.45 && this.throwT >= 0.45) this._releaseBall();
      if (this.throwT >= 1) this.throwT = -1;
    }
    this._pee(dt, controls);
    const busy = this.peeing || this.sled;
    this.shovelPivot.visible = this.tool === 'shovel';
    this.blowerHold.visible = this.tool === 'blower';
    this.melter.visible = this.tool === 'melter';
    const drop = 1 - smooth(this.toolT);
    const aside = this.peeing ? 1 : 0;
    this.asideT = damp(this.asideT || 0, aside, 8, dt);
    const lowerAll = Math.max(drop, this.asideT);
    let handR = null,
      handL = null;
    if (this.tool === 'shovel') [handR, handL] = this._shovel(dt, controls && !busy, lowerAll);
    else this._resetShovelLoops();
    if (this.tool === 'blower') [handR, handL] = this._blower(dt, controls && !busy, lowerAll);
    else {
      g.audio.loop('blower', 0);
      this.blowerOn = 0;
    }
    if (this.tool === 'melter') [handR, handL] = this._melter(dt, controls && !busy, lowerAll);
    else g.audio.loop('melter', 0);

    // ---------- arms ----------
    this._arms(handR, handL);
  }

  // ------------------------------------------------------------------
  _move(dt, controls) {
    const g = this.g,
      inp = g.input,
      S = g.state,
      W = g.world;
    const ax = controls && !this.peeing ? inp.axis() : { x: 0, y: 0 };
    const sy = Math.sin(this.yaw),
      cy = Math.cos(this.yaw);
    let speed = 4.6 * g.stat('walk');
    const sprint = controls && (inp.down('ShiftLeft') || inp.down('ShiftRight')) && ax.y > 0.2;
    if (sprint) speed *= 1.45;
    const lot = W.lotAt(this.pos.x, this.pos.z);
    const depth = lot ? lot.field.sampleDepth(this.pos.x, this.pos.z) : 0;
    speed *= 1 - Math.min(0.32, depth * 1.05);
    if (this.tool === 'shovel' && this.lower > 0.5) speed *= 0.93 - 0.18 * Math.min(1, this.load / g.stat('shovelCap'));
    if (this.tool === 'blower' && this.blowerOn > 0.5) speed = Math.min(speed, 2.5 * g.stat('blowerSpeed'));
    if (this.tool === 'melter' && this.fire > 0.5) speed *= 0.75;
    if (S.bladder > 0.85) speed *= 0.85;
    const wx = (-sy * ax.y + cy * ax.x) * speed,
      wz = (-cy * ax.y - sy * ax.x) * speed;
    const acc = this.grounded ? 12 : 3;
    this.vel.x = damp(this.vel.x, wx, acc, dt);
    this.vel.z = damp(this.vel.z, wz, acc, dt);
    const px0 = this.pos.x,
      pz0 = this.pos.z;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    W.collide(this.pos, 0.34);
    // the lowered shovel / blower can't go through walls either
    const reach = this.tool === 'shovel' && this.lower > 0.4 ? 1.55 : this.tool === 'blower' ? 1.95 : 0;
    if (reach) {
      const bx = this.pos.x - sy * reach,
        bz = this.pos.z - cy * reach;
      if (W.blocked(bx, bz, 0.12)) {
        const fwdMove = (this.pos.x - px0) * -sy + (this.pos.z - pz0) * -cy;
        if (fwdMove > 0) {
          this.pos.x -= -sy * fwdMove;
          this.pos.z -= -cy * fwdMove;
          this.vel.x *= 0.3;
          this.vel.z *= 0.3;
        }
      }
    }
    for (const c of g.dynCircles) {
      const dx = this.pos.x - c.x,
        dz = this.pos.z - c.z;
      const d = Math.hypot(dx, dz),
        r = c.r + 0.34;
      if (d < r && d > 1e-4) {
        this.pos.x = c.x + (dx / d) * r;
        this.pos.z = c.z + (dz / d) * r;
        if (c.onPush) c.onPush(-dx / d, -dz / d, dt);
      }
    }
    // vertical
    const gy = W.surfaceHeight(this.pos.x, this.pos.z, 0.55);
    if (controls && this.grounded && inp.hit('Space') && !this.peeing) {
      this.vy = 4.4;
      this.grounded = false;
      g.audio.step(true);
    }
    if (this.grounded && this.pos.y - gy < 0.45 && this.vy <= 0) {
      this.pos.y = gy;
      this.vy = 0;
    } else {
      this.vy -= 13 * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= gy) {
        if (!this.grounded && this.vy < -3) {
          this.g.audio.thud();
          this.shake = Math.min(1, this.shake + 0.25);
          g.fx.puff(this.pos.x, gy + 0.05, this.pos.z, 6, 0.5, 1.0, 0.35);
        }
        this.pos.y = gy;
        this.vy = 0;
        this.grounded = true;
      } else this.grounded = false;
    }
    // bob + steps
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.speedNow = hs;
    if (this.grounded && hs > 0.3) {
      this.bobPh += dt * (4.2 + hs * 1.15);
      const idx = Math.floor(this.bobPh / Math.PI);
      if (idx !== this.stepIdx) {
        this.stepIdx = idx;
        g.audio.step(depth > 0.06 || !W.inHole(this.pos.x, this.pos.z));
        if (depth > 0.08) {
          const side = idx % 2 ? 0.18 : -0.18;
          g.fx.puff(this.pos.x + cy * side, this.pos.y + 0.08, this.pos.z - sy * side, 3, 0.15, 0.9, 0.22);
        }
      }
    }
    this.bob = damp(this.bob, this.grounded && hs > 0.3 ? Math.sin(this.bobPh * 2) * 0.028 * Math.min(1, hs / 4) : 0, 12, dt);
  }

  startSled() {
    if (this.sled) return;
    // push off in the look direction; near the crest that's always enough to tip over
    this.sled = { vx: -Math.sin(this.yaw) * 4.2, vz: -Math.cos(this.yaw) * 4.2, t: 0, steer: 0 };
    this.g.audio.whoosh();
  }

  _sled(dt, controls) {
    const g = this.g,
      W = g.world,
      s = this.sled;
    s.t += dt;
    const e = 0.4;
    const hx = (W.hillHeight(this.pos.x + e, this.pos.z) - W.hillHeight(this.pos.x - e, this.pos.z)) / (2 * e);
    const hz = (W.hillHeight(this.pos.x, this.pos.z + e) - W.hillHeight(this.pos.x, this.pos.z - e)) / (2 * e);
    s.vx += -hx * GRAV * 0.9 * dt;
    s.vz += -hz * GRAV * 0.9 * dt;
    const ax = controls ? g.input.axis() : { x: 0, y: 0 };
    s.steer = damp(s.steer, ax.x, 5, dt);
    const sp = Math.hypot(s.vx, s.vz);
    if (sp > 0.2) {
      const ang = -s.steer * 1.4 * dt;
      const c = Math.cos(ang),
        sn = Math.sin(ang);
      const nx = s.vx * c - s.vz * sn,
        nz = s.vx * sn + s.vz * c;
      s.vx = nx;
      s.vz = nz;
      const targetYaw = Math.atan2(-s.vx, -s.vz);
      let dy = targetYaw - this.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      if (!controls || Math.abs(g.input.mdx) < 1) this.yaw += dy * Math.min(1, dt * 2.5);
    }
    const fr = Math.exp(-dt * (W.hillHeight(this.pos.x, this.pos.z) > 0.05 ? 0.15 : 1.1));
    s.vx *= fr;
    s.vz *= fr;
    this.pos.x += s.vx * dt;
    this.pos.z += s.vz * dt;
    if (W.collide(this.pos, 0.4)) {
      s.vx *= -0.3;
      s.vz *= -0.3;
      g.audio.thud();
      this.shake = 0.6;
    }
    this.pos.y = W.surfaceHeight(this.pos.x, this.pos.z);
    this.grounded = true;
    this.vel.set(s.vx, 0, s.vz);
    this.bob = Math.sin(s.t * 18) * 0.008 * Math.min(1, sp / 5);
    g.audio.loop('scrape', Math.min(0.5, sp * 0.07), 0.6 + sp * 0.05);
    if (Math.random() < sp * 0.08) g.fx.puff(this.pos.x, this.pos.y + 0.1, this.pos.z, 2, 0.3, 0.8, 0.3);
    if (s.t > 1.6 && sp < 0.6) this.endSled();
    if (controls && g.input.hit('Space')) this.endSled();
    g.stats.sledTop = Math.max(g.stats.sledTop || 0, sp);
  }

  endSled() {
    if (!this.sled) return;
    const sp = Math.hypot(this.sled.vx, this.sled.vz);
    this.sled = null;
    this.g.audio.loop('scrape', 0);
    this.g.onSledEnd(sp);
  }

  // ------------------------------------------------------------------
  _groundUnder(x, z) {
    const W = this.g.world;
    const h = W.inHole(x, z);
    if (!h) return W.hillHeight(x, z);
    return -0.3;
  }

  _shovel(dt, controls, lowerAll) {
    const g = this.g,
      inp = g.input,
      S = g.state;
    const tier = S.up.shovelTier || 0;
    this.setShovelTier(tier);
    const ud = this.shovel.userData;
    const width = g.stat('shovelWidth');
    const cap = g.stat('shovelCap');
    ud.blade.scale.x = width;
    const lf = Math.min(1, this.load / cap);
    ud.lump.visible = this.load > 0.002;
    ud.lump.scale.set(0.9, 0.05 + lf * 0.55, 0.82);

    const want = controls && inp.lmb && this.toss < 0 && this.throwT < 0;
    this.lower = damp(this.lower, want ? 1 : 0, 12, dt);

    // start toss on release with a load
    if (controls && !inp.lmb && this.load > 0.01 && this.toss < 0 && this.lower < 0.6) this._startToss();
    if (this.toss < 0 && this.load >= cap * 0.999 && tier >= 2 && this.lower > 0.5) this._startToss();

    const P = this.shovelPivot;
    // carry pose
    let px = 0.07,
      py = 0.96,
      pz = -0.2,
      rx = 0.24,
      ry = 0,
      rz = 0.04;
    // walking sway
    const hs = this.speedNow;
    py += Math.sin(this.bobPh * 2) * 0.012 * Math.min(1, hs / 4);
    rz += Math.sin(this.bobPh) * 0.025 * Math.min(1, hs / 4) * (1 - this.lower);
    // lowered (pushing) pose: blade flat on the real ground under the snow
    if (this.lower > 0.001) {
      const fx = -Math.sin(this.yaw),
        fz = -Math.cos(this.yaw);
      const bx = this.pos.x + fx * 1.4,
        bz = this.pos.z + fz * 1.4;
      const gy = this._groundUnder(bx, bz) + 0.01;
      const rel = Math.max(-0.45, Math.min(0.45, gy - (this.smoothY + (this.sled ? -0.75 : 0))));
      const L = this.lower;
      px = px + (0.05 - px) * L;
      py = py + (0.98 * SS + rel - py) * L;
      pz = pz + (-0.27 - pz) * L;
      rx = rx * (1 - L) + (hs > 0.5 ? -0.02 : 0) * L;
      rz *= 1 - L;
    }
    // toss animation
    if (this.toss >= 0) {
      const t = this.toss;
      const lift = seg(t, 0, 0.35) - seg(t, 0.62, 1);
      const swing = seg(t, 0.08, 0.5) - seg(t, 0.6, 1);
      const flick = seg(t, 0.36, 0.5) - seg(t, 0.55, 0.9);
      py += lift * 0.32;
      pz += lift * 0.05;
      rx += lift * 0.38;
      ry += -swing * 0.95;
      rz += -flick * 1.25;
      px += swing * 0.08;
      const before = t;
      this.toss += dt / this.tossDur;
      if (before < 0.46 && this.toss >= 0.46) this._releaseLoad();
      if (this.toss >= 1) this.toss = -1;
    }
    py -= lowerAll * 0.9;
    P.position.set(px, py, pz);
    P.rotation.set(rx, ry, rz);
    P.updateMatrixWorld(true);

    // ---------- scraping ----------
    let scraping = 0;
    if (this.lower > 0.8 && this.toss < 0 && lowerAll < 0.2) {
      const bc = ud.blade.getWorldPosition(_a);
      const fx = -Math.sin(this.yaw),
        fz = -Math.cos(this.yaw);
      const lot = g.world.lotAt(bc.x, bc.z, 0.05);
      if (lot && g.jobs.canClear(lot, 'shovel')) {
        const room = cap - this.load;
        if (room > 0.0005) {
          const vol = lot.field.scrape(bc.x - fx * 0.06, bc.z - fz * 0.06, fx, fz, width * 0.98, 0.62, room, 1);
          if (vol > 0) {
            this.load += vol;
            g.onCleared(lot, vol, 'shovel');
            scraping = Math.min(1, vol / (dt * 0.08) + 0.3);
            if (Math.random() < 0.35 && hs > 0.4) {
              const side = (Math.random() - 0.5) * width;
              g.fx.puff(bc.x + fx * 0.3 + fz * side, bc.y + 0.15, bc.z + fz * 0.3 - fx * side, 1, 0.1, 0.8, 0.22);
            }
          }
        } else if (hs > 0.3 || this.fullHintT <= 0) {
          if (this.fullHintT <= 0) {
            g.ui.hint(tier >= 2 ? 'Shovel full!' : 'Shovel FULL! Release [LMB] to toss', 1.2);
            this.fullHintT = 1.5;
            g.audio.beep();
          }
        }
      }
    }
    this.fullHintT -= dt;
    this.scrapeLevel = damp(this.scrapeLevel, scraping && hs > 0.25 ? 0.55 : scraping ? 0.2 : 0, 14, dt);
    g.audio.loop('scrape', this.scrapeLevel, 0.8 + Math.min(0.5, hs * 0.1));

    // hands
    const sp = this.shovel;
    const hr = sp.localToWorld(_b.copy(ud.gripLocal));
    // left hand on the shaft, as far down as the arm can reach
    const shL = this._shoulder(-1, _e);
    let best = null;
    for (let s = 1.32; s > 0.5; s -= 0.08) {
      const p = sp.localToWorld(_c.copy(ud.shaftDir).multiplyScalar(s).add(ud.shaftBase));
      this.rig.worldToLocal(p);
      if (p.distanceTo(shL) < 0.8) best = s;
      else break;
    }
    const hl = sp.localToWorld(_d.copy(ud.shaftDir).multiplyScalar(best ?? 1.2).add(ud.shaftBase));
    return [this.rig.worldToLocal(hr).clone(), this.rig.worldToLocal(hl).clone()];
  }

  _resetShovelLoops() {
    this.scrapeLevel = 0;
    if (!this.sled) this.g.audio.loop('scrape', 0);
    this.lower = 0;
  }

  _startToss() {
    const g = this.g;
    this.toss = 0;
    this.tossDur = (g.state.up.shovelTier || 0) >= 1 ? 0.42 : 0.55;
    g.audio.whoosh();
  }

  // pick a landing spot just outside the lot
  _tossTarget(from) {
    const W = this.g.world;
    const sy = Math.sin(this.yaw),
      cy = Math.cos(this.yaw);
    const cands = [
      [cy, -sy, 2.6],
      [cy * 0.7 - sy * 0.7, -sy * 0.7 - cy * 0.7, 2.8],
      [-cy, sy, 2.6],
      [cy, -sy, 4.2],
      [-cy, sy, 4.2],
    ];
    for (const [dx, dz, d] of cands) {
      const x = from.x + dx * d,
        z = from.z + dz * d;
      if (!W.lotAt(x, z, 0.3) && !W.blocked(x, z, 0.3)) return _c.set(x, W.baseHeight(x, z), z);
    }
    // nearest edge of current lot
    const lot = W.lotAt(from.x, from.z, 0.5) || this.lastLot;
    if (lot) {
      const r = lot.def.rect;
      const opts = [
        [r[0] - 0.9, from.z, from.x - r[0]],
        [r[1] + 0.9, from.z, r[1] - from.x],
        [from.x, r[2] - 0.9, from.z - r[2]],
        [from.x, r[3] + 0.9, r[3] - from.z],
      ].sort((a, b) => a[2] - b[2]);
      for (const o of opts) if (!W.blocked(o[0], o[1], 0.2) && !W.lotAt(o[0], o[1], 0.1)) return _c.set(o[0], W.baseHeight(o[0], o[1]), o[1]);
      return _c.set(opts[0][0], W.baseHeight(opts[0][0], opts[0][1]), opts[0][1]);
    }
    return _c.set(from.x + cy * 2.6, 0, from.z - sy * 2.6);
  }

  _releaseLoad() {
    const g = this.g;
    const vol = this.load;
    this.load = 0;
    if (vol <= 0.005) return;
    const ud = this.shovel.userData;
    const start = ud.blade.getWorldPosition(new THREE.Vector3());
    start.y += 0.15;
    const lot = g.world.lotAt(this.pos.x, this.pos.z, 0.8);
    if (lot) this.lastLot = lot;
    const tgt = this._tossTarget(this.pos).clone();
    const T = 0.62;
    const vel = new THREE.Vector3((tgt.x - start.x) / T, (tgt.y - start.y + 0.5 * GRAV * T * T) / T, (tgt.z - start.z) / T);
    const s = Math.cbrt(vol) * 0.62;
    const mesh = new THREE.Mesh(getChunkGeo(), snowMaterial());
    mesh.scale.setScalar(s);
    mesh.position.copy(start);
    mesh.castShadow = true;
    g.scene.add(mesh);
    this.chunks.push({ mesh, vel, t: 0, T, vol, tgt, spin: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6) });
    g.audio.toss();
    // a few flakes peel off
    g.fx.spray(start.x, start.y, start.z, vel.x, vel.y, vel.z, 10, 0.45, 0.35);
    g.onToss(vol);
  }

  _chunks(dt) {
    const g = this.g;
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i];
      c.t += dt;
      c.vel.y -= GRAV * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.spin.x * dt;
      c.mesh.rotation.z += c.spin.z * dt;
      if (c.t >= c.T) {
        g.scene.remove(c.mesh);
        this.chunks.splice(i, 1);
        g.fx.puff(c.tgt.x, c.tgt.y + 0.1, c.tgt.z, 9, 0.55, 1.6, 0.5);
        g.fx.piles.add(c.tgt.x, c.tgt.y, c.tgt.z, c.vol * 1.4);
        g.audio.thud();
      }
    }
  }

  // ------------------------------------------------------------------
  _blower(dt, controls, lowerAll) {
    const g = this.g,
      inp = g.input;
    const ud = this.blower.userData;
    const width = g.stat('blowerWidth');
    ud.housing.scale.x = width / 1.0;
    const want = controls && inp.lmb;
    this.blowerOn = damp(this.blowerOn, want ? 1 : 0, 8, dt);
    const H = this.blowerHold;
    const fx = -Math.sin(this.yaw),
      fz = -Math.cos(this.yaw);
    const bx = this.pos.x + fx * 1.75,
      bz = this.pos.z + fz * 1.75;
    const gy = this._groundUnder(bx, bz) + 0.01;
    const rel = Math.max(-0.45, Math.min(0.45, gy - this.smoothY));
    const vib = this.blowerOn * 0.006 + 0.002;
    H.position.set(0.04 + (Math.random() - 0.5) * vib, rel + (Math.random() - 0.5) * vib - lowerAll * 0.4, -1.22 + lowerAll * 0.9);
    H.rotation.set(-0.02 * this.blowerOn + (Math.random() - 0.5) * vib * 0.5, 0, 0);
    ud.auger.rotation.x += dt * 28 * this.blowerOn;
    const fwdSpeed = this.vel.x * fx + this.vel.z * fz;
    for (const w of ud.wheels) w.rotation.x += (fwdSpeed * dt) / 0.19;
    H.updateMatrixWorld(true);
    let moved = 0;
    if (this.blowerOn > 0.6 && lowerAll < 0.2) {
      const c = this.blower.localToWorld(_a.set(0, 0.2, 0.62));
      const lot = g.world.lotAt(c.x, c.z, 0.05);
      if (lot && g.jobs.canClear(lot, 'blower')) {
        const vol = lot.field.scrape(c.x, c.z, fx, fz, width * 0.98, 0.6, Infinity, 1);
        if (vol > 0) {
          moved = vol;
          g.onCleared(lot, vol, 'blower');
          this.blowAcc += vol;
        }
      }
    }
    // plume
    const tip = this.blower.localToWorld(_b.copy(ud.chuteTip));
    const rx = Math.cos(this.yaw),
      rz = -Math.sin(this.yaw);
    const rate = moved / dt;
    if (this.blowerOn > 0.6) {
      const n = Math.min(14, Math.round(rate * 18 + (Math.random() < 0.3 ? 1 : 0)));
      if (n > 0) g.fx.spray(tip.x, tip.y, tip.z, rx * 0.75 + fx * 0.35, 0.85, rz * 0.75 + fz * 0.35, n, 8.5, 0.18);
      if (Math.random() < 0.08) g.fx.smoke.emit({ x: tip.x - rx * 0.4, y: tip.y - 0.4, z: tip.z - rz * 0.4, vy: 0.6, life: 1.2, size: 0.12, size1: 0.5, r: 0.55, g: 0.55, b: 0.6, alpha: 0.3 });
    }
    this.blowPileT -= dt;
    if (this.blowAcc > 0.05 && this.blowPileT <= 0) {
      this.blowPileT = 0.35;
      // ballistic landing ~5.5m to the side
      const lx = tip.x + rx * 5.2 + fx * 1.5,
        lz = tip.z + rz * 5.2 + fz * 1.5;
      if (!g.world.lotAt(lx, lz, 0.2)) g.fx.piles.add(lx, g.world.baseHeight(lx, lz), lz, this.blowAcc * 1.2);
      this.blowAcc = 0;
    }
    g.audio.loop('blower', 0.12 + this.blowerOn * 0.42, 0.75 + this.blowerOn * 0.35 + (moved > 0 ? 0.1 : 0));
    const hr = this.blower.localToWorld(_c.copy(ud.gripR));
    const hl = this.blower.localToWorld(_d.copy(ud.gripL));
    return [this.rig.worldToLocal(hr).clone(), this.rig.worldToLocal(hl).clone()];
  }

  // ------------------------------------------------------------------
  _melter(dt, controls, lowerAll) {
    const g = this.g,
      inp = g.input;
    const want = controls && inp.lmb && lowerAll < 0.3;
    this.fire = damp(this.fire, want ? 1 : 0, 14, dt);
    const m = this.melter;
    const hs = this.speedNow;
    m.position.set(0.25 + Math.sin(this.bobPh) * 0.008, -0.24 + Math.sin(this.bobPh * 2) * 0.006 - lowerAll * 0.5, -0.5 + this.fire * 0.02 + (Math.random() - 0.5) * this.fire * 0.006);
    m.rotation.set(0.1 - this.fire * 0.03, 0.1, 0);
    const gm = this.melterGlow.material;
    const pulse = 0.6 + this.fire * (1.4 + Math.sin(g.time * 40) * 0.3);
    gm.color.setRGB(1 * pulse, 0.45 * pulse, 0.18 * pulse);
    m.updateMatrixWorld(true);
    const tip = m.localToWorld(_a.copy(m.userData.tip));
    if (this.fire > 0.5) {
      const cam = g.camera;
      const dir = this.forward(_b);
      // march to the ground (snow surface)
      let hit = null;
      for (let d = 0.6; d < 7.5; d += 0.2) {
        const x = cam.position.x + dir.x * d,
          y = cam.position.y + dir.y * d,
          z = cam.position.z + dir.z * d;
        const gy = g.world.surfaceHeight(x, z, 1.0);
        if (y <= gy) {
          hit = _c.set(x, gy, z);
          break;
        }
      }
      const tgt = hit || _c.copy(cam.position).addScaledVector(dir, 6);
      _d.subVectors(tgt, tip).normalize();
      g.fx.flame(tip.x, tip.y, tip.z, _d.x, _d.y, _d.z, 4);
      if (hit) {
        const lot = g.world.lotAt(hit.x, hit.z, 0.05);
        if (lot && g.jobs.canClear(lot, 'melter')) {
          const vol = lot.field.melt(hit.x, hit.z, g.stat('melterRadius'), g.stat('melterHeat') * dt);
          if (vol > 0) g.onCleared(lot, vol, 'melter');
        }
        if (Math.random() < 0.5) g.fx.steam(hit.x, hit.y + 0.05, hit.z, 1);
        g.onHeatAt(hit, dt);
      }
    }
    g.audio.loop('melter', this.fire * 0.5, 1 + this.fire * 0.2);
    const hr = m.localToWorld(_c.copy(m.userData.gripR));
    const hl = m.localToWorld(_d.copy(m.userData.gripL));
    return [this.rig.worldToLocal(hr).clone(), this.rig.worldToLocal(hl).clone()];
  }

  // ------------------------------------------------------------------
  _pee(dt, controls) {
    const g = this.g,
      S = g.state;
    const want = controls && g.input.down('KeyF') && S.bladder > 0.01 && !this.sled;
    if (want && !this.peeing) {
      if (S.bladder < 0.05) return;
      this.peeing = true;
      this.peeTime = 0;
      this.peeStartBladder = S.bladder;
      g.audio.zip();
      g.onPeeStart();
    } else if (!want && this.peeing) {
      this.peeing = false;
      g.audio.zip();
      g.audio.loop('pee', 0);
      g.onPeeEnd(this.peeTime, this.peeStartBladder - S.bladder);
    }
    if (!this.peeing) return;
    this.peeTime += dt;
    S.bladder = Math.max(0, S.bladder - dt / 6.5);
    if (S.bladder <= 0) {
      this.peeing = false;
      g.audio.loop('pee', 0);
      g.audio.zip();
      g.onPeeEnd(this.peeTime, this.peeStartBladder);
      return;
    }
    g.audio.loop('pee', 0.32, 1);
    const o = this.rig.localToWorld(_a.set(0, 0.93, -0.24));
    const sy = Math.sin(this.yaw),
      cy = Math.cos(this.yaw);
    const aim = Math.max(-0.6, Math.min(0.5, this.pitch + 0.25));
    const sp = 3.7 + aim * 1.6;
    const vx = -sy * sp * Math.cos(aim),
      vz = -cy * sp * Math.cos(aim),
      vy = 1.25 + Math.sin(aim) * sp;
    // landing estimate
    let gy = g.world.surfaceHeight(o.x + vx * 0.5, o.z + vz * 0.5, 1.0);
    let t = 0.5,
      lx = o.x,
      lz = o.z;
    for (let k = 0; k < 3; k++) {
      t = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * GRAV * (o.y - gy)))) / GRAV;
      lx = o.x + vx * t;
      lz = o.z + vz * t;
      gy = g.world.surfaceHeight(lx, lz, 1.0);
    }
    for (let i = 0; i < 4; i++) {
      const j = 0.05;
      g.fx.pee(o.x, o.y, o.z, vx * (1 + (Math.random() - 0.5) * j), vy * (1 + (Math.random() - 0.5) * j), vz * (1 + (Math.random() - 0.5) * j), gy, t + 0.12);
    }
    if (Math.random() < 0.3) g.fx.steam(lx, gy + 0.03, lz, 1);
    const lot = g.world.lotAt(lx, lz, 0.05);
    if (lot) {
      lot.field.melt(lx, lz, 0.16, dt * 0.4, dt * 4);
    } else if (!g.world.inHole(lx, lz) && this.lastDecal.distanceTo(_b.set(lx, 0, lz)) > 0.12) {
      this.lastDecal.set(lx, 0, lz);
      const d = this.decals[this.decalIdx++ % this.decals.length];
      d.position.set(lx, gy + 0.02, lz);
      d.scale.setScalar(0.7 + Math.random() * 0.6);
      d.visible = true;
    }
    g.onPeeAt(lx, gy, lz, lot, dt);
  }

  _releaseBall() {
    const g = this.g;
    const cam = g.camera;
    const dir = this.forward(_a);
    const right = _b.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const o = _c.copy(cam.position).addScaledVector(dir, 0.45).addScaledVector(right, 0.18);
    o.y -= 0.08;
    const v = _d.copy(dir).multiplyScalar(19).add(this.vel);
    v.y += 2.2;
    g.balls.throw(o, v, 'player');
    g.audio.whoosh();
  }

  // ------------------------------------------------------------------
  _shoulder(side, out) {
    const p = this.pitch * 0.35;
    const x = side * 0.2,
      y = -0.27,
      z = 0.03;
    const cp = Math.cos(p),
      sp = Math.sin(p);
    return out.set(x, EYE + (this.sled ? -0.75 : 0) + y * cp - z * sp, y * sp + z * cp);
  }

  _arms(hr, hl) {
    const sR = this._shoulder(1, new THREE.Vector3());
    const sL = this._shoulder(-1, new THREE.Vector3());
    if (this.peeing || !hr) {
      hr = new THREE.Vector3(0.3, 0.9, 0.05);
      hl = new THREE.Vector3(-0.3, 0.9, 0.05);
    }
    if (this.throwT >= 0) {
      const t = this.throwT;
      const wind = new THREE.Vector3(0.34, 1.62, 0.12);
      const out = new THREE.Vector3(0.16, 1.5, -0.62);
      hr = t < 0.45 ? hr.clone().lerp(wind, smooth(t / 0.45)) : wind.clone().lerp(out, smooth(Math.min(1, (t - 0.45) / 0.3)));
      if (t > 0.8) hr.lerp(out, 1);
    }
    solveArm(this.armR, sR, hr, 0.44, 0.42, new THREE.Vector3(0.7, -0.7, 0.2));
    solveArm(this.armL, sL, hl, 0.44, 0.42, new THREE.Vector3(-0.7, -0.7, 0.2));
    const show = !this.peeing || this.asideT < 0.95;
    this.armR.group.visible = this.armL.group.visible = show;
  }

  _stopLoops() {
    const a = this.g.audio;
    a.loop('scrape', 0);
    a.loop('blower', 0);
    a.loop('melter', 0);
    a.loop('pee', 0);
    this.peeing = false;
  }
}
