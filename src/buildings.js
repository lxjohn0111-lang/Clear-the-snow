// Buildings. Each builder returns { group, colliders:[[x0,x1,z0,z1]], chimneys:[Vector3], lights:[Vector3] } in local space,
// front facing +z, ground (lawn) at y = 0.
import * as THREE from 'three';
import { M, box, rbox, cyl, sph, MAT, snowCap, boxGeo } from './mk.js';
import { snowMaterial } from './snow.js';
import { fairyString, facadeSign, mailbox, bush, fence } from './props.js';
import { signTex } from './tex.js';

const snow = () => snowMaterial();

function windowUnit(w, h, opts = {}) {
  const g = new THREE.Group();
  const trim = MAT.std(opts.trim || '#f4f1ea', 0.6);
  g.add(box(w, h, 0.06, MAT.window(), 0, 0, 0));
  const t = 0.08;
  g.add(box(w + t * 2, t, 0.12, trim, 0, h / 2 + t / 2, 0.02));
  g.add(box(w + t * 2, t, 0.12, trim, 0, -h / 2 - t / 2, 0.02));
  g.add(box(t, h, 0.12, trim, -w / 2 - t / 2, 0, 0.02));
  g.add(box(t, h, 0.12, trim, w / 2 + t / 2, 0, 0.02));
  g.add(box(0.04, h, 0.08, trim, 0, 0, 0.03));
  g.add(box(w, 0.04, 0.08, trim, 0, 0, 0.03));
  // sill + snow
  g.add(box(w + 0.3, 0.06, 0.2, trim, 0, -h / 2 - 0.1, 0.08));
  g.add(M(snowCap(w + 0.26, 0.18, 0.07), snow(), 0, -h / 2 - 0.04, 0.09));
  if (opts.shutters) {
    const sm = MAT.std(opts.shutters, 0.7);
    for (const s of [-1, 1]) {
      g.add(box(w * 0.42, h + 0.1, 0.04, sm, s * (w / 2 + t + w * 0.23), 0, 0.0));
      for (let i = 0; i < 5; i++) g.add(box(w * 0.36, 0.02, 0.05, MAT.std(new THREE.Color(opts.shutters).multiplyScalar(0.75).getStyle(), 0.7), s * (w / 2 + t + w * 0.23), -h / 2 + 0.15 + i * (h / 5.5), 0.02));
    }
  }
  if (opts.box) {
    // flower box with snow
    g.add(box(w + 0.1, 0.18, 0.22, MAT.wood('#7a4a2a'), 0, -h / 2 - 0.25, 0.14));
    g.add(M(snowCap(w + 0.06, 0.2, 0.1), snow(), 0, -h / 2 - 0.15, 0.14));
  }
  return g;
}

function door(color = '#a8322b', w = 1.0, h = 2.1) {
  const g = new THREE.Group();
  const trim = MAT.std('#f4f1ea', 0.6);
  const p = MAT.paint(color);
  g.add(box(w, h, 0.08, p, 0, h / 2, 0));
  // panels
  for (const y of [0.55, 1.35]) g.add(rbox(w * 0.7, 0.55, 0.03, 0.02, MAT.paint(new THREE.Color(color).multiplyScalar(0.85).getStyle()), 0, y, 0.05));
  g.add(box(w * 0.5, 0.3, 0.02, MAT.window(), 0, 1.8, 0.05));
  g.add(sph(0.05, MAT.metal('#d8b04a', 0.25), w * 0.36, 1.05, 0.08, 10, 8));
  g.add(box(w + 0.2, 0.12, 0.14, trim, 0, h + 0.06, 0.02));
  for (const s of [-1, 1]) g.add(box(0.1, h, 0.14, trim, s * (w / 2 + 0.05), h / 2, 0.02));
  // wreath
  const wr = M(new THREE.TorusGeometry(0.22, 0.07, 10, 20), MAT.std('#2f6a3e', 0.9), 0, 1.75, 0.12);
  g.add(wr);
  g.add(sph(0.05, MAT.std('#d6302b', 0.6), 0, 1.55, 0.18, 8, 6));
  return g;
}

