// Cute stylised townsfolk. Limbs are chains of equal-radius capsules that pivot at the
// centre of their hemispherical ends, so joints stay seamless at any angle. Every junction is
// additionally covered by clothing (scarf, cuffs, fur trims, jacket hem).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { knitTex, knitNormal, quiltNormal, fabricNormal, leopardTex, plaidTex, toTexture, rng } from './tex.js';

const matCache = new Map();
function texClone(t, rx, ry) {
  const c = t.clone();
  c.repeat.set(rx, ry);
  c.needsUpdate = true;
  return c;
}

export function mat(kind, color, extra = {}) {
  const key = kind + '|' + color + '|' + JSON.stringify(extra);
  if (matCache.has(key)) return matCache.get(key);
  let m;
  const c = new THREE.Color(color);
  switch (kind) {
    case 'skin':
      m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, emissive: c.clone().multiplyScalar(0.07) });
      break;
    case 'puffer':
      m = new THREE.MeshPhysicalMaterial({
        color: c,
        roughness: 0.42,
        clearcoat: 0.35,
        clearcoatRoughness: 0.4,
        sheen: 0.4,
        sheenColor: c.clone().lerp(new THREE.Color(1, 1, 1), 0.4),
        normalMap: texClone(quiltNormal(), extra.rx || 1, extra.ry || 1),
        normalScale: new THREE.Vector2(0.9, 0.9),
      });
      break;
    case 'knit': {
      const map = texClone(toTexture(knitTex()), extra.rx || 6, extra.ry || 3);
      m = new THREE.MeshStandardMaterial({
        color: c,
        map,
        roughness: 0.95,
        normalMap: texClone(knitNormal(), extra.rx || 6, extra.ry || 3),
        normalScale: new THREE.Vector2(1.2, 1.2),
      });
      break;
    }
    case 'stripe': {
      // knitted stripes, color2 in extra.c2
      const cv = document.createElement('canvas');
      cv.width = 64;
      cv.height = 64;
      const x = cv.getContext('2d');
      x.fillStyle = color;
      x.fillRect(0, 0, 64, 64);
      x.fillStyle = extra.c2 || '#ffffff';
      x.fillRect(0, 0, 64, 16);
      x.fillRect(0, 32, 64, 16);
      const map = toTexture(cv, { repeat: [1, extra.ry || 2] });
      m = new THREE.MeshStandardMaterial({
        map,
        roughness: 0.95,
        normalMap: texClone(knitNormal(), extra.rx || 8, extra.ry || 4),
        normalScale: new THREE.Vector2(1, 1),
      });
      break;
    }
    case 'cloth':
      m = new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.9,
        normalMap: texClone(fabricNormal(), extra.rx || 4, extra.ry || 4),
        normalScale: new THREE.Vector2(0.6, 0.6),
      });
      break;
    case 'leopard':
      m = new THREE.MeshStandardMaterial({
        map: texClone(toTexture(leopardTex()), extra.rx || 2, extra.ry || 2),
        roughness: 0.85,
        normalMap: texClone(knitNormal(), 10, 6),
        normalScale: new THREE.Vector2(0.6, 0.6),
      });
      break;
    case 'plaid':
      m = new THREE.MeshStandardMaterial({
        map: texClone(toTexture(plaidTex(color, extra.c2 || '#222')), extra.rx || 3, extra.ry || 3),
        roughness: 0.9,
        normalMap: texClone(fabricNormal(), 6, 6),
        normalScale: new THREE.Vector2(0.5, 0.5),
      });
      break;
    case 'leather':
      m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.0 });
      break;
    case 'rubber':
      m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 });
      break;
    case 'fur':
      m = new THREE.MeshStandardMaterial({
        color: c,
        roughness: 1,
        normalMap: texClone(knitNormal(), 14, 4),
        normalScale: new THREE.Vector2(1.6, 1.6),
      });
      break;
    case 'hair':
      m = new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.6,
        normalMap: texClone(fabricNormal(), 3, 3),
        normalScale: new THREE.Vector2(0.8, 0.8),
      });
      break;
    case 'eye':
      m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
      break;
    case 'gloss':
      m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.2, clearcoat: 0.8, metalness: extra.metal || 0 });
      break;
    case 'metal':
      m = new THREE.MeshStandardMaterial({ color: c, roughness: extra.rough ?? 0.35, metalness: 0.9 });
      break;
    case 'emissive':
      m = new THREE.MeshBasicMaterial({ color: c });
      break;
    case 'glass':
      m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.05, transparent: true, opacity: 0.18, clearcoat: 1, depthWrite: false });
      break;
    case 'blush': {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const x = cv.getContext('2d');
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,0.75)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
      m = new THREE.MeshBasicMaterial({ color: c, map: toTexture(cv, { wrap: false }), transparent: true, depthWrite: false, opacity: 0.55 });
      break;
    }
    default:
      m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 });
  }
  matCache.set(key, m);
  return m;
}

// ---------- geometry helpers ----------
const geoCache = new Map();
function cg(key, fn) {
  if (!geoCache.has(key)) geoCache.set(key, fn());
  return geoCache.get(key);
}
export const G = {
  sphere: (r, ws = 24, hs = 18) => cg(`s${r}|${ws}|${hs}`, () => new THREE.SphereGeometry(r, ws, hs)),
  capsule: (r, len, cs = 8, rs = 18) => cg(`c${r}|${len}|${cs}|${rs}`, () => new THREE.CapsuleGeometry(r, len, cs, rs)),
  torus: (R, r, rs = 12, ts = 28, arc = Math.PI * 2) => cg(`t${R}|${r}|${rs}|${ts}|${arc}`, () => new THREE.TorusGeometry(R, r, rs, ts, arc)),
  cyl: (rt, rb, h, s = 20, open = false) => cg(`y${rt}|${rb}|${h}|${s}|${open}`, () => new THREE.CylinderGeometry(rt, rb, h, s, 1, open)),
  rbox: (w, h, d, r = 0.02, s = 3) => cg(`b${w}|${h}|${d}|${r}|${s}`, () => new RoundedBoxGeometry(w, h, d, s, r)),
  cone: (r, h, s = 16) => cg(`k${r}|${h}|${s}`, () => new THREE.ConeGeometry(r, h, s)),
};

function mesh(geo, material, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = false;
  return m;
}

// Lathe with optional puffer bands
function latheProfile(points, bands = 0, bandAmp = 0.012, segs = 40) {
  const pts = [];
  // resample profile densely so bands are smooth
  const dense = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [r0, y0] = points[i],
      [r1, y1] = points[i + 1];
    const n = 8;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const tt = t * t * (3 - 2 * t);
      dense.push([r0 + (r1 - r0) * tt, y0 + (y1 - y0) * t]);
    }
  }
  dense.push(points[points.length - 1]);
  const yMin = points[0][1],
    yMax = points[points.length - 1][1];
  for (const [r, y] of dense) {
    let rr = r;
    if (bands > 0 && r > 0.02) {
      const t = (y - yMin) / (yMax - yMin);
      rr += bandAmp * Math.pow(Math.abs(Math.sin(t * Math.PI * bands)), 0.6) * Math.min(1, r * 8);
    }
    pts.push(new THREE.Vector2(rr, y));
  }
  return new THREE.LatheGeometry(pts, segs);
}

// Puffy sleeve: capsule-like lathe with quilting rings, length along -Y from 0 to -len.
function sleeveGeo(r, len, bands) {
  return cg(`sl${r}|${len}|${bands}`, () => {
    const pts = [];
    const n = 28;
    // hemispherical top cap
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * (Math.PI / 2);
      pts.push([Math.sin(a) * r, Math.cos(a) * r]);
    }
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const y = -t * len;
      const puff = bands ? 0.13 * r * Math.pow(Math.abs(Math.sin(t * Math.PI * bands)), 0.6) : 0;
      pts.push([r + puff, y]);
    }
    for (let i = 1; i <= 8; i++) {
      const a = (i / 8) * (Math.PI / 2);
      pts.push([Math.cos(a) * r, -len - Math.sin(a) * r]);
    }
    const v = pts.map(([x, y]) => new THREE.Vector2(Math.max(0.0001, x), y));
    // LatheGeometry needs points ordered bottom->top for outward normals
    v.reverse();
    return new THREE.LatheGeometry(v, 20);
  });
}

