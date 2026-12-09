// Detailed props: trees, lamps, street furniture, cars, snowmen, signs.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { M, box, rbox, cyl, sph, MAT, snowCap } from './mk.js';
import { snowMaterial, snowMaterialInstanced } from './snow.js';
import { rng, signTex } from './tex.js';

// ---------------- Pine tree (geometry sets for instancing) ----------------
// Returns { foliage, snow, trunk } geometries for one variant (unit height ~ 1).
export function pineGeos(seed = 1) {
  const r = rng(seed);
  const fol = [],
    snw = [];
  const tiers = 5 + Math.floor(r() * 2);
  for (let t = 0; t < tiers; t++) {
    const f = t / tiers;
    const rad = 0.42 * (1 - f * 0.78) + 0.05;
    const h = 0.32 - f * 0.08;
    const y = 0.14 + f * 0.78;
    const g = new THREE.ConeGeometry(rad, h, 14, 2, true);
    // ragged hem + droop
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        yy = p.getY(i),
        z = p.getZ(i);
      if (yy < -h * 0.3) {
        const a = Math.atan2(z, x);
        const jag = 1 + Math.sin(a * 7 + seed + t) * 0.12 + (r() - 0.5) * 0.1;
        p.setXYZ(i, x * jag, yy - Math.abs(Math.sin(a * 7)) * 0.03, z * jag);
      }
    }
    g.computeVertexNormals();
    g.translate(0, y + h / 2, 0);
    g.rotateY(r() * 6.28);
    fol.push(g);
    // underside cap so tiers look solid
    const u = new THREE.CircleGeometry(rad * 0.98, 14);
    u.rotateX(Math.PI / 2);
    u.translate(0, y + 0.005, 0);
    fol.push(u);
    // snow on the upper side of each tier: a slightly smaller, flatter cone sitting on top
    const sg = new THREE.ConeGeometry(rad * 0.86, h * 0.62, 14, 1, true);
    const sp = sg.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i),
        yy = sp.getY(i),
        z = sp.getZ(i);
      if (yy < 0) {
        const a = Math.atan2(z, x);
        const jag = 1 + Math.sin(a * 5 + t * 2 + seed) * 0.14;
        sp.setXYZ(i, x * jag, yy + Math.sin(a * 3 + seed) * 0.015, z * jag);
      }
    }
    sg.computeVertexNormals();
    sg.translate(0, y + h * 0.62 / 2 + h * 0.42, 0);
    snw.push(sg);
  }
  const trunk = new THREE.CylinderGeometry(0.035, 0.06, 0.3, 8);
  trunk.translate(0, 0.12, 0);
  return { foliage: mergeGeometries(fol), snow: mergeGeometries(snw), trunk };
}

// Bare deciduous tree with snow on branches (birch style)
export function bareTreeGeos(seed = 1) {
  const r = rng(seed);
  const wood = [],
    snw = [];
  const branch = (start, dir, len, rad, depth) => {
    const end = start.clone().add(dir.clone().multiplyScalar(len));
    const curve = new THREE.QuadraticBezierCurve3(start, start.clone().lerp(end, 0.5).add(new THREE.Vector3((r() - 0.5) * len * 0.2, 0, (r() - 0.5) * len * 0.2)), end);
    const g = new THREE.TubeGeometry(curve, 4, rad, 6, false);
    // taper
    const p = g.attributes.position;
    wood.push(g);
    if (dir.y < 0.85 && rad > 0.008) {
      const s = new THREE.TubeGeometry(curve, 4, rad * 0.75, 5, false);
      s.translate(0, rad * 0.9, 0);
      snw.push(s);
    }
    if (depth > 0) {
      const n = depth > 2 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const nd = dir
          .clone()
          .add(new THREE.Vector3((r() - 0.5) * 1.4, r() * 0.5 + 0.1, (r() - 0.5) * 1.4))
          .normalize();
        branch(end, nd, len * (0.62 + r() * 0.15), rad * 0.62, depth - 1);
      }
    }
    return p;
  };
  branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), 0.38, 0.035, 4);
  return { wood: mergeGeometries(wood.map((g) => g.toNonIndexed())), snow: snw.length ? mergeGeometries(snw.map((g) => g.toNonIndexed())) : null };
}

