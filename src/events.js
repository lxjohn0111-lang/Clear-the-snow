// Random funny events that keep every session surprising.
import * as THREE from 'three';
import { Character, KIDS, mat as cmat } from './characters.js';
import { M, box, rbox, cyl, sph, MAT } from './mk.js';
import * as P from './props.js';

const _v = new THREE.Vector3();
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ---------------- Biscuit the corgi ----------------
export function corgiModel() {
  const g = new THREE.Group();
  const fur = cmat('fur', '#e39a48');
  const white = cmat('fur', '#fbf3e6');
  const dark = MAT.std('#1a1412', 0.4);
  const body = new THREE.Group();
  body.position.y = 0.3;
  g.add(body);
  body.add(M(new THREE.CapsuleGeometry(0.16, 0.34, 8, 16), fur, 0, 0, 0, Math.PI / 2, 0, 0));
  const belly = M(new THREE.CapsuleGeometry(0.13, 0.3, 8, 14), white, 0, -0.045, 0.02, Math.PI / 2, 0, 0);
  body.add(belly);
  // chest fluff
  body.add(sph(0.13, white, 0, -0.01, 0.25, 14, 10));
  // head
  const head = new THREE.Group();
  head.position.set(0, 0.16, 0.34);
  body.add(head);
  head.add(sph(0.15, fur, 0, 0, 0, 20, 14));
  const muzzle = sph(0.085, white, 0, -0.045, 0.11, 16, 12);
  muzzle.scale.set(1.1, 0.8, 1.2);
  head.add(muzzle);
  head.add(sph(0.11, white, 0, -0.02, 0.06, 14, 10)); // blaze
  head.add(sph(0.028, dark, 0, -0.02, 0.21, 10, 8)); // nose
  const tongue = M(new THREE.CapsuleGeometry(0.022, 0.04, 4, 8), MAT.std('#f07a8a', 0.5), 0, -0.1, 0.15, 0.4, 0, 0);
  head.add(tongue);
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * 0.065, 0.045, 0.12);
    head.add(eye);
    eye.add(sph(0.042, cmat('eye', '#ffffff'), 0, 0, 0, 14, 10));
    eye.add(sph(0.024, cmat('gloss', '#15100c'), 0, 0, 0.028, 12, 8));
    eye.add(sph(0.008, MAT.glow('#ffffff', 1), 0.008, 0.01, 0.048, 6, 4));
    const ear = new THREE.Group();
    ear.position.set(s * 0.085, 0.1, -0.02);
    ear.rotation.z = -s * 0.3;
    head.add(ear);
    ear.add(M(new THREE.ConeGeometry(0.06, 0.16, 12), fur, 0, 0.07, 0));
    ear.add(M(new THREE.ConeGeometry(0.035, 0.11, 10), MAT.std('#f0b9a0', 0.7), 0, 0.06, 0.018));
    g.userData['ear' + s] = ear;
  }
  // collar
  const collar = M(new THREE.TorusGeometry(0.11, 0.018, 8, 20), MAT.plastic('#d6302b'), 0, 0.06, 0.22, 0.5, 0, 0);
  body.add(collar);
  body.add(sph(0.022, MAT.metal('#e8b53a', 0.25), 0, -0.04, 0.3, 10, 8));
  // legs
  const legs = [];
  for (const [x, z] of [
    [-0.09, 0.2],
    [0.09, 0.2],
    [-0.09, -0.2],
    [0.09, -0.2],
  ]) {
    const l = new THREE.Group();
    l.position.set(x, 0.2, z);
    g.add(l);
    l.add(M(new THREE.CapsuleGeometry(0.045, 0.1, 4, 10), white, 0, -0.09, 0));
    l.add(sph(0.05, white, 0, -0.17, 0.015, 10, 8));
    legs.push(l);
  }
  // tail fluff
  const tail = sph(0.07, fur, 0, 0.1, -0.33, 12, 10);
  body.add(tail);
  g.userData.body = body;
  g.userData.head = head;
  g.userData.legs = legs;
  g.userData.tail = tail;
  g.userData.tongue = tongue;
  g.traverse((m) => {
    if (m.isMesh) m.castShadow = true;
  });
  return g;
}

