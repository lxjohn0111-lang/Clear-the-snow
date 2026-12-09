// Tools and vehicles. Every model is built from many small parts so it holds up in close-up first person.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { M, box, rbox, cyl, sph, MAT, snowCap } from './mk.js';
import { snowMaterial } from './snow.js';
import { signTex, knitNormal, quiltNormal, toTexture, knitTex } from './tex.js';
import { fluffBall } from './characters.js';

// ---------------- Shovel ----------------
export const SHOVEL_TIERS = [
  { name: 'Rookie Shovel', blade: '#2f8fe0', shaft: '#c8ccd2', grip: '#1d1d22', metalBlade: false },
  { name: 'Steel Scoop', blade: '#d6342b', shaft: '#3a3f47', grip: '#1d1d22', metalBlade: true },
  { name: 'Pro Pusher', blade: '#ff7a1a', shaft: '#2a2a30', grip: '#f2c14e', metalBlade: false },
  { name: 'Golden Shovel', blade: '#e8b53a', shaft: '#e8b53a', grip: '#6b2f2a', metalBlade: true, gold: true },
];

export function shovelModel(tier = 0) {
  const T = SHOVEL_TIERS[tier];
  const g = new THREE.Group();
  const blade = new THREE.Group(); // unit width (scaled in x by upgrade)
  g.add(blade);
  const bm = T.gold ? MAT.metal('#e8b53a', 0.22) : T.metalBlade ? MAT.paint(T.blade) : MAT.plastic(T.blade);
  const dark = MAT.plastic(new THREE.Color(T.blade).multiplyScalar(0.7).getStyle());
  // bottom plate, gently curved up at the back
  const plate = new THREE.Shape();
  plate.moveTo(-0.5, 0);
  plate.lineTo(0.5, 0);
  plate.lineTo(0.5, 0.012);
  plate.lineTo(-0.5, 0.012);
  const bottom = rbox(1.0, 0.018, 0.42, 0.008, bm, 0, 0.012, 0);
  blade.add(bottom);
  // back wall (tilted)
  const back = rbox(1.0, 0.2, 0.022, 0.01, bm, 0, 0.1, -0.205);
  back.rotation.x = -0.25;
  blade.add(back);
  // side walls: extruded quarter profile
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  sh.lineTo(0.42, 0);
  sh.quadraticCurveTo(0.12, 0.04, 0.0, 0.2);
  sh.lineTo(0, 0);
  const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.018, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 });
  for (const s of [-1, 1]) {
    const side = M(sg, bm, s * 0.5 - (s > 0 ? 0.018 : 0), 0.01, -0.21, 0, -Math.PI / 2, 0);
    blade.add(side);
  }
  // ribs
  for (let i = 0; i < 7; i++) blade.add(rbox(0.018, 0.022, 0.36, 0.008, dark, -0.39 + i * 0.13, 0.03, 0.0));
  // wear strip at the front edge
  blade.add(box(1.0, 0.014, 0.045, MAT.metal('#d9dde2', 0.25), 0, 0.01, 0.205));
  // rivets
  for (let i = 0; i < 6; i++) blade.add(sph(0.008, MAT.metal('#e0e0e0', 0.2), -0.4 + i * 0.16, 0.022, 0.2, 6, 4));
  // brand sticker on the back wall
  const st = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.08),
    new THREE.MeshStandardMaterial({ map: signTex(T.gold ? 'GOLD' : 'SNOW BIZ', { w: 512, h: 128, size: 80, bg: '#1d1d22', border: '#f2c14e', radius: 20 }), roughness: 0.5 }),
  );
  st.position.set(0, 0.12, -0.188);
  st.rotation.x = -0.25 + Math.PI;
  st.rotation.z = Math.PI;
  blade.add(st);
  // collar + shaft
  const fixed = new THREE.Group(); // not scaled with blade width
  g.add(fixed);
  const shaftDir = new THREE.Vector3(0, 0.82, -1.0).normalize();
  const shaftLen = 1.28;
  const shaft = new THREE.Group();
  shaft.position.set(0, 0.06, -0.19);
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), shaftDir);
  fixed.add(shaft);
  shaft.add(cyl(0.032, 0.05, 0.2, dark, 0, 0.08, 0, 14));
  shaft.add(cyl(0.018, 0.018, shaftLen, T.gold ? MAT.metal('#e8b53a', 0.2) : MAT.metal(T.shaft, 0.3), 0, shaftLen / 2, 0, 12));
  for (const y of [0.05, 0.14]) shaft.add(cyl(0.035, 0.035, 0.012, MAT.metal('#d0d0d0', 0.2), 0, y, 0, 14));
  shaft.add(cyl(0.024, 0.024, 0.32, MAT.rubber(), 0, shaftLen * 0.55, 0, 12)); // mid foam grip
  // D grip
  const dg = new THREE.Group();
  dg.position.y = shaftLen;
  shaft.add(dg);
  dg.add(cyl(0.022, 0.03, 0.1, MAT.plastic(T.grip), 0, 0.03, 0, 12));
  const ring = M(new THREE.TorusGeometry(0.075, 0.016, 10, 24, Math.PI * 1.4), MAT.plastic(T.grip), 0, 0.12, 0, 0, Math.PI / 2, -Math.PI * 0.2);
  dg.add(ring);
  const bar = cyl(0.02, 0.02, 0.13, MAT.plastic(T.grip), 0, 0.19, 0, 12);
  bar.rotation.z = Math.PI / 2;
  dg.add(bar);
  // snow load lump
  const lumpGeo = new THREE.SphereGeometry(0.5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  {
    const p = lumpGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      p.setXYZ(i, x, y * (1 + Math.sin(x * 9) * Math.sin(z * 11) * 0.25), z);
    }
    lumpGeo.computeVertexNormals();
  }
  const lump = new THREE.Mesh(lumpGeo, snowMaterial());
  lump.position.set(0, 0.02, -0.02);
  lump.scale.set(0.001, 0.001, 0.001);
  blade.add(lump);
  g.userData = { blade, lump, shaft, shaftDir, shaftLen, gripLocal: new THREE.Vector3(0, 0.06, -0.19).add(shaftDir.clone().multiplyScalar(shaftLen + 0.17)), midLocal: new THREE.Vector3(0, 0.06, -0.19).add(shaftDir.clone().multiplyScalar(shaftLen * 0.55)) };
  g.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = false;
    }
  });
  return g;
}

