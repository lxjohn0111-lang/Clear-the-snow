// Contracts: each lot has a client, a status, milestone payouts, a satisfying finish and snow that comes back.
import * as THREE from 'three';
import { JOBS, TOOLS } from './data.js';
import { Character, CAST } from './characters.js';

export const DONE_AT = 0.92;
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Jobs {
  constructor(g) {
    this.g = g;
    this.list = [];
    this.byId = {};
    for (const lot of g.world.lots) {
      const def = lot.def;
      const c = new Character({ ...CAST[def.client] });
      const [x, z] = def.clientPos;
      c.root.position.set(x, g.world.surfaceHeight(x, z), z);
      c.root.rotation.y = def.clientYaw;
      g.scene.add(c.root);
      const area = (def.rect[1] - def.rect[0]) * (def.rect[3] - def.rect[2]);
      const j = {
        def,
        lot,
        field: lot.field,
        client: c,
        area,
        milestone: 0,
        sweeping: -1,
        cool: 0,
        refill: -1,
        greetT: 0,
        lineT: 0,
        saidHalf: false,
        activeBy: null,
        lastBy: 'player',
        idleT: 3 + Math.random() * 5,
        home: new THREE.Vector3(x, 0, z),
        homeYaw: def.clientYaw,
        startTime: 0,
        crewOn: 0,
      };
      lot.job = j;
      this.list.push(j);
      this.byId[def.id] = j;
      lot.field.onCellCleared = null;
    }
  }

  available(j) {
    const S = this.g.state;
    if (j.def.requires && !(S.done[j.def.requires] > 0)) return false;
    if (j.def.needTool && !S.tools[j.def.needTool]) return false;
    return true;
  }

  status(j) {
    if (!this.available(j)) return 'locked';
    if (j.sweeping >= 0) return 'finishing';
    if (j.refill >= 0) return 'snowing';
    if (j.cool > 0) return 'cool';
    return j.field.progress > 0.02 ? 'active' : 'open';
  }

  lockReason(j) {
    const S = this.g.state;
    if (j.def.requires && !(S.done[j.def.requires] > 0)) return `Finish "${this.byId[j.def.requires].def.name}" first`;
    if (j.def.needTool && !S.tools[j.def.needTool]) return `Needs the ${TOOLS[j.def.needTool].name}`;
    return '';
  }

  payFor(j) {
    const S = this.g.state;
    const loyal = 1 + Math.min(10, S.done[j.def.id] || 0) * 0.05;
    return j.def.pay * this.g.stat('pay') * loyal;
  }

  canClear(lot, tool) {
    const j = lot.job;
    if (!j) return true;
    const st = this.status(j);
    const g = this.g;
    if (st === 'locked') {
      if (tool !== 'crew' && g.time - (j.lockHintAt || -9) > 2.5) {
        j.lockHintAt = g.time;
        g.ui.hint(`🔒 ${j.def.name}: ${this.lockReason(j)}`, 2.2);
        g.audio.error();
      }
      return false;
    }
    if (st === 'snowing' || st === 'finishing') return false;
    if (tool !== 'crew') {
      j.activeBy = 'player';
      if (st === 'open' && g.time - j.greetT > 20) this._greet(j);
    }
    j.lastBy = tool === 'crew' ? 'crew' : 'player';
    return true;
  }

  _say(j, kind, dur = 3.2) {
    const lines = j.def.lines[kind];
    if (!lines) return;
    j.lineT = this.g.time;
    j.client.say();
    this.g.ui.bubble(j.client, pick(lines), dur);
  }

  _greet(j) {
    j.greetT = this.g.time;
    j.client.setState('wave', 1.8);
    this._say(j, 'hello');
  }

  // a cell was cleared somewhere – handle milestone payouts
  onCleared(lot) {
    const j = lot.job;
    if (!j || j.sweeping >= 0) return;
    const p = j.field.progress;
    const m = Math.floor(Math.min(0.9, p) * 10);
    if (m > j.milestone && this.status(j) !== 'locked') {
      const pay = this.payFor(j);
      for (let k = j.milestone + 1; k <= m; k++) {
        const pos = this._milestonePos(j);
        this.g.earn(pay * 0.04, pos, k);
      }
      j.milestone = m;
      if (p >= 0.5 && !j.saidHalf) {
        j.saidHalf = true;
        j.client.setState(Math.random() < 0.5 ? 'clap' : 'cheer', 1.6);
        this._say(j, 'half', 2.6);
      }
    }
  }

  _milestonePos(j) {
    const g = this.g;
    if (j.lastBy === 'player' && !g.player.inVehicle) {
      const p = g.player.pos;
      const f = g.player.forward(new THREE.Vector3());
      return new THREE.Vector3(p.x + f.x * 1.6, p.y + 0.6, p.z + f.z * 1.6);
    }
    if (j.lastBy === 'player' && g.player.inVehicle) {
      const v = g.player.inVehicle;
      return new THREE.Vector3(v.pos.x, v.y + 3, v.pos.z);
    }
    const s = j.field.randomSnowPoint() || { x: j.lot.field.x, z: j.lot.field.z };
    return new THREE.Vector3(s.x, 0.8, s.z);
  }

  _complete(j) {
    const g = this.g;
    const S = g.state;
    const first = !(S.done[j.def.id] > 0);
    const pay = this.payFor(j);
    const tip = Math.round(pay * (0.05 + Math.random() * 0.15));
    const bonus = first ? pay * 0.5 : 0;
    const express = j.expressT > 0 ? 2 : 1;
    j.expressT = 0;
    const total = (pay * 0.64 + tip + bonus) * express;
    S.done[j.def.id] = (S.done[j.def.id] || 0) + 1;
    j.milestone = 0;
    j.saidHalf = false;
    j.activeBy = null;
    const byCrew = j.lastBy === 'crew';
    const pos = new THREE.Vector3(j.client.root.position.x, j.client.root.position.y + 2.2, j.client.root.position.z);
    g.earn(total, pos, 12, true);
    j.client.setState('cheer', 2.6);
    this._say(j, 'done', 3.5);
    const f = j.field;
    g.fx.confetti(f.x, 1.5, f.z, Math.min(220, 60 + j.area * 0.6));
    g.ui.jobDone({ name: j.def.name, pay: total, tip, bonus, first, byCrew, express: express > 1, client: CAST[j.def.client].name });
    g.audio.fanfare();
    // cooldown before snow comes back (bigger lots take longer)
    j.cool = Math.min(200, 55 + j.area * 0.12) * (0.85 + Math.random() * 0.3);
    g.onJobDone(j, first, byCrew);
  }

  update(dt) {
    const g = this.g;
    const cam = g.camera.position;
    const pp = g.player.pos;
    for (const j of this.list) {
      const f = j.field;
      const st = this.status(j);
      // finishing sweep: everything left melts away with sparkles
      if (j.sweeping >= 0) {
        j.sweeping += dt;
        f.sweepAll(Math.exp(-dt * 7));
        for (let i = 0; i < 4; i++) {
          const x = f.x + (Math.random() - 0.5) * f.w,
            z = f.z + (Math.random() - 0.5) * f.d;
          g.fx.sparkle(x, -0.2, z, 2, 0.3, [1, 1, 1]);
        }
        if (j.sweeping > 0.9) {
          f.sweepAll(0);
          j.sweeping = -1;
          this._complete(j);
        }
      } else if (st === 'active' || st === 'open') {
        if (f.progress >= DONE_AT) {
          j.sweeping = 0;
          g.audio.jingle();
        }
      }
      if (j.expressT > 0) j.expressT -= dt;
      if (st === 'cool') {
        j.cool -= dt * (g.events.blizzardOn ? 6 : 1);
        if (j.cool <= 0) {
          j.cool = 0;
          j.refill = 0;
        }
      } else if (st === 'snowing') {
        j.refill = Math.min(1, j.refill + dt / 7);
        f.reset(j.refill);
        if (j.refill >= 1) {
          j.refill = -1;
          j.milestone = 0;
          if (Math.hypot(pp.x - f.x, pp.z - f.z) < 60) g.ui.toast(`❄ Fresh snow at ${j.def.name}!`, 'info');
        }
      }
      f.flush();

      // ---------- client behaviour ----------
      const c = j.client;
      const d = Math.hypot(cam.x - c.root.position.x, cam.z - c.root.position.z);
      c.lookTarget = d < 14 ? cam : null;
      j.idleT -= dt;
      if (j.idleT <= 0 && c.state === 'idle') {
        j.idleT = 5 + Math.random() * 8;
        if (st === 'open' || st === 'active') c.setState(Math.random() < 0.5 ? 'shiver' : 'point', 1.6);
        else if (st === 'cool' && Math.random() < 0.5) c.setState('drink', 2.5);
      }
      if ((st === 'open' || st === 'snowing') && d < 9 && g.time - j.greetT > 30 && !g.player.inVehicle) this._greet(j);
      // stay in place (setState may have moved nothing, but snowballs knock them over)
      if (d < 120) c.update(dt);
    }
  }

  // UI markers
  markers() {
    const out = [];
    const g = this.g;
    for (const j of this.list) {
      const st = this.status(j);
      const c = j.client.root.position;
      const m = { id: j.def.id, x: c.x, y: c.y + 2.45, z: c.z, st, name: j.def.name, prog: j.field.progress };
      if (st === 'locked') {
        // only show locked lots that are "next" in line
        const req = j.def.requires;
        if (req && !(g.state.done[req] > 0)) continue;
        m.text = this.lockReason(j);
      } else if (st === 'open' || st === 'active') {
        m.pay = this.payFor(j) * (g.state.done[j.def.id] > 0 ? 1 : 1.5);
        m.isNew = !(g.state.done[j.def.id] > 0);
      } else if (st === 'cool') {
        m.time = j.cool;
      }
      out.push(m);
    }
    return out;
  }

  // closest job with snow (for objective arrow)
  get(id) {
    return this.byId[id];
  }

  // reaction when the player relieves themselves nearby
  peeNear(x, z, onLot) {
    const g = this.g;
    for (const j of this.list) {
      const c = j.client.root.position;
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < 13 && g.time - j.lineT > 7) {
        j.client.setState('angry', 2);
        this._say(j, 'pee', 3);
        return j;
      }
    }
    return null;
  }

  refillAll(fast = true) {
    for (const j of this.list) if (this.status(j) === 'cool') j.cool = fast ? Math.random() * 4 : j.cool;
  }
}
