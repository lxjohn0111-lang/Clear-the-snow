// Town layout, terrain with recessed paved areas, buildings, props, colliders.
import * as THREE from 'three';
import { Batcher, M, box, MAT, boxGeo, snowCap } from './mk.js';
import { snowMaterial, snowMaterialInstanced, SnowField } from './snow.js';
import * as P from './props.js';
import * as B from './buildings.js';
import { JOBS, SNOWMAN_SPOTS } from './data.js';
import * as TX from './tex.js';
import { Character, mat as cmat } from './characters.js';

export const SINK = 0.3;
export const BOUNDS = { x0: -122, x1: 150, z0: -72, z1: 74 };

const ROADS = [
  [-180, 210, -5, 5, 'roadX'],
  [16, 26, -140, -5, 'roadZ'],
  [16, 26, 5, 140, 'roadZ'],
];
const WALKS = [
  [-180, 16, -7.5, -5],
  [26, 210, -7.5, -5],
  [-180, 16, 5, 7.5],
  [26, 210, 5, 7.5],
  [13.5, 16, -140, -7.5],
  [26, 28.5, -140, -7.5],
  [13.5, 16, 7.5, 140],
  [26, 28.5, 7.5, 140],
  // paths & aprons
  [-23.1, -21.9, -14.75, -7.5],
  [-43.3, -42.1, -15.3, -7.5],
  [-64.05, -62.85, -16.3, -7.5],
  [-1.2, 1.2, -26, -7.5],
  [-24, -10, 20.5, 22],
  [32, 68, 29.5, 34],
  [86, 130, 39.5, 42.6],
  [-95, -73, 7.5, 14],
  [-85.3, -84.1, -16.6, -7.5],
  [63.4, 64.6, -17.8, -7.5],
  [79.4, 80.6, -17.3, -7.5],
  [-62.6, -61.4, 7.5, 16.3],
  [1.4, 2.6, 7.5, 16.3],
  [76.4, 77.6, 7.5, 16.3],
];

export class World {
  constructor(scene) {
    this.scene = scene;
    this.colliders = []; // [x0,x1,z0,z1]
    this.circles = []; // [x,z,r]
    this.holes = [];
    this.lots = [];
    this.chimneys = [];
    this.lampPositions = [];
    this.snowmanSpots = [];
    this.clients = {};
    this.hill = { x: 0, z: -56, r: 11, h: 3.6 };
  }

  build() {
    const scene = this.scene;
    this.root = new THREE.Group();
    scene.add(this.root);
    for (const r of ROADS) this.holes.push({ r: r.slice(0, 4), kind: r[4] });
    for (const r of WALKS) this.holes.push({ r, kind: 'walk' });
    for (const j of JOBS) this.holes.push({ r: j.rect, kind: 'lot', job: j });
    this._terrain();
    this._groundSurfaces();
    this._buildings();
    this._props();
    this._trees();
    this._lots();
    this._backdrop();
  }