// Points on a scaled ellipsoid head surface (for placing features)
function headSurface(hr, sx, sy, sz, x, y) {
  // returns z on ellipsoid front
  const nx = x / (hr * sx),
    ny = y / (hr * sy);
  const q = 1 - nx * nx - ny * ny;
  return q > 0 ? Math.sqrt(q) * hr * sz : 0;
}

// ---------- Character ----------
const DEF = {
  skin: '#f1c19c',
  scale: 1,
  kid: false,
  bodyW: 1,
  jacket: { kind: 'puffer', color: '#d9562b' },
  pants: '#3b4256',
  boots: '#5a3a28',
  bootTrim: '#efe6d6',
  gloves: '#2f3340',
  hair: { style: 'short', color: '#4a2f22' },
  hat: null,
  scarf: null,
  glasses: false,
  mustache: null,
  beard: null,
  lids: 0.25,
  nose: 1,
  brows: true,
  zipper: true,
  buttons: false,
  apron: null,
  eyeColor: '#1b1410',
  backpack: null,
  seed: 1,
};

export class Character {
  constructor(opts = {}) {
    const o = (this.o = { ...DEF, ...opts });
    this.rand = rng(o.seed * 131 + 7);
    this.root = new THREE.Group();
    this.root.name = o.name || 'character';
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.time = this.rand() * 10;
    this.walkPhase = 0;
    this.speed = 0;
    this.state = 'idle';
    this.stateT = 0;
    this.lookTarget = null;
    this.blinkT = 1 + this.rand() * 3;
    this.blink = 0;
    this.talkT = 0;
    this.fallT = 0;
    this.heldItem = null;
    this._build();
    this.root.scale.setScalar(o.scale);
    this.root.traverse((m) => {
      if (m.isMesh) m.castShadow = true;
    });
  }