function gableRoof(w, d, pitchH, color, overhang = 0.4) {
  const g = new THREE.Group();
  const sm = MAT.shingle(color);
  const half = d / 2 + overhang;
  const slopeL = Math.hypot(half, pitchH);
  const ang = Math.atan2(pitchH, half);
  for (const s of [-1, 1]) {
    const slab = M(boxGeo(w + overhang * 2, 0.14, slopeL, 0.5), sm, 0, pitchH / 2, (s * half) / 2);
    slab.rotation.x = s * ang;
    g.add(slab);
    // snow layer
    const sn = M(snowCap(w + overhang * 2 - 0.05, slopeL - 0.1, 0.22), snow(), 0, pitchH / 2 + Math.cos(ang) * 0.17, (s * half) / 2 + s * Math.sin(ang) * 0.17 * -1);
    sn.rotation.x = s * ang;
    g.add(sn);
    // eave cornice of snow
    const corn = M(new THREE.CapsuleGeometry(0.11, w + overhang * 2 - 0.3, 4, 10), snow(), 0, 0.02, s * (half - 0.05));
    corn.rotation.z = Math.PI / 2;
    g.add(corn);
    // gutter
    const gut = M(new THREE.CylinderGeometry(0.06, 0.06, w + overhang * 2, 8, 1, true, 0, Math.PI), MAT.std('#e8e4dc', 0.5), 0, -0.1, s * (half + 0.02));
    gut.rotation.z = Math.PI / 2;
    g.add(gut);
  }
  // ridge cap
  g.add(box(w + overhang * 2, 0.1, 0.25, MAT.std(new THREE.Color(color).multiplyScalar(0.7).getStyle(), 0.8), 0, pitchH + 0.05, 0));
  g.add(M(new THREE.CapsuleGeometry(0.16, w + overhang * 2 - 0.3, 4, 10), snow(), 0, pitchH + 0.14, 0, 0, 0, Math.PI / 2));
  return g;
}

function gableWall(w, d, pitchH, mat) {
  const sh = new THREE.Shape();
  sh.moveTo(-d / 2, 0);
  sh.lineTo(d / 2, 0);
  sh.lineTo(0, pitchH);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false });
  // UV scaled to meters
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.5);
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const m = M(geo, mat, (s * w) / 2 - (s > 0 ? 0.2 : 0) + (s < 0 ? 0 : 0), 0, 0, 0, Math.PI / 2, 0);
    m.position.x = s > 0 ? w / 2 - 0.2 : -w / 2;
    g.add(m);
  }
  return g;
}