// Build instanced forests: list of {x,z,s,kind}
export function makeForest(list, scene) {
  const pv = [pineGeos(1), pineGeos(7), pineGeos(13)];
  const bv = [bareTreeGeos(3), bareTreeGeos(9)];
  const folMat = new THREE.MeshStandardMaterial({ color: '#2f5a3e', roughness: 0.9, side: THREE.DoubleSide });
  const folMat2 = new THREE.MeshStandardMaterial({ color: '#3b6b45', roughness: 0.9, side: THREE.DoubleSide });
  const trunkMat = MAT.std('#4a3324', 0.9);
  const birchMat = MAT.std('#d8d2c8', 0.8);
  const snowM = snowMaterialInstanced();
  const groups = {};
  for (const t of list) {
    const key = t.kind + (t.v || 0);
    (groups[key] = groups[key] || []).push(t);
  }
  const dummy = new THREE.Object3D();
  const out = [];
  const inst = (geo, mat, arr, cast = true) => {
    const im = new THREE.InstancedMesh(geo, mat, arr.length);
    arr.forEach((t, i) => {
      dummy.position.set(t.x, t.y || 0, t.z);
      dummy.rotation.set(0, t.rot || 0, 0);
      dummy.scale.set(t.s * (t.sx || 1), t.s, t.s * (t.sx || 1));
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.castShadow = cast;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    scene.add(im);
    out.push(im);
  };
  for (const key of Object.keys(groups)) {
    const arr = groups[key];
    const v = arr[0].v || 0;
    if (arr[0].kind === 'pine') {
      const g = pv[v % pv.length];
      inst(g.foliage, v % 2 ? folMat2 : folMat, arr);
      inst(g.snow, snowM, arr, false);
      inst(g.trunk, trunkMat, arr);
    } else {
      const g = bv[v % bv.length];
      inst(g.wood, v % 2 ? birchMat : trunkMat, arr);
      if (g.snow) inst(g.snow, snowM, arr, false);
    }
  }
  return out;
}

// ---------------- Lamp post ----------------
export function lampPost(withSnow = true) {
  const g = new THREE.Group();
  const iron = MAT.std('#1f2b26', 0.5, 0.6);
  g.add(cyl(0.16, 0.2, 0.3, iron, 0, 0.15, 0, 12));
  g.add(cyl(0.06, 0.08, 3.4, iron, 0, 1.9, 0, 10));
  g.add(cyl(0.09, 0.09, 0.08, iron, 0, 0.6, 0, 12));
  g.add(cyl(0.08, 0.08, 0.06, iron, 0, 3.5, 0, 12));
  // lantern
  const lantern = new THREE.Group();
  lantern.position.y = 3.75;
  lantern.add(cyl(0.12, 0.16, 0.06, iron, 0, -0.2, 0, 8));
  const glassM = MAT.glow('#ffd59a', 1.4);
  lantern.add(cyl(0.17, 0.12, 0.34, glassM, 0, 0.0, 0, 8));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const bar = box(0.02, 0.38, 0.02, iron, Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15);
    lantern.add(bar);
  }
  lantern.add(cyl(0.02, 0.26, 0.14, iron, 0, 0.24, 0, 8));
  lantern.add(sph(0.04, iron, 0, 0.34, 0, 8, 6));
  if (withSnow) {
    const s = M(new THREE.SphereGeometry(0.2, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), snowMaterial(), 0, 0.27, 0);
    s.scale.y = 0.45;
    lantern.add(s);
  }
  g.add(lantern);
  // decorative bracket with banner
  const arm = box(0.5, 0.04, 0.04, iron, 0.25, 3.0, 0);
  g.add(arm);
  return g;
}

// ---------------- Bench ----------------
export function bench() {
  const g = new THREE.Group();
  const iron = MAT.std('#26302b', 0.5, 0.5);
  const wood = MAT.wood('#8a5a34');
  for (const s of [-0.75, 0.75]) {
    g.add(box(0.06, 0.45, 0.5, iron, s, 0.22, 0));
    g.add(box(0.06, 0.55, 0.06, iron, s, 0.72, -0.22));
  }
  for (let i = 0; i < 3; i++) g.add(box(1.7, 0.04, 0.12, wood, 0, 0.46, -0.16 + i * 0.15));
  for (let i = 0; i < 2; i++) g.add(box(1.7, 0.1, 0.03, wood, 0, 0.7 + i * 0.16, -0.23));
  const s = M(snowCap(1.68, 0.44, 0.09), snowMaterial(), 0, 0.53, 0);
  g.add(s);
  g.add(M(snowCap(1.66, 0.06, 0.05), snowMaterial(), 0, 0.98, -0.23));
  return g;
}

// ---------------- Mailbox ----------------
export function mailbox(color = '#2a5ca8') {
  const g = new THREE.Group();
  g.add(box(0.08, 1.05, 0.08, MAT.wood('#6b4a30'), 0, 0.52, 0));
  const body = new THREE.Group();
  body.position.y = 1.15;
  const p = MAT.paint(color);
  body.add(box(0.26, 0.16, 0.48, p, 0, 0, 0));
  const top = M(new THREE.CylinderGeometry(0.13, 0.13, 0.48, 16, 1, false, 0, Math.PI), p, 0, 0.08, 0, Math.PI / 2, 0, Math.PI / 2);
  body.add(top);
  body.add(box(0.02, 0.18, 0.06, MAT.paint('#d6302b'), 0.14, 0.12, -0.1));
  body.add(M(snowCap(0.24, 0.46, 0.08), snowMaterial(), 0, 0.2, 0));
  g.add(body);
  return g;
}

// ---------------- Fire hydrant ----------------
export function hydrant() {
  const g = new THREE.Group();
  const red = MAT.paint('#c8342b');
  g.add(cyl(0.15, 0.17, 0.08, red, 0, 0.04, 0, 14));
  g.add(cyl(0.12, 0.12, 0.5, red, 0, 0.33, 0, 14));
  g.add(sph(0.13, red, 0, 0.6, 0, 14, 10));
  g.add(cyl(0.04, 0.04, 0.06, MAT.paint('#e6c34a'), 0, 0.74, 0, 8));
  for (const s of [-1, 1]) {
    const n = cyl(0.05, 0.05, 0.12, red, s * 0.15, 0.42, 0, 10);
    n.rotation.z = Math.PI / 2;
    g.add(n);
  }
  const cap = M(new THREE.SphereGeometry(0.14, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), snowMaterial(), 0, 0.66, 0);
  cap.scale.y = 0.5;
  g.add(cap);
  return g;
}

// ---------------- Picket fence segment (length L along x) ----------------
export function fence(L = 4, color = '#f2efe8') {
  const g = new THREE.Group();
  const w = MAT.std(color, 0.75);
  const n = Math.round(L / 0.22);
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + (i / n) * L;
    const p = box(0.08, 0.85, 0.035, w, x, 0.42, 0);
    g.add(p);
    const tip = M(new THREE.ConeGeometry(0.057, 0.08, 4), w, x, 0.89, 0, 0, Math.PI / 4, 0);
    g.add(tip);
    // snow puffs on tips
    if (i % 2 === 0) g.add(sph(0.045, snowMaterial(), x, 0.93, 0, 8, 6));
  }
  for (const y of [0.25, 0.65]) g.add(box(L, 0.06, 0.03, w, 0, y, -0.03));
  g.add(M(snowCap(L, 0.06, 0.05), snowMaterial(), 0, 0.68, -0.03));
  return g;
}

