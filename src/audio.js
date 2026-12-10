// Fully procedural WebAudio: sound effects, engine loops and a cozy generated soundtrack.
export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = false; // platform / ad mute
    this.userMute = false;
    this.sfxVol = 0.9;
    this.musicVol = 0.45;
    this.loops = {};
  }

  init() {
    if (this.ctx) {
      // 'suspended' everywhere, 'interrupted' on iOS after a call / app switch
      if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    // gentle compressor keeps things punchy without clipping
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    comp.connect(this.master);
    this.bus = comp;
    this.sfx = ctx.createGain();
    this.sfx.gain.value = this.sfxVol;
    this.sfx.connect(comp);
    this.music = ctx.createGain();
    this.music.gain.value = this.musicVol * 0.5;
    this.music.connect(comp);
    // reverb for music + some sfx
    this.verb = ctx.createConvolver();
    this.verb.buffer = this._impulse(2.2);
    const vg = ctx.createGain();
    vg.gain.value = 0.35;
    this.verb.connect(vg);
    vg.connect(comp);
    this.noiseBuf = this._noise(2);
    this._applyMute();
    this._makeLoops();
    this._startMusic();
  }

  _impulse(sec) {
    const ctx = this.ctx;
    const len = ctx.sampleRate * sec;
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
    }
    return b;
  }
  _noise(sec) {
    const ctx = this.ctx;
    const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  setMuted(m) {
    this.muted = m;
    this._applyMute();
  }
  setUserMute(m) {
    this.userMute = m;
    this._applyMute();
  }
  setVolumes(sfx, music) {
    this.sfxVol = sfx;
    this.musicVol = music;
    if (!this.ctx) return;
    this.sfx.gain.value = sfx;
    this.music.gain.value = music * 0.5;
  }
  _applyMute() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(this.muted || this.userMute ? 0 : 1, t, 0.05);
  }

  // ---------- loops ----------
  _makeLoops() {
    const ctx = this.ctx;
    const mk = (name, build) => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(this.sfx);
      const nodes = build(g);
      this.loops[name] = { g, ...nodes, level: 0 };
    };
    const noiseSrc = () => {
      const s = ctx.createBufferSource();
      s.buffer = this.noiseBuf;
      s.loop = true;
      s.start(0, Math.random() * 2);
      return s;
    };
    // shovel scrape: band-passed noise with grit
    mk('scrape', (out) => {
      const n = noiseSrc();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 0.9;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 500;
      n.connect(bp).connect(hp).connect(out);
      return { bp };
    });
    // snow blower: engine + whoosh
    mk('blower', (out) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 52;
      const o2 = ctx.createOscillator();
      o2.type = 'square';
      o2.frequency.value = 104.5;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 600;
      const og = ctx.createGain();
      og.gain.value = 0.25;
      o.connect(lp);
      o2.connect(og).connect(lp);
      const n = noiseSrc();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      bp.Q.value = 0.5;
      const ng = ctx.createGain();
      ng.gain.value = 0.8;
      n.connect(bp).connect(ng).connect(out);
      lp.connect(out);
      o.start();
      o2.start();
      return { osc: o, osc2: o2 };
    });
    // melter: roaring flame
    mk('melter', (out) => {
      const n = noiseSrc();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 7;
      const lg = ctx.createGain();
      lg.gain.value = 250;
      lfo.connect(lg).connect(lp.frequency);
      lfo.start();
      n.connect(lp).connect(out);
      const n2 = noiseSrc();
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 4000;
      const hg = ctx.createGain();
      hg.gain.value = 0.15;
      n2.connect(hp).connect(hg).connect(out);
      return {};
    });
    // vehicle engine
    mk('engine', (out) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 40;
      const o2 = ctx.createOscillator();
      o2.type = 'triangle';
      o2.frequency.value = 80;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 380;
      lp.Q.value = 2;
      o.connect(lp);
      o2.connect(lp);
      lp.connect(out);
      o.start();
      o2.start();
      return { osc: o, osc2: o2, lp };
    });
    // pee trickle
    mk('pee', (out) => {
      const n = noiseSrc();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3200;
      bp.Q.value = 3;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 13;
      const lg = ctx.createGain();
      lg.gain.value = 900;
      lfo.connect(lg).connect(bp.frequency);
      lfo.start();
      n.connect(bp).connect(out);
      return {};
    });
    // wind ambience (always on, low)
    mk('wind', (out) => {
      const n = noiseSrc();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.13;
      const lg = ctx.createGain();
      lg.gain.value = 200;
      lfo.connect(lg).connect(lp.frequency);
      lfo.start();
      n.connect(lp).connect(out);
      return { lp };
    });
  }

  loop(name, level, pitch = 1) {
    const L = this.loops[name];
    if (!L) return;
    const t = this.ctx.currentTime;
    if (Math.abs(L.level - level) > 0.005) {
      L.g.gain.setTargetAtTime(level, t, 0.06);
      L.level = level;
    }
    if (L.osc) L.osc.frequency.setTargetAtTime((name === 'engine' ? 38 : 52) * pitch, t, 0.1);
    if (L.osc2) L.osc2.frequency.setTargetAtTime((name === 'engine' ? 76 : 104.5) * pitch, t, 0.1);
    if (L.lp && name === 'engine') L.lp.frequency.setTargetAtTime(300 + pitch * 250, t, 0.1);
    if (L.bp) L.bp.frequency.setTargetAtTime(1500 * pitch, t, 0.05);
  }

  // ---------- one shots ----------
  _env(node, t, a, peak, d) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  _noiseHit(freq, q, dur, vol, type = 'bandpass', dest = this.sfx, when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx,
      t = ctx.currentTime + when;
    const s = ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    this._env(g, t, 0.005, vol, dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
    return f;
  }
  _tone(freq, dur, vol, type = 'sine', when = 0, dest = this.sfx, slide = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx,
      t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const g = ctx.createGain();
    this._env(g, t, 0.006, vol, dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  step(soft = false) {
    this._noiseHit(soft ? 700 : 1100 + Math.random() * 500, 0.7, 0.09, soft ? 0.25 : 0.4, 'bandpass');
    this._noiseHit(3500, 1, 0.05, 0.12, 'highpass');
  }
  crunch() {
    this._noiseHit(900 + Math.random() * 400, 0.8, 0.12, 0.45);
  }
  toss() {
    if (!this.ctx) return;
    const f = this._noiseHit(600, 1.2, 0.3, 0.5);
    if (f) f.frequency.exponentialRampToValueAtTime(2400, this.ctx.currentTime + 0.25);
    this._tone(90, 0.18, 0.35, 'sine', 0.28, this.sfx, 0.5);
    this._noiseHit(500, 0.7, 0.18, 0.35, 'lowpass', this.sfx, 0.3);
  }
  thud() {
    this._tone(80, 0.2, 0.5, 'sine', 0, this.sfx, 0.4);
    this._noiseHit(400, 0.7, 0.15, 0.4, 'lowpass');
  }
  coin(pitch = 1) {
    this._tone(1318 * pitch, 0.08, 0.18, 'square', 0);
    this._tone(1976 * pitch, 0.22, 0.16, 'square', 0.06);
  }
  kaching() {
    this._noiseHit(6000, 1, 0.1, 0.3, 'highpass');
    [1568, 1976, 2637].forEach((f, i) => this._tone(f, 0.35, 0.18, 'triangle', i * 0.05));
    this._tone(523, 0.5, 0.15, 'sine', 0.05, this.verb);
  }
  upgrade() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      this._tone(f, 0.25, 0.16, 'triangle', i * 0.06);
      this._tone(f * 2, 0.2, 0.05, 'sine', i * 0.06, this.verb);
    });
  }
  fanfare() {
    const seq = [
      [523, 0],
      [659, 0.12],
      [784, 0.24],
      [1047, 0.38],
      [784, 0.52],
      [1047, 0.62],
    ];
    seq.forEach(([f, t]) => {
      this._tone(f, 0.32, 0.18, 'square', t);
      this._tone(f / 2, 0.35, 0.12, 'triangle', t);
      this._tone(f * 2, 0.3, 0.05, 'sine', t, this.verb);
    });
    this._noiseHit(8000, 0.5, 1.2, 0.08, 'highpass', this.sfx, 0.6);
  }
  click() {
    this._tone(900, 0.04, 0.12, 'square');
  }
  error() {
    this._tone(160, 0.15, 0.2, 'square', 0, this.sfx, 0.8);
    this._tone(120, 0.2, 0.2, 'square', 0.12, this.sfx, 0.8);
  }
  whoosh() {
    if (!this.ctx) return;
    const f = this._noiseHit(400, 1, 0.25, 0.35);
    if (f) f.frequency.exponentialRampToValueAtTime(3000, this.ctx.currentTime + 0.2);
  }
  splat() {
    this._noiseHit(700, 0.6, 0.2, 0.6, 'lowpass');
    this._tone(150, 0.12, 0.3, 'sine', 0, this.sfx, 0.5);
  }
  pop() {
    this._tone(400, 0.12, 0.25, 'sine', 0, this.sfx, 2.5);
  }
  jingle() {
    [784, 988, 1175, 1568].forEach((f, i) => {
      this._tone(f, 0.4, 0.13, 'triangle', i * 0.09);
      this._tone(f * 2, 0.4, 0.05, 'sine', i * 0.09, this.verb);
    });
  }
  honk() {
    this._tone(330, 0.35, 0.25, 'sawtooth');
    this._tone(415, 0.35, 0.2, 'sawtooth');
  }
  laugh() {
    // "hehehe" formant blips
    for (let i = 0; i < 4; i++) {
      this._tone(500 + Math.random() * 80, 0.07, 0.15, 'triangle', i * 0.11, this.sfx, 1.3);
      this._noiseHit(2500, 2, 0.05, 0.06, 'bandpass', this.sfx, i * 0.11);
    }
  }
  zip() {
    this._noiseHit(5000, 2, 0.18, 0.2, 'bandpass');
  }
  ahh() {
    this._tone(220, 0.6, 0.12, 'triangle', 0, this.sfx, 0.8);
    this._tone(330, 0.6, 0.06, 'sine', 0, this.sfx, 0.8);
  }
  bark() {
    this._tone(600, 0.08, 0.3, 'sawtooth', 0, this.sfx, 0.6);
    this._noiseHit(900, 1, 0.08, 0.3);
    this._tone(620, 0.08, 0.3, 'sawtooth', 0.14, this.sfx, 0.6);
  }
  beep() {
    this._tone(1200, 0.1, 0.12, 'square');
  }

  // ---------- generative music ----------
  _startMusic() {
    const ctx = this.ctx;
    // Cmaj7 - Am7 - Fmaj7 - G6 (cozy), 76 BPM, soft bells + pad + bass
    const prog = [
      [48, 52, 55, 59],
      [45, 48, 52, 55],
      [41, 45, 48, 52],
      [43, 47, 50, 52],
    ];
    const scale = [60, 62, 64, 67, 69, 72, 74, 76, 79];
    const beat = 60 / 76;
    let next = ctx.currentTime + 0.2;
    let bar = 0;
    const m2f = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const pad = (notes, t, dur) => {
      for (const n of notes) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = m2f(n + 12);
        o.detune.value = (Math.random() - 0.5) * 12;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.035, t + 0.8);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1100;
        o.connect(lp).connect(g);
        g.connect(this.music);
        g.connect(this.verb);
        o.start(t);
        o.stop(t + dur + 0.1);
      }
    };
    const bell = (n, t, v = 0.06) => {
      for (const [mult, vol] of [
        [1, 1],
        [2.01, 0.35],
        [3.98, 0.12],
      ]) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = m2f(n) * mult;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(v * vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6 / mult);
        o.connect(g);
        g.connect(this.music);
        g.connect(this.verb);
        o.start(t);
        o.stop(t + 1.7);
      }
    };
    const bass = (n, t, dur) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = m2f(n - 12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this.music);
      o.start(t);
      o.stop(t + dur + 0.05);
    };
    const tick = (t, v) => {
      const s = ctx.createBufferSource();
      s.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 7000;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      s.connect(f).connect(g).connect(this.music);
      s.start(t, Math.random());
      s.stop(t + 0.08);
    };
    const schedule = () => {
      if (!this.ctx) return;
      while (next < ctx.currentTime + 1.5) {
        const chord = prog[bar % 4];
        pad(chord, next, beat * 4.2);
        bass(chord[0], next, beat * 1.6);
        bass(chord[0] + 7, next + beat * 2, beat * 1.2);
        for (let b = 0; b < 8; b++) {
          const t = next + b * beat * 0.5 + (b % 2 ? beat * 0.06 : 0);
          if (Math.random() < (b % 2 ? 0.35 : 0.6)) bell(scale[Math.floor(Math.random() * scale.length)] + (bar % 8 > 5 ? 2 : 0), t, 0.045);
          tick(t, b % 2 ? 0.012 : 0.02);
        }
        next += beat * 4;
        bar++;
      }
      setTimeout(schedule, 400);
    };
    schedule();
  }
}