/** Suburban house. opts: w,d,wallH,color,roof,door,shutters,garage:{side,w}, porch, lights */
export function house(opts) {
  const { w = 10, d = 9, wallH = 3, color = '#7fa8c9', roof = '#6b4a3a', doorColor = '#a8322b', shutters = '#2f4f6f', lights = true, seed = 0, chimney = true } = opts;
  const g = new THREE.Group();
  const colliders = [[-w / 2, w / 2, -d / 2, d / 2]];
  const chimneys = [];
  const wallM = MAT.siding(color);
  // foundation
  g.add(box(w + 0.2, 0.6, d + 0.2, MAT.stone(), 0, -0.05, 0, 0.6));
  // walls
  g.add(M(boxGeo(w, wallH, d, 0.5), wallM, 0, 0.25 + wallH / 2, 0));
  // corner trims
  const trim = MAT.std('#f4f1ea', 0.6);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.14, wallH, 0.14, trim, (sx * w) / 2, 0.25 + wallH / 2, (sz * d) / 2));
  g.add(box(w + 0.1, 0.16, d + 0.1, trim, 0, 0.25 + wallH, 0));
  // roof
  const pitch = d * 0.32;
  const roofG = gableRoof(w, d, pitch, roof);
  roofG.position.y = 0.25 + wallH + 0.08;
  g.add(roofG);
  const gw = gableWall(w, d, pitch, wallM);
  gw.position.y = 0.25 + wallH + 0.08;
  g.add(gw);
  // attic round window in gables
  for (const s of [-1, 1]) {
    const aw = M(new THREE.CircleGeometry(0.35, 20), MAT.window(), s * (w / 2 + 0.01), 0.25 + wallH + pitch * 0.4, 0, 0, (s * Math.PI) / 2, 0);
    g.add(aw);
    const ring = M(new THREE.TorusGeometry(0.37, 0.05, 8, 20), trim, s * (w / 2 + 0.02), 0.25 + wallH + pitch * 0.4, 0, 0, (s * Math.PI) / 2, 0);
    g.add(ring);
  }
  // front: door + windows
  const doorX = opts.doorX ?? -w * 0.12;
  const dr = door(doorColor);
  dr.position.set(doorX, 0.25, d / 2 + 0.02);
  g.add(dr);
  // porch: steps + roof
  g.add(box(2.2, 0.25, 1.4, MAT.concrete(), doorX, 0.12, d / 2 + 0.7, 0.8));
  g.add(box(1.6, 0.14, 0.4, MAT.concrete(), doorX, -0.05, d / 2 + 1.55, 0.8));
  g.add(M(snowCap(1.5, 0.35, 0.06), snow(), doorX - 0.0, 0.04, d / 2 + 1.55));
  g.add(box(2.4, 0.12, 1.5, MAT.std('#f4f1ea', 0.6), doorX, 2.65, d / 2 + 0.7));
  g.add(M(snowCap(2.35, 1.45, 0.16), snow(), doorX, 2.75, d / 2 + 0.7));
  for (const s of [-1, 1]) g.add(cyl(0.07, 0.07, 2.4, trim, doorX + s * 1.05, 1.4, d / 2 + 1.35, 10));
  // porch light
  g.add(sph(0.09, MAT.glow('#ffd59a', 1.6), doorX + 0.75, 2.15, d / 2 + 0.1, 10, 8));
  const nWin = Math.max(1, Math.floor((w - 3) / 2.4));
  const winXs = [];
  for (let i = 0; i < nWin + 1; i++) {
    const x = -w / 2 + 1.2 + i * ((w - 2.4) / nWin);
    if (Math.abs(x - doorX) < 1.6) continue;
    winXs.push(x);
  }
  for (const x of winXs) {
    const wu = windowUnit(1.1, 1.3, { shutters, box: true });
    wu.position.set(x, 1.65, d / 2 + 0.03);
    g.add(wu);
  }
  // side + back windows
  for (const s of [-1, 1]) {
    const wu = windowUnit(1.0, 1.2, {});
    wu.position.set(s * (w / 2 + 0.03), 1.65, 0);
    wu.rotation.y = (s * Math.PI) / 2;
    g.add(wu);
  }
  for (const x of [-w / 4, w / 4]) {
    const wu = windowUnit(1.0, 1.2, {});
    wu.position.set(x, 1.65, -d / 2 - 0.03);
    wu.rotation.y = Math.PI;
    g.add(wu);
  }
  // chimney
  if (chimney) {
    const cx = w * 0.28,
      cz = -d * 0.12;
    const ch = box(0.8, pitch + 1.4, 0.8, MAT.brick(), cx, 0.25 + wallH + (pitch + 1.4) / 2 - 0.1, cz, 1.2);
    g.add(ch);
    const topY = 0.25 + wallH + pitch + 1.3;
    g.add(box(0.95, 0.12, 0.95, MAT.concrete(), cx, topY, cz, 1));
    g.add(M(snowCap(0.85, 0.85, 0.12), snow(), cx, topY + 0.1, cz));
    chimneys.push(new THREE.Vector3(cx, topY + 0.3, cz));
  }
  // fairy lights under front eave
  if (lights) {
    const y = 0.25 + wallH - 0.05;
    g.add(fairyString(new THREE.Vector3(-w / 2 - 0.3, y, d / 2 + 0.45), new THREE.Vector3(w / 2 + 0.3, y, d / 2 + 0.45), Math.round(w * 2.4), 0.18, seed));
  }
  // bushes along the front
  for (const x of winXs) {
    const b = bush(seed + x * 7, 0.9);
    b.position.set(x, 0, d / 2 + 0.6);
    g.add(b);
  }
  // garage
  if (opts.garage) {
    const gw2 = opts.garage.w || 5.5;
    const gd = opts.garage.d || 9.4;
    const side = opts.garage.side || 1;
    const gx = side * (w / 2 + gw2 / 2);
    const gz = (opts.garage.dz || 0) + (gd - d) / 2;
    const gh = 2.9;
    g.add(M(boxGeo(gw2, gh, gd, 0.5), wallM, gx, -0.3 + gh / 2 + 0.0, gz));
    g.add(box(gw2 + 0.1, 0.14, gd + 0.1, trim, gx, -0.3 + gh, gz));
    // flat-ish roof with thick snow
    g.add(box(gw2 + 0.5, 0.2, gd + 0.5, MAT.shingle(roof), gx, -0.3 + gh + 0.15, gz, 0.5));
    g.add(M(snowCap(gw2 + 0.4, gd + 0.4, 0.35), snow(), gx, -0.3 + gh + 0.32, gz));
    // garage door (panelled)
    const gdw = gw2 - 1.0;
    const doorG = new THREE.Group();
    doorG.position.set(gx, -0.3, gz + gd / 2 + 0.03);
    const pm = MAT.paint('#f2efe8');
    for (let i = 0; i < 4; i++) {
      doorG.add(box(gdw, 0.52, 0.06, pm, 0, 0.3 + i * 0.55, 0));
      for (let k = 0; k < 4; k++) doorG.add(rbox(gdw / 4 - 0.12, 0.32, 0.03, 0.02, MAT.paint('#e4e0d8'), -gdw / 2 + gdw / 8 + (k * gdw) / 4, 0.3 + i * 0.55, 0.04));
    }
    for (let k = 0; k < 4; k++) doorG.add(box(gdw / 4 - 0.16, 0.24, 0.03, MAT.window(), -gdw / 2 + gdw / 8 + (k * gdw) / 4, 0.3 + 3 * 0.55, 0.06));
    doorG.add(box(gdw + 0.3, 0.15, 0.14, trim, 0, 2.35, 0.03));
    g.add(doorG);
    g.add(sph(0.08, MAT.glow('#ffd59a', 1.5), gx, 2.6 - 0.3, gz + gd / 2 + 0.12, 10, 8));
    colliders.push([gx - gw2 / 2, gx + gw2 / 2, gz - gd / 2, gz + gd / 2]);
  }
  return { group: g, colliders, chimneys };
}