// ---------------- Bush with snow ----------------
export function bush(seed = 1, s = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const leaf = MAT.std('#2f5233', 0.9);
  for (let i = 0; i < 6; i++) {
    const b = sph(0.28 + r() * 0.12, leaf, (r() - 0.5) * 0.6, 0.22 + r() * 0.12, (r() - 0.5) * 0.4, 12, 10);
    g.add(b);
  }
  const cap = M(new THREE.SphereGeometry(0.55, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), snowMaterial(), 0, 0.3, 0);
  cap.scale.set(1, 0.5, 0.8);
  g.add(cap);
  g.scale.setScalar(s);
  return g;
}

// ---------------- Cute parked car with snow on top ----------------
export function car(color = '#c94a3a', seed = 1) {
  const g = new THREE.Group();
  const paint = MAT.paint(color);
  const chrome = MAT.metal('#d0d4da', 0.2);
  const tire = MAT.rubber();
  const dglass = MAT.darkGlass();
  g.add(rbox(1.8, 0.62, 3.9, 0.22, paint, 0, 0.62, 0));
  g.add(rbox(1.6, 0.55, 2.1, 0.2, paint, 0, 1.18, -0.2));
  // windows
  g.add(rbox(1.62, 0.42, 1.95, 0.14, dglass, 0, 1.2, -0.2));
  // bumpers
  g.add(rbox(1.84, 0.18, 0.2, 0.07, chrome, 0, 0.42, 1.95));
  g.add(rbox(1.84, 0.18, 0.2, 0.07, chrome, 0, 0.42, -1.95));
  // lights
  for (const s of [-0.62, 0.62]) {
    g.add(M(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 16), MAT.glow('#fff3cf', 1.2), s, 0.7, 1.95, Math.PI / 2, 0, 0));
    g.add(box(0.3, 0.1, 0.05, MAT.glow('#ff3b30', 0.9), s, 0.72, -1.95));
  }
  for (const sx of [-0.88, 0.88])
    for (const sz of [-1.25, 1.25]) {
      const w = M(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 18), tire, sx, 0.34, sz, 0, 0, Math.PI / 2);
      g.add(w);
      g.add(M(new THREE.CylinderGeometry(0.18, 0.18, 0.25, 12), chrome, sx, 0.34, sz, 0, 0, Math.PI / 2));
    }
  // snow blanket
  g.add(M(snowCap(1.5, 1.9, 0.22), snowMaterial(), 0, 1.5, -0.2));
  g.add(M(snowCap(1.65, 1.0, 0.14), snowMaterial(), 0, 0.98, 1.3));
  g.add(M(snowCap(1.65, 0.6, 0.12), snowMaterial(), 0, 0.98, -1.6));
  return g;
}

