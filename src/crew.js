// Hired crew: little orange-jacketed workers who walk to known clients and shovel lots row by row.
import * as THREE from 'three';
import { Character, workerLook } from './characters.js';
import { MAT, cyl, rbox, box } from './mk.js';
import { snowMaterial } from './snow.js';

const HQ = { x: -84, z: 11.5 };

// compact shovel sized for a character's hand (shaft points down from the grip)
export function npcShovel(tier = 0) {
  const g = new THREE.Group();
  const cols = ['#ff7a1a', '#2f8fe0', '#d8332a', '#e8b53a'];
  const blade = tier >= 3 ? MAT.metal('#e8b53a', 0.25) : MAT.plastic(cols[tier] || cols[0]);
  const shaftM = tier >= 3 ? MAT.metal('#e8b53a', 0.2) : MAT.metal('#c8ccd2', 0.3);
  const s = new THREE.Group();
  g.add(s);
  s.add(cyl(0.018, 0.018, 1.0, shaftM, 0, -0.5, 0, 8));
  s.add(cyl(0.024, 0.024, 0.22, MAT.rubber(), 0, -0.45, 0, 8));
  const grip = cyl(0.016, 0.016, 0.12, MAT.plastic('#1d1d22'), 0, 0.02, 0, 8);
  grip.rotation.z = Math.PI / 2;
  s.add(grip);
  const bw = 0.5 + tier * 0.08;
  const b = new THREE.Group();
  b.position.set(0, -1.02, 0.08);
  b.rotation.x = 0.9;
  s.add(b);
  b.add(rbox(bw, 0.025, 0.34, 0.01, blade, 0, 0, 0));
  b.add(rbox(bw, 0.13, 0.02, 0.008, blade, 0, 0.06, -0.16));
  b.add(box(bw, 0.012, 0.03, MAT.metal('#d9dde2', 0.25), 0, -0.005, 0.17));
  const lump = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), snowMaterial());
  lump.scale.set(bw * 4.5, 0.6, 1.4);
  lump.position.y = 0.01;
  lump.visible = false;
  b.add(lump);
  g.userData.lump = lump;
  g.rotation.x = -0.35;
  g.traverse((m) => {
    if (m.isMesh) m.castShadow = true;
  });
  return g;
}

export class Crew {
  constructor(g) {
    this.g = g;
    this.members = [];
    this.gearTier = -1;
  }

  sync() {
    const n = this.g.state.crew;
    while (this.members.length < n) this._add(this.members.length);
    const tier = this.g.state.up.crewGear || 0;
    if (tier !== this.gearTier) {
      this.gearTier = tier;
      for (const m of this.members) this._giveShovel(m);
    }
  }

  _giveShovel(m) {
    const sh = npcShovel(Math.min(3, (this.g.state.up.crewGear || 0) + (this.g.state.up.crewGear ? 0 : 0)));
    m.c.hold(sh, 1);
    m.shovel = sh;
  }

  _add(i) {
    const g = this.g;
    const c = new Character(workerLook(i));
    const x = HQ.x - 6 + (i % 6) * 2.4,
      z = HQ.z + (i > 5 ? -1.5 : 0);
    c.root.position.set(x, g.world.surfaceHeight(x, z), z);
    c.root.rotation.y = Math.PI;
    g.scene.add(c.root);
    const m = { c, i, mode: 'idle', path: [], job: null, row: 0, dir: 1, t: Math.random() * 2, x, z, hx: x, hz: z, tossT: 1 + Math.random(), carry: 0, stuckT: 0, lastX: x, lastZ: z };
    this._giveShovel(m);
    this.members.push(m);
    if (g.ready) {
      g.fx.confetti(x, 2, z, 40);
      g.ui.bubble(c, ["Reporting for duty, boss!", "Let's move some snow!", "Where's the cocoa?"][i % 3], 3);
    }
  }

  width() {
    const tier = this.g.state.up.crewGear || 0;
    return 0.55 * [1, 1.4, 1.8, 2.2][tier];
  }

  speed() {
    return this.g.stat('crewSpeed');
  }

  _pickJob(m) {
    const g = this.g;
    const J = g.jobs;
    let best = null,
      bs = -1;
    for (const j of J.list) {
      const st = J.status(j);
      if (st !== 'open' && st !== 'active') continue;
      if (!(g.state.done[j.def.id] > 0)) continue; // crews service existing clients
      const cap = j.area > 300 ? 3 : j.area > 120 ? 2 : 1;
      if (j.crewOn >= cap) continue;
      const d = Math.hypot(j.field.x - m.x, j.field.z - m.z);
      const score = (J.payFor(j) / Math.max(20, j.area)) * 100 + (1 - j.field.progress) * 5 - d * 0.02;
      if (score > bs) {
        bs = score;
        best = j;
      }
    }
    return best;
  }