  // ---------- queries ----------
  inHole(x, z, pad = 0) {
    for (const h of this.holes) {
      const r = h.r;
      if (x >= r[0] - pad && x <= r[1] + pad && z >= r[2] - pad && z <= r[3] + pad) return h;
    }
    return null;
  }
  hillHeight(x, z) {
    const h = this.hill;
    const d = Math.hypot(x - h.x, z - h.z);
    if (d >= h.r) return 0;
    const t = d / h.r;
    return h.h * Math.pow(Math.cos((t * Math.PI) / 2), 2);
  }
  baseHeight(x, z) {
    if (this.inHole(x, z)) return -SINK;
    return this.hillHeight(x, z);
  }
  surfaceHeight(x, z, sinkFactor = 0.55) {
    const h = this.inHole(x, z);
    if (!h) return this.hillHeight(x, z);
    let y = -SINK;
    if (h.kind === 'lot' && h.lot) y += h.lot.field.sampleDepth(x, z) * sinkFactor;
    return y;
  }
  lotAt(x, z, pad = 0) {
    for (const l of this.lots) if (l.field.contains(x, z, pad)) return l;
    return null;
  }
  blocked(x, z, r = 0.3) {
    for (const c of this.colliders) if (x > c[0] - r && x < c[1] + r && z > c[2] - r && z < c[3] + r) return true;
    for (const c of this.circles) if (Math.hypot(x - c[0], z - c[1]) < c[2] + r) return true;
    return false;
  }
  // Push a position (Vector3, xz) out of colliders. Returns true if it collided.
  collide(p, r) {
    let hit = false;
    for (const c of this.colliders) {
      if (p.x > c[0] - r && p.x < c[1] + r && p.z > c[2] - r && p.z < c[3] + r) {
        const dl = p.x - (c[0] - r),
          dr = c[1] + r - p.x,
          dn = p.z - (c[2] - r),
          ds = c[3] + r - p.z;
        const m = Math.min(dl, dr, dn, ds);
        if (m === dl) p.x = c[0] - r;
        else if (m === dr) p.x = c[1] + r;
        else if (m === dn) p.z = c[2] - r;
        else p.z = c[3] + r;
        hit = true;
      }
    }
    for (const c of this.circles) {
      const dx = p.x - c[0],
        dz = p.z - c[1];
      const d = Math.hypot(dx, dz);
      if (d < c[2] + r && d > 1e-4) {
        p.x = c[0] + (dx / d) * (c[2] + r);
        p.z = c[1] + (dz / d) * (c[2] + r);
        hit = true;
      }
    }
    p.x = Math.min(BOUNDS.x1, Math.max(BOUNDS.x0, p.x));
    p.z = Math.min(BOUNDS.z1, Math.max(BOUNDS.z0, p.z));
    return hit;
  }