// ---------------- Snowman ----------------
export function snowman(seed = 1) {
  const r = rng(seed);
  const g = new THREE.Group();
  const sm = snowMaterial();
  const parts = [];
  const b1 = sph(0.5, sm, 0, 0.45, 0, 24, 18);
  b1.scale.y = 0.92;
  const b2 = sph(0.36, sm, 0, 1.12, 0, 22, 16);
  const b3 = sph(0.26, sm, 0, 1.6, 0, 22, 16);
  g.add(b1, b2, b3);
  parts.push(b1, b2, b3);
  const coal = MAT.std('#1a1a1a', 0.6);
  for (const s of [-1, 1]) g.add(sph(0.035, coal, s * 0.09, 1.66, 0.23, 8, 6));
  for (let i = 0; i < 5; i++) {
    const a = -0.6 + i * 0.3;
    g.add(sph(0.022, coal, Math.sin(a) * 0.13, 1.5 - Math.cos(a) * 0.02 + Math.abs(a) * 0.05, 0.22, 6, 5));
  }
  for (let i = 0; i < 3; i++) g.add(sph(0.035, coal, 0, 1.0 + i * 0.14, 0.34, 8, 6));
  const nose = M(new THREE.ConeGeometry(0.05, 0.3, 12), MAT.std('#f08a24', 0.5), 0, 1.6, 0.36, Math.PI / 2, 0, 0);
  g.add(nose);
  // stick arms
  const stick = MAT.std('#5a3a22', 0.9);
  for (const s of [-1, 1]) {
    const arm = cyl(0.018, 0.025, 0.75, stick, s * 0.55, 1.28, 0, 6);
    arm.rotation.z = s * -1.0;
    g.add(arm);
    const tw = cyl(0.012, 0.015, 0.2, stick, s * 0.78, 1.5, 0, 5);
    tw.rotation.z = s * -0.3;
    g.add(tw);
  }
  // accessories
  const hatKind = Math.floor(r() * 3);
  const colors = ['#d6302b', '#2a5ca8', '#2f8a4a', '#f2b43a', '#8a4fd1'];
  const col = colors[Math.floor(r() * colors.length)];
  if (hatKind === 0) {
    g.add(cyl(0.18, 0.18, 0.3, MAT.std('#1d1d22', 0.5), 0, 1.98, 0, 18));
    g.add(cyl(0.28, 0.28, 0.03, MAT.std('#1d1d22', 0.5), 0, 1.84, 0, 18));
    g.add(cyl(0.185, 0.185, 0.06, MAT.std(col, 0.6), 0, 1.88, 0, 18));
  } else if (hatKind === 1) {
    const b = M(new THREE.SphereGeometry(0.25, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), MAT.std(col, 0.9), 0, 1.72, 0);
    g.add(b);
    g.add(sph(0.08, MAT.std('#ffffff', 0.9), 0, 1.98, 0, 10, 8));
  } else {
    const bucket = cyl(0.17, 0.21, 0.25, MAT.metal('#8a9aa8', 0.4), 0, 1.92, 0, 16);
    bucket.rotation.z = 0.2;
    g.add(bucket);
  }
  const sc = M(new THREE.TorusGeometry(0.27, 0.06, 8, 20), MAT.std(colors[(colors.indexOf(col) + 2) % colors.length], 0.95), 0, 1.38, 0, Math.PI / 2, 0, 0);
  g.add(sc);
  g.add(box(0.1, 0.3, 0.04, sc.material, 0.15, 1.22, 0.26));
  g.userData.parts = parts;
  return g;
}