// ---------------- Walk-behind snow blower ----------------
export function blowerModel() {
  const g = new THREE.Group();
  const red = MAT.paint('#d8332a');
  const black = MAT.std('#1e1f22', 0.55, 0.2);
  const steel = MAT.metal('#c4c8ce', 0.3);
  const yellow = MAT.paint('#f2c14e');
  const housing = new THREE.Group(); // scaled in x by width upgrade (unit width)
  housing.position.set(0, 0, 0.55);
  g.add(housing);
  // auger housing shell
  const shell = M(new THREE.CylinderGeometry(0.3, 0.3, 1.0, 24, 1, true, Math.PI * 0.5, Math.PI * 1.05), red, 0, 0.3, 0, 0, 0, Math.PI / 2);
  shell.material = red;
  housing.add(shell);
  const inner = M(new THREE.CylinderGeometry(0.29, 0.29, 0.98, 24, 1, true, Math.PI * 0.5, Math.PI * 1.05), black, 0, 0.3, 0, 0, 0, Math.PI / 2);
  inner.material = MAT.std('#141416', 0.8);
  inner.material.side = THREE.BackSide;
  housing.add(inner);
  for (const s of [-1, 1]) {
    const plate = M(new THREE.CircleGeometry(0.31, 24, Math.PI * 0.5, Math.PI * 1.05), red, s * 0.5, 0.3, 0, 0, (s * Math.PI) / 2, 0);
    plate.material = red;
    housing.add(plate);
    housing.add(rbox(0.04, 0.06, 0.12, 0.015, black, s * 0.5, 0.03, 0.18)); // skid shoes
  }
  housing.add(box(1.0, 0.03, 0.08, steel, 0, 0.015, 0.25)); // scraper bar
  // auger
  const auger = new THREE.Group();
  auger.position.set(0, 0.28, 0.05);
  housing.add(auger);
  const helix = (dir) => {
    const pts = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const a = t * Math.PI * 4 * dir;
      pts.push(new THREE.Vector3(-0.47 + t * 0.94, Math.cos(a) * 0.2, Math.sin(a) * 0.2));
    }
    return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.035, 6), yellow);
  };
  const h1 = helix(1);
  h1.scale.x = 0.5;
  h1.position.x = -0.25;
  const h2 = helix(-1);
  h2.scale.x = 0.5;
  h2.position.x = 0.25;
  auger.add(h1, h2);
  const ax = cyl(0.03, 0.03, 0.98, steel, 0, 0, 0, 8);
  ax.rotation.z = Math.PI / 2;
  auger.add(ax);
  // brand
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.11), new THREE.MeshStandardMaterial({ map: signTex('FROSTBUSTER', { w: 512, h: 112, size: 72, bg: '#1d1d22', border: null, radius: 10 }), roughness: 0.4 }));
  label.position.set(0, 0.48, 0.02);
  label.rotation.x = -1.0;
  housing.add(label);

  // fixed parts
  // impeller + chute
  const chute = new THREE.Group();
  chute.position.set(-0.2, 0.55, 0.5);
  g.add(chute);
  chute.add(cyl(0.13, 0.15, 0.16, red, 0, 0, 0, 16));
  const cpts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.22, 0.02), new THREE.Vector3(-0.1, 0.36, 0.1), new THREE.Vector3(-0.26, 0.4, 0.18)];
  chute.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cpts), 16, 0.1, 14), red));
  const defl = M(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), black, -0.28, 0.43, 0.2, 0, 0, 1.2);
  chute.add(defl);
  g.userData.chuteTip = new THREE.Vector3(-0.52, 0.96, 0.7);
  // engine
  const eng = new THREE.Group();
  eng.position.set(0, 0.42, 0.12);
  g.add(eng);
  eng.add(rbox(0.42, 0.3, 0.36, 0.06, red, 0, 0.05, 0));
  eng.add(rbox(0.3, 0.12, 0.26, 0.05, black, 0, 0.24, -0.02));
  eng.add(cyl(0.05, 0.05, 0.04, MAT.plastic('#f2c14e'), 0.1, 0.32, -0.04, 12)); // fuel cap
  const muff = cyl(0.05, 0.05, 0.2, steel, -0.25, 0.05, 0.05, 12);
  muff.rotation.x = Math.PI / 2;
  eng.add(muff);
  eng.add(rbox(0.06, 0.04, 0.12, 0.015, black, 0.23, 0.12, 0.0)); // recoil handle
  for (let i = 0; i < 5; i++) eng.add(box(0.3, 0.012, 0.01, black, 0, -0.04 + i * 0.04, 0.185)); // cooling fins
  // headlight
  g.add(cyl(0.05, 0.05, 0.04, MAT.glow('#fff6d8', 1.5), 0, 0.78, 0.33, 14));
  // frame + wheels
  g.add(rbox(0.5, 0.06, 0.6, 0.02, black, 0, 0.22, 0.05));
  const wheels = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(s * 0.32, 0.19, -0.05);
    g.add(w);
    const tire = M(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 20), MAT.rubber(), 0, 0, 0, 0, 0, Math.PI / 2);
    w.add(tire);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const lug = box(0.13, 0.03, 0.05, MAT.rubber(), 0, Math.cos(a) * 0.19, Math.sin(a) * 0.19);
      lug.rotation.x = -a;
      w.add(lug);
    }
    w.add(M(new THREE.CylinderGeometry(0.09, 0.09, 0.13, 14), MAT.metal('#9aa0a8', 0.4), 0, 0, 0, 0, 0, Math.PI / 2));
    wheels.push(w);
  }
  // handles: bent tubes to the operator
  for (const s of [-1, 1]) {
    const pts = [new THREE.Vector3(s * 0.22, 0.35, -0.08), new THREE.Vector3(s * 0.24, 0.62, -0.3), new THREE.Vector3(s * 0.26, 0.88, -0.52), new THREE.Vector3(s * 0.26, 0.95, -0.6)];
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.018, 8), black));
    const grip = cyl(0.026, 0.026, 0.14, MAT.rubber(), s * 0.26, 0.95, -0.6, 12);
    grip.rotation.z = Math.PI / 2;
    g.add(grip);
  }
  const cross = cyl(0.016, 0.016, 0.52, black, 0, 0.72, -0.36, 8);
  cross.rotation.z = Math.PI / 2;
  g.add(cross);
  // control bail bars (yellow) + dash panel
  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.012, 6, 20, Math.PI), yellow);
  bail.position.set(0, 0.91, -0.55);
  bail.rotation.x = -1.2;
  g.add(bail);
  g.add(rbox(0.3, 0.08, 0.1, 0.02, black, 0, 0.78, -0.42));
  g.add(cyl(0.015, 0.015, 0.03, MAT.glow('#3dff7a', 1.2), -0.08, 0.83, -0.42, 8));
  g.userData.auger = auger;
  g.userData.housing = housing;
  g.userData.wheels = wheels;
  g.userData.gripL = new THREE.Vector3(-0.26, 0.95, -0.6);
  g.userData.gripR = new THREE.Vector3(0.26, 0.95, -0.6);
  g.traverse((m) => {
    if (m.isMesh) m.castShadow = true;
  });
  return g;
}

