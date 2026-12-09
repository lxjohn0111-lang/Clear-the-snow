// Drivable plow truck and the "Snow Beast" loader with a giant front blower.
import * as THREE from 'three';
import { truckModel, tractorModel } from './gear.js';

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

const SPEC = {
  truck: { make: truckModel, base: 11, accel: 6, wb: 3.35, park: [-88.5, 11, Math.PI], r: 1.15, plowZ: 3.35 },
  tractor: { make: tractorModel, base: 7.8, accel: 4.2, wb: 2.5, park: [-77.5, 10.8, Math.PI], r: 1.4, plowZ: 3.25 },
};

export class Vehicle {
  constructor(g, kind) {
    this.g = g;
    this.kind = kind;
    this.spec = SPEC[kind];
    this.model = this.spec.make();
    const ud = (this.ud = this.model.userData);
    for (const b of ud.beacons) b.material = b.material.clone();
    for (const w of ud.wheels) {
      w.rotation.order = 'YXZ';
      w.userData.r = w.position.y;
      w.userData.front = w.position.z > 0;
    }
    this.pos = new THREE.Vector3(this.spec.park[0], -0.3, this.spec.park[1]);
    this.yaw = this.spec.park[2];
    this.speed = 0;
    this.steer = 0;
    this.pitchV = 0;
    this.rollV = 0;
    this.y = -0.3;
    this.lookYaw = 0;
    this.lookPitch = -0.07;
    this.third = false;
    this.plowY = 0;
    this.camPos = new THREE.Vector3();
    this.camInit = false;
    this.diceV = 0;
    this.dice = 0;
    this.prevSpeed = 0;
    this.sprayAcc = 0;
    this.pileT = 0;
    this.model.visible = false;
    g.scene.add(this.model);
    this._place(0);
  }

  get owned() {
    return !!this.g.state.tools[this.kind];
  }