  // ---------- terrain: lawn blanket with rectangular recesses ----------
  _terrain() {
    const ext = [-420, 450, -420, 420];
    const xs = new Set([ext[0], ext[1]]),
      zs = new Set([ext[2], ext[3]]);
    for (const h of this.holes) {
      xs.add(h.r[0]);
      xs.add(h.r[1]);
      zs.add(h.r[2]);
      zs.add(h.r[3]);
    }
    // extra subdivisions so big lawn quads aren't huge (better shading / fog)
    for (let x = -400; x <= 440; x += 40) xs.add(x);
    for (let z = -400; z <= 400; z += 40) zs.add(z);
    const X = [...xs].sort((a, b) => a - b),
      Z = [...zs].sort((a, b) => a - b);
    const nx = X.length - 1,
      nz = Z.length - 1;
    const isHole = new Uint8Array(nx * nz);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const cx = (X[i] + X[i + 1]) / 2,
          cz = (Z[j] + Z[j + 1]) / 2;
        isHole[j * nx + i] = this.inHole(cx, cz) ? 1 : 0;
      }
    const pos = [],
      nrm = [],
      uv = [];
    const quad = (a, b, c, d, n) => {
      for (const v of [a, b, c, a, c, d]) {
        pos.push(v[0], v[1], v[2]);
        nrm.push(n[0], n[1], n[2]);
        uv.push(v[0] * 0.25, v[2] * 0.25 + v[1] * 0.25);
      }
    };
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        if (isHole[j * nx + i]) continue;
        const x0 = X[i],
          x1 = X[i + 1],
          z0 = Z[j],
          z1 = Z[j + 1];
        quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, 1, 0]);
        const nb = (ii, jj) => ii >= 0 && jj >= 0 && ii < nx && jj < nz && isHole[jj * nx + ii];
        const y0 = -SINK - 0.01;
        if (nb(i - 1, j)) quad([x0, y0, z1], [x0, 0, z1], [x0, 0, z0], [x0, y0, z0], [-1, 0, 0]);
        if (nb(i + 1, j)) quad([x1, y0, z0], [x1, 0, z0], [x1, 0, z1], [x1, y0, z1], [1, 0, 0]);
        if (nb(i, j - 1)) quad([x0, y0, z0], [x0, 0, z0], [x1, 0, z0], [x1, y0, z0], [0, 0, -1]);
        if (nb(i, j + 1)) quad([x1, y0, z1], [x1, 0, z1], [x0, 0, z1], [x0, y0, z1], [0, 0, 1]);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const lawn = new THREE.Mesh(g, snowMaterial());
    lawn.receiveShadow = true;
    this.root.add(lawn);
    // rounded lip along recess edges: a soft capsule of snow so edges don't look razor sharp
    // (only along walks/roads where the player sees them most)
    // base plane under everything
    const base = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), MAT.std('#2a2d33', 1));
    base.rotation.x = -Math.PI / 2;
    base.position.y = -SINK - 0.02;
    this.root.add(base);
    // sledding hill
    const hg = new THREE.PlaneGeometry(this.hill.r * 2.2, this.hill.r * 2.2, 60, 60);
    hg.rotateX(-Math.PI / 2);
    const hp = hg.attributes.position;
    for (let i = 0; i < hp.count; i++) {
      const x = hp.getX(i) + this.hill.x,
        z = hp.getZ(i) + this.hill.z;
      const h = this.hillHeight(x, z);
      hp.setY(i, h > 0 ? h + 0.004 : -0.05);
    }
    hg.computeVertexNormals();
    const hill = new THREE.Mesh(hg, snowMaterial());
    hill.position.set(this.hill.x, 0, this.hill.z);
    hill.receiveShadow = true;
    hill.castShadow = true;
    this.root.add(hill);
  }

  _groundSurfaces() {
    const groups = {};
    const add = (kind, r, y) => {
      (groups[kind] = groups[kind] || []).push([r, y]);
    };
    for (const h of this.holes) {
      if (h.kind === 'lot') continue;
      if (h.kind === 'roadX' || h.kind === 'roadZ') add(h.kind, h.r, -SINK);
      else add('walk', h.r, -SINK + 0.002);
    }
    const mats = {
      roadX: new THREE.MeshStandardMaterial({ map: TX.toTexture(TX.roadTex(), { repeat: [1, 1] }), roughness: 0.75 }),
      roadZ: new THREE.MeshStandardMaterial({ map: TX.toTexture(TX.roadTex(), { repeat: [1, 1] }), roughness: 0.75 }),
      walk: new THREE.MeshStandardMaterial({ map: TX.toTexture(TX.concreteTex(), { repeat: [1, 1] }), roughness: 0.9 }),
    };
    for (const kind of Object.keys(groups)) {
      const geos = [];
      for (const [r, y] of groups[kind]) {
        const w = r[1] - r[0],
          d = r[3] - r[2];
        const g = new THREE.PlaneGeometry(w, d);
        g.rotateX(-Math.PI / 2);
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
          if (kind === 'roadX') uv.setXY(i, (uv.getX(i) * w) / 10, uv.getY(i));
          else if (kind === 'roadZ') uv.setXY(i, uv.getY(i) * (d / 10), uv.getX(i));
          else uv.setXY(i, (uv.getX(i) * w) / 2.5, (uv.getY(i) * d) / 2.5);
        }
        if (kind === 'roadZ') {
          // rotate uv so the centre line runs along z
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i));
        }
        g.translate((r[0] + r[1]) / 2, y, (r[2] + r[3]) / 2);
        geos.push(g);
      }
      const merged = mergeGeos(geos);
      const m = new THREE.Mesh(merged, mats[kind]);
      m.receiveShadow = true;
      if (kind === 'walk') {
        m.material.polygonOffset = true;
        m.material.polygonOffsetFactor = -1;
      }
      this.root.add(m);
    }
    // snowbanks along plowed roads (outside the Main Street contract zone)
    const banks = [];
    const r = TX.rng(77);
    const addBank = (x, z, sx, sz) => banks.push({ x, z, sx, sz, rot: r() * 6 });
    for (let x = 12; x < 150; x += 2.2) {
      if (x > 14 && x < 28) continue;
      for (const z of [-4.75, 4.75]) if (r() > 0.18) addBank(x + r(), z, 1.4 + r() * 0.6, 0.55 + r() * 0.2);
    }
    for (let x = -120; x < -63; x += 2.2) for (const z of [-4.75, 4.75]) if (r() > 0.3) addBank(x + r(), z, 1.4 + r() * 0.6, 0.55 + r() * 0.2);
    for (let z = -70; z < 72; z += 2.2) {
      if (Math.abs(z) < 8) continue;
      for (const x of [16.25, 25.75]) if (r() > 0.18) addBank(x, z + r(), 0.55 + r() * 0.2, 1.4 + r() * 0.6);
    }
    const dg = P.driftGeo();
    const im = new THREE.InstancedMesh(dg, snowMaterialInstanced(), banks.length);
    const d = new THREE.Object3D();
    banks.forEach((b, i) => {
      d.position.set(b.x, -SINK, b.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(b.sx, 0.45 + r() * 0.15, b.sz);
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
    });
    im.receiveShadow = true;
    this.root.add(im);
  }

  _buildings() {
    const batch = new Batcher();
    const place = (res, x, z, rotY = 0, y = 0) => {
      const g = res.group;
      g.position.set(x, y, z);
      g.rotation.y = rotY;
      batch.add(g);
      const c = Math.cos(rotY),
        s = Math.sin(rotY);
      for (const col of res.colliders) {
        // rotate rect corners (only multiples of 90deg used)
        const pts = [
          [col[0], col[2]],
          [col[1], col[3]],
        ].map(([px, pz]) => [x + px * c + pz * s, z - px * s + pz * c]);
        this.colliders.push([Math.min(pts[0][0], pts[1][0]), Math.max(pts[0][0], pts[1][0]), Math.min(pts[0][1], pts[1][1]), Math.max(pts[0][1], pts[1][1])]);
      }
      for (const ch of res.chimneys || []) {
        const v = ch.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY).add(new THREE.Vector3(x, y, z));
        this.chimneys.push(v);
      }
    };
    // north side (facing +z)
    place(B.house({ w: 10, d: 9, color: '#e8d7b8', roof: '#5a3a4a', doorColor: '#2f6a5e', shutters: '#7a3a4a', garage: { side: 1, w: 5.5 }, seed: 1 }), -62.25, -22.5);
    place(B.house({ w: 10, d: 9, color: '#9fc4d8', roof: '#4a4a5a', doorColor: '#c8342b', shutters: '#2f4f6f', garage: { side: 1, w: 5.0 }, seed: 2 }), -41.5, -21.5);
    place(B.house({ w: 9, d: 9, color: '#c9d8a8', roof: '#3a3a3a', doorColor: '#f2c14e', shutters: '#3a5a2a', doorX: 0, seed: 3 }), -22.5, -21);
    place(B.house({ w: 11, d: 9, color: '#e8b8a8', roof: '#4a3a3a', doorColor: '#2f4f6f', shutters: '#ffffff', doorX: -0.8, seed: 4 }), -84, -22);
    place(B.house({ w: 10, d: 9, color: '#f2e6c8', roof: '#3a4a5a', doorColor: '#8a3a2a', shutters: '#3a5a7a', doorX: 0, seed: 5 }), 64, -22.5);
    place(B.house({ w: 11, d: 9, color: '#b8c8e8', roof: '#5a4a3a', doorColor: '#2f6a3e', shutters: '#ffffff', doorX: 0, garage: { side: -1, w: 5 }, seed: 6 }), 80, -22);
    // south side (facing -z)
    place(B.hq(), -84, 20, Math.PI);
    place(B.house({ w: 10, d: 9, color: '#f2c8a8', roof: '#3a3a4a', doorColor: '#2f4f6f', shutters: '#5a3a2a', doorX: 0, seed: 7 }), -62, 21, Math.PI);
    place(B.cafe(), -47.5, 20, Math.PI);
    place(B.gasShop(), -17, 26, Math.PI);
    place(B.house({ w: 10, d: 9, color: '#d8c8f0', roof: '#4a3a5a', doorColor: '#c8342b', shutters: '#ffffff', doorX: 0, seed: 8 }), 2, 21, Math.PI);
    place(B.megamart(), 50, 44, Math.PI);
    place(B.house({ w: 10, d: 9, color: '#a8d8c8', roof: '#3a4a3a', doorColor: '#f2c14e', shutters: '#2f4f6f', doorX: 0, seed: 9 }), 77, 21, Math.PI);
    place(B.arena(), 108, 56, Math.PI);
    place(B.library(), 40, -39.5);
    place(B.hut(), 8.5, -19);
    batch.build(this.root);

    // gas station canopy + islands (on recessed lot level)
    const cb = new Batcher();
    const can = B.gasCanopy(11, 7, 4.6);
    can.position.set(-17, -SINK, 14);
    cb.add(can);
    for (const x of [-20, -14]) {
      const isl = B.pumpIsland(3.4);
      isl.position.set(x, -SINK, 14);
      cb.add(isl);
      this.colliders.push([x - 0.6, x + 0.6, 12.3, 15.7]);
    }
    const ps = B.priceSign();
    ps.position.set(-5.5, 0, 18.8);
    cb.add(ps);
    this.circles.push([-5.5, 18.8, 0.3]);
    cb.build(this.root);
  }

  _props() {
    const batch = new Batcher();
    const r = TX.rng(5);
    const put = (obj, x, z, rot = 0, y = null) => {
      obj.position.set(x, y ?? this.baseHeight(x, z), z);
      obj.rotation.y = rot;
      batch.add(obj);
      return obj;
    };
    // street lamps along Main + Maple
    for (let x = -110; x <= 145; x += 18) {
      for (const z of [-6.6, 6.6]) {
        const xx = x + (z > 0 ? 9 : 0);
        if (this.lotAtRect(xx, z)) continue;
        if (xx > 12 && xx < 30) continue;
        put(P.lampPost(), xx, z);
        this.circles.push([xx, z, 0.22]);
        this.lampPositions.push(new THREE.Vector3(xx, -SINK, z));
      }
    }
    for (let z = -66; z <= 66; z += 16) {
      if (Math.abs(z) < 10) continue;
      for (const x of [14.6, 27.4]) {
        put(P.lampPost(), x, z + (x > 20 ? 8 : 0));
        this.circles.push([x, z + (x > 20 ? 8 : 0), 0.22]);
        this.lampPositions.push(new THREE.Vector3(x, -SINK, z + (x > 20 ? 8 : 0)));
      }
    }
    // lot light poles (inside masks)
    for (const [x, z] of [
      [42, 18.5],
      [58, 18.5],
      [96, 18],
      [120, 18],
      [96, 31],
      [120, 31],
    ]) {
      const lp = P.lampPost();
      lp.scale.set(1.4, 1.6, 1.4);
      put(lp, x, z, 0, -SINK);
      this.circles.push([x, z, 0.3]);
      this.lampPositions.push(new THREE.Vector3(x, -SINK, z));
    }
    // mailboxes by driveways
    put(P.mailbox('#2a5ca8'), -30.9, -8.2, 0, 0);
    put(P.mailbox('#c8342b'), -51.0, -8.2, 0, 0);
    put(P.mailbox('#3a6a3a'), -20.8, -8.5, 0, 0);
    put(P.mailbox('#8a4fd1'), -82.8, -8.5, 0, 0);
    // hydrants
    for (const [x, z] of [
      [-38, -8.4],
      [-8, -8.2],
      [30, 8.3],
      [-60, 8.3],
    ])
      put(P.hydrant(), x, z, 0, 0);
    // fences between houses
    for (const [x, z, L, rot] of [
      [-50.5, -24, 9, Math.PI / 2],
      [-31, -22, 8, Math.PI / 2],
      [-73, -24, 9, Math.PI / 2],
      [-16.8, -21, 8, Math.PI / 2],
      [-41.5, -28.2, 16, 0],
      [-62, -28.5, 18, 0],
    ]) {
      put(P.fence(L), x, z, rot, 0);
    }
    // park
    put(P.bench(), -6, -22, 0);
    put(P.bench(), 6, -22, 0);
    put(P.bench(), -13.5, -33, Math.PI / 2);
    put(P.bench(), 13.5, -33, -Math.PI / 2);
    for (const [x, z] of [
      [-6, -22],
      [6, -22],
    ])
      this.colliders.push([x - 0.9, x + 0.9, z - 0.35, z + 0.3]);
    put(P.swings(), -8, -50, 0.3);
    this.colliders.push([-10, -6, -51, -49]);
    batch.add(P.rinkBoards(-11, 11, -40, -26));
    // rink boards colliders (gap on south side centre)
    this.colliders.push([-11.4, 11.4, -40.4, -40.1], [-11.4, -11.1, -40.4, -25.6], [11.1, 11.4, -40.4, -25.6], [-11.4, -2.2, -25.9, -25.6], [2.2, 11.4, -25.9, -25.6]);
    // HQ props
    put(P.saltBags(), -93.5, 12.5, 0.2, -SINK);
    put(P.saltBags(), -74.5, 12.6, -0.3, -SINK);
    for (let i = 0; i < 5; i++) put(P.cone(), -90 + i * 1.2, 8.2, 0, -SINK);
    // MegaMart carts
    for (let i = 0; i < 4; i++) put(P.cart(), 36 + i * 0.35, 31.5, Math.PI / 2, -SINK);
    // signs
    const s1 = P.signBoard('FROSTBROOK', { w: 4.2, h: 1.0, post: 1.2, sub: 'pop. 1,204 · est. 1892', bg: '#2b4c6f' });
    put(s1, -100, -9.5, 0, 0);
    const s2 = P.signBoard('FROSTY POND', { w: 3.2, h: 0.8, post: 1.2, bg: '#2f5a3e', sub: 'skating · sledding' });
    put(s2, -3.4, -8.6, 0, 0);
    const s3 = P.signBoard('SNOW BIZ', { w: 3, h: 0.9, post: 1.4, bg: '#ff7a1a', border: '#1d1d22', sub: 'we clear. you cheer.' });
    put(s3, -70.5, 9, 0, 0);
    // parked cars (outside contract zones)
    const carCols = ['#c94a3a', '#3a7ac9', '#e8c24a', '#5aa86a', '#e6e6e6', '#8a4fd1'];
    const cars = [
      [17.6, 30, 0],
      [24.4, 45, Math.PI],
      [17.6, -30, 0],
      [24.4, -50, Math.PI],
      [40, 3.4, Math.PI / 2],
      [75, -3.4, -Math.PI / 2],
      [100, 3.4, Math.PI / 2],
      [-80, -3.4, -Math.PI / 2],
      [-100, 3.4, Math.PI / 2],
    ];
    cars.forEach(([x, z, rot], i) => {
      put(P.car(carCols[i % carCols.length], i), x, z, rot, -SINK);
      const along = Math.abs(Math.sin(rot)) > 0.5;
      this.colliders.push(along ? [x - 2.1, x + 2.1, z - 1.0, z + 1.0] : [x - 1.0, x + 1.0, z - 2.1, z + 2.1]);
    });
    // bushes around
    for (let i = 0; i < 40; i++) {
      const x = -110 + r() * 250,
        z = (r() > 0.5 ? 1 : -1) * (9 + r() * 4);
      if (this.inHole(x, z, 0.8) || this.blocked(x, z, 1)) continue;
      put(P.bush(i, 0.8 + r() * 0.5), x, z, r() * 6);
    }
    batch.build(this.root);

    // statue: "The Unknown Shoveler" – a bronze townsperson with a shovel
    const bronze = new THREE.MeshStandardMaterial({ color: '#8a6a3a', metalness: 0.85, roughness: 0.35 });
    const st = new Character({ seed: 99, hat: { style: 'pom', color: '#000' }, hair: { style: 'short', color: '#000' }, mustache: '#000', jacket: { kind: 'puffer', color: '#000' } });
    st.update(0.016);
    st.setState('cheer');
    for (let i = 0; i < 20; i++) st.update(0.05);
    st.root.traverse((m) => {
      if (m.isMesh) m.material = bronze;
    });
    st.root.scale.setScalar(1.8);
    const pedestal = new THREE.Group();
    pedestal.add(box(2.2, 1.4, 2.2, MAT.stone(), 0, 0.7, 0, 0.8));
    pedestal.add(M(snowCap(2.1, 2.1, 0.15), snowMaterial(), 0, 1.45, 0));
    const plaque = P.facadeSign('THE UNKNOWN SHOVELER', 1.8, 0.35, { bg: '#5a4a2a', fg: '#f2d78a', border: null, glow: 0 });
    plaque.position.set(0, 0.9, 1.12);
    pedestal.add(plaque);
    st.root.position.y = 1.4;
    pedestal.add(st.root);
    pedestal.position.set(54, 0, -17.5);
    pedestal.rotation.y = -0.6;
    this.root.add(pedestal);
    pedestal.traverse((m) => {
      if (m.isMesh) m.castShadow = true;
    });
    this.colliders.push([52.9, 55.1, -18.6, -16.4]);

    // snowman build spots
    for (const [x, z] of SNOWMAN_SPOTS) this.snowmanSpots.push({ x, z, built: false, obj: null });
  }

  lotAtRect(x, z) {
    for (const j of JOBS) {
      const r = j.rect;
      if (x >= r[0] - 0.5 && x <= r[1] + 0.5 && z >= r[2] - 0.5 && z <= r[3] + 0.5) return j;
    }
    return null;
  }

  _trees() {
    const r = TX.rng(1234);
    const list = [];
    const tryAdd = (x, z, s, kind) => {
      if (this.inHole(x, z, 1.2)) return;
      if (this.blocked(x, z, 1.5)) return;
      if (this.hillHeight(x, z) > 0.3 && Math.hypot(x - this.hill.x, z - this.hill.z) < this.hill.r * 0.7) return;
      for (const sp of SNOWMAN_SPOTS) if (Math.hypot(x - sp[0], z - sp[1]) < 2.5) return;
      for (const j of JOBS) if (Math.hypot(x - j.clientPos[0], z - j.clientPos[1]) < 2) return;
      list.push({ x, z, y: this.hillHeight(x, z), s, kind, v: Math.floor(r() * 3), rot: r() * 6.28 });
      if (s > 3 && x > BOUNDS.x0 && x < BOUNDS.x1 && z > BOUNDS.z0 && z < BOUNDS.z1) this.circles.push([x, z, 0.25 * s * 0.18 + 0.15]);
    };
    // backyards
    for (let i = 0; i < 260; i++) tryAdd(-120 + r() * 270, -32 - r() * 40, 5 + r() * 6, 'pine');
    for (let i = 0; i < 200; i++) tryAdd(-120 + r() * 270, 34 + r() * 40, 5 + r() * 6, 'pine');
    // park
    for (let i = 0; i < 40; i++) tryAdd(-12 + r() * 24, -62 + r() * 48, 4 + r() * 5, r() > 0.3 ? 'pine' : 'bare');
    // front yards: some bare trees
    for (let i = 0; i < 40; i++) tryAdd(-110 + r() * 250, (r() > 0.5 ? 1 : -1) * (10 + r() * 8), 4 + r() * 3, r() > 0.5 ? 'bare' : 'pine');
    // world edges: dense forest ring
    for (let i = 0; i < 700; i++) {
      const side = Math.floor(r() * 4);
      let x, z;
      if (side === 0) {
        x = -200 + r() * 420;
        z = -78 - r() * 70;
      } else if (side === 1) {
        x = -200 + r() * 420;
        z = 80 + r() * 70;
      } else if (side === 2) {
        x = -128 - r() * 70;
        z = -80 + r() * 160;
      } else {
        x = 156 + r() * 70;
        z = -80 + r() * 160;
      }
      tryAdd(x, z, 6 + r() * 8, 'pine');
    }
    P.makeForest(list, this.root);
  }

  _lots() {
    const surfaceMat = (j) => {
      const [x0, x1, z0, z1] = j.rect;
      const w = x1 - x0,
        d = z1 - z0;
      let map;
      const rep = (s) => [w / s, d / s];
      switch (j.surface) {
        case 'pavers':
          map = TX.T.pavers(rep(2));
          break;
        case 'concrete':
          map = TX.T.concrete(rep(2.5));
          break;
        case 'deck':
          map = TX.T.deck(rep(2.4));
          break;
        case 'cobble':
          map = TX.T.cobble(rep(2.2));
          break;
        case 'ice':
          map = TX.T.ice(rep(6));
          break;
        case 'parking':
          map = TX.parkingTex(w, d);
          break;
        case 'road':
          map = TX.T.road([w / 10, 1]);
          break;
        default:
          map = TX.T.asphalt(rep(4));
      }
      const m = new THREE.MeshStandardMaterial({ map, roughness: j.surface === 'ice' ? 0.08 : 0.8, metalness: j.surface === 'ice' ? 0.1 : 0 });
      m.polygonOffset = true;
      m.polygonOffsetFactor = -2;
      return m;
    };
    for (const j of JOBS) {
      const [x0, x1, z0, z1] = j.rect;
      const w = x1 - x0,
        d = z1 - z0,
        cx = (x0 + x1) / 2,
        cz = (z0 + z1) / 2;
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(w, d), surfaceMat(j));
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(cx, -SINK + 0.004, cz);
      ground.receiveShadow = true;
      this.root.add(ground);
      const r = TX.rng(j.id.length * 31 + 7);
      const masks = j.masks || [];
      const inMask = (x, z) => masks.some((m) => x >= m[0] && x <= m[1] && z >= m[2] && z <= m[3]);
      const field = new SnowField({
        x: cx,
        z: cz,
        w,
        d,
        y: -SINK,
        res: w * d < 60 ? 10 : 7,
        maxDepth: 0.5,
        depthFn: (x, z) => {
          if (inMask(x, z)) return 0;
          // base depth: flush with lawn + drift ripples + extra near the lawn edges
          const ripple = Math.sin(x * 0.9 + z * 0.4) * 0.025 + Math.sin(x * 2.3 - z * 1.7) * 0.012;
          const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z);
          const drift = Math.max(0, 1 - edge / 1.2) * 0.07;
          return 0.3 + ripple + drift;
        },
        iceFn: j.ice ? (x, z) => j.ice : j.id === 'gas' ? (x, z) => (Math.sin(x * 0.7) * Math.sin(z * 0.9) > 0.75 ? 0.05 : 0) : null,
      });
      // masks: exclude cells under obstacles from counting
      if (masks.length) {
        for (let jj = 0; jj < field.nz; jj++)
          for (let ii = 0; ii < field.nx; ii++) {
            const k = jj * field.nx + ii;
            const wx = field.x - field.w / 2 + ii * field.dx,
              wz = field.z + field.d / 2 - jj * field.dz;
            if (inMask(wx, wz) && !field.border[k]) {
              field.border[k] = 1;
              field.total--;
            }
          }
        field.reset(1);
      }
      field.flush();
      this.root.add(field.mesh);
      const hole = this.holes.find((h) => h.job === j);
      const lot = { def: j, field, ground, hole };
      hole.lot = lot;
      this.lots.push(lot);
    }
  }

  _backdrop() {
    // distant snowy mountains
    const r = TX.rng(99);
    const rock = MAT.std('#6f7d90', 1);
    const g = new THREE.Group();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + r() * 0.2;
      const dist = 360 + r() * 60;
      const h = 60 + r() * 90,
        rad = 70 + r() * 60;
      const cone = new THREE.ConeGeometry(rad, h, 9, 4);
      const p = cone.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const y = p.getY(k);
        if (y > -h / 2 + 1) {
          p.setX(k, p.getX(k) * (1 + (r() - 0.5) * 0.18));
          p.setZ(k, p.getZ(k) * (1 + (r() - 0.5) * 0.18));
        }
      }
      cone.computeVertexNormals();
      const m = new THREE.Mesh(cone, rock);
      m.position.set(Math.cos(a) * dist, h / 2 - 8, Math.sin(a) * dist);
      g.add(m);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.55, h * 0.55, 9, 1), snowMaterial());
      cap.position.set(m.position.x, m.position.y + h * 0.225 + 0.5, m.position.z);
      g.add(cap);
    }
    this.root.add(g);
  }
}

function mergeGeos(geos) {
  let total = 0;
  for (const g of geos) total += g.index ? g.index.count : g.attributes.position.count;
  const nonIdx = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const pos = [],
    nrm = [],
    uv = [];
  for (const g of nonIdx) {
    pos.push(...g.attributes.position.array);
    nrm.push(...g.attributes.normal.array);
    uv.push(...g.attributes.uv.array);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}