  _route(m, tx, tz) {
    // walk to the main road, along it, then straight in
    const path = [];
    const onRoad = Math.abs(m.z) < 7.5;
    if (!onRoad) path.push([m.x, m.z > 0 ? 6.3 : -6.3]);
    const side = tz > 0 ? 6.3 : -6.3;
    path.push([m.x, side]);
    path.push([tx, side]);
    path.push([tx, tz]);
    m.path = path;
  }

  _entry(j) {
    const r = j.def.rect;
    const cx = (r[0] + r[1]) / 2;
    if (r[3] <= -4.9) return [cx, r[3] - 0.6];
    if (r[2] >= 4.9) return [cx, r[2] + 0.6];
    return [cx, 0];
  }

  _rows(j) {
    const r = j.def.rect;
    const w = this.width() * 0.85;
    const alongX = r[1] - r[0] >= r[3] - r[2];
    const span = alongX ? r[3] - r[2] : r[1] - r[0];
    const n = Math.max(1, Math.ceil((span - 0.2) / w));
    return { alongX, n, w, r };
  }

  _rowLine(j, k) {
    const { alongX, w, r } = this._rows(j);
    if (alongX) {
      const z = r[2] + 0.15 + w / 2 + k * w;
      return { a: [r[0] + 0.3, z], b: [r[1] - 0.3, z], axis: 'x', coord: z, from: r[0], to: r[1] };
    }
    const x = r[0] + 0.15 + w / 2 + k * w;
    return { a: [x, r[3] - 0.3], b: [x, r[2] + 0.3], axis: 'z', coord: x, from: r[2], to: r[3] };
  }

  _nextRow(m) {
    const j = m.job;
    const { n } = this._rows(j);
    const f = j.field;
    for (let t = 0; t < n; t++) {
      const k = (m.row + t) % n;
      const L = this._rowLine(j, k);
      if (f.rowHasSnow(L.axis, Math.min(Math.max(L.coord, L.axis === 'x' ? j.def.rect[2] : j.def.rect[0]), L.axis === 'x' ? j.def.rect[3] : j.def.rect[1]), L.from, L.to)) {
        m.row = k;
        return L;
      }
    }
    return null;
  }