// ---------------- Sign board on posts ----------------
export function signBoard(text, opts = {}) {
  const { w = 3, h = 0.8, post = 1.4, bg = '#2b4c6f', fg = '#fff', border = '#f2c14e', sub = null, postColor = '#5a3a22' } = opts;
  const g = new THREE.Group();
  const tex = signTex(text, { bg, fg, border, sub, w: 1024, h: Math.round((1024 * h) / w) });
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
  const back = MAT.std('#3a2a1e', 0.8);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), [back, back, back, back, face, back]);
  panel.position.y = post + h / 2;
  panel.castShadow = true;
  g.add(panel);
  if (post > 0)
    for (const s of [-1, 1]) g.add(box(0.1, post + h * 0.6, 0.1, MAT.wood(postColor), s * (w / 2 - 0.25), (post + h * 0.6) / 2, -0.06));
  g.add(M(snowCap(w, 0.1, 0.07), snowMaterial(), 0, post + h + 0.02, 0));
  return g;
}

// Flat sign panel (for building facades), text on front
export function facadeSign(text, w, h, opts = {}) {
  const tex = signTex(text, { w: 1024, h: Math.max(128, Math.round((1024 * h) / w)), size: opts.size || Math.round(((1024 * h) / w) * 0.62), ...opts });
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: opts.glow ?? 0.25 });
  const back = MAT.std('#2a2a2a', 0.8);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), [back, back, back, back, face, back]);
  m.castShadow = true;
  return m;
}

// String of fairy lights between points (returns group)
const FAIRY = ['#ff4a3d', '#ffd23f', '#3ddc84', '#3da9ff', '#ff7ad9', '#fff1c4'];
export function fairyString(a, b, n, sag = 0.25, seed = 0) {
  const g = new THREE.Group();
  const wire = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    wire.push(p);
    if (i > 0 && i < n) {
      const bulb = new THREE.Mesh(BULB, MAT.fairy(FAIRY[(i + seed) % FAIRY.length]));
      bulb.position.copy(p);
      bulb.position.y -= 0.05;
      g.add(bulb);
    }
  }
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), n * 2, 0.008, 4), MAT.std('#1a2a1a', 0.6));
  g.add(tube);
  return g;
}
const BULB = new THREE.SphereGeometry(0.045, 8, 6);
BULB.scale(1, 1.4, 1);

// Snow drift mound geometry (unit) for instancing
export function driftGeo() {
  const g = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const n = 1 + Math.sin(x * 5) * Math.sin(z * 4) * 0.08;
    p.setXYZ(i, x * n, y * (0.85 + Math.sin(x * 3 + z * 2) * 0.1), z * n);
  }
  g.computeVertexNormals();
  return g;
}

// Swing set
export function swings() {
  const g = new THREE.Group();
  const m = MAT.paint('#d6302b');
  for (const s of [-1.6, 1.6]) {
    for (const d of [-0.6, 0.6]) {
      const leg = cyl(0.05, 0.05, 2.5, m, s, 1.2, d * 0.7, 8);
      leg.rotation.x = d > 0 ? -0.28 : 0.28;
      g.add(leg);
    }
  }
  const top = cyl(0.06, 0.06, 3.4, m, 0, 2.38, 0, 8);
  top.rotation.z = Math.PI / 2;
  g.add(top);
  g.add(M(snowCap(3.3, 0.1, 0.06), snowMaterial(), 0, 2.45, 0));
  for (const s of [-0.7, 0.7]) {
    for (const d of [-0.18, 0.18]) g.add(cyl(0.008, 0.008, 1.8, MAT.metal('#888', 0.4), s + d, 1.48, 0, 4));
    g.add(box(0.5, 0.05, 0.2, MAT.rubber(), s, 0.58, 0));
    g.add(M(snowCap(0.48, 0.18, 0.05), snowMaterial(), s, 0.62, 0));
  }
  return g;
}

