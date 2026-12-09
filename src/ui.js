// DOM HUD: money, objectives, hotbar, markers, speech bubbles, popups, shop, pause & settings.
import * as THREE from 'three';
import { TOOLS, UPGRADES, CREW_COST, QUESTS, JOBS } from './data.js';
import { RANKS, fmt } from './game.js';
import { DONE_AT } from './jobs.js';
import { CG } from './sdk.js';

const $ = (id) => document.getElementById(id);
const _v = new THREE.Vector3();
const _pv = new THREE.Vector3();
const TOOL_ORDER = ['shovel', 'blower', 'melter', 'truck', 'tractor'];
const SECTIONS = [
  ['shovel', '🧹 Shovel'],
  [null, '🧍 You'],
  ['blower', '🌪 Snow Blower'],
  ['melter', '🔥 Heat Blaster'],
  ['truck', '🚚 Plow Truck'],
  ['tractor', '🚜 Snow Beast'],
  ['crew', '👷 Crew'],
];

// on touch devices, keyboard hints like "[WASD]" or "[E]" are meaningless – strip them
const IS_TOUCH = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
const kb = (t) => (IS_TOUCH && typeof t === 'string' ? t.replace(/\s*\[[^\]]*\]/g, '').replace(/\s*·\s*$/, '') : t);

export class UI {
  constructor() {
    this.modalOpen = false;
    this.shopOpen = false;
    this.paused = false;
    this.icons = {};
    this.bubbles = [];
    this.pops = [];
    this.mk = new Map();
    this.hintT = 0;
    this.moneyShown = 0;
    this.tab = 'tools';
    this.lastShopSig = '';
    this.shopT = 0;
    this.questSig = '';
    this.bannerT = 0;
    this.qdoneT = 0;
    this.started = false;
    this.adOfferT = 0;
    this.W = innerWidth;
    this.H = innerHeight;
    addEventListener('resize', () => {
      this.W = innerWidth;
      this.H = innerHeight;
    });
  }

  setLoad(p, tip) {
    $('loadFill').style.width = Math.round(p * 100) + '%';
    if (tip) $('loadTip').textContent = tip;
  }
  hideLoader() {
    $('loader').classList.add('gone');
    setTimeout(() => $('loader').remove(), 700);
  }

  attach(g) {
    this.g = g;
    if (g.input.touch) document.body.classList.add('touch');
    // hotbar
    const hb = $('hotbar');
    hb.innerHTML = '';
    this.slots = {};
    TOOL_ORDER.forEach((t, i) => {
      const s = document.createElement('div');
      s.className = 'slot pe';
      s.innerHTML = `<span class="n">${i + 1}</span>${this.icons[t] ? `<img src="${this.icons[t]}" alt="">` : ''}`;
      s.addEventListener('click', () => {
        if (TOOLS[t].vehicle) g.vehicles.summon(t);
        else g.player.equip(t);
      });
      hb.appendChild(s);
      this.slots[t] = s;
    });
    $('shopBtn').addEventListener('click', () => (this.shopOpen ? this.closeShop() : this.openShop()));
    $('shopX').addEventListener('click', () => this.closeShop());
    $('shop').addEventListener('mousedown', (e) => {
      if (e.target.id === 'shop') this.closeShop();
    });
    $('muteBtn').addEventListener('click', () => {
      g.audio.init();
      const m = !g.audio.userMute;
      g.audio.setUserMute(m);
      g.state.settings.userMute = m;
      $('muteBtn').textContent = m ? '🔇' : '🔊';
    });
    if (g.state.settings.userMute) {
      g.audio.setUserMute(true);
      $('muteBtn').textContent = '🔇';
    }
    $('adOffer').addEventListener('click', async () => {
      $('adOffer').classList.add('hidden');
      g.input.exitLock();
      await g.rewarded('boost');
      if (!g.input.touch) g.input.requestLock();
    });
    $('resumeBtn').addEventListener('click', () => {
      g.audio.init();
      g.input.requestLock();
      if (g.input.touch) this.setPaused(false);
    });
    $('resetBtn').addEventListener('click', () =>
      this.confirm('Reset ALL progress?', 'Your money, upgrades, crew and franchise stars will be gone forever.', () => {
        CG.wipe();
        g.ready = false;
        location.reload();
      }),
    );
    // settings
    const S = g.state.settings;
    const sens = $('setSens'),
      inv = $('setInv'),
      sfx = $('setSfx'),
      mus = $('setMusic'),
      q = $('setQ');
    sens.value = S.sens;
    inv.checked = !!S.invertY;
    sfx.value = S.sfx;
    mus.value = S.music;
    q.value = S.quality || 'auto';
    sens.oninput = () => (S.sens = +sens.value);
    inv.onchange = () => (S.invertY = inv.checked);
    const vol = () => {
      S.sfx = +sfx.value;
      S.music = +mus.value;
      g.audio.setVolumes(S.sfx, S.music);
    };
    sfx.oninput = vol;
    mus.oninput = vol;
    q.onchange = () => {
      S.quality = q.value;
      if (this.onQuality) this.onQuality(q.value);
    };
    $('sbody').addEventListener('click', (e) => this._shopClick(e));
    $('tabs').addEventListener('click', (e) => {
      const t = e.target.closest('.tab');
      if (t) {
        this.tab = t.dataset.t;
        g.audio.click();
        this._renderShop(true);
      }
    });
    $('cfNo').onclick = () => this._closeConfirm();
    this.started = false;
  }