function giftModel() {
  const g = new THREE.Group();
  const red = MAT.paint('#d6302b');
  const gold = MAT.paint('#f2c14e');
  const b = new THREE.Group();
  g.add(b);
  b.add(rbox(0.6, 0.5, 0.6, 0.04, red, 0, 0.25, 0));
  b.add(rbox(0.66, 0.12, 0.66, 0.03, red, 0, 0.53, 0));
  b.add(box(0.1, 0.52, 0.62, gold, 0, 0.26, 0));
  b.add(box(0.62, 0.52, 0.1, gold, 0, 0.26, 0));
  b.add(box(0.11, 0.13, 0.68, gold, 0, 0.53, 0));
  b.add(box(0.68, 0.13, 0.11, gold, 0, 0.53, 0));
  for (const s of [-1, 1]) {
    const loop = M(new THREE.TorusGeometry(0.1, 0.03, 8, 16), gold, s * 0.09, 0.66, 0, 0, 0, s * 0.6);
    b.add(loop);
  }
  b.add(sph(0.05, gold, 0, 0.63, 0, 10, 8));
  g.userData.box = b;
  g.traverse((m) => {
    if (m.isMesh) m.castShadow = true;
  });
  return g;
}

function cocoaCart() {
  const g = new THREE.Group();
  const red = MAT.paint('#c8342b');
  const cream = MAT.paint('#f4ead8');
  g.add(rbox(1.6, 0.9, 0.8, 0.06, cream, 0, 0.75, 0));
  for (let i = 0; i < 4; i++) g.add(box(0.2, 0.9, 0.82, red, -0.6 + i * 0.4, 0.75, 0));
  g.add(rbox(1.75, 0.08, 0.95, 0.03, MAT.wood('#8a5a3a'), 0, 1.24, 0));
  for (const s of [-1, 1]) {
    const w = M(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 18), MAT.rubber(), s * 0.6, 0.22, 0.42, 0, 0, Math.PI / 2);
    w.rotation.set(Math.PI / 2, 0, 0);
    g.add(w);
  }
  // umbrella
  g.add(cyl(0.025, 0.025, 1.4, MAT.metal('#ccc', 0.3), 0, 1.9, 0, 8));
  const umb = M(new THREE.ConeGeometry(1.1, 0.5, 16, 1, true), red, 0, 2.6, 0);
  umb.material = red;
  g.add(umb);
  // giant mug sign
  const mug = new THREE.Group();
  mug.position.set(0, 1.55, 0);
  g.add(mug);
  mug.add(cyl(0.18, 0.16, 0.32, cream, 0, 0, 0, 20));
  mug.add(cyl(0.165, 0.165, 0.02, MAT.std('#6b3a22', 0.4), 0, 0.15, 0, 20));
  mug.add(M(new THREE.TorusGeometry(0.09, 0.03, 8, 16), cream, 0.2, 0, 0));
  for (let i = 0; i < 3; i++) mug.add(sph(0.05, MAT.std('#ffffff', 0.9), -0.06 + i * 0.06, 0.18 + (i % 2) * 0.03, 0, 8, 6));
  const sign = P.facadeSign('FREE COCOA', 1.4, 0.32, { bg: '#6b3a22', fg: '#fff3d6', border: '#f2c14e', glow: 0.4 });
  sign.position.set(0, 1.0, 0.42);
  g.add(sign);
  g.traverse((m) => {
    if (m.isMesh) m.castShadow = true;
  });
  return g;
}

export class Events {
  constructor(g) {
    this.g = g;
    this.t = 70; // first surprise after ~a minute of play
    this.active = null;
    this.last = {};
    this.blizzardOn = false;
    this.rushT = 0;
    this.stormT = 0;
    this.speedT = 0;
    this.goldenT = 0;
    this.objects = [];
    this.adOfferT = 150;
  }

  get payMult() {
    return (this.rushT > 0 ? 2 : 1) * (this.stormT > 0 ? 1.5 : 1) * (this.goldenT > 0 ? 2 : 1);
  }