// ---------------- Café ----------------
export function cafe() {
  const g = new THREE.Group();
  const w = 12,
    d = 9.5,
    h = 4;
  const wallM = MAT.plank('#8a5a3c');
  g.add(box(w + 0.2, 0.6, d + 0.2, MAT.stone(), 0, -0.05, 0, 0.6));
  g.add(M(boxGeo(w, h, d, 0.5), wallM, 0, 0.25 + h / 2, 0));
  const roofG = gableRoof(w, d, 2.6, '#4a3a5a');
  roofG.position.y = 0.25 + h + 0.08;
  g.add(roofG);
  const gw = gableWall(w, d, 2.6, wallM);
  gw.position.y = 0.25 + h + 0.08;
  g.add(gw);
  // big shop windows
  for (const x of [-3.6, 3.6]) {
    g.add(box(3.4, 2.0, 0.08, MAT.shopWindow(), x, 1.65, d / 2 + 0.02));
    g.add(box(3.6, 0.12, 0.2, MAT.std('#3a2a1e', 0.6), x, 2.7, d / 2 + 0.05));
    g.add(box(3.6, 0.12, 0.3, MAT.std('#3a2a1e', 0.6), x, 0.6, d / 2 + 0.08));
    g.add(M(snowCap(3.5, 0.26, 0.07), snow(), x, 0.68, d / 2 + 0.08));
    g.add(box(0.08, 2.0, 0.12, MAT.std('#3a2a1e', 0.6), x, 1.65, d / 2 + 0.05));
  }
  const dr = door('#2f6a5e', 1.4, 2.4);
  dr.position.set(0, 0.25, d / 2 + 0.02);
  g.add(dr);
  // striped awning
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const x = cv.getContext('2d');
  for (let i = 0; i < 8; i++) {
    x.fillStyle = i % 2 ? '#f6f1e6' : '#c8342b';
    x.fillRect(i * 32, 0, 32, 64);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  const awM = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide });
  const aw = M(new THREE.PlaneGeometry(w - 0.6, 1.6), awM, 0, 3.25, d / 2 + 0.7, -0.95, 0, 0);
  g.add(aw);
  g.add(M(snowCap(w - 0.8, 1.3, 0.1), snow(), 0, 3.32, d / 2 + 0.72)).children;
  g.children[g.children.length - 1].rotation.x = 0.62;
  // scalloped valance
  for (let i = 0; i < 18; i++) g.add(M(new THREE.CircleGeometry(0.18, 10, Math.PI, Math.PI), awM, -w / 2 + 0.65 + i * ((w - 1.3) / 17), 2.62, d / 2 + 1.32));
  // sign
  const sign = facadeSign('BEAN THERE CAFE', 6.5, 1.0, { bg: '#2f2018', fg: '#ffe7b0', border: '#d9a441' });
  sign.position.set(0, 5.0, d / 2 + 0.15);
  g.add(sign);
  // chalkboard sandwich sign
  const cb = new THREE.Group();
  cb.position.set(2.8, 0, d / 2 + 2.2);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.85), new THREE.MeshStandardMaterial({ map: signTex('HOT COCOA', { w: 256, h: 360, size: 46, bg: '#1d2620', fg: '#f6f1e6', border: '#8a5a34', sub: '$2 ☕', subSize: 44, radius: 10 }), roughness: 0.9 }));
  board.position.set(0, 0.5, 0.1);
  board.rotation.x = -0.2;
  cb.add(board);
  cb.add(box(0.64, 0.9, 0.04, MAT.wood('#6b4a30'), 0, 0.48, 0.08));
  g.add(cb);
  // chimney
  g.add(box(0.8, 3.2, 0.8, MAT.brick(), -3, 0.25 + h + 1.2, -1.5, 1.2));
  g.add(M(snowCap(0.85, 0.85, 0.12), snow(), -3, 0.25 + h + 2.9, -1.5));
  // fairy lights
  g.add(fairyString(new THREE.Vector3(-w / 2, 4.15, d / 2 + 0.4), new THREE.Vector3(w / 2, 4.15, d / 2 + 0.4), 28, 0.25, 2));
  return { group: g, colliders: [[-w / 2, w / 2, -d / 2, d / 2]], chimneys: [new THREE.Vector3(-3, 0.25 + h + 3.1, -1.5)] };
}