  // ---------------- small feedback ----------------
  toast(text, kind = 'info') {
    text = kb(text);
    const box = $('toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.textContent = text;
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 450);
    }, 4200 + text.length * 25);
  }
  hint(text, dur = 2) {
    text = kb(text);
    const h = $('hint');
    h.textContent = text;
    h.classList.remove('off');
    this.hintT = dur;
  }
  splat() {
    const s = $('splat');
    s.classList.add('on');
    requestAnimationFrame(() => requestAnimationFrame(() => s.classList.remove('on')));
  }
  flash(color = '#fff') {
    const f = $('flash');
    f.style.transition = 'none';
    f.style.background = color;
    f.style.opacity = 1;
    requestAnimationFrame(() => {
      f.style.transition = 'opacity 0.6s';
      f.style.opacity = 0;
    });
  }
  hitMarker() {
    const h = $('hitm');
    h.classList.remove('go');
    void h.offsetWidth;
    h.classList.add('go');
  }

  bubble(ch, text, dur = 3) {
    const old = this.bubbles.find((b) => b.ch === ch);
    if (old) {
      old.el.remove();
      this.bubbles.splice(this.bubbles.indexOf(old), 1);
    }
    const el = document.createElement('div');
    el.className = 'bub';
    el.innerHTML = `<span class="who">${(ch.o && ch.o.name) || ''}</span>${escapeHtml(text)}`;
    $('bubbles').appendChild(el);
    this.bubbles.push({ ch, el, t: 0, dur: dur + text.length * 0.02 });
  }

  popMoney(a, pos, big) {
    const el = document.createElement('div');
    el.className = 'pop' + (big ? ' big' : '');
    el.textContent = '+$' + fmt(a);
    $('pops').appendChild(el);
    let p = pos;
    if (!p) {
      const cam = this.g.camera;
      p = cam.position.clone().add(new THREE.Vector3(0, -0.2, -2.5).applyQuaternion(cam.quaternion));
    }
    this.pops.push({ el, pos: p.clone(), t: 0, dur: big ? 2.2 : 1.3, big });
    // flying coins toward the counter
    const n = big ? 8 : 1;
    const sp = this._project(p);
    const sx = sp ? sp.x : this.W / 2,
      sy = sp ? sp.y : this.H / 2;
    const tgt = $('money').querySelector('.coin').getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'flycoin';
      c.style.left = sx + 'px';
      c.style.top = sy + 'px';
      document.body.appendChild(c);
      const dx = (Math.random() - 0.5) * (big ? 160 : 30),
        dy = (Math.random() - 0.5) * (big ? 120 : 20);
      const anim = c.animate(
        [
          { transform: 'translate(0,0) scale(0.6)' },
          { transform: `translate(${dx}px,${dy - 30}px) scale(1.1)`, offset: 0.3 },
          { transform: `translate(${tgt.left + 8 - sx}px,${tgt.top + 8 - sy}px) scale(0.7)` },
        ],
        { duration: 650 + i * 70 + Math.random() * 120, easing: 'cubic-bezier(.5,0,.75,.2)' },
      );
      anim.onfinish = () => {
        c.remove();
        const m = $('money');
        m.classList.remove('bump');
        void m.offsetWidth;
        m.classList.add('bump');
      };
    }
  }

  prompt(label, key, frac = 0) {
    const p = $('prompt');
    if (!label) {
      p.classList.add('hidden');
      return;
    }
    p.classList.remove('hidden');
    if ($('promptText').textContent !== label) $('promptText').textContent = label;
    $('promptKey').textContent = key === 'Hold E' ? 'E' : key;
    const ring = $('promptRing');
    ring.style.display = key === 'Hold E' ? '' : 'none';
    ring.setAttribute('stroke-dashoffset', String(113 * (1 - Math.min(1, frac))));
  }

  setQuest(info, idx) {
    const sig = info.text + '|' + info.cur + '|' + info.need;
    if (sig === this.questSig) return;
    this.questSig = sig;
    $('questText').textContent = kb(info.text);
    $('questNum').textContent = info.franchise ? '★' : `${Math.min(idx + 1, QUESTS.length)}/${QUESTS.length}`;
    $('questReward').textContent = info.q ? `+$${fmt(info.q.reward)}` : '';
    $('questFill').style.width = Math.min(100, (info.cur / Math.max(1, info.need)) * 100) + '%';
  }
  questDone(text, reward) {
    const old = $('qdone');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'qdone';
    el.innerHTML = `<div class="t">✔ OBJECTIVE COMPLETE  +$${fmt(reward)}</div><div>${escapeHtml(text)}</div>`;
    $('ui').appendChild(el);
    $('quest').classList.remove('flash');
    void $('quest').offsetWidth;
    $('quest').classList.add('flash');
    setTimeout(() => el.remove(), 3200);
  }

  _banner(html, dur = 3) {
    const b = $('banner');
    b.className = '';
    b.innerHTML = `<div class="rays"></div>${html}`;
    this.bannerT = dur;
  }
  jobDone(d) {
    if (d.byCrew) {
      this.toast(`👷 Crew cleared ${d.name}! +$${fmt(d.pay)}`, 'gold');
      return;
    }
    const extra = [];
    if (d.tip) extra.push(`Tip +$${fmt(d.tip)}`);
    if (d.first) extra.push('⭐ New client bonus!');
    if (d.express) extra.push('⚡ EXPRESS ×2');
    this._banner(`<div class="b1 lil outline">CLEARED!</div><div class="b2 lil outline" id="bannerAmt">+$0</div><div class="b3 outline-s">${escapeHtml(d.name)}${extra.length ? ' · ' + extra.join(' · ') : ''}</div>`, 3.4);
    const el = $('bannerAmt');
    const t0 = performance.now();
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / 900);
      if (el) el.textContent = '+$' + fmt(d.pay * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(tick);
    };
    tick();
  }
  rankUp(name, idx) {
    this._banner(`<div class="b1 lil outline">RANK UP!</div><div class="b2 lil outline">${escapeHtml(name)}</div><div class="b3 outline-s">Your business is growing! (${idx + 1}/${RANKS.length})</div>`, 3.2);
  }

  eventStart(title, desc, icon) {
    const e = $('event');
    e.classList.remove('hidden');
    e.querySelector('.ei').textContent = icon || '❄';
    e.querySelector('.et').textContent = title;
    e.querySelector('.ed').textContent = kb(desc);
    e.querySelector('.ep').classList.add('hidden');
    e.style.animation = 'none';
    void e.offsetWidth;
    e.style.animation = '';
  }
  eventTimer(f) {
    $('event').querySelector('.eb i').style.width = Math.max(0, f * 100) + '%';
  }
  eventProgress(f) {
    const p = $('event').querySelector('.ep');
    p.classList.remove('hidden');
    p.querySelector('i').style.width = f * 100 + '%';
  }
  eventEnd() {
    $('event').classList.add('hidden');
  }
  adOffer() {
    $('adOffer').classList.remove('hidden');
    this.adOfferT = 30;
  }

  // ---------------- modals ----------------
  openShop(tab) {
    if (this.modalOpen && !this.shopOpen) return;
    const g = this.g;
    this.shopOpen = true;
    this.modalOpen = true;
    if (tab) this.tab = tab;
    $('shop').classList.remove('hidden');
    g.input.exitLock();
    g.audio.click();
    this._renderShop(true);
    this.setPaused(false);
  }
  closeShop() {
    if (!this.shopOpen) return;
    this.shopOpen = false;
    this.modalOpen = false;
    $('shop').classList.add('hidden');
    this.g.audio.click();
    if (!this.g.input.touch) this.g.input.requestLock();
  }
  setPaused(p) {
    this.paused = p;
    $('pause').classList.toggle('hidden', !p);
    if (p) this._renderStats();
  }
  confirm(title, text, yes) {
    $('cfTitle').textContent = title;
    $('cfText').textContent = text;
    $('confirm').classList.remove('hidden');
    $('cfYes').onclick = () => {
      this._closeConfirm();
      yes();
    };
  }
  _closeConfirm() {
    $('confirm').classList.add('hidden');
  }
  offline(amt, secs, onTake) {
    const g = this.g;
    this.modalOpen = true;
    $('offline').classList.remove('hidden');
    const mins = Math.round(secs / 60);
    $('offTxt').textContent = `Your crew kept shoveling for ${mins >= 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + ' min'} while you were away:`;
    $('offAmt').textContent = '$' + fmt(amt);
    const close = (mult) => {
      $('offline').classList.add('hidden');
      this.modalOpen = false;
      onTake(mult);
    };
    $('offTake').onclick = () => close(1);
    $('offDouble').onclick = async () => {
      const ok = await g.rewarded('offline');
      close(ok ? 2 : 1);
    };
  }

  _renderStats() {
    const g = this.g;
    const S = g.state;
    const st = S.stats;
    const jobs = Object.values(S.done).reduce((a, b) => a + b, 0);
    $('statsBox').innerHTML = [
      `💰 Lifetime earnings: <b>$${fmt(S.lifetime)}</b>`,
      `🏅 Rank: <b>${RANKS[S.rank][1]}</b>${S.stars ? ` · ${'★'.repeat(S.stars)}` : ''}`,
      `📋 Jobs completed: <b>${jobs}</b> · 👷 Crew: <b>${S.crew}</b>`,
      `❄ Snow moved: <b>${fmt(st.cleared)} m³</b> · Tosses: <b>${fmt(st.tosses)}</b>`,
      `⛄ Snowmen: <b>${S.snowmen.length}/8</b> · Snowball hits: <b>${st.hits}</b>`,
      `💛 Nature calls: <b>${st.pees}</b>`,
    ].join('<br>');
  }

  // ---------------- shop ----------------
  _affordables() {
    const g = this.g;
    const S = g.state;
    let n = 0;
    const counts = { tools: 0, upgrades: 0, crew: 0, franchise: 0 };
    for (const id of TOOL_ORDER) {
      const T = TOOLS[id];
      if (!S.tools[id] && g.toolUnlocked(id) && S.money >= T.cost) counts.tools++;
    }
    for (const u of UPGRADES) {
      if (!g.upgradeVisible(u) || g.lvl(u.id) >= u.max) continue;
      if (S.money >= g.upgradeCost(u)) counts[u.tool === 'crew' ? 'crew' : 'upgrades']++;
    }
    if (g.crewUnlocked() && S.crew < CREW_COST.length && S.money >= CREW_COST[S.crew]) counts.crew++;
    if (g.franchiseReady()) counts.franchise++;
    n = counts.tools + counts.upgrades + counts.crew + counts.franchise;
    return { n, counts };
  }

  _renderShop(force) {
    const g = this.g;
    const S = g.state;
    const { counts } = this._affordables();
    const sig = this.tab + '|' + S.money + '|' + JSON.stringify(S.up) + JSON.stringify(S.tools) + S.crew + JSON.stringify(S.done);
    if (!force && sig === this.lastShopSig) return;
    this.lastShopSig = sig;
    $('shopCash').textContent = '$' + fmt(S.money);
    const tabs = [
      ['tools', '🛠 Tools'],
      ['upgrades', '⬆ Upgrades'],
      ['crew', '👷 Crew'],
      ['franchise', '★ Franchise'],
    ];
    $('tabs').innerHTML = tabs.map(([t, n]) => `<div class="tab ${this.tab === t ? 'on' : ''}" data-t="${t}">${n}${counts[t] ? '<span class="dot"></span>' : ''}</div>`).join('');
    let h = '';
    if (this.tab === 'tools') {
      h += '<div class="grid">';
      for (const id of TOOL_ORDER) {
        const T = TOOLS[id];
        const owned = S.tools[id];
        const unlocked = g.toolUnlocked(id);
        const can = !owned && unlocked && S.money >= T.cost;
        const unlockName = T.unlock ? JOBS.find((j) => j.id === T.unlock).name : '';
        let btn;
        if (owned) btn = `<button class="btn green" data-act="tool" data-id="${id}">${T.vehicle ? 'DRIVE' : 'EQUIP'} <span class="k">${T.slot}</span></button>`;
        else if (!unlocked) btn = `<div class="small">🔒 Clear “${escapeHtml(unlockName)}” to unlock</div>`;
        else btn = `<button class="btn buy ${can ? 'green' : ''}" data-act="tool" data-id="${id}">BUY $${fmt(T.cost)}</button>`;
        h += `<div class="item ${owned ? 'owned' : ''} ${can ? 'can' : ''} ${!unlocked ? 'locked' : ''} ${!owned && unlocked && !can ? 'cant' : ''}">
          <div class="ic">${this.icons[id] ? `<img src="${this.icons[id]}">` : '🛠'}</div>
          <div class="info"><div class="nm">${T.name}</div><div class="ds">${T.desc}</div>${btn}</div></div>`;
      }
      h += '</div>';
    } else if (this.tab === 'upgrades' || this.tab === 'crew') {
      if (this.tab === 'crew') {
        const n = S.crew;
        h += `<div class="sec">👷 Your crew (${n}/${CREW_COST.length})</div><div class="crewRow">`;
        for (let i = 0; i < CREW_COST.length; i++) h += `<div class="crewAv ${i < n ? '' : 'empty'}">${i < n ? '👷' : '?'}</div>`;
        h += '</div>';
        if (!g.crewUnlocked()) h += `<div class="item locked"><div class="ic">👷</div><div class="info"><div class="nm">Hire Crew</div><div class="ds">🔒 Clear “Gus's Gas & Go” to start hiring.</div></div></div>`;
        else if (n < CREW_COST.length) {
          const c = CREW_COST[n];
          const can = S.money >= c;
          h += `<div class="item ${can ? 'can' : 'cant'}"><div class="ic">👷</div><div class="info"><div class="nm">Hire crew member #${n + 1}</div><div class="ds">Crews clear your regular clients automatically – and keep earning while you're away!</div><button class="btn buy ${can ? 'green' : ''}" data-act="crew">HIRE $${fmt(c)}</button></div></div>`;
        } else h += `<div class="item owned"><div class="ic">🏆</div><div class="info"><div class="nm">Full crew!</div><div class="ds">Six of Frostbrook's finest.</div></div></div>`;
      }
      for (const [tool, title] of SECTIONS) {
        if ((this.tab === 'crew') !== (tool === 'crew')) continue;
        const ups = UPGRADES.filter((u) => u.tool === tool);
        if (!ups.length) continue;
        const vis = g.upgradeVisible(ups[0]);
        h += `<div class="sec">${title}</div>`;
        if (!vis) {
          h += `<div class="small" style="margin:0 0 6px 4px">${tool === 'crew' ? 'Hire your first crew member to unlock crew upgrades.' : `Buy the ${TOOLS[tool].name} to unlock its upgrades.`}</div>`;
          continue;
        }
        h += '<div class="grid">';
        for (const u of ups) {
          const l = g.lvl(u.id);
          const max = l >= u.max;
          const cost = g.upgradeCost(u);
          const can = !max && S.money >= cost;
          const pips = Array.from({ length: u.max }, (_, i) => `<i class="${i < l ? 'f' : ''}"></i>`).join('');
          h += `<div class="item ${can ? 'can' : max ? 'owned' : 'cant'}"><div class="ic" style="font-size:36px">${u.icon}</div><div class="info"><div class="nm">${u.name} <span class="small">Lv ${l}</span></div><div class="ds">${max ? 'MAXED OUT!' : u.desc(l)}</div><div class="pips">${pips}</div>${max ? '' : `<button class="btn buy ${can ? 'green' : ''}" data-act="up" data-id="${u.id}">$${fmt(cost)}</button>`}</div></div>`;
        }
        h += '</div>';
      }
    } else if (this.tab === 'franchise') {
      const need = g.franchiseNeed();
      const ready = g.franchiseReady();
      h += `<div class="fr"><div class="big lil">${'★'.repeat(S.stars) || '☆'}</div>
        <div class="lil" style="font-size:26px">OPEN A FRANCHISE</div>
        <p>Sell this branch, move to a fresh snowy Frostbrook and start over – but every franchise star gives <b>+25% pay forever</b>.</p>
        <p>Lifetime earnings: <b>$${fmt(S.lifetime)}</b> / $${fmt(need)}</p>
        <div class="bar" style="max-width:420px;margin:10px auto;height:16px"><i style="width:${Math.min(100, (S.lifetime / need) * 100)}%"></i></div>
        ${ready ? `<button class="btn gold" data-act="franchise" style="font-size:24px;margin-top:10px">★ FRANCHISE NOW</button>` : `<div class="small">Keep growing your business!</div>`}</div>`;
    }
    $('sbody').innerHTML = h;
  }

  _shopClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const g = this.g;
    const act = b.dataset.act;
    let ok = false;
    if (act === 'up') ok = g.buyUpgrade(b.dataset.id);
    else if (act === 'tool') ok = g.buyTool(b.dataset.id);
    else if (act === 'crew') ok = g.hireCrew();
    else if (act === 'franchise')
      this.confirm('Open a franchise?', 'You restart with a fresh business but keep +25% pay per star. Ready?', () => g.franchise());
    if (ok && this.shopOpen) {
      const item = b.closest('.item');
      if (item) item.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 250 });
    }
    if (this.shopOpen) this._renderShop(true);
  }

  // ---------------- projection helpers ----------------
  _project(p) {
    const cam = this.g.camera;
    _pv.copy(p).project(cam);
    if (_pv.z > 1 || _pv.z < -1) return null;
    return { x: (_pv.x * 0.5 + 0.5) * this.W, y: (-_pv.y * 0.5 + 0.5) * this.H, behind: false };
  }
  _edge(p) {
    // clamp off-screen target to the screen border (for the quest arrow)
    const cam = this.g.camera;
    const v = p.clone().applyMatrix4(cam.matrixWorldInverse);
    let x = v.x,
      y = v.y;
    if (v.z > 0) {
      x = -x;
      y = -y;
    }
    const a = Math.atan2(y, x);
    const m = 60;
    const cx = this.W / 2,
      cy = this.H / 2;
    const rx = cx - m,
      ry = cy - m;
    const t = Math.min(rx / Math.abs(Math.cos(a) || 1e-6), ry / Math.abs(Math.sin(a) || 1e-6));
    return { x: cx + Math.cos(a) * t, y: cy - Math.sin(a) * t, ang: -a };
  }

  _marker(key, html, cls, pos, scale, show) {
    let m = this.mk.get(key);
    if (!m) {
      const el = document.createElement('div');
      el.className = 'mk';
      $('markers').appendChild(el);
      m = { el, html: '' };
      this.mk.set(key, m);
    }
    m.seen = true;
    if (!show) {
      m.el.style.display = 'none';
      return;
    }
    if (m.html !== html) {
      m.html = html;
      m.el.innerHTML = html;
    }
    m.el.style.display = '';
    m.el.style.transform = `translate(${pos.x}px,${pos.y}px) translate(-50%,-100%) scale(${scale})`;
    m.el.style.zIndex = String(Math.round(1000 - scale * 100));
  }

  // ---------------- per-frame ----------------
  update(dt) {
    const g = this.g;
    if (!g || !g.ready) return;
    const S = g.state;
    const cam = g.camera;
    const pp = g.player.inVehicle ? g.player.inVehicle.pos : g.player.pos;

    // money counter tween
    const target = S.money;
    this.moneyShown += (target - this.moneyShown) * Math.min(1, dt * 8);
    if (Math.abs(target - this.moneyShown) < 0.5) this.moneyShown = target;
    const ms = fmt(this.moneyShown);
    if ($('moneyV').textContent !== ms) $('moneyV').textContent = ms;
    // rank
    const r = S.rank;
    const lo = RANKS[r][0],
      hi = RANKS[r + 1] ? RANKS[r + 1][0] : lo * 2 || 1;
    $('rankName').textContent = RANKS[r][1];
    $('rankFill').style.width = Math.min(100, ((S.lifetime - lo) / (hi - lo)) * 100) + '%';
    $('stars').textContent = '★'.repeat(S.stars);

    // shop badge
    this.shopT -= dt;
    if (this.shopT <= 0) {
      this.shopT = 0.3;
      const { n } = this._affordables();
      const b = $('shopBadge');
      b.classList.toggle('hidden', n === 0);
      b.textContent = n > 9 ? '9+' : String(n);
      if (this.shopOpen) this._renderShop(false);
      // hotbar state
      for (const t of TOOL_ORDER) {
        const s = this.slots[t];
        const owned = !!S.tools[t];
        s.classList.toggle('lock', !owned);
        s.classList.toggle('buyable', !owned && g.toolUnlocked(t) && S.money >= TOOLS[t].cost);
      }
    }
    for (const t of TOOL_ORDER) {
      const on = g.player.inVehicle ? g.player.inVehicle.kind === t : g.player.tool === t;
      this.slots[t].classList.toggle('on', on);
    }

    // hint
    if (this.hintT > 0) {
      this.hintT -= dt;
      if (this.hintT <= 0) $('hint').classList.add('off');
    }
    // meter
    const meter = $('meter');
    if (!g.player.inVehicle && g.player.tool === 'shovel') {
      meter.classList.remove('hidden');
      const f = Math.min(1, g.player.load / g.stat('shovelCap'));
      $('meterLbl').textContent = 'SCOOP';
      $('meterFill').style.width = f * 100 + '%';
      meter.classList.toggle('full', f > 0.98);
    } else if (g.player.inVehicle) {
      meter.classList.remove('hidden', 'full');
      const v = g.player.inVehicle;
      $('meterLbl').textContent = Math.round(Math.abs(v.speed) * 3.6) + ' km/h';
      $('meterFill').style.width = Math.min(100, (Math.abs(v.speed) / (v.spec.base * 1.6)) * 100) + '%';
    } else meter.classList.add('hidden');

    // bladder
    const bl = S.bladder;
    $('bladderFill').setAttribute('y', String(58 * (1 - bl)));
    const urgent = bl >= 0.85;
    $('bladder').classList.toggle('urgent', urgent);
    $('bladderTxt').textContent = kb(g.player.peeing ? 'Ahhh…' : urgent ? 'MUST GO! [F]' : bl > 0.5 ? 'Getting there… [F]' : IS_TOUCH ? 'Hold PEE' : 'Hold [F]');
    $('urgeV').style.opacity = urgent && !g.player.peeing ? 0.6 + Math.sin(g.time * 4) * 0.3 : 0;

    // buffs
    const ev = g.events;
    const chips = [];
    if (g.adBoostT > 0) chips.push(['gold', `📺 ×2 ${Math.ceil(g.adBoostT)}s`]);
    if (ev.rushT > 0) chips.push(['gold', `⏱ Rush ×2 ${Math.ceil(ev.rushT)}s`]);
    if (ev.stormT > 0) chips.push(['', `🌨 Storm pay ×1.5 ${Math.ceil(ev.stormT)}s`]);
    if (ev.goldenT > 0) chips.push(['gold', `✨ Golden ×2 ${Math.ceil(ev.goldenT)}s`]);
    if (ev.speedT > 0) chips.push(['', `☕ Speedy ${Math.ceil(ev.speedT)}s`]);
    if (g.reliefT > 0) chips.push(['', `😌 Relieved ${Math.ceil(g.reliefT)}s`]);
    const bh = chips.map(([c, t]) => `<div class="buff ${c}">${t}</div>`).join('');
    if ($('buffs').innerHTML !== bh) $('buffs').innerHTML = bh;
    if (this.adOfferT > 0) {
      this.adOfferT -= dt;
      if (this.adOfferT <= 0) $('adOffer').classList.add('hidden');
    }

    // current lot panel
    let lot = g.world.lotAt(pp.x, pp.z, 0.6);
    if (lot && lot.job && g.jobs.status(lot.job) === 'locked') lot = null; // the lock hint covers it when you try to clear
    const lp = $('lot');
    if (lot && lot.job) {
      const j = lot.job;
      const st = g.jobs.status(j);
      lp.classList.remove('off');
      $('lotName').textContent = j.def.name;
      const pct = st === 'cool' || st === 'finishing' ? 100 : Math.min(100, Math.floor((j.field.progress / DONE_AT) * 100));
      $('lotPct').textContent = st === 'locked' ? '🔒' : pct + '%';
      $('lotFill').style.width = pct + '%';
      const isNew = !(S.done[j.def.id] > 0);
      $('lotPay').innerHTML =
        st === 'locked'
          ? `<span style="font-size:13px;color:#a04040">${escapeHtml(g.jobs.lockReason(j))}</span>`
          : st === 'cool'
            ? `<span style="font-size:14px">✔ Done · snow returns in ${Math.ceil(j.cool)}s</span>`
            : `$${fmt(g.jobs.payFor(j) * (isNew ? 1.5 : 1) * (j.expressT > 0 ? 2 : 1))} ${isNew ? '<span class="new">NEW</span>' : ''}${j.expressT > 0 ? ' <span class="new">⚡×2</span>' : ''}`;
    } else lp.classList.add('off');

    // markers
    for (const m of this.mk.values()) m.seen = false;
    const qpos = g.questTargetPos();
    const qJob = (() => {
      const q = QUESTS[S.quest];
      return q && q.type === 'job' ? q.job : null;
    })();
    for (const m of g.jobs.markers()) {
      const p = _v.set(m.x, m.y, m.z);
      const d = Math.hypot(m.x - pp.x, m.z - pp.z);
      const sp = this._project(p);
      const isQ = qJob === m.id || (g.questTarget && g.questTarget.def.id === m.id);
      const show = !!sp && (d < 160 || isQ) && d > 1.5;
      let html;
      if (m.st === 'locked') html = `<div class="pin lock">🔒 ${escapeHtml(m.text)}</div><div class="tail"></div>`;
      else if (m.st === 'cool' || m.st === 'finishing' || m.st === 'snowing')
        html = `<div class="pin done">${m.st === 'snowing' ? '❄ snowing…' : `✔ ${Math.ceil(m.time || 0)}s`}</div><div class="tail"></div>`;
      else {
        const pct = Math.floor((m.prog / DONE_AT) * 100);
        html = `<div class="${isQ ? 'bounce' : ''}" style="display:flex;flex-direction:column;align-items:center"><div class="pin money ${isQ ? 'quest' : ''}">${m.st === 'active' ? ringSvg(pct) : '❄'} $${fmt(m.pay)} ${m.isNew ? '<span class="tag">NEW</span>' : ''}</div><div class="tail"></div></div>${d > 12 ? `<div class="dist">${Math.round(d)}m</div>` : ''}`;
      }
      const scale = Math.max(0.55, Math.min(1.05, 16 / Math.max(1, d)));
      this._marker('j' + m.id, html, '', sp || { x: 0, y: 0 }, isQ ? Math.max(0.8, scale) : scale, show);
    }
    // snowman spots
    g.world.snowmanSpots.forEach((s, i) => {
      const built = S.snowmen.includes(i);
      const d = Math.hypot(s.x - pp.x, s.z - pp.z);
      const sp = !built && d < 40 ? this._project(_v.set(s.x, g.world.baseHeight(s.x, s.z) + 1.4, s.z)) : null;
      const isQ = QUESTS[S.quest] && QUESTS[S.quest].type === 'snowman';
      this._marker('s' + i, `<div class="pin ${isQ ? 'quest bounce' : ''}" style="font-size:18px">⛄ <span style="font-size:13px">Build</span></div><div class="tail"></div>`, '', sp || { x: 0, y: 0 }, Math.max(0.6, Math.min(1, 12 / Math.max(1, d))), !!sp && !g.player.inVehicle);
    });
    // event marker
    const ea = g.events.active;
    if (ea && ea.marker) {
      const p = ea.marker();
      const d = Math.hypot(p.x - pp.x, p.z - pp.z);
      const sp = this._project(_v.set(p.x, p.y + 1.8, p.z));
      this._marker('ev', `<div class="bounce" style="display:flex;flex-direction:column;align-items:center"><div class="pin quest">${$('event').querySelector('.ei').textContent} ${escapeHtml(ea.title)}</div><div class="tail"></div></div><div class="dist">${Math.round(d)}m</div>`, '', sp || { x: 0, y: 0 }, Math.max(0.7, Math.min(1, 16 / Math.max(1, d))), !!sp);
    }
    // off-screen arrow toward the objective
    const arrowTarget = qpos;
    if (arrowTarget) {
      const p = new THREE.Vector3(arrowTarget.x, (arrowTarget.y || 0) + 1.5, arrowTarget.z);
      const sp = this._project(p);
      const off = !sp || sp.x < 30 || sp.x > this.W - 30 || sp.y < 30 || sp.y > this.H - 30;
      const e = off ? this._edge(p.clone()) : null;
      let a = this.mk.get('arrow');
      if (!a) {
        const el = document.createElement('div');
        el.className = 'arrow';
        el.innerHTML = '<svg viewBox="0 0 44 44"><path d="M8 22 L34 8 L28 22 L34 36 Z" fill="#ffc93c" stroke="#1d2333" stroke-width="3" stroke-linejoin="round" transform="rotate(180 22 22)"/></svg>';
        $('markers').appendChild(el);
        a = { el, html: '' };
        this.mk.set('arrow', a);
      }
      a.seen = true;
      a.el.style.display = off && !g.player.inVehicle ? '' : 'none';
      if (e) a.el.style.transform = `translate(${e.x}px,${e.y}px) rotate(${e.ang}rad)`;
    }
    for (const [k, m] of this.mk) if (!m.seen) m.el.style.display = 'none';

    // bubbles
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.t += dt;
      const hp = b.ch.headPivot ? b.ch.headPivot.getWorldPosition(_v) : b.ch.root.position;
      _v.y += 0.75 * (b.ch.root.scale.y || 1);
      const d = cam.position.distanceTo(_v);
      const sp = this._project(_v);
      if (b.t > b.dur || d > 45) {
        b.el.remove();
        this.bubbles.splice(i, 1);
        continue;
      }
      if (!sp) {
        b.el.style.display = 'none';
        continue;
      }
      b.el.style.display = '';
      const s = Math.max(0.6, Math.min(1, 9 / d));
      b.el.style.transform = `translate(${sp.x}px,${sp.y}px) translate(-50%,-100%) scale(${s})`;
      b.el.style.opacity = b.t > b.dur - 0.3 ? (b.dur - b.t) / 0.3 : 1;
    }
    // money popups
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.t += dt;
      p.pos.y += dt * (p.big ? 0.6 : 1.1);
      if (p.t > p.dur) {
        p.el.remove();
        this.pops.splice(i, 1);
        continue;
      }
      const sp = this._project(p.pos);
      if (!sp) {
        p.el.style.display = 'none';
        continue;
      }
      p.el.style.display = '';
      const k = p.t / p.dur;
      const sc = (p.t < 0.15 ? 0.4 + (p.t / 0.15) * 0.8 : 1.2 - Math.min(0.2, (p.t - 0.15) * 0.6)) * Math.max(0.55, Math.min(1.2, 6 / cam.position.distanceTo(p.pos)));
      p.el.style.transform = `translate(${sp.x}px,${sp.y}px) translate(-50%,-50%) scale(${sc})`;
      p.el.style.opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
    }
    // banner
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      const b = $('banner');
      b.classList.remove('hidden');
      if (this.bannerT <= 0.5 && !b.classList.contains('out')) b.classList.add('out');
      if (this.bannerT <= 0) b.classList.add('hidden');
    }
    // start hint (no menus: the game is already running behind it)
    const needClick = !g.input.locked && !g.input.touch && !this.modalOpen && !this.paused;
    $('start').classList.toggle('hidden', !needClick);
    if (needClick) $('start').textContent = this.started ? '🖱 CLICK TO CONTINUE' : '🖱 CLICK TO START SHOVELING';
  }
}

function ringSvg(p) {
  const c = 2 * Math.PI * 9;
  return `<svg class="ring" viewBox="0 0 24 24" style="width:24px;height:24px"><circle cx="12" cy="12" r="9" fill="none" stroke="#e3dccf" stroke-width="4"/><circle cx="12" cy="12" r="9" fill="none" stroke="#45d39a" stroke-width="4" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}" transform="rotate(-90 12 12)" stroke-linecap="round"/></svg>`;
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
