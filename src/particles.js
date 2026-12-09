// CPU-simulated, GPU-drawn particle pools + snow pile mounds.
import * as THREE from 'three';
import { puffSprite, glowSprite } from './tex.js';
import { snowMaterialInstanced } from './snow.js';
import { driftGeo } from './props.js';

class Pool {
  constructor(scene, { max = 2000, map, additive = false, depthTest = true }) {
    this.max = max;
    this.n = 0;
    this.p = []; // particle objects
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.rot = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('rot', new THREE.BufferAttribute(this.rot, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    const m = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uScale: { value: 400 } },
      transparent: true,
      depthWrite: false,
      depthTest,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec4 color; attribute float size; attribute float rot; uniform float uScale;
        varying vec4 vC; varying float vR;
        void main(){ vC = color; vR = rot; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * uScale / max(0.1, -mv.z); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; varying vec4 vC; varying float vR;
        void main(){ vec2 c = gl_PointCoord - 0.5; float s = sin(vR), co = cos(vR); c = vec2(c.x*co - c.y*s, c.x*s + c.y*co) + 0.5;
          vec4 t = texture2D(uMap, c); gl_FragColor = vec4(vC.rgb * t.rgb, t.a * vC.a); if (gl_FragColor.a < 0.004) discard; }`,
    });
    this.mat = m;
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }
  emit(o) {
    if (this.p.length >= this.max) this.p.shift();
    this.p.push({
      x: o.x,
      y: o.y,
      z: o.z,
      vx: o.vx || 0,
      vy: o.vy || 0,
      vz: o.vz || 0,
      life: 0,
      max: o.life || 1,
      s0: o.size ?? 0.3,
      s1: o.size1 ?? o.size ?? 0.3,
      r: o.r ?? 1,
      g: o.g ?? 1,
      b: o.b ?? 1,
      a0: o.alpha ?? 1,
      a1: o.alpha1 ?? 0,
      grav: o.grav ?? 0,
      drag: o.drag ?? 0,
      rot: o.rot ?? Math.random() * 6.28,
      vr: o.vr ?? 0,
      ground: o.ground ?? null,
      onDie: o.onDie || null,
    });
  }
  update(dt) {
    const P = this.p;
    let w = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      p.life += dt;
      if (p.life >= p.max) {
        if (p.onDie) p.onDie(p);
        continue;
      }
      p.vy -= p.grav * dt;
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr;
      p.vy *= dr;
      p.vz *= dr;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rot += p.vr * dt;
      if (p.ground !== null && p.y < p.ground) {
        p.y = p.ground;
        p.vy = 0;
        p.vx *= 0.5;
        p.vz *= 0.5;
        if (p.onDie) {
          p.onDie(p);
          p.onDie = null;
          p.life = p.max - 0.25;
        }
      }
      P[w++] = p;
    }
    P.length = w;
    const n = Math.min(P.length, this.max);
    for (let i = 0; i < n; i++) {
      const p = P[i];
      const t = p.life / p.max;
      this.pos[i * 3] = p.x;
      this.pos[i * 3 + 1] = p.y;
      this.pos[i * 3 + 2] = p.z;
      this.col[i * 4] = p.r;
      this.col[i * 4 + 1] = p.g;
      this.col[i * 4 + 2] = p.b;
      this.col[i * 4 + 3] = (p.a0 + (p.a1 - p.a0) * t) * Math.min(1, p.life * 12);
      this.size[i] = p.s0 + (p.s1 - p.s0) * t;
      this.rot[i] = p.rot;
    }
    this.geo.setDrawRange(0, n);
    for (const k of ['position', 'color', 'size', 'rot']) this.geo.attributes[k].needsUpdate = true;
  }
}

function confettiSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(8, 12, 16, 8);
  const t = new THREE.CanvasTexture(c);
  return t;
}

export class Particles {
  constructor(scene) {
    this.scene = scene;
    this.snow = new Pool(scene, { max: 2600, map: puffSprite() });
    this.glow = new Pool(scene, { max: 1400, map: glowSprite(), additive: true });
    this.conf = new Pool(scene, { max: 600, map: confettiSprite() });
    this.smoke = new Pool(scene, { max: 500, map: puffSprite() });
    this.piles = new Piles(scene);
  }
  update(dt) {
    this.snow.update(dt);
    this.glow.update(dt);
    this.conf.update(dt);
    this.smoke.update(dt);
  }
  setScale(h) {
    for (const p of [this.snow, this.glow, this.conf, this.smoke]) p.mat.uniforms.uScale.value = h * 0.62;
  }
  // ---- presets ----
  puff(x, y, z, n = 6, spread = 0.4, up = 1.2, size = 0.35) {
    for (let i = 0; i < n; i++)
      this.snow.emit({
        x: x + (Math.random() - 0.5) * spread,
        y: y + Math.random() * 0.1,
        z: z + (Math.random() - 0.5) * spread,
        vx: (Math.random() - 0.5) * 1.5,
        vy: Math.random() * up,
        vz: (Math.random() - 0.5) * 1.5,
        life: 0.6 + Math.random() * 0.5,
        size: size * 0.6,
        size1: size * 1.6,
        alpha: 0.85,
        grav: 2,
        drag: 2.5,
        r: 0.97,
        g: 0.98,
        b: 1,
      });
  }
  spray(x, y, z, dx, dy, dz, n = 8, speed = 9, spread = 0.25) {
    for (let i = 0; i < n; i++) {
      const s = speed * (0.7 + Math.random() * 0.5);
      this.snow.emit({
        x,
        y,
        z,
        vx: (dx + (Math.random() - 0.5) * spread) * s,
        vy: (dy + (Math.random() - 0.5) * spread) * s,
        vz: (dz + (Math.random() - 0.5) * spread) * s,
        life: 1.1 + Math.random() * 0.4,
        size: 0.18,
        size1: 0.7,
        alpha: 0.95,
        alpha1: 0.2,
        grav: 9,
        drag: 0.9,
        ground: -0.25,
      });
    }
  }
  flame(x, y, z, dx, dy, dz, n = 4) {
    for (let i = 0; i < n; i++) {
      const s = 5 + Math.random() * 3;
      const hot = Math.random();
      this.glow.emit({
        x,
        y,
        z,
        vx: (dx + (Math.random() - 0.5) * 0.25) * s,
        vy: (dy + (Math.random() - 0.5) * 0.25) * s + 0.5,
        vz: (dz + (Math.random() - 0.5) * 0.25) * s,
        life: 0.35 + Math.random() * 0.25,
        size: 0.1,
        size1: 0.55,
        r: 1,
        g: 0.35 + hot * 0.35,
        b: 0.15 + (hot > 0.8 ? 0.5 : 0),
        alpha: 0.9,
        alpha1: 0,
        drag: 2,
        grav: -1.5,
      });
    }
  }
  steam(x, y, z, n = 2) {
    for (let i = 0; i < n; i++)
      this.smoke.emit({
        x: x + (Math.random() - 0.5) * 0.4,
        y,
        z: z + (Math.random() - 0.5) * 0.4,
        vx: (Math.random() - 0.5) * 0.4,
        vy: 0.8 + Math.random(),
        vz: (Math.random() - 0.5) * 0.4,
        life: 1.2 + Math.random(),
        size: 0.3,
        size1: 1.3,
        alpha: 0.45,
        alpha1: 0,
        drag: 0.8,
      });
  }
  chimney(x, y, z) {
    this.smoke.emit({
      x: x + (Math.random() - 0.5) * 0.2,
      y,
      z: z + (Math.random() - 0.5) * 0.2,
      vx: 0.3 + Math.random() * 0.2,
      vy: 0.9 + Math.random() * 0.3,
      vz: 0.1,
      life: 4 + Math.random() * 2,
      size: 0.5,
      size1: 2.6,
      alpha: 0.35,
      alpha1: 0,
      r: 0.85,
      g: 0.86,
      b: 0.9,
      drag: 0.3,
      vr: 0.3,
    });
  }
  sparkle(x, y, z, n = 20, spread = 1, color = [1, 0.9, 0.5]) {
    for (let i = 0; i < n; i++)
      this.glow.emit({
        x: x + (Math.random() - 0.5) * spread,
        y: y + Math.random() * spread * 0.5,
        z: z + (Math.random() - 0.5) * spread,
        vx: (Math.random() - 0.5) * 2,
        vy: 1 + Math.random() * 3,
        vz: (Math.random() - 0.5) * 2,
        life: 0.6 + Math.random() * 0.8,
        size: 0.12 + Math.random() * 0.1,
        size1: 0,
        r: color[0],
        g: color[1],
        b: color[2],
        alpha: 1,
        grav: 3,
        drag: 1.5,
      });
  }
  confetti(x, y, z, n = 80) {
    const cols = [
      [1, 0.3, 0.3],
      [1, 0.85, 0.2],
      [0.3, 0.9, 0.5],
      [0.3, 0.6, 1],
      [1, 0.45, 0.85],
      [1, 1, 1],
    ];
    for (let i = 0; i < n; i++) {
      const c = cols[i % cols.length];
      this.conf.emit({
        x: x + (Math.random() - 0.5) * 2,
        y: y + Math.random(),
        z: z + (Math.random() - 0.5) * 2,
        vx: (Math.random() - 0.5) * 6,
        vy: 4 + Math.random() * 6,
        vz: (Math.random() - 0.5) * 6,
        life: 2.5 + Math.random() * 1.5,
        size: 0.22,
        size1: 0.18,
        r: c[0],
        g: c[1],
        b: c[2],
        alpha: 1,
        alpha1: 0.6,
        grav: 5,
        drag: 2.2,
        vr: (Math.random() - 0.5) * 20,
      });
    }
  }
  pee(x, y, z, vx, vy, vz) {
    this.glow.emit({
      x,
      y,
      z,
      vx,
      vy,
      vz,
      life: 1.2,
      size: 0.05,
      size1: 0.07,
      r: 1,
      g: 0.82,
      b: 0.15,
      alpha: 0.9,
      alpha1: 0.8,
      grav: 9.8,
      ground: -10,
    });
  }
}

// Growing snow piles where tossed / plowed snow lands
export class Piles {
  constructor(scene) {
    this.max = 220;
    this.mesh = new THREE.InstancedMesh(driftGeo(), snowMaterialInstanced(), this.max);
    this.mesh.count = 0;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.list = [];
    this.d = new THREE.Object3D();
  }
  add(x, y, z, vol) {
    let best = null,
      bd = 1.1;
    for (const p of this.list) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bd && Math.abs(p.y - y) < 0.4) {
        bd = d;
        best = p;
      }
    }
    if (best && best.vol < 1.6) {
      best.vol += vol;
      best.target = pileSize(best.vol);
    } else {
      if (this.list.length >= this.max) this.list.shift();
      this.list.push({ x, y, z, vol, s: 0.05, target: pileSize(vol), rot: Math.random() * 6 });
    }
  }
  update(dt) {
    const m = this.mesh;
    let i = 0;
    for (const p of this.list) {
      p.s += (p.target - p.s) * Math.min(1, dt * 8);
      this.d.position.set(p.x, p.y - 0.05, p.z);
      this.d.rotation.set(0, p.rot, 0);
      this.d.scale.set(p.s, p.s * 0.55, p.s * 0.85);
      this.d.updateMatrix();
      m.setMatrixAt(i++, this.d.matrix);
    }
    m.count = i;
    m.instanceMatrix.needsUpdate = true;
  }
  clear() {
    this.list.length = 0;
  }
}
function pileSize(vol) {
  return Math.min(1.5, 0.25 + Math.cbrt(vol) * 0.95);
}