// ---------------- Gas station (shop only; canopy/pumps are placed separately on the lot) ----------------
export function gasShop() {
  const g = new THREE.Group();
  const w = 14,
    d = 8,
    h = 3.6;
  g.add(box(w + 0.2, 0.6, d + 0.2, MAT.concrete(), 0, -0.05, 0, 0.5));
  g.add(M(boxGeo(w, h, d, 0.5), MAT.brick(), 0, 0.25 + h / 2, 0));
  g.add(box(w + 0.6, 0.5, d + 0.6, MAT.paint('#d23a2e'), 0, 0.25 + h + 0.25, 0));
  g.add(box(w + 0.65, 0.12, d + 0.65, MAT.paint('#f2f2f2'), 0, 0.25 + h + 0.03, 0));
  g.add(M(snowCap(w + 0.5, d + 0.5, 0.3), snow(), 0, 0.25 + h + 0.55, 0));
  g.add(box(9, 2.3, 0.08, MAT.shopWindow(), -1.5, 1.55, d / 2 + 0.02));
  for (let i = 0; i < 5; i++) g.add(box(0.08, 2.3, 0.14, MAT.std('#2a2a2a', 0.5), -6 + i * 2.25, 1.55, d / 2 + 0.05));
  const dr = door('#3a3a3a', 1.4, 2.4);
  dr.position.set(4.6, 0.25, d / 2 + 0.02);
  g.add(dr);
  const sign = facadeSign("GUS'S GAS & GO", 8, 1.2, { bg: '#d23a2e', fg: '#ffffff', border: '#f6c445', glow: 0.5 });
  sign.position.set(0, 4.8, d / 2 + 0.4);
  g.add(sign);
  // ice chest
  const ice = new THREE.Group();
  ice.position.set(-5.8, 0, d / 2 + 0.7);
  ice.add(rbox(1.6, 1.1, 0.8, 0.05, MAT.paint('#e8f2fa'), 0, 0.55, 0));
  const it = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.4), new THREE.MeshStandardMaterial({ map: signTex('ICE', { w: 512, h: 170, size: 120, bg: '#2a7fd1', border: '#ffffff' }) }));
  it.position.set(0, 0.6, 0.41);
  ice.add(it);
  ice.add(M(snowCap(1.55, 0.75, 0.12), snow(), 0, 1.12, 0));
  g.add(ice);
  g.add(fairyString(new THREE.Vector3(-w / 2 - 0.3, h + 0.15, d / 2 + 0.35), new THREE.Vector3(w / 2 + 0.3, h + 0.15, d / 2 + 0.35), 30, 0.2, 4));
  return { group: g, colliders: [[-w / 2, w / 2, -d / 2, d / 2]], chimneys: [] };
}

// Canopy over the forecourt (local origin at canopy centre on the ground, sunk level handled by caller)
export function gasCanopy(w = 11, d = 7, h = 4.6) {
  const g = new THREE.Group();
  const red = MAT.paint('#d23a2e');
  const white = MAT.paint('#f4f4f2');
  g.add(box(w, 0.25, d, white, 0, h, 0));
  g.add(box(w + 0.1, 0.7, d + 0.1, red, 0, h + 0.45, 0));
  g.add(box(w + 0.12, 0.12, d + 0.12, white, 0, h + 0.62, 0));
  g.add(M(snowCap(w, d, 0.35), snow(), 0, h + 0.85, 0));
  // under lights
  for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) g.add(box(1.6, 0.04, 0.5, MAT.glow('#f6fbff', 1.4), -w / 3 + i * (w / 3), h - 0.14, -d / 4 + k * (d / 2)));
  // sign on fascia (both long sides)
  for (const s of [-1, 1]) {
    const sg = facadeSign("GUS'S GAS", 4.5, 0.6, { bg: '#d23a2e', fg: '#ffffff', border: null, glow: 0.6 });
    sg.position.set(0, h + 0.45, s * (d / 2 + 0.08));
    if (s < 0) sg.rotation.y = Math.PI;
    g.add(sg);
  }
  // fairy lights along the edges – the cosy look from the trailer
  const y = h - 0.05;
  const corners = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ];
  for (let i = 0; i < 4; i++) {
    const a = corners[i],
      b = corners[(i + 1) % 4];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    g.add(fairyString(new THREE.Vector3(a[0], y, a[1]), new THREE.Vector3(b[0], y, b[1]), Math.round(L * 2.2), 0.3, i));
  }
  return g;
}