  update(dt) {
    const g = this.g;
    this.rushT = Math.max(0, this.rushT - dt);
    this.stormT = Math.max(0, this.stormT - dt);
    this.speedT = Math.max(0, this.speedT - dt);
    this.goldenT = Math.max(0, this.goldenT - dt);
    // blizzard visuals
    const bt = this.stormT > 0 ? 1 : 0;
    g.sky.blizzard += (bt - g.sky.blizzard) * Math.min(1, dt * 0.35);
    this.blizzardOn = g.sky.blizzard > 0.4;
    g.audio.loop('wind', 0.06 + g.sky.blizzard * 0.4, 1);
    if (this.active) {
      const a = this.active;
      a.time -= dt;
      const alive = a.update(dt);
      g.ui.eventTimer(a.time / a.dur);
      if (!alive || a.time <= 0) {
        if (a.end) a.end(a.time <= 0 && alive);
        this.active = null;
        g.ui.eventEnd();
        this.t = 55 + Math.random() * 55;
      }
    } else if (g.ready && !g.player.inVehicle) {
      this.t -= dt;
      if (this.t <= 0) this.start();
    } else if (g.player.inVehicle) {
      this.t -= dt * 0.5;
      if (this.t <= 0) this.start(['rush', 'blizzard', 'express']);
    }
    // rewarded-ad offer: double earnings
    this.adOfferT -= dt;
    if (this.adOfferT <= 0) {
      this.adOfferT = 240 + Math.random() * 120;
      if (this.goldenT <= 0) g.ui.adOffer();
    }
    for (const o of this.objects) if (o.tick) o.tick(dt);
  }

  start(only) {
    const g = this.g;
    const types = only || ['blizzard', 'kids', 'dog', 'cocoa', 'rush', 'car', 'gift', 'express'];
    const now = g.time;
    const cands = types.filter((t) => now - (this.last[t] ?? -1e9) > (t === 'blizzard' ? 420 : 200) && this['_' + t + 'Ok']());
    if (!cands.length) {
      this.t = 20;
      return;
    }
    const type = pick(cands);
    this.last[type] = now;
    const ev = this['_' + type]();
    if (!ev) {
      this.t = 20;
      return;
    }
    ev.type = type;
    ev.time = ev.dur;
    this.active = ev;
    g.audio.jingle();
    g.ui.eventStart(ev.title, ev.desc, ev.icon);
    g.onEvent(type);
  }