  _build() {
    const o = this.o;
    const kid = o.kid;
    const bw = o.bodyW;
    const jk = o.jacket;
    const jacketMat =
      jk.kind === 'puffer'
        ? mat('puffer', jk.color, { rx: 1, ry: kid ? 1 : 1 })
        : jk.kind === 'leopard'
          ? mat('leopard', jk.color)
          : jk.kind === 'plaid'
            ? mat('plaid', jk.color, { c2: jk.c2 })
            : jk.kind === 'knit'
              ? mat('knit', jk.color, { rx: 10, ry: 5 })
              : mat('cloth', jk.color);
    const sleeveMat =
      jk.kind === 'puffer' ? mat('puffer', jk.color, { rx: 1, ry: 2 }) : jacketMat;
    const skinMat = mat('skin', o.skin);
    const pantsMat = mat('cloth', o.pants, { rx: 3, ry: 3 });
    const bootMat = mat('leather', o.boots);
    const soleMat = mat('rubber', '#2a2522');
    const trimMat = mat('fur', o.bootTrim);
    const gloveMat = mat('knit', o.gloves, { rx: 3, ry: 3 });

    // Proportions
    const P = kid
      ? { hipY: 0.3, torsoH: 0.36, torsoR: 0.17, headR: 0.27, thigh: 0.1, shin: 0.09, legR: 0.065, upper: 0.12, fore: 0.11, armR: 0.058 }
      : { hipY: 0.44, torsoH: 0.54, torsoR: 0.245, headR: 0.3, thigh: 0.15, shin: 0.15, legR: 0.082, upper: 0.17, fore: 0.15, armR: 0.072 };
    this.P = P;
    const tr = P.torsoR * bw;

    // --- pelvis & legs ---
    this.pelvis = new THREE.Group();
    this.pelvis.position.y = P.hipY;
    this.body.add(this.pelvis);
    this.legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * tr * 0.42, 0, 0);
      this.pelvis.add(hip);
      const thigh = mesh(G.capsule(P.legR, P.thigh), pantsMat, 0, -P.thigh / 2, 0);
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.y = -P.thigh;
      hip.add(knee);
      const shin = mesh(G.capsule(P.legR * 0.96, P.shin), pantsMat, 0, -P.shin / 2, 0);
      knee.add(shin);
      const ankle = new THREE.Group();
      ankle.position.y = -P.shin;
      knee.add(ankle);
      // Boot: upper shaft + foot + sole + fur cuff
      const bs = kid ? 0.78 : 1;
      const shaft = mesh(G.cyl(P.legR * 1.12, P.legR * 1.18, 0.1 * bs, 18), bootMat, 0, -0.02 * bs, 0);
      ankle.add(shaft);
      const foot = mesh(G.rbox(0.15 * bs, 0.1 * bs, 0.25 * bs, 0.045 * bs, 4), bootMat, 0, -P.legR - 0.0 * bs, 0.045 * bs);
      ankle.add(foot);
      const sole = mesh(G.rbox(0.158 * bs, 0.035 * bs, 0.262 * bs, 0.015, 2), soleMat, 0, -P.legR - 0.05 * bs, 0.045 * bs);
      ankle.add(sole);
      const cuff = mesh(G.torus(P.legR * 1.12, 0.026 * bs, 10, 22), trimMat, 0, 0.035 * bs, 0);
      cuff.rotation.x = Math.PI / 2;
      ankle.add(cuff);
      // laces
      for (let i = 0; i < 2; i++) {
        const lace = mesh(G.rbox(0.07 * bs, 0.008, 0.012, 0.004, 1), mat('cloth', '#e9dfc9'), 0, (-P.legR + 0.045 - i * 0.025) * bs, 0.14 * bs + i * 0.012);
        lace.rotation.x = -0.6;
        ankle.add(lace);
      }
      this.legs.push({ hip, knee, ankle, side });
    }
    // ground offset so boots touch y=0
    const legLen = P.thigh + P.shin + P.legR + 0.05 * (kid ? 0.78 : 1) + 0.0175 * (kid ? 0.78 : 1);
    this.footOffset = P.hipY - legLen;
    this.body.position.y = -this.footOffset;
    this.baseBodyY = -this.footOffset;

    // --- torso ---
    this.spine = new THREE.Group();
    this.spine.position.y = P.hipY - 0.06;
    this.body.add(this.spine);
    const H = P.torsoH;
    const prof = [
      [0.0, 0.0],
      [tr * 0.78, 0.005],
      [tr * 0.98, H * 0.07],
      [tr * 1.06, H * 0.27],
      [tr * 1.02, H * 0.52],
      [tr * 0.9, H * 0.74],
      [tr * 0.66, H * 0.9],
      [tr * 0.38, H * 0.98],
      [0.0, H * 1.0],
    ];
    const torsoGeo = latheProfile(prof, jk.kind === 'puffer' ? 4 : 0, jk.kind === 'puffer' ? 0.014 : 0);
    const torso = mesh(torsoGeo, jacketMat);
    torso.scale.z = 0.86;
    this.spine.add(torso);
    this.torso = torso;
    // jacket hem band (covers hip junction)
    const hem = mesh(G.torus(tr * 0.9, 0.03, 10, 30), mat(jk.kind === 'puffer' ? 'puffer' : 'cloth', new THREE.Color(jk.color).multiplyScalar(0.8).getStyle()), 0, 0.02, 0);
    hem.rotation.x = Math.PI / 2;
    hem.scale.y = 0.86;
    this.spine.add(hem);
    const surfZ = (y) => {
      // approximate front surface z of torso at height y
      let r = tr;
      for (let i = 0; i < prof.length - 1; i++) {
        if (y >= prof[i][1] && y <= prof[i + 1][1]) {
          const t = (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1]);
          r = prof[i][0] + (prof[i + 1][0] - prof[i][0]) * t;
        }
      }
      return r * 0.86;
    };
    this._torsoSurf = surfZ;
    if (o.zipper && jk.kind === 'puffer') {
      const zip = mesh(G.rbox(0.018, H * 0.78, 0.02, 0.006, 1), mat('metal', '#c9c9c9', { rough: 0.3 }), 0, H * 0.45, surfZ(H * 0.45) + 0.008);
      zip.rotation.x = -0.12;
      this.spine.add(zip);
      const pull = mesh(G.rbox(0.022, 0.045, 0.012, 0.005, 1), mat('metal', '#d8d8d8', { rough: 0.25 }), 0, H * 0.7, surfZ(H * 0.7) + 0.022);
      this.spine.add(pull);
      // pockets
      for (const s of [-1, 1]) {
        const pk = mesh(G.rbox(0.1, 0.012, 0.03, 0.005, 1), mat('cloth', new THREE.Color(jk.color).multiplyScalar(0.6).getStyle()), s * tr * 0.55, H * 0.3, surfZ(H * 0.3) * 0.9);
        pk.rotation.y = s * 0.55;
        pk.rotation.z = -s * 0.5;
        this.spine.add(pk);
      }
    }
    if (o.buttons) {
      for (let i = 0; i < 4; i++) {
        const y = H * (0.18 + i * 0.17);
        this.spine.add(mesh(G.sphere(0.018, 10, 8), mat('gloss', o.buttons), 0, y, surfZ(y) + 0.004));
      }
    }
    if (o.apron) {
      const ap = new THREE.Mesh(
        new THREE.CylinderGeometry(tr * 1.08, tr * 1.12, H * 0.62, 20, 1, true, -0.9, 1.8),
        mat('cloth', o.apron),
      );
      ap.position.set(0, H * 0.3, 0);
      ap.scale.z = 0.9;
      ap.castShadow = true;
      this.spine.add(ap);
    }
    if (o.backpack) {
      const bp = mesh(G.rbox(tr * 1.3, H * 0.6, 0.16, 0.05, 3), mat('cloth', o.backpack), 0, H * 0.5, -tr * 0.86 - 0.05);
      this.spine.add(bp);
    }

    // --- arms ---
    this.arms = [];
    const shY = H * 0.78;
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(side * tr * 0.9, shY, 0);
      this.spine.add(sh);
      const up = mesh(sleeveGeo(P.armR, P.upper, jk.kind === 'puffer' ? 2 : 0), sleeveMat);
      sh.add(up);
      const el = new THREE.Group();
      el.position.y = -P.upper;
      sh.add(el);
      const fo = mesh(sleeveGeo(P.armR * 0.97, P.fore, jk.kind === 'puffer' ? 2 : 0), sleeveMat);
      el.add(fo);
      const wr = new THREE.Group();
      wr.position.y = -P.fore;
      el.add(wr);
      const cuff = mesh(G.torus(P.armR * 0.82, 0.02, 8, 20), gloveMat, 0, 0.0, 0);
      cuff.rotation.x = Math.PI / 2;
      wr.add(cuff);
      // mitten: palm + thumb
      const hs = kid ? 0.8 : 1;
      const palm = mesh(G.sphere(0.062 * hs, 18, 14), gloveMat, 0, -0.06 * hs, 0.005);
      palm.scale.set(0.95, 1.2, 0.72);
      wr.add(palm);
      const thumb = mesh(G.capsule(0.022 * hs, 0.035 * hs, 4, 10), gloveMat, -side * 0.0 + side * -0.045 * hs, -0.045 * hs, 0.025);
      thumb.rotation.z = side * 0.7;
      thumb.rotation.x = 0.4;
      wr.add(thumb);
      const grip = new THREE.Group();
      grip.position.set(0, -0.07 * hs, 0.01);
      wr.add(grip);
      this.arms.push({ sh, el, wr, grip, side });
    }

    // --- neck & head ---
    this.neck = new THREE.Group();
    this.neck.position.y = H * 0.94;
    this.spine.add(this.neck);
    this.neck.add(mesh(G.cyl(0.075, 0.085, 0.12, 14), skinMat, 0, 0.04, 0));
    if (o.scarf) {
      const sm = o.scarf.c2 ? mat('stripe', o.scarf.color, { c2: o.scarf.c2, rx: 10, ry: 3 }) : mat('knit', o.scarf.color, { rx: 10, ry: 2 });
      const wrap = mesh(G.torus(0.105, 0.055, 12, 26), sm, 0, 0.03, 0.005);
      wrap.rotation.x = Math.PI / 2;
      wrap.scale.set(1.08, 1, 1);
      this.neck.add(wrap);
      const wrap2 = mesh(G.torus(0.095, 0.045, 12, 26), sm, 0, 0.075, 0.01);
      wrap2.rotation.x = Math.PI / 2 + 0.12;
      this.neck.add(wrap2);
      const tail = mesh(G.rbox(0.085, 0.24, 0.03, 0.014, 2), sm, 0.075, -0.1, surfZ(H * 0.8) * 0.82 + 0.03);
      tail.rotation.set(-0.25, 0, 0.12);
      this.neck.add(tail);
      this.scarfTail = tail;
      const tail2 = mesh(G.rbox(0.08, 0.17, 0.03, 0.014, 2), sm, 0.02, -0.06, surfZ(H * 0.85) * 0.82 + 0.05);
      tail2.rotation.set(-0.35, 0, -0.18);
      this.neck.add(tail2);
      // fringe
      for (let i = 0; i < 4; i++) {
        tail.add(mesh(G.capsule(0.006, 0.03, 2, 5), sm, -0.03 + i * 0.02, -0.135, 0));
      }
    } else {
      const col = mesh(G.torus(0.1, 0.045, 10, 24), jacketMat, 0, 0.0, 0);
      col.rotation.x = Math.PI / 2;
      this.neck.add(col);
    }

    this.headPivot = new THREE.Group();
    this.headPivot.position.y = 0.1;
    this.neck.add(this.headPivot);
    const head = new THREE.Group();
    this.head = head;
    const hr = 0.27; // features are authored at this radius; the whole head is then scaled
    head.scale.setScalar(P.headR / hr);
    head.position.y = P.headR * 0.88;
    this.headPivot.add(head);
    const HS = [1, 0.96, 0.94];
    const skull = mesh(G.sphere(hr, 40, 30), skinMat);
    skull.scale.set(...HS);
    head.add(skull);
    const hz = (x, y) => headSurface(hr, HS[0], HS[1], HS[2], x, y);

    // ears
    for (const s of [-1, 1]) {
      const ear = mesh(G.sphere(0.058, 16, 12), skinMat, s * hr * 0.97, -0.01, -0.01);
      ear.scale.set(0.45, 1, 0.75);
      head.add(ear);
      const inner = mesh(G.sphere(0.036, 12, 10), mat('skin', new THREE.Color(o.skin).multiplyScalar(0.85).getStyle()), s * (hr * 0.97 + 0.012), -0.01, 0.0);
      inner.scale.set(0.3, 0.8, 0.6);
      head.add(inner);
    }

    // eyes
    const eyeR = kid ? 0.082 : 0.08;
    const ex = 0.092,
      ey = 0.045;
    const ez = hz(ex, ey) - eyeR * 0.42;
    this.eyes = [];
    const eyeWhite = mat('eye', '#fbfbf7');
    const pupilMat = mat('eye', o.eyeColor);
    const lidMat = mat('skin', new THREE.Color(o.skin).multiplyScalar(0.94).getStyle());
    for (const s of [-1, 1]) {
      const eg = new THREE.Group();
      eg.position.set(s * ex, ey, ez);
      head.add(eg);
      const white = mesh(G.sphere(eyeR, 28, 20), eyeWhite);
      eg.add(white);
      const look = new THREE.Group();
      eg.add(look);
      const pupil = mesh(G.sphere(eyeR * 0.46, 20, 14), pupilMat, 0, 0, eyeR * 0.9);
      pupil.scale.z = 0.42;
      look.add(pupil);
      const hl = mesh(G.sphere(eyeR * 0.13, 10, 8), mat('emissive', '#ffffff'), -eyeR * 0.15, eyeR * 0.17, eyeR * 1.08);
      hl.scale.z = 0.4;
      look.add(hl);
      // upper lid: hemisphere cap pivoting around eye centre
      const lid = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 1.07, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), lidMat);
      lid.castShadow = false;
      const lidPivot = new THREE.Group();
      lidPivot.add(lid);
      eg.add(lidPivot);
      // lash line
      const lash = mesh(G.torus(eyeR * 1.07, 0.006, 6, 26, Math.PI), mat('skin', '#3a2820'), 0, 0, 0, false);
      lash.rotation.set(0, 0, 0);
      lidPivot.add(lash);
      this.eyes.push({ eg, look, lidPivot, side: s });
    }
    // brows
    if (o.brows) {
      const browCol = o.hair.color === 'bald' ? '#6b5a4a' : o.browColor || o.hair.color;
      for (const s of [-1, 1]) {
        const pts = [];
        for (let i = 0; i <= 6; i++) {
          const t = i / 6;
          const x = s * (ex - 0.045 + t * 0.09);
          const y = ey + eyeR + 0.03 + Math.sin(t * Math.PI) * 0.015 - (s > 0 ? t : 1 - t) * 0.006;
          pts.push(new THREE.Vector3(x, y, hz(x, y) + 0.006));
        }
        const brow = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.012, 6), mat('hair', browCol));
        head.add(brow);
        if (s > 0) this.browR = brow;
        else this.browL = brow;
      }
    }
    // nose
    const nr = 0.07 * o.nose * (kid ? 0.8 : 1);
    const noseMat = mat('skin', new THREE.Color(o.skin).lerp(new THREE.Color('#e07a6a'), 0.28).getStyle());
    const nose = mesh(G.sphere(nr, 24, 18), noseMat, 0, -0.035, hz(0, -0.035) + nr * 0.35);
    nose.scale.set(1.0, 0.9, 0.95);
    head.add(nose);
    for (const s of [-1, 1]) {
      const nost = mesh(G.sphere(nr * 0.42, 12, 10), noseMat, s * nr * 0.62, -0.035 - nr * 0.35, hz(0, -0.035) + nr * 0.1);
      head.add(nost);
    }
    // cheeks
    for (const s of [-1, 1]) {
      const ch = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), mat('blush', '#ff7a7a'));
      const cx = s * 0.14,
        cy = -0.06;
      const cz = hz(cx, cy);
      ch.position.set(cx, cy, cz + 0.004);
      const nrm = new THREE.Vector3(cx / (HS[0] * HS[0]), cy / (HS[1] * HS[1]), cz / (HS[2] * HS[2])).normalize();
      ch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm);
      head.add(ch);
    }
    // mouth: smile tube + open mouth
    const mpts = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8 - 0.5;
      const x = t * 0.1;
      const y = -0.14 + t * t * 0.09;
      mpts.push(new THREE.Vector3(x, y, hz(x, y) + 0.003));
    }
    this.smile = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mpts), 12, 0.0095, 6), mat('skin', '#6b2f2a'));
    head.add(this.smile);
    const mouthOpen = mesh(G.sphere(0.045, 18, 12), mat('skin', '#5a1e1e'), 0, -0.15, hz(0, -0.15) - 0.018);
    mouthOpen.scale.set(1.1, 0.2, 0.5);
    head.add(mouthOpen);
    const tongue = mesh(G.sphere(0.025, 12, 8), mat('skin', '#e06c6c'), 0, -0.012, 0.012);
    tongue.scale.set(1.2, 0.6, 1);
    mouthOpen.add(tongue);
    this.mouthOpen = mouthOpen;

    // glasses
    if (o.glasses) {
      const gm = mat('metal', o.glasses === true ? '#7a5a3a' : o.glasses, { rough: 0.3 });
      for (const s of [-1, 1]) {
        const rim = mesh(G.torus(eyeR * 1.18, 0.0085, 8, 26), gm, s * ex, ey, ez + eyeR + 0.01);
        head.add(rim);
        const lens = mesh(new THREE.CircleGeometry(eyeR * 1.18, 24), mat('glass', '#ddeeff'), s * ex, ey, ez + eyeR + 0.009);
        head.add(lens);
        const arm = mesh(G.cyl(0.006, 0.006, 0.2, 6), gm, s * (hr * 0.86), ey + 0.01, 0.06);
        arm.rotation.x = Math.PI / 2;
        arm.rotation.z = 0;
        head.add(arm);
      }
      const bridge = mesh(G.cyl(0.006, 0.006, ex * 2 - eyeR * 2.3, 6), gm, 0, ey + 0.01, ez + eyeR + 0.012);
      bridge.rotation.z = Math.PI / 2;
      head.add(bridge);
    }

    // facial hair
    if (o.mustache) {
      const mm = mat('hair', o.mustache);
      for (const s of [-1, 1]) {
        const m1 = mesh(G.sphere(0.05, 16, 12), mm, s * 0.042, -0.095, hz(s * 0.042, -0.095) + 0.012);
        m1.scale.set(1.25, 0.6, 0.6);
        m1.rotation.z = s * 0.35;
        head.add(m1);
        const m2 = mesh(G.sphere(0.03, 12, 10), mm, s * 0.095, -0.115, hz(s * 0.095, -0.115) + 0.004);
        m2.scale.set(1.2, 0.7, 0.7);
        m2.rotation.z = s * -0.5;
        head.add(m2);
      }
    }
    if (o.beard) {
      const bm = mat('hair', o.beard);
      const beard = new THREE.Mesh(beardGeo(hr, o.seed), bm);
      beard.castShadow = true;
      head.add(beard);
      // move the mouth onto the beard surface so the character can still smile/talk
      const bz = hr * 0.33 + hr * 0.7 * Math.sqrt(Math.max(0, 1 - ((-0.14 + hr * 0.62) / (hr * 0.62)) ** 2)) * 0.98;
      this.smile.position.z = Math.max(0, bz - hz(0, -0.14)) + 0.012;
      this.mouthOpen.position.z += this.smile.position.z;
    }
    // hair
    this._buildHair(head, hr, HS, hz);
    // hat
    if (o.hat) this._buildHat(head, hr, o.hat);
  }

  _buildHair(head, hr, HS, hz) {
    const o = this.o;
    let st = o.hair.style;
    if (o.hat && o.hat.style === 'hood') st = 'none';
    if (!st || st === 'none') return;
    const hm = mat('hair', o.hair.color);
    const r = rng(o.seed * 17 + 1);
    const cluster = (n, filter, rMin, rMax, spread = 1.02) => {
      const parts = [];
      let tries = 0;
      while (parts.length < n && tries++ < n * 20) {
        const u = r() * 2 - 1,
          th = r() * Math.PI * 2;
        const s = Math.sqrt(1 - u * u);
        const dir = new THREE.Vector3(s * Math.cos(th), u, s * Math.sin(th));
        if (!filter(dir)) continue;
        const rad = rMin + r() * (rMax - rMin);
        const g = new THREE.SphereGeometry(rad, 12, 10);
        const p = dir.clone().multiply(new THREE.Vector3(HS[0], HS[1], HS[2])).multiplyScalar(hr * spread);
        g.translate(p.x, p.y, p.z);
        parts.push(g);
      }
      const m = new THREE.Mesh(mergeGeometries(parts), hm);
      m.castShadow = true;
      return m;
    };
    if (st === 'curly') {
      // puffy grey curls – leaves the face clear
      head.add(cluster(150, (d) => d.y > -0.15 && !(d.z > 0.4 && d.y < 0.58), 0.045, 0.065, 1.04));
      head.add(cluster(60, (d) => d.y > -0.5 && d.z < -0.1, 0.045, 0.062, 1.0));
    } else if (st === 'longcurly') {
      head.add(cluster(140, (d) => d.y > -0.1 && !(d.z > 0.45 && d.y < 0.62), 0.05, 0.072, 1.04));
      // falling curls down the sides/back to the shoulders
      const parts = [];
      for (let i = 0; i < 90; i++) {
        const ang = Math.PI * 0.4 + r() * Math.PI * 1.2; // sides and back (0 = face)
        const y = -0.02 - r() * 0.34;
        const rad = hr * (0.98 + r() * 0.14) * (1 - Math.max(0, -y - 0.2) * 0.6);
        const g = new THREE.SphereGeometry(0.05 + r() * 0.025, 12, 10);
        g.translate(Math.sin(ang) * rad, y, Math.cos(ang) * rad * 0.92 - 0.03);
        parts.push(g);
      }
      const fall = new THREE.Mesh(mergeGeometries(parts), hm);
      fall.castShadow = true;
      head.add(fall);
    } else if (st === 'short' || st === 'bun' || st === 'ponytail') {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.045, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.55), hm);
      cap.scale.set(HS[0], HS[1], HS[2]);
      cap.rotation.x = -0.32;
      cap.position.set(0, 0.01, -0.012);
      cap.castShadow = true;
      if (o.hat) cap.scale.multiplyScalar(0.985);
      head.add(cap);
      // fringe tufts (only without a hat – otherwise they poke through)
      if (!o.hat) head.add(cluster(22, (d) => d.y > 0.45 && d.z > 0.3, 0.035, 0.05, 1.03));
      for (const s of [-1, 1]) {
        const sb = mesh(G.sphere(0.04, 10, 8), hm, s * hr * 0.92, 0.02, 0.06);
        sb.scale.set(0.5, 1.4, 0.8);
        head.add(sb);
      }
      if (st === 'bun' && !o.hat) {
        const bun = mesh(G.sphere(0.1, 20, 16), hm, 0, hr * 0.95, -hr * 0.35);
        head.add(bun);
        const tie = mesh(G.torus(0.06, 0.015, 8, 18), mat('cloth', '#c94f6d'), 0, hr * 0.86, -hr * 0.28);
        tie.rotation.x = 1.0;
        head.add(tie);
      }
      if (st === 'ponytail') {
        const tie = mesh(G.torus(0.035, 0.012, 8, 16), mat('cloth', '#3fa0d6'), 0, hr * 0.2, -hr * 1.0);
        head.add(tie);
        const tail = mesh(G.capsule(0.05, 0.16, 6, 12), hm, 0, hr * 0.02, -hr * 1.08);
        tail.rotation.x = 0.35;
        head.add(tail);
        this.ponytail = tail;
      }
    } else if (st === 'bald') {
      // grandpa side tufts
      for (const s of [-1, 1]) {
        const t = cluster(9, (d) => Math.abs(d.x) > 0.75 && d.x * s > 0 && d.y > -0.2 && d.y < 0.35 && d.z < 0.3, 0.04, 0.055, 1.0);
        head.add(t);
      }
    } else if (st === 'mohawk') {
      head.add(cluster(16, (d) => Math.abs(d.x) < 0.18 && d.y > 0.2, 0.05, 0.07, 1.04));
    }
  }

  _buildHat(head, hr, hat) {
    const st = hat.style;
    const c1 = hat.color,
      c2 = hat.color2 || '#ffffff';
    const tilt = -0.28;
    const g = new THREE.Group();
    g.rotation.x = tilt;
    g.position.set(0, 0.0, -0.02);
    head.add(g);
    if (st === 'beanie' || st === 'pom') {
      const km = mat('knit', c1, { rx: 12, ry: 3 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.06, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.5), km);
      dome.scale.set(1.0, 1.08, 0.98);
      dome.position.y = hr * 0.1;
      dome.castShadow = true;
      g.add(dome);
      const cuff = mesh(G.cyl(hr * 1.09, hr * 1.1, hr * 0.32, 36, true), mat('knit', hat.cuff || c1, { rx: 14, ry: 1 }), 0, hr * 0.18, 0);
      cuff.material.side = THREE.DoubleSide;
      g.add(cuff);
      const cuffTop = mesh(G.torus(hr * 1.09, 0.018, 8, 36), mat('knit', hat.cuff || c1, { rx: 14, ry: 1 }), 0, hr * 0.33, 0);
      cuffTop.rotation.x = Math.PI / 2;
      g.add(cuffTop);
      const cuffBot = mesh(G.torus(hr * 1.1, 0.016, 8, 36), mat('knit', hat.cuff || c1, { rx: 14, ry: 1 }), 0, hr * 0.03, 0);
      cuffBot.rotation.x = Math.PI / 2;
      g.add(cuffBot);
      if (hat.stripe) {
        const sb = mesh(G.cyl(hr * 1.075, hr * 1.075, 0.04, 36, true), mat('knit', c2, { rx: 14, ry: 1 }), 0, hr * 0.62, 0);
        g.add(sb);
      }
      if (st === 'pom') {
        const pom = new THREE.Mesh(fluffBall(0.085, hat.seed || 3), mat('fur', c2));
        pom.position.y = hr * 1.25;
        pom.castShadow = true;
        g.add(pom);
        this.pompom = pom;
      }
    } else if (st === 'trapper') {
      const fm = mat('fur', c2);
      const lm = mat('leather', c1);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.07, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.52), lm);
      dome.position.y = hr * 0.08;
      dome.castShadow = true;
      g.add(dome);
      const brim = mesh(G.torus(hr * 1.06, 0.05, 10, 36, Math.PI * 1.0), fm, 0, hr * 0.12, 0.0);
      brim.rotation.set(Math.PI / 2, 0, Math.PI * 0.0);
      g.add(brim);
      for (const s of [-1, 1]) {
        const flap = mesh(G.rbox(0.05, 0.2, 0.15, 0.04, 3), fm, s * hr * 1.04, -hr * 0.08, -0.02);
        flap.rotation.z = s * 0.12;
        g.add(flap);
      }
      const back = mesh(G.rbox(hr * 1.6, 0.14, 0.06, 0.03, 3), fm, 0, -hr * 0.02, -hr * 0.98);
      g.add(back);
    } else if (st === 'cap') {
      const cm = mat('cloth', c1);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.05, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), cm);
      dome.position.y = hr * 0.08;
      dome.castShadow = true;
      g.add(dome);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.75, hr * 0.75, 0.02, 24, 1, false, -Math.PI / 2, Math.PI), mat('cloth', c2));
      brim.position.set(0, hr * 0.12, hr * 0.85);
      brim.scale.set(1, 1, 0.7);
      brim.rotation.x = 0.08;
      g.add(brim);
      g.add(mesh(G.sphere(0.025, 10, 8), mat('cloth', c2), 0, hr * 1.12, 0));
      if (hat.logo) {
        const lg = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), mat('emissive', hat.logo));
        lg.position.set(0, hr * 0.55, hr * 0.92);
        lg.rotation.x = -0.5;
        g.add(lg);
      }
    } else if (st === 'flat') {
      const cm = mat('plaid', c1, { c2: c2 });
      const top = mesh(G.cyl(hr * 1.02, hr * 1.06, 0.12, 30), cm, 0, hr * 0.62, -0.02);
      top.scale.z = 1.05;
      g.add(top);
      const peak = mesh(G.rbox(hr * 1.4, 0.03, hr * 0.6, 0.012, 2), cm, 0, hr * 0.55, hr * 0.82);
      peak.rotation.x = 0.25;
      g.add(peak);
      g.rotation.x = -0.1;
    } else if (st === 'tophat') {
      const tm = mat('cloth', c1);
      g.add(mesh(G.cyl(hr * 0.85, hr * 0.85, 0.42, 30), tm, 0, hr * 0.95 + 0.2, 0));
      g.add(mesh(G.cyl(hr * 1.35, hr * 1.35, 0.025, 30), tm, 0, hr * 0.95, 0));
      g.add(mesh(G.cyl(hr * 0.86, hr * 0.86, 0.07, 30), mat('cloth', c2), 0, hr * 0.95 + 0.06, 0));
      g.rotation.x = -0.12;
    } else if (st === 'earmuffs') {
      const band = mesh(G.torus(hr * 1.05, 0.014, 8, 30, Math.PI), mat('metal', '#bbb'), 0, hr * 0.1, 0);
      g.rotation.x = 0;
      head.add(band);
      for (const s of [-1, 1]) {
        const muff = new THREE.Mesh(fluffBall(0.075, 5 + s), mat('fur', c1));
        muff.position.set(s * hr * 1.0, -0.005, 0);
        muff.castShadow = true;
        head.add(muff);
      }
    } else if (st === 'hood') {
      const hm = mat('puffer', c1, { rx: 1, ry: 1 });
      const gap = Math.PI * 0.3;
      const hood = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.14, 32, 20, Math.PI / 2 + gap, Math.PI * 2 - gap * 2, 0, Math.PI * 0.78), hm);
      hood.material.side = THREE.DoubleSide;
      hood.castShadow = true;
      g.add(hood);
      const fur = mesh(G.torus(hr * 0.92, 0.055, 10, 30), mat('fur', c2), 0, -hr * 0.05, hr * 0.55);
      fur.scale.set(1, 1.1, 1);
      g.add(fur);
    } else if (st === 'helmet') {
      const hm = mat('gloss', c1);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), hm);
      dome.position.y = hr * 0.12;
      g.add(dome);
      const rim = mesh(G.torus(hr * 1.1, 0.02, 8, 30), hm, 0, hr * 0.12, 0);
      rim.rotation.x = Math.PI / 2;
      g.add(rim);
      g.add(mesh(G.rbox(0.04, hr * 0.5, hr * 2.0, 0.02, 2), hm, 0, hr * 0.95, 0));
    }
  }

  // ---------- held items ----------
  hold(obj, hand = 1) {
    if (this.heldItem) this.heldItem.parent.remove(this.heldItem);
    this.heldItem = obj;
    if (!obj) return;
    const arm = this.arms[hand === 1 ? 1 : 0];
    arm.grip.add(obj);
  }

  setState(s, dur = 0) {
    if (this.state === s && s !== 'fall') return;
    this.state = s;
    this.stateT = 0;
    this.stateDur = dur;
  }

  say() {
    this.talkT = 1.6;
  }

  // ---------- animation ----------
  update(dt, camPos) {
    this.time += dt;
    this.stateT += dt;
    const t = this.time;
    const st = this.state;
    if (this.stateDur && this.stateT > this.stateDur && st !== 'idle' && st !== 'walk') {
      this.state = this.speed > 0.1 ? 'walk' : 'idle';
      this.stateDur = 0;
      this.stateT = 0;
    }
    const sp = this.speed;
    const moving = sp > 0.05;
    if (moving) this.walkPhase += dt * (4.2 + sp * 2.6) * (this.o.kid ? 1.35 : 1);
    const amp = Math.min(1, sp / 1.4);
    const ph = this.walkPhase;
    const k = 1 - Math.exp(-dt * 14);
    const L = this.legs,
      A = this.arms;
    const tg = {
      hip: [0, 0],
      knee: [0, 0],
      ank: [0, 0],
      sh: [
        [0.05, 0, 0.42],
        [0.05, 0, -0.42],
      ],
      el: [-0.35, -0.35],
      spineX: 0,
      spineZ: 0,
      bodyY: 0,
      headX: 0,
      headY: 0,
      rootTilt: 0,
    };
    // locomotion
    if (moving) {
      for (let i = 0; i < 2; i++) {
        const p = ph + i * Math.PI;
        tg.hip[i] = Math.sin(p) * 0.6 * amp;
        tg.knee[i] = Math.max(0, Math.sin(p + 1.4)) * 0.95 * amp;
        tg.ank[i] = -Math.max(0, Math.sin(p + 0.4)) * 0.3 * amp;
        tg.sh[i][0] = -Math.sin(p) * 0.55 * amp;
        tg.el[i] = -0.35 - Math.max(0, -Math.sin(p)) * 0.4 * amp;
      }
      tg.bodyY = Math.abs(Math.cos(ph)) * 0.035 * amp;
      tg.spineZ = Math.sin(ph) * 0.05 * amp;
      tg.spineX = 0.06 * amp;
    } else {
      // idle breathing + slight sway
      tg.bodyY = Math.sin(t * 1.8) * 0.004;
      tg.spineX = Math.sin(t * 1.8) * 0.012;
      tg.sh[0][2] = 0.42 + Math.sin(t * 1.8) * 0.02;
      tg.sh[1][2] = -0.42 - Math.sin(t * 1.8) * 0.02;
    }
    // gestures
    const s2 = this.stateT;
    if (st === 'wave') {
      tg.sh[1] = [-0.2, 0, -2.6];
      tg.el[1] = -0.5 + Math.sin(t * 12) * 0.45;
      tg.headX = -0.1;
    } else if (st === 'cheer') {
      const j = Math.abs(Math.sin(s2 * 7));
      tg.sh[0] = [-0.3, 0, 2.7];
      tg.sh[1] = [-0.3, 0, -2.7];
      tg.el[0] = tg.el[1] = -0.2 - j * 0.3;
      tg.bodyY = j * 0.16;
      tg.knee[0] = tg.knee[1] = (1 - j) * 0.6;
      tg.hip[0] = tg.hip[1] = -(1 - j) * 0.3;
      tg.headX = -0.2;
    } else if (st === 'clap') {
      const c = Math.sin(s2 * 16);
      tg.sh[0] = [-1.0, 0, -0.35 - c * 0.18];
      tg.sh[1] = [-1.0, 0, 0.35 + c * 0.18];
      tg.el[0] = tg.el[1] = -1.1;
    } else if (st === 'shovel') {
      const c = Math.sin(t * 5);
      tg.sh[0] = [-0.7 - c * 0.15, 0, 0.1];
      tg.sh[1] = [-1.1 - c * 0.2, 0, -0.05];
      tg.el[0] = -0.9;
      tg.el[1] = -0.5;
      tg.spineX = 0.35 + c * 0.06;
      tg.headX = 0.25;
    } else if (st === 'blow') {
      tg.sh[0] = [-0.9, 0, 0.15];
      tg.sh[1] = [-0.9, 0, -0.15];
      tg.el[0] = tg.el[1] = -0.6;
      tg.spineX = 0.15;
      tg.bodyY += Math.sin(t * 40) * 0.003;
    } else if (st === 'throw') {
      const p = Math.min(1, s2 / 0.5);
      if (p < 0.5) {
        tg.sh[1] = [0.6, 0, -1.2];
        tg.el[1] = -1.6;
        tg.spineZ = 0.1;
      } else {
        tg.sh[1] = [-1.6, 0, -0.3];
        tg.el[1] = -0.1;
        tg.spineX = 0.2;
      }
    } else if (st === 'talk' || this.talkT > 0) {
      tg.sh[1][0] = -0.5 + Math.sin(t * 3) * 0.25;
      tg.el[1] = -1.2 + Math.sin(t * 4) * 0.2;
    } else if (st === 'point') {
      tg.sh[1] = [-1.5, 0, -0.2];
      tg.el[1] = 0;
    } else if (st === 'drink') {
      tg.sh[1] = [-1.2, 0, 0.3];
      tg.el[1] = -2.0;
      tg.headX = -0.25;
    } else if (st === 'shiver') {
      tg.sh[0] = [-0.5, 0, -0.5];
      tg.sh[1] = [-0.5, 0, 0.5];
      tg.el[0] = tg.el[1] = -2.0;
      tg.spineZ = Math.sin(t * 50) * 0.03;
    } else if (st === 'angry') {
      tg.sh[0] = [-0.3, 0, 0.9];
      tg.sh[1] = [-0.3, 0, -0.9];
      tg.el[0] = tg.el[1] = -1.9;
      tg.bodyY = Math.abs(Math.sin(s2 * 10)) * 0.05;
    } else if (st === 'sit') {
      tg.hip[0] = tg.hip[1] = -1.5;
      tg.knee[0] = tg.knee[1] = 1.5;
      tg.bodyY = -0.25;
    }
    // fall: tip over backwards into the snow, flail, get up
    let fallTilt = 0;
    if (st === 'fall') {
      const d = this.stateDur || 2.4;
      const p = s2 / d;
      const down = p < 0.15 ? p / 0.15 : p > 0.8 ? 1 - (p - 0.8) / 0.2 : 1;
      fallTilt = (-Math.PI / 2 + 0.25) * easeOut(down);
      tg.hip[0] = -1.1 * down + Math.sin(t * 14) * 0.3 * down;
      tg.hip[1] = -0.9 * down + Math.sin(t * 14 + 2) * 0.3 * down;
      tg.knee[0] = tg.knee[1] = 0.6 * down;
      tg.sh[0] = [-0.5 * down, 0, 1.8 * down + Math.sin(t * 15) * 0.3 * down];
      tg.sh[1] = [-0.5 * down, 0, -1.8 * down - Math.sin(t * 15 + 1) * 0.3 * down];
      tg.bodyY = -0.05 * down;
    }
    this.body.rotation.x += (fallTilt - this.body.rotation.x) * Math.min(1, dt * (fallTilt < this.body.rotation.x ? 18 : 6));

    for (let i = 0; i < 2; i++) {
      L[i].hip.rotation.x += (-tg.hip[i] - L[i].hip.rotation.x) * k;
      L[i].knee.rotation.x += (tg.knee[i] - L[i].knee.rotation.x) * k;
      L[i].ankle.rotation.x += (tg.ank[i] - L[i].ankle.rotation.x) * k;
      const sh = A[i].sh.rotation,
        tsh = tg.sh[i];
      sh.x += (tsh[0] - sh.x) * k;
      sh.y += (tsh[1] - sh.y) * k;
      sh.z += (-tsh[2] - sh.z) * k;
      A[i].el.rotation.x += (tg.el[i] - A[i].el.rotation.x) * k;
    }
    this.spine.rotation.x += (tg.spineX - this.spine.rotation.x) * k;
    this.spine.rotation.z += (tg.spineZ - this.spine.rotation.z) * k;
    this.body.position.y += (this.baseBodyY + tg.bodyY - this.body.position.y) * k;

    // head look-at
    let hy = 0,
      hx = tg.headX;
    if (this.lookTarget && st !== 'fall') {
      const wp = new THREE.Vector3();
      this.headPivot.getWorldPosition(wp);
      const dx = this.lookTarget.x - wp.x,
        dz = this.lookTarget.z - wp.z,
        dy = this.lookTarget.y - wp.y;
      const yawW = Math.atan2(dx, dz);
      let rel = yawW - this.root.rotation.y;
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      if (Math.abs(rel) < 2.0) {
        hy = THREE.MathUtils.clamp(rel, -1.0, 1.0);
        hx += THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.4, 0.4);
      }
    } else {
      hy = Math.sin(t * 0.37) * 0.25;
    }
    this.headPivot.rotation.y += (hy - this.headPivot.rotation.y) * Math.min(1, dt * 5);
    this.headPivot.rotation.x += (hx - this.headPivot.rotation.x) * Math.min(1, dt * 5);
    this.headPivot.rotation.z = Math.sin(t * 0.8) * 0.03;
    // eyes follow a bit further
    for (const e of this.eyes) {
      e.look.rotation.y = THREE.MathUtils.clamp(hy * 0.25, -0.35, 0.35) + Math.sin(t * 0.9 + e.side) * 0.04;
      e.look.rotation.x = THREE.MathUtils.clamp(hx * 0.3, -0.3, 0.3);
    }
    // blink + lid rest
    this.blinkT -= dt;
    if (this.blinkT < 0) {
      this.blink = 0.14;
      this.blinkT = 2 + this.rand() * 4;
    }
    let lid = this.o.lids;
    if (st === 'cheer' || st === 'fall') lid = 0.0;
    if (st === 'angry') lid = 0.45;
    if (this.blink > 0) {
      this.blink -= dt;
      lid = 1;
    }
    // lid rotation: 0 => open (cap covers top), 1 => closed
    const lidRot = -1.3 + lid * 2.87;
    for (const e of this.eyes) e.lidPivot.rotation.x += (lidRot - e.lidPivot.rotation.x) * Math.min(1, dt * 30);
    // mouth
    this.talkT = Math.max(0, this.talkT - dt);
    let open = 0;
    if (this.talkT > 0) open = 0.5 + Math.sin(t * 18) * 0.5;
    if (st === 'cheer' || st === 'fall') open = 0.9;
    if (st === 'angry') open = 0.3 + Math.abs(Math.sin(t * 14)) * 0.4;
    this.mouthOpen.scale.y += (0.2 + open * 0.9 - this.mouthOpen.scale.y) * Math.min(1, dt * 20);
    // brows
    if (this.browL) {
      const by = st === 'angry' ? -0.012 : st === 'cheer' || st === 'fall' ? 0.02 : 0;
      this.browL.position.y += (by - this.browL.position.y) * k;
      this.browR.position.y = this.browL.position.y;
      const br = st === 'angry' ? 0.25 : 0;
      this.browL.rotation.z += (-br - this.browL.rotation.z) * k;
      this.browR.rotation.z += (br - this.browR.rotation.z) * k;
    }
    if (this.pompom) this.pompom.position.x = Math.sin(t * 3) * 0.01;
    if (this.scarfTail) this.scarfTail.rotation.x = -0.25 + Math.sin(t * 2.3) * 0.05 - amp * 0.2;
  }
}