export function pumpIsland(len = 3.4) {
  const g = new THREE.Group();
  g.add(rbox(1.2, 0.25, len, 0.08, MAT.concrete(), 0, 0.12, 0));
  g.add(box(1.25, 0.08, len + 0.05, MAT.paint('#f2c14e'), 0, 0.03, 0));
  // bollards
  for (const s of [-1, 1]) {
    g.add(cyl(0.1, 0.1, 1.0, MAT.paint('#f2c14e'), 0, 0.6, s * (len / 2 - 0.15), 12));
    g.add(sph(0.1, MAT.paint('#f2c14e'), 0, 1.1, s * (len / 2 - 0.15), 10, 8));
  }
  // pump
  const p = new THREE.Group();
  p.position.y = 0.25;
  g.add(p);
  p.add(rbox(0.7, 1.7, 0.9, 0.08, MAT.paint('#f4f4f2'), 0, 0.85, 0));
  p.add(rbox(0.72, 0.4, 0.92, 0.06, MAT.paint('#d23a2e'), 0, 1.65, 0));
  for (const s of [-1, 1]) {
    p.add(box(0.02, 0.32, 0.5, MAT.glow('#9ff0ff', 0.8), s * 0.36, 1.2, 0));
    p.add(box(0.03, 0.25, 0.15, MAT.std('#222', 0.4), s * 0.36, 0.75, 0.25));
    const hose = M(new THREE.TorusGeometry(0.25, 0.025, 6, 14, Math.PI), MAT.rubber(), s * 0.4, 0.55, -0.15, 0, (s * Math.PI) / 2, Math.PI / 2);
    p.add(hose);
  }
  p.add(M(snowCap(0.68, 0.88, 0.1), snow(), 0, 1.86, 0));
  // canopy column
  g.add(box(0.35, 4.6, 0.35, MAT.paint('#f4f4f2'), 0, 2.3, len / 2 - 0.55));
  return g;
}

// Tall price sign
export function priceSign() {
  const g = new THREE.Group();
  g.add(box(0.3, 6, 0.3, MAT.metal('#8a8e96', 0.4), 0, 3, 0));
  const face = new THREE.MeshStandardMaterial({ map: signTex('GUS', { w: 512, h: 512, size: 200, bg: '#d23a2e', border: '#f6c445', sub: '3.99  4.29', subSize: 70 }), emissive: '#ffffff', emissiveIntensity: 0.3, roughness: 0.5 });
  face.emissiveMap = face.map;
  const b = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 0.3), [MAT.std('#222'), MAT.std('#222'), MAT.std('#222'), MAT.std('#222'), face, face]);
  b.position.y = 7;
  b.castShadow = true;
  g.add(b);
  g.add(M(snowCap(2.4, 0.3, 0.15), snow(), 0, 8.25, 0));
  return g;
}

// ---------------- Library ----------------
export function library() {
  const g = new THREE.Group();
  const w = 20,
    d = 14,
    h = 6;
  const stone = MAT.std('#d8cfc2', 0.85);
  g.add(box(w + 0.4, 0.8, d + 0.4, MAT.stone(), 0, 0.0, 0, 0.6));
  g.add(M(boxGeo(w, h, d, 0.4), MAT.brick(), 0, 0.4 + h / 2, 0));
  g.add(box(w + 0.6, 0.5, d + 0.6, stone, 0, 0.4 + h + 0.2, 0));
  g.add(M(snowCap(w + 0.4, d + 0.4, 0.35), snow(), 0, 0.4 + h + 0.5, 0));
  // portico
  const px = 8,
    pd = 3;
  g.add(box(px + 1, 0.5, pd + 1, stone, 0, 0.25, d / 2 + pd / 2));
  for (let i = 0; i < 3; i++) g.add(box(px + 1 - i * 0.0, 0.18, 0.5, stone, 0, 0.09 - i * 0.18 + 0.0, d / 2 + pd + 0.7 + i * 0.5));
  for (let i = 0; i < 5; i++) {
    const x = -px / 2 + (i * px) / 4;
    g.add(cyl(0.3, 0.34, h - 0.4, stone, x, 0.5 + (h - 0.4) / 2, d / 2 + pd - 0.3, 18));
    g.add(box(0.8, 0.2, 0.8, stone, x, h + 0.2, d / 2 + pd - 0.3));
    g.add(box(0.8, 0.2, 0.8, stone, x, 0.6, d / 2 + pd - 0.3));
  }
  g.add(box(px + 1.2, 0.6, pd + 0.6, stone, 0, h + 0.6, d / 2 + pd / 2));
  // pediment
  const sh = new THREE.Shape();
  sh.moveTo(-px / 2 - 0.6, 0);
  sh.lineTo(px / 2 + 0.6, 0);
  sh.lineTo(0, 2.2);
  sh.closePath();
  const ped = M(new THREE.ExtrudeGeometry(sh, { depth: 0.6, bevelEnabled: false }), stone, 0, h + 0.9, d / 2 + pd - 0.6);
  g.add(ped);
  const pedSnow = M(snowCap(px + 1.4, 0.7, 0.2), snow(), -2.4, h + 2.0, d / 2 + pd - 0.3);
  pedSnow.rotation.z = 0.48;
  pedSnow.scale.x = 0.62;
  g.add(pedSnow);
  const pedSnow2 = pedSnow.clone();
  pedSnow2.position.x = 2.4;
  pedSnow2.rotation.z = -0.48;
  g.add(pedSnow2);
  const sign = facadeSign('TOWN LIBRARY', 6, 0.9, { bg: '#e8dfd0', fg: '#3a2a1e', border: null, glow: 0.1 });
  sign.position.set(0, h + 0.6, d / 2 + pd + 0.32);
  g.add(sign);
  // doors + windows
  const dr = door('#5a2e22', 2.0, 3.2);
  dr.position.set(0, 0.5, d / 2 + 0.02);
  g.add(dr);
  for (const x of [-8, -5, 5, 8]) {
    const wu = windowUnit(1.6, 2.6, { trim: '#e8dfd0' });
    wu.position.set(x, 2.8, d / 2 + 0.03);
    g.add(wu);
    const arch = M(new THREE.CircleGeometry(0.8, 16, 0, Math.PI), MAT.window(), x, 4.1, d / 2 + 0.03);
    g.add(arch);
  }
  return { group: g, colliders: [[-w / 2, w / 2, -d / 2, d / 2 + pd]], chimneys: [] };
}

