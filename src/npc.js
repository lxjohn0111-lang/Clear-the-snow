// Snowballs + wandering townsfolk.
import * as THREE from 'three';
import { Character, PEDESTRIANS } from './characters.js';
import { snowMaterial } from './snow.js';

const _v = new THREE.Vector3();

export class Balls {
  constructor(g) {
    this.g = g;
    this.list = [];
    this.geo = new THREE.IcosahedronGeometry(0.09, 2);
    this.mat = snowMaterial();
  }
  throw(o, v, owner) {
    const mesh = new THREE.Mesh(this.geo, this.mat);
    mesh.position.copy(o);
    mesh.castShadow = true;
    this.g.scene.add(mesh);
    this.list.push({ mesh, v: v.clone(), owner, t: 0 });
    if (owner === 'player') this.g.onSnowballThrown();
  }
  update(dt) {
    const g = this.g;
    const W = g.world;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      b.t += dt;
      b.v.y -= 9.8 * dt;
      const p = b.mesh.position;
      // substeps so fast balls don't tunnel through people
      let dead = false;
      const steps = 3;
      for (let s = 0; s < steps && !dead; s++) {
        p.addScaledVector(b.v, dt / steps);
        // targets
        if (b.owner !== 'player') {
          const cam = g.camera.position;
          if (p.distanceTo(cam) < 0.55 && !g.player.inVehicle) {
            g.onPlayerHit(b);
            dead = true;
            break;
          }
        }
        for (const t of g.hitTargets) {
          if (t.owner === b.owner) continue;
          _v.set(t.x, t.y, t.z);
          if (p.distanceTo(_v) < t.r) {
            t.onHit(b);
            dead = true;
            break;
          }
        }
        if (dead) break;
        const gy = W.surfaceHeight(p.x, p.z, 1.0);
        if (p.y < gy || (p.y < 6 && W.blocked(p.x, p.z, 0.02)) || b.t > 4) {
          dead = true;
          if (b.t <= 4) {
            g.fx.puff(p.x, Math.max(p.y, gy) + 0.05, p.z, 6, 0.2, 1.4, 0.25);
            g.audio.splat();
          }
        }
      }
      if (dead) {
        if (!g.fx) continue;
        g.fx.puff(p.x, p.y, p.z, 4, 0.15, 1.0, 0.2);
        g.scene.remove(b.mesh);
        this.list.splice(i, 1);
      }
    }
  }
}

// Townsfolk strolling the sidewalks; they slip on uncleared snow.
const LANES = [
  { z: -6.25, x0: -110, x1: 12 },
  { z: 6.25, x0: -110, x1: 12 },
  { z: -6.25, x0: 30, x1: 140 },
  { z: 6.25, x0: 30, x1: 140 },
];
const SLIP_LINES = ['Whoa-whoa-WHOA!', 'Who left all this snow here?!', 'My dignity!', 'I meant to do that.', 'Somebody hire a shoveler!'];
const HI_LINES = ['Nice shoveling!', 'Love the jacket!', 'Snow Biz! I saw your sign!', 'Brr! Stay warm!', "You missed a spot. Kidding!", 'My cousin wants your number.'];

export class Pedestrians {
  constructor(g) {
    this.g = g;
    this.list = [];
    const spawn = [
      [0, -60],
      [1, -95],
      [2, 60],
      [3, 100],
      [0, -20],
      [1, -30],
    ];
    spawn.forEach(([lane, x], i) => {
      const look = PEDESTRIANS[i % PEDESTRIANS.length];
      const c = new Character({ ...look, seed: look.seed + i * 13 });
      const L = LANES[lane];
      c.root.position.set(x, 0, L.z);
      g.scene.add(c.root);
      this.list.push({ c, lane, x, z: L.z, dir: i % 2 ? 1 : -1, pause: 0, slipCd: 0, hiCd: 5 + Math.random() * 10, speed: 1.1 + Math.random() * 0.4 });
    });
  }
  update(dt) {
    const g = this.g;
    const W = g.world;
    const cam = g.camera.position;
    for (const p of this.list) {
      const c = p.c;
      const L = LANES[p.lane];
      p.slipCd -= dt;
      p.hiCd -= dt;
      let v = 0;
      if (c.state === 'fall') {
        v = 0;
      } else if (p.pause > 0) {
        p.pause -= dt;
      } else {
        v = p.speed;
        p.x += p.dir * v * dt;
        if (p.x > L.x1) p.dir = -1;
        if (p.x < L.x0) p.dir = 1;
        // occasionally stop to look around
        if (Math.random() < dt * 0.03) {
          p.pause = 2 + Math.random() * 3;
          c.setState(Math.random() < 0.5 ? 'shiver' : 'talk', 2);
        }
      }
      // slip on deep snow
      const lot = W.lotAt(p.x, p.z);
      const depth = lot ? lot.field.sampleDepth(p.x, p.z) : 0;
      if (depth > 0.12 && p.slipCd <= 0 && v > 0 && Math.random() < dt * 0.8) {
        p.slipCd = 10;
        c.setState('fall', 2.4);
        g.audio.whoosh();
        if (Math.hypot(cam.x - p.x, cam.z - p.z) < 25) {
          g.ui.bubble(c, SLIP_LINES[Math.floor(Math.random() * SLIP_LINES.length)], 2.5);
          g.onPedSlip(p, lot);
        }
      }
      const dc = Math.hypot(cam.x - p.x, cam.z - p.z);
      if (dc < 4.5 && p.hiCd <= 0 && c.state !== 'fall' && !g.player.inVehicle) {
        p.hiCd = 25 + Math.random() * 20;
        c.setState('wave', 1.6);
        g.ui.bubble(c, HI_LINES[Math.floor(Math.random() * HI_LINES.length)], 2.4);
      }
      c.speed = v;
      const yaw = p.pause > 0 && dc < 8 ? Math.atan2(cam.x - p.x, cam.z - p.z) : p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      let dy = yaw - c.root.rotation.y;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      c.root.rotation.y += dy * Math.min(1, dt * 5);
      c.root.position.set(p.x, W.surfaceHeight(p.x, p.z), p.z);
      c.lookTarget = dc < 10 ? cam : null;
      if (dc < 100) c.update(dt);
    }
  }
  circles(out) {
    for (const p of this.list) out.push({ x: p.x, z: p.z, r: 0.35, ch: p.c, ped: p });
  }
}