  fwd(out = new THREE.Vector3()) {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  width() {
    return this.kind === 'truck' ? this.g.stat('truckWidth') : this.g.stat('tractorWidth');
  }

  circles() {
    const f = this.fwd(_c);
    const L = this.ud.length;
    const r = this.spec.r;
    return [
      { x: this.pos.x, z: this.pos.z, r },
      { x: this.pos.x + f.x * L * 0.38, z: this.pos.z + f.z * L * 0.38, r },
      { x: this.pos.x - f.x * L * 0.36, z: this.pos.z - f.z * L * 0.36, r },
      { x: this.pos.x + f.x * (this.spec.plowZ + 0.1), z: this.pos.z + f.z * (this.spec.plowZ + 0.1), r: Math.min(1.6, this.width() * 0.45) },
    ];
  }

  park() {
    const [x, z, yaw] = this.spec.park;
    this.pos.set(x, -0.3, z);
    this.yaw = yaw;
    this.speed = 0;
    this._place(0);
  }

  _place(dt) {
    const W = this.g.world;
    const f = this.fwd(_a);
    const L = this.ud.length * 0.4;
    const hF = W.baseHeight(this.pos.x + f.x * L, this.pos.z + f.z * L);
    const hB = W.baseHeight(this.pos.x - f.x * L, this.pos.z - f.z * L);
    const hC = (hF + hB) / 2;
    const k = dt ? 10 : 1e6;
    this.y = damp(this.y, hC, k, dt || 1);
    this.pitchV = damp(this.pitchV, Math.atan2(hB - hF, L * 2), k, dt || 1);
    this.model.position.set(this.pos.x, this.y, this.pos.z);
    this.model.rotation.set(0, 0, 0);
    this.model.rotation.order = 'YXZ';
    this.model.rotation.y = this.yaw;
    this.model.rotation.x = this.pitchV + this.rollV * 0.3;
    this.model.rotation.z = this.rollV;
  }

  enter() {
    const g = this.g;
    g.player.inVehicle = this;
    this.lookYaw = 0;
    this.lookPitch = -0.07;
    this.camInit = false;
    g.audio.beep();
    g.ui.toast(this.kind === 'truck' ? '🚚 Plow Truck – [W/S] drive · [A/D] steer · [V] camera · [E] exit' : '🚜 Snow Beast – [W/S] drive · [A/D] steer · [V] camera · [E] exit', 'info');
    g.onEnterVehicle(this);
  }

  exit() {
    const g = this.g;
    const W = g.world;
    const f = this.fwd(_a);
    const rx = -f.z,
      rz = f.x; // left side (+x when facing +z)
    const side = this.ud.width / 2 + 1.0;
    const tries = [
      [rx * side, rz * side],
      [-rx * side, -rz * side],
      [-f.x * (this.ud.length / 2 + 1.2), -f.z * (this.ud.length / 2 + 1.2)],
      [f.x * (this.ud.length / 2 + 2), f.z * (this.ud.length / 2 + 2)],
    ];
    let px = this.pos.x + tries[0][0],
      pz = this.pos.z + tries[0][1];
    for (const [dx, dz] of tries) {
      const x = this.pos.x + dx,
        z = this.pos.z + dz;
      if (!W.blocked(x, z, 0.4)) {
        px = x;
        pz = z;
        break;
      }
    }
    g.player.inVehicle = null;
    g.input.pressed.delete('KeyE'); // don't re-enter via the interact prompt this frame
    g.player.teleport(px, pz, this.yaw + Math.PI);
    g.player.pitch = -0.3;
    this.speed = 0;
    g.audio.loop('engine', 0);
    if (this.kind === 'tractor') g.audio.loop('blower', 0);
    g.audio.loop('scrape', 0);
    g.audio.beep();
  }

  update(dt) {
    const g = this.g;
    this.model.visible = this.owned;
    if (!this.owned) return;
    const driving = g.player.inVehicle === this;
    const inp = g.input;
    const controls = driving && g.controls;
    const ud = this.ud;
    const spec = this.spec;
    const maxV = spec.base * (this.kind === 'truck' ? g.stat('truckSpeed') : g.stat('tractorSpeed'));
    let thr = 0,
      st = 0,
      brake = false;
    if (controls) {
      const ax = inp.axis();
      thr = ax.y;
      st = -ax.x;
      brake = inp.down('Space');
      if (inp.hit('KeyV')) this.third = !this.third;
      if (inp.hit('KeyE')) {
        this.exit();
        return;
      }
      if (inp.hit('KeyH')) {
        g.audio.honk();
        g.onHonk(this);
      }
    }
    // ---------- dynamics ----------
    const fwd = this.fwd(_a);
    if (thr > 0.05) {
      if (this.speed < -0.3) this.speed += 14 * dt;
      else this.speed = Math.min(maxV * thr, this.speed + spec.accel * dt);
    } else if (thr < -0.05) {
      if (this.speed > 0.3) this.speed -= 14 * dt;
      else this.speed = Math.max(-maxV * 0.45, this.speed - spec.accel * 0.8 * dt);
    } else {
      this.speed = damp(this.speed, 0, 1.6, dt);
    }
    if (brake) this.speed = damp(this.speed, 0, 6, dt);
    // snow resistance while plowing
    const plowing = this.plowLoad || 0;
    this.speed *= 1 - Math.min(0.5, plowing * 0.9) * dt;
    this.steer = damp(this.steer, st, 4, dt);
    const sa = this.steer * 0.55;
    // arcade assist: allow a slow pivot when wedged against something
    const turnV = Math.abs(this.speed) < 1.2 && Math.abs(thr) > 0.05 ? Math.sign(thr) * 1.2 : this.speed;
    this.yaw += (turnV / spec.wb) * Math.tan(sa) * dt;
    const ox = this.pos.x,
      oz = this.pos.z;
    this.pos.x += fwd.x * this.speed * dt;
    this.pos.z += fwd.z * this.speed * dt;
    // collisions: test several circles along the body
    const W = g.world;
    let hit = false;
    const cs = this.circles();
    for (const c of cs) {
      _b.set(c.x, 0, c.z);
      if (W.collide(_b, c.r)) {
        this.pos.x += _b.x - c.x;
        this.pos.z += _b.z - c.z;
        hit = true;
      }
    }
    // NPCs are obstacles: stop for them
    for (const n of g.npcCircles) {
      for (const c of cs) {
        const d = Math.hypot(c.x - n.x, c.z - n.z);
        if (d < c.r + n.r) {
          this.pos.x = ox;
          this.pos.z = oz;
          if (Math.abs(this.speed) > 1.5 && n.onBump) n.onBump();
          this.speed *= -0.1;
          break;
        }
      }
    }
    if (hit) {
      if (Math.abs(this.speed) > 3) {
        g.audio.thud();
        g.shakeCam(0.5);
      }
      this.speed *= -0.25;
    }
    // ---------- visuals ----------
    const accel = (this.speed - this.prevSpeed) / Math.max(dt, 1e-3);
    this.prevSpeed = this.speed;
    this.rollV = damp(this.rollV, -this.steer * Math.min(1, Math.abs(this.speed) / maxV) * 0.04, 4, dt);
    this._place(dt);
    for (const w of ud.wheels) {
      w.rotation.x += (this.speed * dt) / w.userData.r;
      if (w.userData.front) w.rotation.y = sa * (this.kind === 'tractor' ? -1 : 1) * (this.kind === 'tractor' ? 0 : 1);
    }
    if (this.kind === 'tractor') {
      // articulated-ish: rear wheels counter-steer a touch
      for (const w of ud.wheels) w.rotation.y = (w.userData.front ? 0.6 : -0.6) * sa * 0.6;
    }
    ud.wheel.rotation.y = -this.steer * 2.6;
    const t = g.time;
    ud.beacons.forEach((b, i) => {
      const on = driving ? 0.5 + 0.5 * Math.sin(t * 9 + i * Math.PI) : 0.25;
      b.material.color.setRGB(1 * (0.4 + on * 1.4), 0.55 * (0.4 + on * 1.4), 0.08);
    });
    if (ud.dice) {
      this.diceV += (-accel * 0.02 - this.dice * 8) * dt;
      this.diceV *= Math.exp(-dt * 2);
      this.dice += this.diceV * dt * 10;
      for (const d of ud.dice) d.rotation.x = this.dice;
    }
    if (ud.bobHead) ud.bobHead.rotation.z = Math.sin(t * 9) * Math.min(0.5, Math.abs(this.speed) * 0.05 + 0.05);

    // ---------- clearing ----------
    const width = this.width();
    let removed = 0;
    if (this.kind === 'truck') {
      ud.pb.scale.x = width;
      const down = driving && this.speed > -0.2;
      this.plowY = damp(this.plowY, down ? 0 : 0.28, 6, dt);
      ud.plow.position.y = this.plowY;
    } else {
      ud.hb.scale.x = width;
      ud.auger.rotation.x += dt * (driving ? 16 : 0);
      this.plowY = damp(this.plowY, driving && this.speed > -0.2 ? 0 : 0.25, 6, dt);
      ud.att.position.y = this.plowY;
    }
    if (driving && this.plowY < 0.05 && this.speed > 0.15) {
      const cx = this.pos.x + fwd.x * spec.plowZ,
        cz = this.pos.z + fwd.z * spec.plowZ;
      const lot = W.lotAt(cx, cz, 0.3);
      if (lot && g.jobs.canClear(lot, this.kind)) {
        const vol = lot.field.scrape(cx, cz, fwd.x, fwd.z, width * 0.98, 0.8 + this.speed * dt, Infinity, 1);
        if (vol > 0) {
          removed = vol;
          g.onCleared(lot, vol, this.kind);
        }
      }
    }
    this.plowLoad = damp(this.plowLoad || 0, removed / Math.max(dt, 1e-3) * 0.15, 6, dt);
    const rx = -fwd.z,
      rz = fwd.x; // left
    if (removed > 0) {
      this.sprayAcc += removed;
      if (this.kind === 'truck') {
        // snow rolls off the right end of the blade
        const ex = this.pos.x + fwd.x * (spec.plowZ + 0.2) - rx * width * 0.5,
          ez = this.pos.z + fwd.z * (spec.plowZ + 0.2) - rz * width * 0.5;
        const n = Math.min(10, 2 + Math.round(removed * 30));
        g.fx.spray(ex, this.y + 0.6, ez, -rx * 0.8 + fwd.x * 0.4, 0.55, -rz * 0.8 + fwd.z * 0.4, n, 4.5, 0.35);
        if (Math.random() < 0.3) g.fx.puff(this.pos.x + fwd.x * (spec.plowZ + 0.4), this.y + 0.5, this.pos.z + fwd.z * (spec.plowZ + 0.4), 3, width * 0.3, 1.2, 0.5);
      } else {
        const tip = this.model.localToWorld(_b.copy(ud.chuteTip));
        const n = Math.min(26, 4 + Math.round(removed * 25));
        g.fx.spray(tip.x, tip.y, tip.z, -rx * 0.8 + fwd.x * 0.25, 0.75, -rz * 0.8 + fwd.z * 0.25, n, 13, 0.16);
      }
    }
    this.pileT -= dt;
    if (this.sprayAcc > 0.3 && this.pileT <= 0) {
      this.pileT = 0.3;
      const off = this.kind === 'truck' ? width * 0.5 + 0.8 : 9;
      const lx = this.pos.x + fwd.x * (spec.plowZ - (this.kind === 'truck' ? 0 : 1)) - rx * off,
        lz = this.pos.z + fwd.z * (spec.plowZ - (this.kind === 'truck' ? 0 : 1)) - rz * off;
      if (!W.lotAt(lx, lz, 0.4)) g.fx.piles.add(lx, W.baseHeight(lx, lz), lz, this.sprayAcc * 0.8);
      this.sprayAcc = 0;
    }
    // ---------- audio ----------
    if (driving) {
      const rev = Math.abs(this.speed) / maxV;
      g.audio.loop('engine', 0.28 + Math.abs(thr) * 0.18, (this.kind === 'truck' ? 0.9 : 0.7) + rev * 1.1 + plowing * 0.1);
      g.audio.loop('scrape', removed > 0 ? 0.25 : 0, 0.6);
      if (this.kind === 'tractor') g.audio.loop('blower', 0.35 + (removed > 0 ? 0.2 : 0), 0.55);
    }
  }

  // camera while driving
  camera(dt) {
    const g = this.g,
      inp = g.input,
      cam = g.camera;
    if (g.controls) {
      const sens = 0.0021 * (g.settings.sens || 1);
      this.lookYaw -= inp.mdx * sens;
      this.lookPitch -= inp.mdy * sens * (g.settings.invertY ? -1 : 1);
      this.lookYaw = Math.max(-2.3, Math.min(2.3, this.lookYaw));
      this.lookPitch = Math.max(-1.1, Math.min(0.7, this.lookPitch));
      if (Math.abs(inp.mdx) < 0.5 && Math.abs(this.speed) > 3) this.lookYaw = damp(this.lookYaw, 0, 0.8, dt);
    }
    cam.rotation.order = 'YXZ';
    this.model.updateMatrixWorld(true);
    const shake = g.camShake || 0;
    const rumble = (Math.random() - 0.5) * (0.004 + Math.abs(this.speed) * 0.0006 + shake * 0.04);
    if (!this.third) {
      const seat = this.model.localToWorld(_a.copy(this.ud.seat));
      cam.position.copy(seat);
      cam.position.y += rumble;
      cam.rotation.set(this.lookPitch + this.pitchV * -1 + rumble, this.yaw + Math.PI + this.lookYaw, -this.rollV);
      this.camInit = false;
    } else {
      const f = this.fwd(_b);
      const yaw = this.yaw + this.lookYaw;
      const dist = this.kind === 'truck' ? 10 : 12;
      const tx = this.pos.x - Math.sin(yaw) * dist,
        tz = this.pos.z - Math.cos(yaw) * dist;
      const ty = this.y + 4.6 - this.lookPitch * 6;
      _c.set(tx, ty, tz);
      if (!this.camInit) {
        this.camPos.copy(_c);
        this.camInit = true;
      }
      this.camPos.lerp(_c, 1 - Math.exp(-dt * 6));
      cam.position.copy(this.camPos);
      cam.lookAt(this.pos.x + f.x * 2, this.y + 1.6, this.pos.z + f.z * 2);
    }
    cam.updateMatrixWorld(true);
  }
}

export class Vehicles {
  constructor(g) {
    this.g = g;
    this.list = { truck: new Vehicle(g, 'truck'), tractor: new Vehicle(g, 'tractor') };
  }
  get all() {
    return Object.values(this.list);
  }
  summon(kind) {
    const g = this.g;
    const v = this.list[kind];
    if (!v.owned) {
      g.ui.toast(`🔒 ${g.data.TOOLS[kind].name} – buy it in the shop [Tab]`, 'warn');
      g.audio.error();
      return;
    }
    if (g.player.inVehicle) return;
    const p = g.player.pos;
    const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z);
    if (d > 7) {
      // valet: drop the vehicle next to the player, facing where they look
      const W = g.world;
      const yaw = g.player.yaw + Math.PI; // vehicle forward = player look dir
      const fx = Math.sin(yaw),
        fz = Math.cos(yaw);
      let placed = false;
      for (const off of [3.2, 4.5, 6]) {
        for (const side of [1, -1]) {
          const x = p.x + fx * off,
            z = p.z + fz * off;
          const xs = x + fz * side * 1.0,
            zs = z - fx * side * 1.0;
          let ok = true;
          for (let k = -2; k <= 2; k++) if (W.blocked(xs + fx * k, zs + fz * k, v.spec.r)) ok = false;
          if (ok) {
            v.pos.set(xs, 0, zs);
            v.yaw = yaw;
            placed = true;
            break;
          }
        }
        if (placed) break;
      }
      if (!placed) {
        g.ui.toast('No room for the vehicle here – try an open street', 'warn');
        g.audio.error();
        return;
      }
      v.speed = 0;
      v._place(0);
      g.fx.puff(v.pos.x, v.y + 0.8, v.pos.z, 30, 2, 2.5, 1.2);
      g.audio.pop();
    }
    v.enter();
  }
  update(dt) {
    for (const v of this.all) v.update(dt);
  }
}