// ---------------- MegaMart ----------------
export function megamart() {
  const g = new THREE.Group();
  const w = 36,
    d = 20,
    h = 7;
  const panel = MAT.std('#d9d4c8', 0.8);
  g.add(box(w + 0.2, 0.6, d + 0.2, MAT.concrete(), 0, -0.05, 0, 0.5));
  g.add(M(boxGeo(w, h, d, 0.25), panel, 0, 0.25 + h / 2, 0));
  for (let i = 0; i < 18; i++) g.add(box(0.12, h, 0.1, MAT.std('#bfb8aa', 0.8), -w / 2 + i * (w / 17), 0.25 + h / 2, d / 2 + 0.02));
  g.add(box(w + 0.4, 1.5, 0.4, MAT.paint('#1f6fd1'), 0, h - 0.2, d / 2 + 0.2));
  g.add(M(snowCap(w, d, 0.4), snow(), 0, 0.25 + h + 0.2, 0));
  const sign = facadeSign('MEGAMART', 12, 2.2, { bg: '#d6302b', fg: '#ffffff', border: '#ffd23f', glow: 0.6 });
  sign.position.set(0, h + 1.2, d / 2 + 0.5);
  g.add(sign);
  // entrance
  g.add(box(10, 3.2, 0.1, MAT.shopWindow(), 0, 1.85, d / 2 + 0.05));
  g.add(box(11, 0.3, 3, MAT.paint('#1f6fd1'), 0, 3.6, d / 2 + 1.5));
  g.add(M(snowCap(10.8, 2.8, 0.2), snow(), 0, 3.85, d / 2 + 1.5));
  for (const s of [-1, 1]) g.add(cyl(0.15, 0.15, 3.5, MAT.metal(), s * 5.2, 1.85, d / 2 + 2.8, 10));
  for (const x of [-13, -9, 9, 13]) g.add(box(3, 2.2, 0.1, MAT.shopWindow(), x, 1.6, d / 2 + 0.05));
  g.add(fairyString(new THREE.Vector3(-5.5, 3.45, d / 2 + 3), new THREE.Vector3(5.5, 3.45, d / 2 + 3), 26, 0.2, 1));
  return { group: g, colliders: [[-w / 2, w / 2, -d / 2, d / 2], [-5.5, 5.5, d / 2, d / 2 + 3]], chimneys: [] };
}

// ---------------- Arena ----------------
export function arena() {
  const g = new THREE.Group();
  const R = 17;
  const wall = M(new THREE.CylinderGeometry(R, R, 8, 48, 1, false), MAT.std('#c9d3de', 0.7), 0, 4, 0);
  wall.scale.z = 0.65;
  g.add(wall);
  const band = M(new THREE.CylinderGeometry(R + 0.1, R + 0.1, 1.2, 48, 1, true), MAT.glow('#3da9ff', 0.9), 0, 6.8, 0);
  band.scale.z = 0.65;
  g.add(band);
  const dome = M(new THREE.SphereGeometry(R + 0.3, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), snow(), 0, 8, 0);
  dome.scale.set(1, 0.32, 0.65);
  g.add(dome);
  const sign = facadeSign('FROSTBITE ARENA', 14, 2.4, { bg: '#16233a', fg: '#ffffff', border: '#3da9ff', glow: 0.7 });
  sign.position.set(0, 10.2, R * 0.65 - 0.5);
  sign.rotation.x = -0.12;
  g.add(sign);
  // entrance
  g.add(box(10, 4, 3, MAT.std('#16233a', 0.6), 0, 2, R * 0.65 + 0.8));
  g.add(box(8, 2.8, 0.1, MAT.shopWindow(), 0, 1.6, R * 0.65 + 2.32));
  g.add(M(snowCap(10, 3, 0.3), snow(), 0, 4.1, R * 0.65 + 0.8));
  // banners
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(2, 5), new THREE.MeshStandardMaterial({ map: signTex('GO ICICLES!', { w: 256, h: 640, size: 60, bg: '#d6302b', border: '#ffffff' }), side: THREE.DoubleSide }));
    b.position.set(s * 9, 6.5, R * 0.65 * 0.86);
    b.rotation.y = s * 0.45;
    g.add(b);
  }
  return { group: g, colliders: [[-R, R, -R * 0.65, R * 0.65 + 2.3]], chimneys: [] };
}