  update(dt) {
    const g = this.g;
    const cam = g.camera.position;
    const W = g.world;
    for (const m of this.members) {
      const c = m.c;
      m.t -= dt;
      let vx = 0,
        vz = 0,
        speed = 0;
      // validate job
      if (m.job) {
        const st = g.jobs.status(m.job);
        if (st !== 'open' && st !== 'active') {
          m.job.crewOn = Math.max(0, m.job.crewOn - 1);
          if (st === 'finishing' || st === 'cool') c.setState('cheer', 1.5);
          m.job = null;
          m.mode = 'idle';
          m.t = 1.5;
          m.path = [];
          if (m.shovel) m.shovel.userData.lump.visible = false;
        }
      }
      if (m.mode === 'idle') {
        if (m.t <= 0) {
          m.t = 2 + Math.random() * 2;
          const j = this._pickJob(m);
          if (j) {
            m.job = j;
            j.crewOn++;
            const [ex, ez] = this._entry(j);
            this._route(m, ex, ez);
            m.mode = 'travel';
            m.row = (m.i * 2) % Math.max(1, this._rows(j).n);
          } else if (Math.hypot(m.x - m.hx, m.z - m.hz) > 3) {
            this._route(m, m.hx, m.hz);
            m.mode = 'home';
          } else if (Math.random() < 0.3 && c.state === 'idle') c.setState(Math.random() < 0.6 ? 'drink' : 'talk', 2.5);
        }
      }
      if (m.mode === 'travel' || m.mode === 'home') {
        const p = m.path[0];
        if (!p) {
          if (m.mode === 'home') {
            m.mode = 'idle';
            c.root.rotation.y = Math.PI;
          } else {
            m.mode = 'work';
            m.line = null;
          }
        } else {
          const dx = p[0] - m.x,
            dz = p[1] - m.z;
          const d = Math.hypot(dx, dz);
          speed = 3.1 * this.speed();
          if (d < 0.35) m.path.shift();
          else {
            vx = (dx / d) * speed;
            vz = (dz / d) * speed;
          }
        }
      } else if (m.mode === 'work' && m.job) {
        const j = m.job;
        if (!m.line) {
          const L = this._nextRow(m);
          if (!L) {
            // stragglers
            const s = j.field.randomSnowPoint();
            if (s) m.line = { a: [m.x, m.z], b: [s.x, s.z], spot: true };
            else {
              m.mode = 'idle';
              m.t = 1;
            }
          } else {
            // start from the nearer end
            const da = Math.hypot(L.a[0] - m.x, L.a[1] - m.z),
              db = Math.hypot(L.b[0] - m.x, L.b[1] - m.z);
            m.line = da < db ? L : { ...L, a: L.b, b: L.a };
            m.goingToStart = true;
          }
        }
        if (m.line) {
          const tgt = m.goingToStart ? m.line.a : m.line.b;
          const dx = tgt[0] - m.x,
            dz = tgt[1] - m.z;
          const d = Math.hypot(dx, dz);
          const working = !m.goingToStart;
          speed = (working ? 1.15 : 2.6) * this.speed();
          if (d < 0.3) {
            if (m.goingToStart) m.goingToStart = false;
            else {
              m.line = null;
              m.row++;
            }
          } else {
            vx = (dx / d) * speed;
            vz = (dz / d) * speed;
            if (working || m.line.spot) {
              const fx = dx / d,
                fz = dz / d;
              if (g.jobs.canClear(j.lot, 'crew')) {
                const vol = j.field.scrape(m.x + fx * 0.55, m.z + fz * 0.55, fx, fz, this.width(), 0.5, Infinity, 1);
                if (vol > 0) {
                  g.onCleared(j.lot, vol, 'crew');
                  m.carry += vol;
                }
              }
            }
          }
        }
        // toss animation beat
        m.tossT -= dt;
        if (m.shovel) m.shovel.userData.lump.visible = m.carry > 0.05;
        if (m.tossT <= 0 && m.carry > 0.05) {
          m.tossT = 1.6 + Math.random();
          const r = j.def.rect;
          const ex = Math.max(r[0] - 0.8, Math.min(r[1] + 0.8, m.x));
          const toLeft = Math.min(m.x - r[0], r[1] - m.x) < Math.min(m.z - r[2], r[3] - m.z);
          const px = toLeft ? (m.x - r[0] < r[1] - m.x ? r[0] - 0.8 : r[1] + 0.8) : ex;
          const pz = toLeft ? m.z : m.z - r[2] < r[3] - m.z ? r[2] - 0.8 : r[3] + 0.8;
          if (Math.hypot(px - cam.x, pz - cam.z) < 50) {
            g.fx.puff(px, W.baseHeight(px, pz) + 0.3, pz, 5, 0.4, 1.3, 0.4);
            if (!W.lotAt(px, pz, 0.2) && !W.blocked(px, pz, 0.2)) g.fx.piles.add(px, W.baseHeight(px, pz), pz, m.carry);
          }
          m.carry = 0;
        }
      }
      // integrate
      m.x += vx * dt;
      m.z += vz * dt;
      _v.set(m.x, 0, m.z);
      W.collide(_v, 0.3);
      m.x = _v.x;
      m.z = _v.z;
      // unstick: if barely moving while trying to move, sidestep
      const moved = Math.hypot(m.x - m.lastX, m.z - m.lastZ);
      if (speed > 0.5 && moved < speed * dt * 0.2) {
        m.stuckT += dt;
        if (m.stuckT > 1.2) {
          m.x += (Math.random() - 0.5) * 1.5;
          m.z += (Math.random() - 0.5) * 1.5;
          m.stuckT = 0;
          if (m.mode === 'work') m.line = null;
        }
      } else m.stuckT = 0;
      m.lastX = m.x;
      m.lastZ = m.z;
      c.speed = Math.hypot(vx, vz);
      if (c.speed > 0.1) {
        const yaw = Math.atan2(vx, vz);
        let dy = yaw - c.root.rotation.y;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        c.root.rotation.y += dy * Math.min(1, dt * 8);
      }
      if (m.mode === 'work' && m.line && !m.goingToStart) c.setState('shovel');
      else if (c.state === 'shovel') c.setState(c.speed > 0.1 ? 'walk' : 'idle');
      c.root.position.set(m.x, W.surfaceHeight(m.x, m.z), m.z);
      const dc = Math.hypot(cam.x - m.x, cam.z - m.z);
      c.lookTarget = dc < 6 ? cam : null;
      if (dc < 110) c.update(dt);
    }
  }

  circles(out) {
    for (const m of this.members) out.push({ x: m.x, z: m.z, r: 0.35, ch: m.c });
  }
}
const _v = new THREE.Vector3();