// ---------------- Heat Blaster (melter) ----------------
export function melterModel() {
  const g = new THREE.Group();
  const red = MAT.paint('#e0482d');
  const black = MAT.std('#1e1f22', 0.55, 0.2);
  const steel = MAT.metal('#b8bcc4', 0.25);
  const brass = MAT.metal('#c9a14a', 0.3);
  // body
  g.add(rbox(0.12, 0.16, 0.38, 0.05, red, 0, 0, 0));
  g.add(rbox(0.125, 0.05, 0.3, 0.02, black, 0, 0.09, 0.0));
  // tank (side)
  const tank = new THREE.Group();
  tank.position.set(-0.11, -0.02, -0.02);
  g.add(tank);
  tank.add(M(new THREE.CapsuleGeometry(0.065, 0.22, 8, 16), MAT.paint('#f2c14e'), 0, 0, 0, Math.PI / 2, 0, 0));
  for (const z of [-0.07, 0.07]) {
    const band = M(new THREE.TorusGeometry(0.066, 0.008, 6, 20), black, 0, 0, z);
    tank.add(band);
  }
  tank.add(cyl(0.02, 0.02, 0.05, brass, 0, 0.07, -0.1, 10));
  // gauge
  const gauge = M(new THREE.CylinderGeometry(0.03, 0.03, 0.015, 16), MAT.std('#f4f4f4', 0.3), 0.065, 0.04, -0.08, 0, 0, Math.PI / 2);
  g.add(gauge);
  // handle + trigger
  const handle = rbox(0.05, 0.16, 0.06, 0.02, black, 0, -0.14, -0.1);
  handle.rotation.x = 0.35;
  g.add(handle);
  g.add(rbox(0.02, 0.05, 0.02, 0.008, MAT.plastic('#f2c14e'), 0, -0.1, -0.05));
  // front grip
  const fg = cyl(0.025, 0.025, 0.12, black, 0, -0.08, 0.15, 10);
  g.add(fg);
  // nozzle with fins and glowing tip
  const nz = new THREE.Group();
  nz.position.set(0, 0.01, 0.19);
  g.add(nz);
  nz.add(M(new THREE.CylinderGeometry(0.035, 0.05, 0.36, 16), steel, 0, 0, 0.18, Math.PI / 2, 0, 0));
  for (let i = 0; i < 6; i++) nz.add(M(new THREE.TorusGeometry(0.048 - i * 0.002, 0.008, 6, 18), black, 0, 0, 0.04 + i * 0.045));
  const tip = M(new THREE.CylinderGeometry(0.04, 0.035, 0.05, 16, 1, true), brass, 0, 0, 0.38, Math.PI / 2, 0, 0);
  nz.add(tip);
  const glow = M(new THREE.CircleGeometry(0.034, 16), MAT.glow('#ff7a2a', 2), 0, 0, 0.4);
  nz.add(glow);
  // hazard stripes label
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.07), new THREE.MeshStandardMaterial({ map: signTex('HEAT BLASTER', { w: 512, h: 120, size: 64, bg: '#1d1d22', border: '#f2c14e', radius: 14 }), roughness: 0.5 }));
  lab.position.set(0.063, 0.0, 0.0);
  lab.rotation.y = Math.PI / 2;
  g.add(lab);
  g.userData.tip = new THREE.Vector3(0, 0.01, 0.6);
  g.userData.glow = glow;
  g.userData.gripR = new THREE.Vector3(0, -0.16, -0.1);
  g.userData.gripL = new THREE.Vector3(0, -0.12, 0.15);
  g.traverse((m) => {
    if (m.isMesh) m.castShadow = false;
  });
  return g;
}