function easeOut(x) {
  return 1 - Math.pow(1 - x, 3);
}

// Fluffy beard: displaced ellipsoid hugging the jaw, curls via layered sine noise.
function beardGeo(hr, seed) {
  const g = new THREE.SphereGeometry(hr * 0.7, 40, 30, 0, Math.PI * 2, 0, Math.PI);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = v.clone().normalize();
    const curl =
      Math.sin(n.x * 23 + seed) * Math.sin(n.y * 21) * Math.sin(n.z * 19 + seed * 0.5) * 0.06 +
      Math.sin(n.x * 47) * Math.sin(n.y * 43 + seed) * 0.025;
    v.multiplyScalar(1 + curl);
    v.x *= 1.22;
    v.y *= 0.88;
    v.z *= 0.95;
    // pointed tip at the chin
    if (v.y < 0) v.z += -v.y * 0.25;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  g.translate(0, -hr * 0.62, hr * 0.33);
  return g;
}

// Lumpy fur ball (pompoms, earmuffs)
export function fluffBall(r, seed = 1) {
  const g = new THREE.IcosahedronGeometry(r, 3);
  const p = g.attributes.position;
  const rr = rng(seed);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = 1 + (Math.sin(v.x * 140 + seed) * Math.sin(v.y * 150) * Math.sin(v.z * 130)) * 0.12 + (rr() - 0.5) * 0.08;
    v.multiplyScalar(n);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// ---------------- Cast of characters ----------------
export const CAST = {
  mabel: {
    name: 'Grandma Mabel',
    skin: '#f3c9ad',
    hair: { style: 'curly', color: '#cfcfd4' },
    glasses: '#8a6a4a',
    jacket: { kind: 'knit', color: '#7b4b8f' },
    buttons: '#f2e6c8',
    zipper: false,
    scarf: { color: '#e5d7c3' },
    pants: '#5b4a6a',
    boots: '#7a4a3a',
    gloves: '#c9466a',
    lids: 0.45,
    nose: 1.12,
    seed: 3,
  },
  pickles: {
    name: 'Mr. Pickles',
    skin: '#e8b896',
    hair: { style: 'bald', color: '#e9e9ef' },
    mustache: '#f0f0f4',
    hat: { style: 'flat', color: '#5a6b3a', color2: '#2a3320' },
    jacket: { kind: 'cloth', color: '#4e6a3a' },
    buttons: '#2f2a22',
    zipper: false,
    scarf: { color: '#a23b2e', c2: '#e8d9b5' },
    pants: '#5a4d3e',
    boots: '#3a2a20',
    gloves: '#5a4a3a',
    lids: 0.4,
    nose: 1.3,
    seed: 5,
  },
  linh: {
    name: 'Linh Nguyen',
    skin: '#e6b48f',
    hair: { style: 'longcurly', color: '#2a1d18' },
    jacket: { kind: 'leopard', color: '#e08a2e' },
    zipper: false,
    pants: '#2d2f3d',
    boots: '#6a3d26',
    gloves: '#d9a441',
    lids: 0.3,
    nose: 0.95,
    seed: 8,
    browColor: '#2a1d18',
  },
  bo: {
    name: 'Barista Bo',
    skin: '#c98e6a',
    hair: { style: 'short', color: '#2a1b12' },
    beard: '#3b2618',
    hat: { style: 'pom', color: '#2f7d6b', color2: '#f1efe8', stripe: true },
    jacket: { kind: 'plaid', color: '#3f6f9c', c2: '#1f2433' },
    zipper: false,
    apron: '#7a5232',
    pants: '#3a3a3a',
    boots: '#4a3020',
    gloves: '#3a3a3a',
    seed: 11,
  },
  gus: {
    name: 'Gus',
    skin: '#eab08f',
    hair: { style: 'short', color: '#6b4a2e' },
    mustache: '#6b4a2e',
    beard: '#6b4a2e',
    hat: { style: 'cap', color: '#d23a2e', color2: '#f2f2f2', logo: '#f6c445' },
    jacket: { kind: 'puffer', color: '#5d6672' },
    pants: '#2e3a52',
    boots: '#4a3020',
    gloves: '#d1a03a',
    lids: 0.42,
    nose: 1.2,
    bodyW: 1.12,
    seed: 13,
  },
  ida: {
    name: 'Librarian Ida',
    skin: '#8d5b42',
    hair: { style: 'bun', color: '#1d1412' },
    glasses: '#2a2a2a',
    jacket: { kind: 'puffer', color: '#2e6e8e' },
    scarf: { color: '#e2b13c' },
    pants: '#3b2e40',
    boots: '#2a1a12',
    gloves: '#e2b13c',
    seed: 17,
  },
  manager: {
    name: 'Manager Dale',
    skin: '#f0c4a4',
    hair: { style: 'short', color: '#b88a4a' },
    hat: { style: 'cap', color: '#1f6fd1', color2: '#1f6fd1', logo: '#ffffff' },
    jacket: { kind: 'puffer', color: '#1f6fd1' },
    scarf: null,
    pants: '#3a3d47',
    boots: '#2a2a2a',
    gloves: '#1f2933',
    lids: 0.2,
    seed: 19,
  },
  bjorn: {
    name: 'Coach Bjorn',
    skin: '#f1c7a8',
    hair: { style: 'short', color: '#e6c36a' },
    beard: '#e6c36a',
    hat: { style: 'trapper', color: '#3a2c22', color2: '#d9c9ae' },
    jacket: { kind: 'puffer', color: '#c8262c' },
    pants: '#24324a',
    boots: '#2a1a12',
    gloves: '#1a1a1a',
    bodyW: 1.18,
    seed: 23,
  },
  mayor: {
    name: 'Mayor Frostbottom',
    skin: '#f3cfb5',
    hair: { style: 'bald', color: '#9a9aa2' },
    mustache: '#9a9aa2',
    hat: { style: 'tophat', color: '#22222a', color2: '#b8282e' },
    jacket: { kind: 'cloth', color: '#2b2f3f' },
    buttons: '#e8c25a',
    zipper: false,
    scarf: { color: '#b8282e' },
    pants: '#22222a',
    boots: '#151515',
    gloves: '#eeeeee',
    nose: 1.25,
    bodyW: 1.2,
    lids: 0.35,
    seed: 29,
  },
  puck: {
    name: 'Commissioner Puck',
    skin: '#7a4c34',
    hair: { style: 'short', color: '#141010' },
    hat: { style: 'earmuffs', color: '#f2f2f2' },
    jacket: { kind: 'puffer', color: '#1c1c22' },
    scarf: { color: '#f0b429', c2: '#1c1c22' },
    pants: '#2a2a33',
    boots: '#111',
    gloves: '#f0b429',
    seed: 31,
  },
};

export const KIDS = [
  { kid: true, skin: '#f2c6a3', hair: { style: 'short', color: '#c4792f' }, hat: { style: 'pom', color: '#e0423a', color2: '#fff' }, jacket: { kind: 'puffer', color: '#3fa0d6' }, scarf: { color: '#f2d14a' }, pants: '#2d3f6b', gloves: '#e0423a', seed: 41 },
  { kid: true, skin: '#a86b4c', hair: { style: 'ponytail', color: '#1a1210' }, hat: { style: 'earmuffs', color: '#f27fb0' }, jacket: { kind: 'puffer', color: '#8a4fd1' }, pants: '#3a2d4f', gloves: '#f27fb0', seed: 43 },
  { kid: true, skin: '#f0cfb2', hair: { style: 'mohawk', color: '#e8d36a' }, hat: { style: 'hood', color: '#56b35a', color2: '#efe8d8' }, jacket: { kind: 'puffer', color: '#56b35a' }, scarf: { color: '#ff8a3a', c2: '#fff' }, pants: '#384030', gloves: '#ff8a3a', seed: 47 },
  { kid: true, skin: '#d29a76', hair: { style: 'short', color: '#3a2418' }, hat: { style: 'beanie', color: '#f2b43a', stripe: true, color2: '#c0392b' }, jacket: { kind: 'puffer', color: '#e2552d' }, pants: '#2e2e3a', gloves: '#2e2e3a', seed: 53 },
];

export function workerLook(i) {
  const skins = ['#f1c19c', '#c98e6a', '#8d5b42', '#e6b48f', '#f3cfb5', '#a86b4c'];
  const hairs = ['#4a2f22', '#1a1210', '#c4792f', '#e6c36a', '#2a1b12', '#6b4a2e'];
  return {
    name: 'Crew #' + (i + 1),
    skin: skins[i % skins.length],
    hair: { style: i % 3 === 1 ? 'bun' : 'short', color: hairs[i % hairs.length] },
    beard: i % 4 === 2 ? hairs[i % hairs.length] : null,
    hat: { style: 'beanie', color: '#ff7a1a', cuff: '#2b2f3a' },
    jacket: { kind: 'puffer', color: '#ff7a1a' },
    scarf: null,
    pants: '#2b2f3a',
    boots: '#3a2a20',
    gloves: '#2b2f3a',
    seed: 100 + i * 7,
  };
}

export const PEDESTRIANS = [
  { skin: '#f0c4a4', hair: { style: 'short', color: '#2a1b12' }, hat: { style: 'pom', color: '#2b5ea8', color2: '#fff' }, jacket: { kind: 'puffer', color: '#2e8b57' }, scarf: { color: '#f2d14a', c2: '#2e8b57' }, pants: '#333', seed: 61 },
  { skin: '#8d5b42', hair: { style: 'longcurly', color: '#1a1210' }, hat: { style: 'earmuffs', color: '#ffffff' }, jacket: { kind: 'puffer', color: '#d64a7a' }, pants: '#2a2a3a', seed: 67 },
  { skin: '#e6b48f', hair: { style: 'bald', color: '#777' }, hat: { style: 'trapper', color: '#4a3a2a', color2: '#ddd' }, jacket: { kind: 'plaid', color: '#a02a2a', c2: '#111' }, beard: '#7a7a7a', pants: '#3a3a2a', seed: 71, bodyW: 1.1 },
];
