// Small modelling helpers + shared world materials.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as TX from './tex.js';
import { snowMaterial } from './snow.js';

// Box with UVs scaled to real-world size (so textures keep constant density).
export function boxGeo(w, h, d, uvScale = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (uvScale) {
    const uv = g.attributes.uv;
    const dims = [
      [d, h],
      [d, h],
      [w, d],
      [w, d],
      [w, h],
      [w, h],
    ];
    for (let f = 0; f < 6; f++)
      for (let v = 0; v < 4; v++) {
        const i = f * 4 + v;
        uv.setXY(i, uv.getX(i) * dims[f][0] * uvScale, uv.getY(i) * dims[f][1] * uvScale);
      }
  }
  return g;
}

export function M(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
export const box = (w, h, d, mat, x, y, z, uv = 0) => M(boxGeo(w, h, d, uv), mat, x, y, z);
export const rbox = (w, h, d, r, mat, x, y, z) => M(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)), mat, x, y, z);
export const cyl = (rt, rb, h, mat, x, y, z, seg = 20) => M(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z);
export const sph = (r, mat, x, y, z, ws = 20, hs = 14) => M(new THREE.SphereGeometry(r, ws, hs), mat, x, y, z);

const cache = new Map();
function c(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

// ------- Materials -------
export const MAT = {
  snow: () => snowMaterial(),
  std: (color, rough = 0.7, metal = 0) =>
    c(`std${color}${rough}${metal}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })),
  paint: (color) => c(`paint${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.2, metalness: 0.1 })),
  plastic: (color) => c(`plast${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 0.3 })),
  metal: (color = '#b8bcc4', rough = 0.3) => c(`metal${color}${rough}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.95 })),
  rubber: () => c('rubber', () => new THREE.MeshStandardMaterial({ color: '#1d1d20', roughness: 0.85 })),
  glow: (color, intensity = 1) => c(`glow${color}${intensity}`, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) })),
  glass: () => c('glass', () => new THREE.MeshPhysicalMaterial({ color: '#9fb8c8', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.35, clearcoat: 1, depthWrite: false })),
  darkGlass: () => c('dglass', () => new THREE.MeshPhysicalMaterial({ color: '#1d2a36', roughness: 0.08, metalness: 0.5, clearcoat: 1 })),
  siding: (color) =>
    c(`siding${color}`, () => new THREE.MeshStandardMaterial({ color, map: TX.toTexture(TX.sidingTex(), { repeat: [1, 1] }), roughness: 0.8 })),
  shingle: (color) =>
    c(`shingle${color}`, () => new THREE.MeshStandardMaterial({ color, map: TX.toTexture(TX.shingleTex(), { repeat: [1, 1] }), roughness: 0.85 })),
  brick: () => c('brick', () => new THREE.MeshStandardMaterial({ map: TX.toTexture(TX.brickTex(), { repeat: [1, 1] }), roughness: 0.9 })),
  plank: (color) => c(`plank${color}`, () => new THREE.MeshStandardMaterial({ color, map: TX.toTexture(TX.woodPlankTex(), { repeat: [1, 1] }), roughness: 0.85 })),
  concrete: () => c('concrete', () => new THREE.MeshStandardMaterial({ map: TX.toTexture(TX.concreteTex(), { repeat: [1, 1] }), roughness: 0.92 })),
  stone: () => c('stone', () => new THREE.MeshStandardMaterial({ color: '#b5ada3', map: TX.toTexture(TX.cobbleTex(), { repeat: [1, 1] }), roughness: 0.95 })),
  wood: (color = '#7a5232') => c(`wood${color}`, () => new THREE.MeshStandardMaterial({ color, map: TX.toTexture(TX.woodPlankTex(), { repeat: [1, 1] }), roughness: 0.8 })),
  window: () =>
    c('window', () => {
      const t = TX.windowTex();
      return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color('#ffb56b'), emissiveIntensity: 0.3, roughness: 0.15, metalness: 0.1 });
    }),
  shopWindow: () =>
    c('shopWindow', () => {
      const cv = document.createElement('canvas');
      cv.width = 256;
      cv.height = 128;
      const x = cv.getContext('2d');
      const g = x.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, '#fff1c9');
      g.addColorStop(1, '#e8a860');
      x.fillStyle = g;
      x.fillRect(0, 0, 256, 128);
      // shelves silhouettes
      x.fillStyle = 'rgba(120,70,40,0.55)';
      for (let i = 0; i < 4; i++) x.fillRect(10 + i * 64, 60, 44, 68);
      x.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) x.fillRect(14 + i * 64, 66 + k * 15, 36, 3);
      const t = TX.toTexture(cv, { wrap: false });
      return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color('#ffcf8a'), emissiveIntensity: 0.5, roughness: 0.1 });
    }),
  fairy: (color) => c(`fairy${color}`, () => new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(color), emissiveIntensity: 0.6, roughness: 0.3 })),
};

// Merge meshes with the same material into one mesh per material (static batching).
export class Batcher {
  constructor() {
    this.groups = new Map();
  }
  add(obj) {
    obj.updateMatrixWorld(true);
    obj.traverse((m) => {
      if (!m.isMesh || m.userData.noBatch) return;
      const key = m.material.uuid + (m.castShadow ? 'c' : 'n');
      if (!this.groups.has(key)) this.groups.set(key, { mat: m.material, geos: [], cast: m.castShadow });
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!g.attributes.normal) g.computeVertexNormals();
      g.clearGroups();
      g.applyMatrix4(m.matrixWorld);
      this.groups.get(key).geos.push(g);
    });
  }
  build(parent) {
    const out = [];
    for (const { mat, geos, cast } of this.groups.values()) {
      // chunk to keep index sizes sane
      for (let i = 0; i < geos.length; i += 400) {
        const merged = mergeGeometries(geos.slice(i, i + 400), false);
        if (!merged) continue;
        merged.computeBoundingSphere();
        const mesh = new THREE.Mesh(merged, mat);
        mesh.castShadow = cast;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        parent.add(mesh);
        out.push(mesh);
      }
    }
    this.groups.clear();
    return out;
  }
}

// Gentle sag/displace helper for snow caps
export function lumpy(geo, amt = 0.03, freq = 9, seed = 1) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * freq + seed) * Math.sin(v.z * freq * 1.3 + seed * 2) * Math.sin(v.y * freq * 0.7);
    if (v.y > 0) v.y += n * amt;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Snow slab that sits on top of a surface: rounded box, slightly bulged on top.
export function snowCap(w, d, h = 0.12) {
  const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(h * 0.48, w / 2, d / 2));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    if (y > 0) {
      const ex = 1 - Math.pow(Math.abs(x) / (w / 2), 6);
      const ez = 1 - Math.pow(Math.abs(z) / (d / 2), 6);
      p.setY(i, y + h * 0.5 * Math.max(0, ex * ez) + Math.sin(x * 3.1 + z * 2.3) * h * 0.08);
    }
  }
  g.computeVertexNormals();
  return g;
}