// ---------------- First-person arm (sleeve + glove) ----------------
export function fpArm(side = 1) {
  const sleeveMat = new THREE.MeshPhysicalMaterial({
    color: '#ff7a1a',
    roughness: 0.42,
    clearcoat: 0.35,
    sheen: 0.4,
    sheenColor: new THREE.Color('#ffd2a8'),
    normalMap: (() => {
      const t = quiltNormal().clone();
      t.repeat.set(1, 3);
      t.needsUpdate = true;
      return t;
    })(),
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: '#2b2f3a',
    roughness: 0.9,
    map: toTexture(knitTex(), { repeat: [3, 3] }),
    normalMap: (() => {
      const t = knitNormal().clone();
      t.repeat.set(4, 4);
      t.needsUpdate = true;
      return t;
    })(),
  });
  const r = 0.058;
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(r, 1, 8, 16), sleeveMat);
  const fore = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.95, 1, 8, 16), sleeveMat);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(r * 0.85, 0.018, 8, 18), gloveMat);
  const hand = new THREE.Group();
  hand.add(cuff);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.y = -0.01;
  const palm = new THREE.Mesh(new RoundedBoxGeometry(0.085, 0.1, 0.05, 3, 0.022), gloveMat);
  palm.position.y = -0.06;
  hand.add(palm);
  // curled fingers
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.04, 4, 8), gloveMat);
    f.position.set(-0.03 + i * 0.02, -0.115, 0.02);
    f.rotation.x = 1.1;
    hand.add(f);
  }
  const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.04, 4, 8), gloveMat);
  th.position.set(side * -0.05, -0.06, 0.025);
  th.rotation.set(0.6, 0, side * 0.9);
  hand.add(th);
  const elbowS = new THREE.Mesh(new THREE.SphereGeometry(r * 0.97, 16, 12), sleeveMat);
  const group = new THREE.Group();
  group.add(upper, fore, hand, elbowS);
  group.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = false;
      m.frustumCulled = false;
    }
  });
  return { group, upper, fore, hand, elbowS, r };
}

const _v1 = new THREE.Vector3(),
  _v2 = new THREE.Vector3(),
  _v3 = new THREE.Vector3(),
  _up = new THREE.Vector3(0, 1, 0);
// Place a capsule (unit length along Y) between two points.
function placeSeg(mesh, a, b, r) {
  _v1.subVectors(b, a);
  const L = _v1.length();
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(_up, _v1.normalize());
  mesh.scale.set(1, Math.max(0.001, L) / 1, 1);
  // CapsuleGeometry(r, 1): total height 1 + 2r; we only want the cylinder part scaled
  mesh.scale.y = Math.max(0.001, L);
  // keep caps round: compensate by scaling geometry y only for length part – approximation is fine for slim arms
}

/** Two-bone IK in the parent's space. shoulder, hand: Vector3; pole: Vector3 direction elbow should bend towards. */
export function solveArm(arm, shoulder, hand, upperLen, foreLen, pole) {
  const d = _v2.subVectors(hand, shoulder);
  let dist = d.length();
  const maxL = upperLen + foreLen - 0.001;
  if (dist > maxL) {
    d.multiplyScalar(maxL / dist);
    dist = maxL;
  }
  const dir = d.clone().normalize();
  const a = (upperLen * upperLen - foreLen * foreLen + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, upperLen * upperLen - a * a));
  const poleDir = _v3.copy(pole).sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  const elbow = shoulder.clone().add(dir.clone().multiplyScalar(a)).add(poleDir.multiplyScalar(h));
  const handPos = shoulder.clone().add(d);
  placeSeg(arm.upper, shoulder, elbow, arm.r);
  placeSeg(arm.fore, elbow, handPos, arm.r);
  arm.hand.position.copy(handPos);
  if (arm.elbowS) arm.elbowS.position.copy(elbow);
  const fd = handPos.clone().sub(elbow).normalize();
  arm.hand.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), fd);
  return elbow;
}