// Rink boards along a rectangle (with a gap on the south side)
export function rinkBoards(x0, x1, z0, z1) {
  const g = new THREE.Group();
  const white = MAT.std('#f4f4f2', 0.6);
  const blue = MAT.paint('#2a6fd1');
  const yellow = MAT.paint('#f2c14e');
  const seg = (ax, az, bx, bz) => {
    const L = Math.hypot(bx - ax, bz - az);
    const b = new THREE.Group();
    b.add(box(L, 0.9, 0.08, white, 0, 0.45, 0));
    b.add(box(L, 0.08, 0.12, blue, 0, 0.92, 0));
    b.add(box(L, 0.12, 0.085, yellow, 0, 0.12, 0));
    b.add(M(snowCap(L, 0.12, 0.05), snowMaterial(), 0, 0.98, 0));
    b.position.set((ax + bx) / 2, -0.3, (az + bz) / 2);
    b.rotation.y = -Math.atan2(bz - az, bx - ax);
    g.add(b);
  };
  const m = 0.15;
  seg(x0 - m, z0 - m, x1 + m, z0 - m);
  seg(x0 - m, z0 - m, x0 - m, z1 + m);
  seg(x1 + m, z0 - m, x1 + m, z1 + m);
  const gap = 2.2;
  const cx = (x0 + x1) / 2;
  seg(x0 - m, z1 + m, cx - gap, z1 + m);
  seg(cx + gap, z1 + m, x1 + m, z1 + m);
  return g;
}

// Traffic cone
export function cone() {
  const g = new THREE.Group();
  g.add(box(0.36, 0.04, 0.36, MAT.plastic('#222'), 0, 0.02, 0));
  g.add(M(new THREE.ConeGeometry(0.14, 0.6, 16, 1, true), MAT.plastic('#ff6a13'), 0, 0.32, 0));
  g.add(M(new THREE.CylinderGeometry(0.085, 0.11, 0.1, 16, 1, true), MAT.std('#f4f4f4', 0.3), 0, 0.3, 0));
  return g;
}

// Salt bag stack
export function saltBags() {
  const g = new THREE.Group();
  const m = MAT.std('#e8e1d0', 0.95);
  const m2 = MAT.std('#2a6fd1', 0.8);
  let k = 0;
  for (let l = 0; l < 3; l++)
    for (let i = 0; i < 3 - l; i++) {
      const b = rbox(0.5, 0.18, 0.8, 0.08, k++ % 3 === 0 ? m2 : m, (i - (2 - l) / 2) * 0.52, 0.09 + l * 0.18, 0);
      g.add(b);
    }
  return g;
}

// Shopping cart (simplified wireframe-ish)
export function cart() {
  const g = new THREE.Group();
  const met = MAT.metal('#c8ccd2', 0.35);
  const red = MAT.plastic('#d6302b');
  g.add(box(0.55, 0.02, 0.85, met, 0, 0.55, 0));
  for (const s of [-1, 1]) g.add(box(0.02, 0.4, 0.85, met, s * 0.27, 0.75, 0));
  g.add(box(0.55, 0.4, 0.02, met, 0, 0.75, 0.42));
  g.add(box(0.55, 0.4, 0.02, met, 0, 0.75, -0.42));
  g.add(box(0.6, 0.05, 0.05, red, 0, 1.0, -0.5));
  for (const sx of [-0.22, 0.22])
    for (const sz of [-0.35, 0.35]) {
      const w = cyl(0.05, 0.05, 0.03, MAT.rubber(), sx, 0.05, sz, 10);
      w.rotation.z = Math.PI / 2;
      g.add(w);
    }
  for (const s of [-1, 1]) g.add(box(0.02, 0.5, 0.02, met, s * 0.22, 0.3, 0.3));
  g.add(M(snowCap(0.5, 0.8, 0.08), snowMaterial(), 0, 0.97, 0));
  return g;
}