// ---------------- Snow Biz HQ ----------------
export function hq() {
  const g = new THREE.Group();
  const w = 18,
    d = 12,
    h = 5;
  // corrugated metal walls
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 16;
  const x = cv.getContext('2d');
  for (let i = 0; i < 128; i++) {
    const v = 150 + Math.sin((i / 128) * Math.PI * 8) * 60;
    x.fillStyle = `rgb(${v},${v},${v})`;
    x.fillRect(i, 0, 1, 16);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  const metal = new THREE.MeshStandardMaterial({ color: '#4d6a86', map: t, roughness: 0.5, metalness: 0.4 });
  g.add(box(w + 0.2, 0.6, d + 0.2, MAT.concrete(), 0, -0.05, 0, 0.5));
  g.add(M(boxGeo(w, h, d, 0.4), metal, 0, 0.25 + h / 2, 0));
  // curved roof
  const roof = M(new THREE.CylinderGeometry(d / 2 + 0.4, d / 2 + 0.4, w + 0.6, 24, 1, false, -Math.PI / 2, Math.PI), MAT.std('#3a4f63', 0.5, 0.4), 0, 0.25 + h, 0, 0, 0, Math.PI / 2);
  roof.scale.set(0.38, 1, 1);
  g.add(roof);
  const rs = M(new THREE.CylinderGeometry(d / 2 + 0.55, d / 2 + 0.55, w + 0.3, 24, 1, false, -Math.PI / 2.6, Math.PI / 1.3), snow(), 0, 0.3 + h, 0, 0, 0, Math.PI / 2);
  rs.scale.set(0.4, 1, 1);
  g.add(rs);
  // roll-up doors
  for (const dx of [-4.5, 4.5]) {
    const rd = new THREE.Group();
    rd.position.set(dx, 0.25, d / 2 + 0.03);
    for (let i = 0; i < 14; i++) rd.add(box(5.6, 0.26, 0.06, MAT.std(i % 2 ? '#e8e4dc' : '#f4f1ea', 0.6), 0, 0.15 + i * 0.27, 0));
    rd.add(box(6, 0.2, 0.2, MAT.paint('#ff7a1a'), 0, 4.0, 0.04));
    for (const s of [-1, 1]) rd.add(box(0.2, 4, 0.2, MAT.paint('#ff7a1a'), s * 2.95, 2, 0.04));
    g.add(rd);
  }
  const sign = facadeSign('SNOW BIZ HQ', 10, 1.6, { bg: '#ff7a1a', fg: '#ffffff', border: '#1d1d22', glow: 0.5 });
  sign.position.set(0, h + 1.2, d / 2 + 0.3);
  g.add(sign);
  g.add(fairyString(new THREE.Vector3(-w / 2, h + 0.2, d / 2 + 0.25), new THREE.Vector3(w / 2, h + 0.2, d / 2 + 0.25), 40, 0.3, 5));
  for (const dx of [-4.5, 4.5]) g.add(sph(0.12, MAT.glow('#ffd59a', 1.6), dx, 4.7, d / 2 + 0.3, 10, 8));
  return { group: g, colliders: [[-w / 2, w / 2, -d / 2, d / 2]], chimneys: [] };
}

// ---------------- Warming hut (park) ----------------
export function hut() {
  const g = new THREE.Group();
  const w = 4,
    d = 3.5,
    h = 2.6;
  const wall = MAT.plank('#a8693e');
  g.add(M(boxGeo(w, h, d, 0.5), wall, 0, h / 2, 0));
  const roofG = gableRoof(w, d, 1.3, '#5a3a2a', 0.3);
  roofG.position.y = h + 0.05;
  g.add(roofG);
  const gw = gableWall(w, d, 1.3, wall);
  gw.position.y = h + 0.05;
  g.add(gw);
  const dr = door('#3a5a3a', 0.9, 1.9);
  dr.position.set(0, 0, d / 2 + 0.02);
  g.add(dr);
  const sign = facadeSign('WARMING HUT', 2.4, 0.4, { bg: '#3a5a3a', fg: '#fff', border: null });
  sign.position.set(0, 2.25, d / 2 + 0.1);
  g.add(sign);
  return { group: g, colliders: [[-w / 2, w / 2, -d / 2, d / 2]], chimneys: [] };
}