// ---------------- Plow truck ----------------
export function truckModel() {
  const g = new THREE.Group();
  const body = MAT.paint('#2f6fd1');
  const trim = MAT.std('#222326', 0.6, 0.2);
  const chrome = MAT.metal('#d0d4da', 0.18);
  const orange = MAT.paint('#ff7a1a');
  const tire = MAT.rubber();
  const glass = MAT.glass();
  // chassis
  g.add(rbox(2.0, 0.5, 5.2, 0.15, trim, 0, 0.55, 0));
  // hood + cab
  g.add(rbox(1.96, 0.62, 1.7, 0.18, body, 0, 1.1, 1.55));
  g.add(rbox(1.98, 0.62, 1.9, 0.14, body, 0, 1.1, -0.05));
  // cab roof + pillars
  g.add(rbox(1.9, 0.1, 1.6, 0.05, body, 0, 2.05, -0.15));
  for (const s of [-1, 1]) {
    const ap = box(0.08, 0.72, 0.08, body, s * 0.92, 1.72, 0.62);
    ap.rotation.x = -0.42;
    g.add(ap);
    g.add(box(0.08, 0.66, 0.1, body, s * 0.92, 1.7, -0.95));
  }
  // windshield
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.76, 0.72), glass);
  ws.position.set(0, 1.72, 0.64);
  ws.rotation.x = -0.42;
  g.add(ws);
  // side windows
  for (const s of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.6), glass);
    sw.position.set(s * 0.97, 1.72, -0.15);
    sw.rotation.y = (s * Math.PI) / 2;
    g.add(sw);
  }
  const rw = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.55), glass);
  rw.position.set(0, 1.72, -1.0);
  g.add(rw);
  // bed
  g.add(rbox(1.98, 0.12, 2.0, 0.04, trim, 0, 0.88, -2.05));
  for (const s of [-1, 1]) g.add(rbox(0.1, 0.55, 2.0, 0.04, body, s * 0.94, 1.15, -2.05));
  g.add(rbox(1.98, 0.55, 0.1, 0.04, body, 0, 1.15, -3.02));
  // snow in the bed
  g.add(M(snowCap(1.7, 1.8, 0.3), snowMaterial(), 0, 1.0, -2.05));
  // grille + lights
  g.add(rbox(1.6, 0.45, 0.08, 0.05, chrome, 0, 1.05, 2.42));
  for (let i = 0; i < 5; i++) g.add(box(1.4, 0.03, 0.02, trim, 0, 0.9 + i * 0.075, 2.47));
  for (const s of [-1, 1]) {
    g.add(M(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 18), MAT.glow('#fff6d8', 1.6), s * 0.72, 1.12, 2.43, Math.PI / 2, 0, 0));
    g.add(box(0.25, 0.14, 0.05, MAT.glow('#ff2a2a', 1.0), s * 0.82, 1.15, -3.07));
  }
  // amber light bar
  g.add(rbox(1.2, 0.1, 0.25, 0.04, trim, 0, 2.16, 0.0));
  const beacons = [];
  for (const s of [-1, 1]) {
    const b = M(new THREE.CylinderGeometry(0.1, 0.12, 0.14, 14), MAT.glow('#ffa21a', 1.4), s * 0.45, 2.27, 0.0);
    g.add(b);
    beacons.push(b);
  }
  // wheels
  const wheels = [];
  for (const sx of [-1, 1])
    for (const sz of [1.55, -1.8]) {
      const w = new THREE.Group();
      w.position.set(sx * 1.0, 0.48, sz);
      w.add(M(new THREE.CylinderGeometry(0.48, 0.48, 0.34, 22), tire, 0, 0, 0, 0, 0, Math.PI / 2));
      w.add(M(new THREE.CylinderGeometry(0.26, 0.26, 0.36, 16), chrome, 0, 0, 0, 0, 0, Math.PI / 2));
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const lug = box(0.36, 0.06, 0.08, tire, 0, Math.cos(a) * 0.47, Math.sin(a) * 0.47);
        lug.rotation.x = -a;
        w.add(lug);
      }
      g.add(w);
      wheels.push(w);
      // fender
      const f = M(new THREE.CylinderGeometry(0.6, 0.6, 0.38, 20, 1, true, -Math.PI / 2, Math.PI), body, sx * 1.0, 0.55, sz, 0, 0, Math.PI / 2);
      f.material = body;
      g.add(f);
    }
  // plow blade
  const plow = new THREE.Group();
  plow.position.set(0, 0.0, 3.05);
  g.add(plow);
  const pb = new THREE.Group(); // scaled with width
  plow.add(pb);
  const blade = M(new THREE.CylinderGeometry(0.55, 0.55, 1.0, 24, 1, true, -Math.PI * 0.15, Math.PI * 0.55), orange, 0, 0.5, -0.3, 0, 0, Math.PI / 2);
  blade.material = orange;
  pb.add(blade);
  const bladeIn = M(new THREE.CylinderGeometry(0.54, 0.54, 1.0, 24, 1, true, -Math.PI * 0.15, Math.PI * 0.55), MAT.std('#c95a12', 0.6), 0, 0.5, -0.3, 0, 0, Math.PI / 2);
  bladeIn.material = MAT.std('#d4661a', 0.6);
  bladeIn.material.side = THREE.BackSide;
  pb.add(bladeIn);
  pb.add(box(1.0, 0.06, 0.12, MAT.metal('#9aa0a8', 0.4), 0, 0.03, 0.22));
  for (let i = 0; i < 5; i++) pb.add(box(0.03, 0.75, 0.05, MAT.std('#b9520f', 0.6), -0.4 + i * 0.2, 0.5, -0.42));
  // stripes
  pb.add(box(1.0, 0.06, 0.02, MAT.std('#111', 0.5), 0, 0.93, 0.12));
  // mount
  for (const s of [-1, 1]) {
    const arm = box(0.1, 0.1, 0.7, trim, s * 0.5, 0.55, -0.55);
    plow.add(arm);
    const hyd = cyl(0.04, 0.04, 0.6, chrome, s * 0.3, 0.75, -0.6, 8);
    hyd.rotation.x = 1.2;
    plow.add(hyd);
  }
  // marker poles on plow
  for (const s of [-1, 1]) {
    plow.add(cyl(0.015, 0.015, 0.9, MAT.std('#111', 0.5), s * 0.48, 1.3, -0.3, 6));
    plow.add(sph(0.04, MAT.glow('#ffa21a', 1.2), s * 0.48, 1.76, -0.3, 8, 6));
  }
  // ---- interior ----
  const interior = new THREE.Group();
  g.add(interior);
  const dashM = MAT.std('#2a2c31', 0.7);
  interior.add(rbox(1.8, 0.3, 0.45, 0.08, dashM, 0, 1.38, 0.62));
  // gauges
  for (const [x, c] of [
    [-0.55, '#9ff0ff'],
    [-0.3, '#ffe08a'],
  ]) {
    interior.add(M(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 20), MAT.std('#111', 0.4), x, 1.5, 0.48, Math.PI / 2 - 0.5, 0, 0));
    interior.add(M(new THREE.CircleGeometry(0.075, 20), MAT.glow(c, 0.9), x, 1.505, 0.47, -0.5 - Math.PI, Math.PI, 0));
  }
  // radio screen
  interior.add(M(new THREE.PlaneGeometry(0.24, 0.1), MAT.glow('#3da9ff', 0.8), 0.1, 1.5, 0.43, -0.5, 0, 0));
  // steering wheel
  const sw = new THREE.Group();
  sw.position.set(-0.42, 1.45, 0.32);
  sw.rotation.x = -1.0;
  interior.add(sw);
  const wheel = new THREE.Group();
  sw.add(wheel);
  wheel.add(M(new THREE.TorusGeometry(0.19, 0.022, 10, 28), MAT.std('#1a1a1c', 0.6), 0, 0, 0, Math.PI / 2, 0, 0));
  for (let i = 0; i < 3; i++) {
    const sp = box(0.18, 0.02, 0.04, MAT.std('#2a2a2e', 0.6), 0, 0, 0);
    sp.position.set(Math.cos((i / 3) * Math.PI * 2 + Math.PI / 2) * 0.09, 0, Math.sin((i / 3) * Math.PI * 2 + Math.PI / 2) * 0.09);
    sp.rotation.y = -((i / 3) * Math.PI * 2 + Math.PI / 2);
    wheel.add(sp);
  }
  wheel.add(cyl(0.05, 0.05, 0.04, MAT.paint('#2f6fd1'), 0, 0.01, 0, 14));
  interior.add(cyl(0.03, 0.03, 0.4, dashM, -0.42, 1.38, 0.48, 8));
  // seats
  for (const s of [-1, 1]) {
    interior.add(rbox(0.6, 0.15, 0.55, 0.06, MAT.std('#3a2a22', 0.8), s * 0.42, 1.0, -0.4));
    interior.add(rbox(0.6, 0.7, 0.14, 0.06, MAT.std('#3a2a22', 0.8), s * 0.42, 1.38, -0.72));
  }
  // mirror + fuzzy dice (cute)
  interior.add(rbox(0.25, 0.07, 0.03, 0.02, MAT.std('#111', 0.4), 0, 1.95, 0.5));
  const dice = [];
  for (const s of [-1, 1]) {
    const d = new THREE.Mesh(fluffBall(0.045, 3 + s), MAT.std(s > 0 ? '#ff4a8a' : '#ffffff', 1));
    d.position.set(s * 0.04, 1.72, 0.48);
    interior.add(d);
    dice.push(d);
  }
  // bobblehead snowman on dash
  const bob = new THREE.Group();
  bob.position.set(0.5, 1.55, 0.58);
  bob.add(sph(0.04, snowMaterial(), 0, 0, 0, 12, 10), sph(0.03, snowMaterial(), 0, 0.06, 0, 12, 10));
  const bh = new THREE.Group();
  bh.position.y = 0.1;
  bh.add(sph(0.025, snowMaterial(), 0, 0, 0, 10, 8));
  bh.add(M(new THREE.ConeGeometry(0.008, 0.03, 6), MAT.std('#f08a24', 0.5), 0, 0, 0.03, Math.PI / 2, 0, 0));
  bob.add(bh);
  interior.add(bob);
  // side mirrors
  for (const s of [-1, 1]) g.add(rbox(0.08, 0.25, 0.18, 0.03, trim, s * 1.12, 1.62, 0.55));
  // logo on doors
  for (const s of [-1, 1]) {
    const lg = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.3), new THREE.MeshStandardMaterial({ map: signTex('SNOW BIZ', { w: 512, h: 170, size: 96, bg: '#ff7a1a', border: '#ffffff', radius: 30 }), roughness: 0.4 }));
    lg.position.set(s * 1.0, 1.1, -0.1);
    lg.rotation.y = (s * Math.PI) / 2;
    g.add(lg);
  }
  g.traverse((m) => {
    if (m.isMesh) m.castShadow = true;
  });
  g.userData = { wheels, plow, pb, beacons, wheel, dice, bobHead: bh, seat: new THREE.Vector3(-0.42, 1.87, -0.52), length: 5.2, width: 2.1, plowZ: 3.3 };
  return g;
}