  // ---------- helpers ----------
  _openSpot(minD, maxD, onLawn = true) {
    const g = this.g;
    const p = g.player.pos;
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2,
        d = minD + Math.random() * (maxD - minD);
      const x = p.x + Math.cos(a) * d,
        z = p.z + Math.sin(a) * d;
      if (x < -115 || x > 145 || z < -66 || z > 66) continue;
      if (g.world.blocked(x, z, 1.2)) continue;
      if (onLawn && g.world.inHole(x, z, 0.5)) continue;
      return new THREE.Vector3(x, g.world.baseHeight(x, z), z);
    }
    return null;
  }

  _addObj(obj) {
    this.objects.push(obj);
    if (obj.mesh) this.g.scene.add(obj.mesh);
    return obj;
  }
  _removeObj(obj) {
    const i = this.objects.indexOf(obj);
    if (i >= 0) this.objects.splice(i, 1);
    if (obj.mesh) this.g.scene.remove(obj.mesh);
    if (obj.chars) for (const c of obj.chars) this.g.scene.remove(c.root);
  }

  // ---------- blizzard ----------
  _blizzardOk() {
    return true;
  }
  _blizzard() {
    const g = this.g;
    this.stormT = 50;
    g.jobs.refillAll(true);
    return {
      title: 'BLIZZARD!',
      desc: 'Fresh snow everywhere · Storm pay ×1.5',
      icon: '🌨',
      dur: 50,
      update: () => true,
      end: () => g.ui.toast('The storm passed. Time to dig out Frostbrook!', 'info'),
    };
  }

  // ---------- rush hour ----------
  _rushOk() {
    return true;
  }
  _rush() {
    this.rushT = 60;
    return { title: 'RUSH HOUR!', desc: 'Everyone needs snow gone NOW · All pay ×2', icon: '⏱', dur: 60, update: () => true };
  }

  // ---------- express job ----------
  _expressOk() {
    return this.g.jobs.list.some((j) => ['open', 'active'].includes(this.g.jobs.status(j)) && this.g.state.done[j.def.id] > 0);
  }
  _express() {
    const g = this.g;
    const js = g.jobs.list.filter((j) => ['open', 'active'].includes(g.jobs.status(j)) && g.state.done[j.def.id] > 0);
    if (!js.length) return null;
    js.sort((a, b) => Math.hypot(a.field.x - g.player.pos.x, a.field.z - g.player.pos.z) - Math.hypot(b.field.x - g.player.pos.x, b.field.z - g.player.pos.z));
    const j = js[0];
    const dur = Math.min(150, 45 + j.area * 0.25 + Math.hypot(j.field.x - g.player.pos.x, j.field.z - g.player.pos.z) * 0.3);
    j.expressT = dur;
    g.ui.bubble(j.client, pick(['HURRY! My in-laws arrive any minute!', 'Express job! Double pay if you rush!', 'The bakery truck is coming! Quick!']), 4);
    g.questTarget = j;
    return {
      title: 'EXPRESS JOB!',
      desc: `Clear ${j.def.name} before time runs out · Pay ×2`,
      icon: '⚡',
      dur,
      update: () => j.expressT > 0 && (g.jobs.status(j) === 'open' || g.jobs.status(j) === 'active'),
      end: (timeout) => {
        if (timeout) {
          j.expressT = 0;
          g.ui.toast('Too slow… the express bonus melted away.', 'warn');
        }
        g.questTarget = null;
      },
      marker: () => j.client.root.position,
    };
  }

  // ---------- kids snowball ambush ----------
  _kidsOk() {
    return !this.g.player.inVehicle;
  }
  _kids() {
    const g = this.g;
    const kids = [];
    const reward = Math.max(15, Math.round(g.incomeRate() * 8));
    for (let i = 0; i < 3; i++) {
      const s = this._openSpot(11, 17);
      if (!s) continue;
      const c = new Character({ ...KIDS[(i + Math.floor(Math.random() * 4)) % 4] });
      c.root.position.copy(s);
      g.scene.add(c.root);
      kids.push({ c, hits: 0, cd: 1 + Math.random() * 1.5, done: false, x: s.x, z: s.z, run: Math.random() * 6, ang: Math.random() * 6.28 });
    }
    if (!kids.length) return null;
    let hitsTotal = 0;
    g.ui.bubble(kids[0].c, pick(['SNOWBALL FIGHT!!', 'Get the shovel guy!', 'Ambush! Charge!']), 2.5);
    const obj = this._addObj({ chars: kids.map((k) => k.c) });
    const ev = {
      title: 'SNOWBALL AMBUSH!',
      desc: 'Kids attack! Hit each one 3× [Right Click]',
      icon: '☃',
      dur: 50,
      kids,
      update: (dt) => {
        const cam = g.camera.position;
        const pp = g.player.pos;
        let left = 0;
        for (const k of kids) {
          const c = k.c;
          if (!k.done) left++;
          // circle-strafe around the player
          if (!k.done && c.state !== 'fall') {
            k.ang += dt * 0.25 * (k.c.o.seed % 2 ? 1 : -1);
            const want = 9;
            const tx = pp.x + Math.cos(k.ang) * want,
              tz = pp.z + Math.sin(k.ang) * want;
            const dx = tx - k.x,
              dz = tz - k.z;
            const d = Math.hypot(dx, dz);
            const sp = d > 0.5 ? Math.min(3.2, d) : 0;
            if (d > 0.01) {
              k.x += (dx / d) * sp * dt;
              k.z += (dz / d) * sp * dt;
            }
            _v.set(k.x, 0, k.z);
            g.world.collide(_v, 0.3);
            k.x = _v.x;
            k.z = _v.z;
            c.speed = sp;
            k.cd -= dt;
            if (k.cd <= 0 && c.state !== 'throw') {
              k.cd = 1.4 + Math.random() * 1.6;
              c.setState('throw', 0.5);
              k.throwAt = 0.28;
            }
            if (k.throwAt !== undefined) {
              k.throwAt -= dt;
              if (k.throwAt <= 0) {
                k.throwAt = undefined;
                const o = _v.set(k.x, c.root.position.y + 1.25, k.z);
                const tgt = cam.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.4, -0.2 + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1.4));
                const T = Math.max(0.45, o.distanceTo(tgt) / 15);
                const vel = new THREE.Vector3((tgt.x - o.x) / T, (tgt.y - o.y + 0.5 * 9.8 * T * T) / T, (tgt.z - o.z) / T);
                g.balls.throw(o.clone(), vel, 'kid');
                g.audio.whoosh();
              }
            }
          } else if (k.done && c.state !== 'fall') {
            // run home
            const dx = k.x - pp.x,
              dz = k.z - pp.z;
            const d = Math.hypot(dx, dz) || 1;
            k.x += (dx / d) * 3.5 * dt;
            k.z += (dz / d) * 3.5 * dt;
            c.speed = 3.5;
          } else c.speed = 0;
          const yaw = k.done && c.state !== 'fall' ? Math.atan2(k.x - pp.x, k.z - pp.z) : Math.atan2(cam.x - k.x, cam.z - k.z);
          c.root.rotation.y = yaw;
          c.root.position.set(k.x, g.world.surfaceHeight(k.x, k.z), k.z);
          c.lookTarget = cam;
          c.update(dt);
        }
        return left > 0;
      },
      end: (timeout) => {
        const won = kids.every((k) => k.done);
        if (won) {
          g.earn(reward * 2, null, 10, true);
          g.ui.toast(`🏆 Snowball Champion! +$${g.fmt(reward * 2)}`, 'gold');
          g.audio.fanfare();
        } else g.ui.toast('The kids ran off giggling. Rematch next time!', 'info');
        setTimeout(() => this._removeObj(obj), 4000);
      },
    };
    // targets
    for (const k of kids) {
      k.target = {
        owner: 'kid',
        get x() {
          return k.x;
        },
        get y() {
          return k.c.root.position.y + 0.85;
        },
        get z() {
          return k.z;
        },
        r: 0.55,
        onHit: () => {
          if (k.done) return;
          k.hits++;
          hitsTotal++;
          k.c.setState('fall', 1.8);
          g.audio.laugh();
          const p = new THREE.Vector3(k.x, k.c.root.position.y + 1.6, k.z);
          g.earn(reward / 3, p, 6);
          g.ui.hitMarker();
          if (k.hits >= 3) {
            k.done = true;
            g.ui.bubble(k.c, pick(['OK OK you win!', 'No fair, you have practice!', 'Mooom!']), 2.2);
          } else g.ui.bubble(k.c, pick(['Hey!', 'Lucky shot!', 'Ha! Missed me—oh.', 'Bullseye?!']), 1.4);
        },
      };
      g.extraTargets.push(k.target);
    }
    const oldEnd = ev.end;
    ev.end = (t) => {
      for (const k of kids) {
        const i = g.extraTargets.indexOf(k.target);
        if (i >= 0) g.extraTargets.splice(i, 1);
      }
      oldEnd(t);
    };
    return ev;
  }

  // ---------- runaway dog ----------
  _dogOk() {
    return !this.g.player.inVehicle;
  }
  _dog() {
    const g = this.g;
    const s = this._openSpot(14, 22);
    if (!s) return null;
    const mesh = corgiModel();
    mesh.position.copy(s);
    const ud = mesh.userData;
    const reward = Math.max(40, Math.round(g.incomeRate() * 15));
    const dog = { x: s.x, z: s.z, yaw: 0, ph: 0, turnT: 0, dir: Math.random() * 6.28, caught: false, celebrate: 0, barkT: 1 };
    const obj = this._addObj({ mesh });
    const owner = g.jobs.get('nguyen').client;
    g.ui.bubble(owner, 'BISCUIT! Come back!! Someone catch my corgi!', 4);
    return {
      title: 'RUNAWAY CORGI!',
      desc: `Catch Biscuit before he escapes · Reward $${g.fmt(reward)}`,
      icon: '🐕',
      dur: 60,
      marker: () => mesh.position,
      update: (dt) => {
        const pp = g.player.pos;
        const dx = dog.x - pp.x,
          dz = dog.z - pp.z;
        const d = Math.hypot(dx, dz);
        let sp = 0;
        if (dog.caught) {
          dog.celebrate += dt;
          mesh.position.y = g.world.baseHeight(dog.x, dog.z) + Math.abs(Math.sin(dog.celebrate * 9)) * 0.3;
          mesh.rotation.y += dt * 6;
          ud.tail.position.x = Math.sin(dog.celebrate * 30) * 0.05;
          return dog.celebrate < 2.2;
        }
        if (d < 1.2) {
          dog.caught = true;
          g.audio.bark();
          g.fx.confetti(dog.x, 1, dog.z, 50);
          g.earn(reward, new THREE.Vector3(dog.x, 1.4, dog.z), 10, true);
          g.ui.toast(`🐕 You caught Biscuit! +$${g.fmt(reward)}`, 'gold');
          g.ui.bubble(owner, 'My baby!! Thank you thank you!', 3);
          g.stats.dogs = (g.stats.dogs || 0) + 1;
          return true;
        }
        dog.turnT -= dt;
        if (d < 7) {
          // flee, with a playful zig-zag
          dog.dir = Math.atan2(dx, dz) + Math.sin(g.time * 3) * 0.7;
          sp = 5.1;
        } else {
          if (dog.turnT <= 0) {
            dog.turnT = 1 + Math.random() * 2;
            dog.dir += (Math.random() - 0.5) * 2.5;
          }
          sp = 2.6;
        }
        const ox = dog.x,
          oz = dog.z;
        dog.x += Math.sin(dog.dir) * sp * dt;
        dog.z += Math.cos(dog.dir) * sp * dt;
        _v.set(dog.x, 0, dog.z);
        if (g.world.collide(_v, 0.35)) dog.dir += Math.PI * 0.6;
        dog.x = _v.x;
        dog.z = _v.z;
        const vyaw = Math.atan2(dog.x - ox, dog.z - oz);
        let dy = vyaw - dog.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        dog.yaw += dy * Math.min(1, dt * 10);
        dog.ph += dt * sp * 4.5;
        mesh.position.set(dog.x, g.world.surfaceHeight(dog.x, dog.z, 0.3), dog.z);
        mesh.rotation.y = dog.yaw;
        ud.body.position.y = 0.3 + Math.abs(Math.sin(dog.ph)) * 0.04;
        ud.legs.forEach((l, i) => (l.rotation.x = Math.sin(dog.ph + (i % 2 ? 0 : Math.PI) + (i > 1 ? Math.PI : 0)) * 0.7));
        ud.tail.position.x = Math.sin(g.time * 25) * 0.04;
        ud.head.rotation.z = Math.sin(dog.ph * 0.5) * 0.1;
        ud['ear-1'].rotation.x = ud['ear1'].rotation.x = Math.sin(dog.ph) * 0.15;
        dog.barkT -= dt;
        if (dog.barkT <= 0 && d < 25) {
          dog.barkT = 2 + Math.random() * 3;
          g.audio.bark();
        }
        if (Math.random() < dt * 3) g.fx.puff(dog.x, mesh.position.y + 0.05, dog.z, 1, 0.1, 0.6, 0.15);
        return true;
      },
      end: (timeout) => {
        if (timeout && !dog.caught) g.ui.toast('Biscuit trotted home by himself. Good boy.', 'info');
        this._removeObj(obj);
      },
    };
  }

  // ---------- hot cocoa cart ----------
  _cocoaOk() {
    return true;
  }
  _cocoa() {
    const g = this.g;
    const mesh = cocoaCart();
    const x = -44.5,
      z = 6.3;
    mesh.position.set(x, g.world.baseHeight(x, z), z);
    const obj = this._addObj({ mesh });
    g.dynExtra.push({ x, z, r: 0.9 });
    let drank = false;
    const bo = g.jobs.get('cafe').client;
    g.ui.bubble(bo, 'FREE COCOA at the cart! Warm up, shovelers!', 4);
    const it = {
      pos: new THREE.Vector3(x, 1.2, z),
      r: 2.6,
      label: 'Drink hot cocoa ☕',
      action: () => {
        if (drank) return;
        drank = true;
        g.state.bladder = Math.min(1, g.state.bladder + 0.45);
        this.speedT = 45;
        g.audio.ahh();
        g.ui.toast('☕ Caffeinated! +30% speed for 45s (…and you might need a bathroom break)', 'gold');
        g.fx.steam(x, 1.6, z, 8);
      },
    };
    g.interactables.push(it);
    return {
      title: 'COCOA BREAK',
      desc: 'Free hot cocoa by the café · Speed boost!',
      icon: '☕',
      dur: 60,
      marker: () => it.pos,
      update: (dt) => {
        if (Math.random() < dt * 4) g.fx.steam(x, 1.75, z, 1);
        return !drank;
      },
      end: () => {
        const i = g.interactables.indexOf(it);
        if (i >= 0) g.interactables.splice(i, 1);
        const k = g.dynExtra.findIndex((d) => d.x === x && d.z === z);
        if (k >= 0) g.dynExtra.splice(k, 1);
        setTimeout(() => this._removeObj(obj), drank ? 3000 : 0);
      },
    };
  }

  // ---------- car stuck in a snowbank ----------
  _carOk() {
    return !this.g.player.inVehicle;
  }
  _car() {
    const g = this.g;
    const pp = g.player.pos;
    const spots = [];
    for (let x = -110; x <= 140; x += 6) {
      if (x > -64 && x < 12) continue; // Main Street contract zone
      if (x > 13 && x < 29) continue; // crossroads
      const z = x % 12 === 0 ? -2.4 : 2.4;
      const d = Math.hypot(x - pp.x, z - pp.z);
      if (d > 16 && d < 60 && !g.world.blocked(x, z, 2.2)) spots.push([x, z, d]);
    }
    if (!spots.length) return null;
    spots.sort((a, b) => a[2] - b[2]);
    const [x, z] = spots[Math.floor(Math.random() * Math.min(3, spots.length))];
    const mesh = new THREE.Group();
    const car = P.car(pick(['#c94a3a', '#3a7ac9', '#e8c24a', '#5aa86a', '#8a4fd1']), 7);
    car.rotation.y = Math.PI / 2;
    mesh.add(car);
    // snowbank around it
    const bank = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), MAT.snow());
    bank.scale.set(2.6, 0.55, 1.4);
    bank.position.set(0, 0.0, 0);
    mesh.add(bank);
    mesh.position.set(x, -0.3, z);
    mesh.rotation.z = 0.04;
    const obj = this._addObj({ mesh });
    const st = { push: 0, free: false, v: 0, t: 0, dir: 1, smokeT: 0, x, z };
    const driver = { x, z };
    const circ = [
      { x: x - 1.5, z, r: 1.0, onPush: (dx, dz, dt) => push(dx, dz, dt) },
      { x, z, r: 1.0, onPush: (dx, dz, dt) => push(dx, dz, dt) },
      { x: x + 1.5, z, r: 1.0, onPush: (dx, dz, dt) => push(dx, dz, dt) },
    ];
    const reward = Math.max(30, Math.round(g.incomeRate() * 12));
    const push = (dx, dz, dt) => {
      if (st.free) return;
      if (Math.abs(dx) > 0.55 && g.input.axis().y > 0.3) {
        st.push += dt;
        st.dir = Math.sign(dx);
        g.shakeCam(0.08);
        if (Math.random() < dt * 8) g.fx.puff(st.x - st.dir * 2.2, 0, st.z, 3, 0.4, 1.2, 0.4);
      }
    };
    for (const c of circ) g.dynExtra.push(c);
    return {
      title: 'STUCK CAR!',
      desc: `Push the car out of the snowbank [hold W against it] · $${g.fmt(reward)}`,
      icon: '🚗',
      dur: 75,
      marker: () => mesh.position,
      update: (dt) => {
        st.t += dt;
        if (!st.free) {
          st.smokeT -= dt;
          if (st.smokeT <= 0) {
            st.smokeT = 0.12;
            g.fx.puff(x + 1.9 * (st.t % 2 > 1 ? 1 : -1), 0.0, z + 0.7, 2, 0.2, 1.5, 0.35);
          }
          car.rotation.z = Math.sin(st.t * 30) * 0.01;
          g.ui.eventProgress(Math.min(1, st.push / 2.4));
          if (st.push > 2.4) {
            st.free = true;
            g.audio.honk();
            g.earn(reward, new THREE.Vector3(x, 2, z), 10, true);
            g.ui.toast(`🚗 Freed! The driver honks happily. +$${g.fmt(reward)}`, 'gold');
            for (const c of circ) {
              const i = g.dynExtra.indexOf(c);
              if (i >= 0) g.dynExtra.splice(i, 1);
            }
            bank.visible = false;
            g.fx.puff(x, 0.3, z, 30, 2.4, 2, 0.8);
          }
          return true;
        }
        st.v = Math.min(9, st.v + dt * 4);
        mesh.position.x += st.dir * st.v * dt;
        if (Math.random() < dt * 2) g.audio.honk();
        return st.t < 400 && Math.abs(mesh.position.x - x) < 60;
      },
      end: (timeout) => {
        for (const c of circ) {
          const i = g.dynExtra.indexOf(c);
          if (i >= 0) g.dynExtra.splice(i, 1);
        }
        if (timeout && !st.free) g.ui.toast('A tow truck pulled the car out. Too slow!', 'info');
        this._removeObj(obj);
      },
    };
  }

  // ---------- mystery present ----------
  _giftOk() {
    return !this.g.player.inVehicle;
  }
  _gift() {
    const g = this.g;
    const s = this._openSpot(25, 55);
    if (!s) return null;
    const mesh = giftModel();
    mesh.position.copy(s);
    const obj = this._addObj({ mesh });
    let opened = false;
    const it = {
      pos: new THREE.Vector3(s.x, s.y + 0.7, s.z),
      r: 2.2,
      label: 'Open the mystery present 🎁',
      action: () => {
        if (opened) return;
        opened = true;
        g.audio.fanfare();
        g.fx.confetti(s.x, s.y + 1, s.z, 120);
        const roll = Math.random();
        if (roll < 0.5) {
          const amt = Math.max(50, Math.round(g.incomeRate() * 40));
          g.earn(amt, it.pos.clone(), 12, true);
          g.ui.toast(`🎁 A stack of cash! +$${g.fmt(amt)}`, 'gold');
        } else if (roll < 0.8) {
          const id = g.freeUpgrade();
          if (id) g.ui.toast(`🎁 FREE UPGRADE: ${id}!`, 'gold');
          else {
            const amt = Math.max(50, Math.round(g.incomeRate() * 40));
            g.earn(amt, it.pos.clone(), 12, true);
          }
        } else {
          this.goldenT = 60;
          g.ui.toast('🎁 GOLDEN HOUR! ×2 earnings for 60s', 'gold');
        }
      },
    };
    g.interactables.push(it);
    return {
      title: 'MYSTERY PRESENT',
      desc: 'Someone left a gift in town. Find it before it gets buried!',
      icon: '🎁',
      dur: 90,
      marker: () => it.pos,
      update: (dt) => {
        mesh.userData.box.rotation.y += dt * 1.2;
        mesh.userData.box.position.y = 0.1 + Math.sin(g.time * 3) * 0.08;
        if (Math.random() < dt * 6) g.fx.sparkle(s.x, s.y + 0.6, s.z, 1, 0.6);
        return !opened;
      },
      end: () => {
        const i = g.interactables.indexOf(it);
        if (i >= 0) g.interactables.splice(i, 1);
        this._removeObj(obj);
      },
    };
  }
}