// ---------------- Snow Beast (heavy loader with front blower) ----------------
export function tractorModel() {
  const g = new THREE.Group();
  const yel = MAT.paint('#f2a516');
  const dark = MAT.std('#222326', 0.6, 0.2);
  const chrome = MAT.metal('#c8ccd2', 0.2);
  const glass = MAT.glass();
  // chassis
  g.add(rbox(2.2, 0.7, 4.6, 0.2, dark, 0, 1.0, 0));
  // rear engine hood
  g.add(rbox(1.9, 1.1, 1.8, 0.25, yel, 0, 1.75, -1.3));
  for (let i = 0; i < 6; i++) g.add(box(1.6, 0.04, 0.05, dark, 0, 1.55 + i * 0.1, -2.21));
  // exhaust stack
  g.add(cyl(0.08, 0.08, 1.4, chrome, 0.6, 2.6, -1.4, 12));
  g.add(cyl(0.1, 0.08, 0.15, MAT.std('#111', 0.5), 0.6, 3.32, -1.4, 12));
  // cab
  g.add(rbox(2.0, 0.35, 1.9, 0.12, yel, 0, 1.55, 0.35));
  g.add(rbox(2.1, 0.15, 2.0, 0.06, yel, 0, 3.32, 0.35));
  for (const sx of [-1, 1])
    for (const sz of [-0.55, 1.25]) g.add(box(0.09, 1.6, 0.09, yel, sx * 0.97, 2.5, sz));
  const panes = [
    [0, 2.5, 1.28, 0, 1.85, 1.55],
    [0, 2.5, -0.58, Math.PI, 1.85, 1.55],
    [-1.0, 2.5, 0.35, -Math.PI / 2, 1.75, 1.55],
    [1.0, 2.5, 0.35, Math.PI / 2, 1.75, 1.55],
  ];
  for (const [x, y, z, ry, w, h] of panes) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass);
    p.position.set(x, y, z);
    p.rotation.y = ry;
    g.add(p);
  }
  // beacons
  const beacons = [];
  for (const s of [-1, 1]) {
    g.add(cyl(0.1, 0.1, 0.05, dark, s * 0.75, 3.42, 0.35, 12));
    const b = M(new THREE.CylinderGeometry(0.1, 0.12, 0.18, 14), MAT.glow('#ffa21a', 1.5), s * 0.75, 3.53, 0.35);
    g.add(b);
    beacons.push(b);
  }
  // work lights
  for (const s of [-1, 1]) g.add(rbox(0.22, 0.14, 0.1, 0.03, MAT.glow('#fff6d8', 1.4), s * 0.6, 3.3, 1.4));
  // wheels
  const wheels = [];
  const mk = (x, z, r, w) => {
    const wg = new THREE.Group();
    wg.position.set(x, r, z);
    wg.add(M(new THREE.CylinderGeometry(r, r, w, 26), MAT.rubber(), 0, 0, 0, 0, 0, Math.PI / 2));
    wg.add(M(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 18), yel, 0, 0, 0, 0, 0, Math.PI / 2));
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const lug = box(w, 0.1, 0.14, MAT.rubber(), 0, Math.cos(a) * r, Math.sin(a) * r);
      lug.rotation.x = -a + (i % 2 ? 0.3 : -0.3);
      wg.add(lug);
    }
    g.add(wg);
    wheels.push(wg);
  };
  mk(-1.15, -1.3, 0.85, 0.55);
  mk(1.15, -1.3, 0.85, 0.55);
  mk(-1.1, 1.2, 0.7, 0.5);
  mk(1.1, 1.2, 0.7, 0.5);
  // front blower attachment
  const att = new THREE.Group();
  att.position.set(0, 0, 2.7);
  g.add(att);
  const hb = new THREE.Group(); // scaled by width
  att.add(hb);
  const red = MAT.paint('#d8332a');
  const shell = M(new THREE.CylinderGeometry(0.55, 0.55, 1.0, 26, 1, true, Math.PI * 0.5, Math.PI * 1.05), red, 0, 0.55, 0.3, 0, 0, Math.PI / 2);
  shell.material = red;
  hb.add(shell);
  const shellIn = M(new THREE.CylinderGeometry(0.54, 0.54, 1.0, 26, 1, true, Math.PI * 0.5, Math.PI * 1.05), red, 0, 0.55, 0.3, 0, 0, Math.PI / 2);
  shellIn.material = MAT.std('#151517', 0.8);
  shellIn.material.side = THREE.BackSide;
  hb.add(shellIn);
  for (const s of [-1, 1]) {
    const pl = M(new THREE.CircleGeometry(0.56, 24, Math.PI * 0.5, Math.PI * 1.05), red, s * 0.5, 0.55, 0.3, 0, (s * Math.PI) / 2, 0);
    pl.material = red;
    hb.add(pl);
  }
  hb.add(box(1.0, 0.05, 0.1, MAT.metal('#9aa0a8', 0.4), 0, 0.03, 0.75));
  const auger = new THREE.Group();
  auger.position.set(0, 0.52, 0.38);
  hb.add(auger);
  const yellow = MAT.paint('#f2c14e');
  const helix = (dir, off) => {
    const pts = [];
    for (let i = 0; i <= 50; i++) {
      const t = i / 50;
      const a = t * Math.PI * 3 * dir;
      pts.push(new THREE.Vector3(off + t * 0.48, Math.cos(a) * 0.38, Math.sin(a) * 0.38));
    }
    return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.05, 6), yellow);
  };
  auger.add(helix(1, -0.49), helix(-1, 0.01));
  const ax = cyl(0.05, 0.05, 1.0, MAT.metal('#9aa0a8', 0.3), 0, 0, 0, 8);
  ax.rotation.z = Math.PI / 2;
  auger.add(ax);
  // big chute
  const cp = [new THREE.Vector3(0.62, 0.9, 0.0), new THREE.Vector3(0.62, 1.5, 0.05), new THREE.Vector3(0.85, 1.92, 0.2), new THREE.Vector3(1.2, 2.0, 0.35)];
  att.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cp), 16, 0.2, 14), red));
  att.add(cyl(0.26, 0.3, 0.3, red, 0.62, 1.0, 0, 16));
  for (const s of [-1, 1]) {
    const arm = box(0.14, 0.14, 1.3, dark, s * 0.8, 0.9, -0.55);
    arm.rotation.x = 0.25;
    att.add(arm);
  }
  // interior
  const interior = new THREE.Group();
  g.add(interior);
  interior.add(rbox(1.6, 0.45, 0.4, 0.08, MAT.std('#2a2c31', 0.7), 0, 2.0, 1.0));
  const sw = new THREE.Group();
  sw.position.set(0, 2.25, 0.8);
  sw.rotation.x = -0.75;
  interior.add(sw);
  const wheel = new THREE.Group();
  sw.add(wheel);
  wheel.add(M(new THREE.TorusGeometry(0.24, 0.028, 10, 30), MAT.std('#1a1a1c', 0.6), 0, 0, 0, Math.PI / 2, 0, 0));
  for (let i = 0; i < 4; i++) {
    const sp = box(0.24, 0.025, 0.04, MAT.std('#2a2a2e', 0.6), 0, 0, 0);
    const a = (i / 4) * Math.PI * 2;
    sp.position.set(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12);
    sp.rotation.y = -a;
    wheel.add(sp);
  }
  wheel.add(cyl(0.06, 0.06, 0.05, yel, 0, 0.01, 0, 14));
  interior.add(cyl(0.035, 0.035, 0.5, MAT.std('#2a2c31', 0.7), 0, 2.05, 0.9, 8));
  // joystick
  interior.add(cyl(0.015, 0.015, 0.25, MAT.std('#111', 0.5), 0.55, 1.95, 0.4, 6));
  interior.add(sph(0.04, MAT.plastic('#d6302b'), 0.55, 2.09, 0.4, 10, 8));
  for (const [x, c] of [
    [-0.45, '#9ff0ff'],
    [0.45, '#ffe08a'],
  ])
    interior.add(M(new THREE.CircleGeometry(0.07, 18), MAT.glow(c, 0.9), x, 2.18, 0.79, -0.6, 0, 0));
  interior.add(rbox(0.8, 0.2, 0.7, 0.08, MAT.std('#3a3a3e', 0.8), 0, 1.85, -0.1));
  interior.add(rbox(0.8, 0.9, 0.15, 0.08, MAT.std('#3a3a3e', 0.8), 0, 2.3, -0.45));
  // decal
  for (const s of [-1, 1]) {
    const lg = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.38), new THREE.MeshStandardMaterial({ map: signTex('SNOW BEAST', { w: 512, h: 150, size: 88, bg: '#1d1d22', border: '#f2c14e', radius: 24 }), roughness: 0.4 }));
    lg.position.set(s * 0.96, 1.8, -1.3);
    lg.rotation.y = (s * Math.PI) / 2;
    g.add(lg);
  }
  g.traverse((m) => {
    if (m.isMesh) m.castShadow = true;
  });
  g.userData = { wheels, att, hb, auger, beacons, wheel, seat: new THREE.Vector3(0, 2.75, 0.05), length: 6.0, width: 2.6, plowZ: 3.4, chuteTip: new THREE.Vector3(1.35, 2.02, 3.1) };
  return g;
}
