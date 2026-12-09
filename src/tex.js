// Procedural canvas textures. Everything is generated at load – no image downloads.
import * as THREE from 'three';

export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

// Tileable value noise on a grid of period p.
function makeNoise(period, seed) {
  const r = rng(seed);
  const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x),
      yi = Math.floor(y);
    const xf = sm(x - xi),
      yf = sm(y - yi);
    const x0 = ((xi % period) + period) % period,
      y0 = ((yi % period) + period) % period;
    const x1 = (x0 + 1) % period,
      y1 = (y0 + 1) % period;
    const a = g[y0 * period + x0],
      b = g[y0 * period + x1],
      c = g[y1 * period + x0],
      d = g[y1 * period + x1];
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
}

// Fractal noise, tileable across `size` px.
export function fbmField(size, basePeriod, octaves, seed) {
  const out = new Float32Array(size * size);
  let amp = 1,
    total = 0;
  for (let o = 0; o < octaves; o++) {
    const p = basePeriod << o;
    const n = makeNoise(p, seed + o * 77);
    const k = p / size;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) out[y * size + x] += n(x * k, y * k) * amp;
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function toTexture(c, { repeat = [1, 1], srgb = true, aniso = 8, wrap = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (wrap) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

// Height array -> normal map canvas.
function heightToNormal(h, size, strength) {
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const l = h[y * size + ((x - 1 + size) % size)];
      const r = h[y * size + ((x + 1) % size)];
      const u = h[((y - 1 + size) % size) * size + x];
      const d = h[((y + 1) % size) * size + x];
      let nx = (l - r) * strength,
        ny = (u - d) * strength,
        nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * size + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return c;
}

const cache = {};
function cached(key, fn) {
  if (!cache[key]) cache[key] = fn();
  return cache[key];
}

// ---------- Snow ----------
export function snowNormal() {
  return cached('snowN', () => {
    const size = 256;
    const h = fbmField(size, 8, 5, 11);
    const h2 = fbmField(size, 32, 2, 41);
    for (let i = 0; i < h.length; i++) h[i] = h[i] * 0.8 + h2[i] * 0.35;
    const t = toTexture(heightToNormal(h, size, 9), { srgb: false });
    return t;
  });
}

// ---------- Ground surfaces ----------
export function asphaltTex() {
  return cached('asphalt', () => {
    const s = 512,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    const n = fbmField(s, 8, 5, 3);
    const img = ctx.createImageData(s, s);
    const r = rng(5);
    for (let i = 0; i < s * s; i++) {
      let v = 52 + n[i] * 34 + (r() - 0.5) * 26;
      if (r() > 0.985) v += 40;
      img.data[i * 4] = v * 0.95;
      img.data[i * 4 + 1] = v * 0.97;
      img.data[i * 4 + 2] = v * 1.04;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    // cracks
    ctx.strokeStyle = 'rgba(15,15,18,0.55)';
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 7; k++) {
      let x = r() * s,
        y = r() * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 0; j < 12; j++) {
        x += (r() - 0.5) * 40;
        y += (r() - 0.5) * 40;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // wet-ish frost patches
    for (let k = 0; k < 40; k++) {
      const g = ctx.createRadialGradient(r() * s, r() * s, 0, r() * s, r() * s, 30 + r() * 50);
      g.addColorStop(0, 'rgba(220,230,245,0.10)');
      g.addColorStop(1, 'rgba(220,230,245,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    }
    return c;
  });
}

export function paversTex() {
  return cached('pavers', () => {
    const s = 512,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    const r = rng(9);
    ctx.fillStyle = '#5b5048';
    ctx.fillRect(0, 0, s, s);
    const bw = 64,
      bh = 32;
    for (let row = 0; row < s / bh; row++) {
      const off = (row % 2) * (bw / 2);
      for (let col = -1; col < s / bw + 1; col++) {
        const x = col * bw + off,
          y = row * bh;
        const tone = 0.85 + r() * 0.3;
        const base = [150, 112, 96];
        ctx.fillStyle = `rgb(${base[0] * tone | 0},${base[1] * tone | 0},${base[2] * tone | 0})`;
        roundRect(ctx, x + 2, y + 2, bw - 4, bh - 4, 5);
        ctx.fill();
        // speckle
        for (let k = 0; k < 14; k++) {
          ctx.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${0.05 + r() * 0.07})`;
          ctx.fillRect(x + 4 + r() * (bw - 8), y + 4 + r() * (bh - 8), 2, 2);
        }
        const g = ctx.createLinearGradient(0, y, 0, y + bh);
        g.addColorStop(0, 'rgba(255,255,255,0.10)');
        g.addColorStop(1, 'rgba(0,0,0,0.14)');
        ctx.fillStyle = g;
        roundRect(ctx, x + 2, y + 2, bw - 4, bh - 4, 5);
        ctx.fill();
      }
    }
    return c;
  });
}

export function concreteTex() {
  return cached('concrete', () => {
    const s = 512,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    const n = fbmField(s, 4, 5, 21);
    const img = ctx.createImageData(s, s);
    const r = rng(2);
    for (let i = 0; i < s * s; i++) {
      const v = 150 + n[i] * 40 + (r() - 0.5) * 16;
      img.data[i * 4] = v;
      img.data[i * 4 + 1] = v * 0.99;
      img.data[i * 4 + 2] = v * 0.97;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    ctx.strokeStyle = 'rgba(40,40,40,0.6)';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, s, s);
    ctx.beginPath();
    ctx.moveTo(s / 2, 0);
    ctx.lineTo(s / 2, s);
    ctx.stroke();
    return c;
  });
}

export function cobbleTex() {
  return cached('cobble', () => {
    const s = 512,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    const r = rng(14);
    ctx.fillStyle = '#3d3a38';
    ctx.fillRect(0, 0, s, s);
    const cell = 42;
    for (let y = 0; y < s / cell; y++)
      for (let x = 0; x < s / cell; x++) {
        const cx = x * cell + cell / 2 + (r() - 0.5) * 8 + ((y % 2) * cell) / 2;
        const cy = y * cell + cell / 2 + (r() - 0.5) * 8;
        const t = 0.75 + r() * 0.4;
        for (const dx of [0, -s, s])
          for (const dy of [0, -s, s]) {
            const g = ctx.createRadialGradient(cx + dx - 6, cy + dy - 6, 2, cx + dx, cy + dy, cell * 0.55);
            g.addColorStop(0, `rgb(${170 * t | 0},${160 * t | 0},${150 * t | 0})`);
            g.addColorStop(1, `rgb(${95 * t | 0},${88 * t | 0},${82 * t | 0})`);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.ellipse(cx + dx, cy + dy, cell * 0.46, cell * 0.42, r() * 3, 0, Math.PI * 2);
            ctx.fill();
          }
      }
    return c;
  });
}

export function woodDeckTex() {
  return cached('deck', () => {
    const s = 512,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    const r = rng(33);
    const pw = 64;
    for (let i = 0; i < s / pw; i++) {
      const t = 0.85 + r() * 0.25;
      ctx.fillStyle = `rgb(${132 * t | 0},${88 * t | 0},${56 * t | 0})`;
      ctx.fillRect(i * pw, 0, pw, s);
      for (let k = 0; k < 30; k++) {
        ctx.strokeStyle = `rgba(60,35,20,${0.08 + r() * 0.12})`;
        ctx.lineWidth = 1 + r() * 1.5;
        ctx.beginPath();
        const x = i * pw + 4 + r() * (pw - 8);
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + (r() - 0.5) * 8, s * 0.3, x + (r() - 0.5) * 8, s * 0.6, x, s);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(30,18,10,0.85)';
      ctx.fillRect(i * pw, 0, 3, s);
      // nail heads
      for (const y of [s * 0.25, s * 0.75]) {
        ctx.fillStyle = 'rgba(40,40,45,0.9)';
        ctx.beginPath();
        ctx.arc(i * pw + 10, y, 2.5, 0, 7);
        ctx.arc(i * pw + pw - 10, y, 2.5, 0, 7);
        ctx.fill();
      }
      // board end seam
      const sy = r() * s;
      ctx.fillStyle = 'rgba(30,18,10,0.8)';
      ctx.fillRect(i * pw, sy, pw, 3);
    }
    return c;
  });
}

export function iceTex() {
  return cached('ice', () => {
    const s = 512,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    const n = fbmField(s, 4, 5, 55);
    const img = ctx.createImageData(s, s);
    for (let i = 0; i < s * s; i++) {
      const v = n[i];
      img.data[i * 4] = 150 + v * 60;
      img.data[i * 4 + 1] = 200 + v * 40;
      img.data[i * 4 + 2] = 230 + v * 25;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const r = rng(8);
    ctx.lineWidth = 1;
    for (let k = 0; k < 60; k++) {
      ctx.strokeStyle = `rgba(255,255,255,${0.15 + r() * 0.35})`;
      let x = r() * s,
        y = r() * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const a = r() * 6.28;
      for (let j = 0; j < 6; j++) {
        x += Math.cos(a + (r() - 0.5)) * 18;
        y += Math.sin(a + (r() - 0.5)) * 18;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // skate scratches
    for (let k = 0; k < 120; k++) {
      ctx.strokeStyle = `rgba(255,255,255,${0.06 + r() * 0.12})`;
      ctx.beginPath();
      const x = r() * s,
        y = r() * s,
        a = r() * 6.28,
        l = 20 + r() * 80;
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a + 0.4) * l * 0.5, y + Math.sin(a + 0.4) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
    return c;
  });
}

// Parking lot with painted bays (non tiling – sized to the lot)
export function parkingTex(wMeters, dMeters, bayEvery = 2.8) {
  const ppm = 24;
  const w = Math.min(1024, Math.round(wMeters * ppm)),
    h = Math.min(1024, Math.round(dMeters * ppm));
  const c = canvas(w, h),
    ctx = c.getContext('2d');
  const base = asphaltTex();
  const pat = ctx.createPattern(base, 'repeat');
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, w * 2, h * 2);
  ctx.restore();
  const sx = w / wMeters,
    sy = h / dMeters;
  ctx.fillStyle = 'rgba(240,236,220,0.85)';
  // two rows of bays facing a central aisle
  for (const rowY of [0.12, 0.88]) {
    for (let x = 1.5; x < wMeters - 1; x += bayEvery) {
      ctx.fillRect(x * sx, (rowY - 0.12) * h + (rowY > 0.5 ? 0 : 0), 0.12 * sx, 0.24 * h * 0.9);
    }
  }
  // center arrows
  ctx.fillStyle = 'rgba(240,236,220,0.7)';
  for (let x = 4; x < wMeters - 3; x += 9) {
    const cx = x * sx,
      cy = h / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 0.25 * sy);
    ctx.lineTo(cx + 2 * sx, cy - 0.25 * sy);
    ctx.lineTo(cx + 2 * sx, cy - 0.6 * sy);
    ctx.lineTo(cx + 3 * sx, cy);
    ctx.lineTo(cx + 2 * sx, cy + 0.6 * sy);
    ctx.lineTo(cx + 2 * sx, cy + 0.25 * sy);
    ctx.lineTo(cx, cy + 0.25 * sy);
    ctx.fill();
  }
  // handicap-free generic "P" marks
  return toTexture(c, { wrap: false });
}

export function roadTex() {
  return cached('road', () => {
    const s = 512,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    ctx.drawImage(asphaltTex(), 0, 0);
    // dashed yellow center line along U axis; road texture is mapped so V spans road width
    ctx.fillStyle = 'rgba(235,190,60,0.9)';
    ctx.fillRect(0, s / 2 - 5, s * 0.55, 10);
    // white edge lines
    ctx.fillStyle = 'rgba(235,235,230,0.75)';
    ctx.fillRect(0, 22, s, 7);
    ctx.fillRect(0, s - 29, s, 7);
    // tire track slush
    const r = rng(77);
    for (const y of [s * 0.27, s * 0.37, s * 0.63, s * 0.73]) {
      for (let k = 0; k < 220; k++) {
        ctx.fillStyle = `rgba(225,232,240,${0.04 + r() * 0.08})`;
        ctx.fillRect(r() * s, y + (r() - 0.5) * 26, 6 + r() * 14, 2 + r() * 3);
      }
    }
    // slush at edges
    for (let k = 0; k < 400; k++) {
      const edge = r() > 0.5 ? r() * 30 : s - r() * 30;
      ctx.fillStyle = `rgba(235,240,248,${0.1 + r() * 0.25})`;
      ctx.beginPath();
      ctx.arc(r() * s, edge, 2 + r() * 6, 0, 7);
      ctx.fill();
    }
    return c;
  });
}

// ---------- Building materials ----------
export function sidingTex() {
  return cached('siding', () => {
    const s = 256,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    const bh = 32;
    for (let y = 0; y < s; y += bh) {
      const g = ctx.createLinearGradient(0, y, 0, y + bh);
      g.addColorStop(0, '#d8d8d8');
      g.addColorStop(0.15, '#ffffff');
      g.addColorStop(0.85, '#e8e8e8');
      g.addColorStop(1, '#9a9a9a');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, s, bh);
    }
    const r = rng(4);
    for (let k = 0; k < 300; k++) {
      ctx.fillStyle = `rgba(0,0,0,${r() * 0.04})`;
      ctx.fillRect(r() * s, r() * s, 20 + r() * 40, 1);
    }
    return c;
  });
}

export function shingleTex() {
  return cached('shingle', () => {
    const s = 256,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    const r = rng(6);
    ctx.fillStyle = '#555';
    ctx.fillRect(0, 0, s, s);
    const rh = 32,
      w = 32;
    for (let row = 0; row < s / rh; row++) {
      const off = row % 2 ? w / 2 : 0;
      for (let x = -w; x < s + w; x += w) {
        const t = 0.7 + r() * 0.4;
        ctx.fillStyle = `rgb(${200 * t | 0},${200 * t | 0},${200 * t | 0})`;
        roundRect(ctx, x + off + 1, row * rh, w - 2, rh - 2, 3);
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(x + off + 1, row * rh + rh - 6, w - 2, 4);
      }
    }
    return c;
  });
}

export function brickTex() {
  return cached('brick', () => {
    const s = 256,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    const r = rng(12);
    ctx.fillStyle = '#c9c0b5';
    ctx.fillRect(0, 0, s, s);
    const bw = 64,
      bh = 22;
    for (let row = 0; row < s / bh + 1; row++) {
      const off = (row % 2) * (bw / 2);
      for (let x = -bw; x < s + bw; x += bw) {
        const t = 0.75 + r() * 0.35;
        ctx.fillStyle = `rgb(${168 * t | 0},${78 * t | 0},${58 * t | 0})`;
        ctx.fillRect(x + off + 2, row * bh + 2, bw - 4, bh - 4);
      }
    }
    return c;
  });
}

export function woodPlankTex() {
  return cached('plank', () => {
    const s = 256,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    const r = rng(19);
    const ph = 32;
    for (let y = 0; y < s; y += ph) {
      const t = 0.85 + r() * 0.2;
      ctx.fillStyle = `rgb(${220 * t | 0},${220 * t | 0},${220 * t | 0})`;
      ctx.fillRect(0, y, s, ph);
      for (let k = 0; k < 10; k++) {
        ctx.strokeStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`;
        ctx.beginPath();
        const yy = y + 3 + r() * (ph - 6);
        ctx.moveTo(0, yy);
        ctx.bezierCurveTo(s * 0.3, yy + (r() - 0.5) * 5, s * 0.6, yy + (r() - 0.5) * 5, s, yy);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, y, s, 2);
    }
    return c;
  });
}

// ---------- Fabrics ----------
export function knitTex() {
  return cached('knit', () => {
    const s = 128,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    ctx.fillStyle = '#8a8a8a';
    ctx.fillRect(0, 0, s, s);
    const cw = 16,
      ch = 16;
    for (let y = 0; y < s; y += ch)
      for (let x = 0; x < s; x += cw) {
        for (const side of [-1, 1]) {
          const g = ctx.createLinearGradient(x, y, x + cw, y + ch);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(1, '#b0b0b0');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(x + cw / 2 + side * 3.6, y + ch / 2, 3.6, 8.5, side * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    return c;
  });
}

export function knitNormal() {
  return cached('knitN', () => {
    const s = 128;
    const h = new Float32Array(s * s);
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const lx = (x % 16) - 8,
          ly = (y % 16) - 8;
        let v = 0;
        for (const side of [-1, 1]) {
          const ang = side * 0.45;
          const dx = lx - side * 3.6,
            dy = ly;
          const rx = dx * Math.cos(ang) + dy * Math.sin(ang);
          const ry = -dx * Math.sin(ang) + dy * Math.cos(ang);
          const d = (rx * rx) / (3.6 * 3.6) + (ry * ry) / (8.5 * 8.5);
          v = Math.max(v, Math.max(0, 1 - d));
        }
        h[y * s + x] = Math.sqrt(v);
      }
    return toTexture(heightToNormal(h, s, 2.5), { srgb: false });
  });
}

// Quilted puffer jacket bands (normal map) – used on torso/sleeves.
export function quiltNormal() {
  return cached('quiltN', () => {
    const s = 128;
    const h = new Float32Array(s * s);
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const v = Math.sin((y / s) * Math.PI * 4) ** 2;
        h[y * s + x] = Math.pow(v, 0.35) + Math.sin((x / s) * Math.PI * 16) * 0.01;
      }
    const n = fbmField(s, 16, 2, 91);
    for (let i = 0; i < h.length; i++) h[i] += n[i] * 0.06;
    return toTexture(heightToNormal(h, s, 3.5), { srgb: false });
  });
}

export function fabricNormal() {
  return cached('fabN', () => {
    const s = 128;
    const h = new Float32Array(s * s);
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        h[y * s + x] = (Math.sin(x * 1.6) * Math.sin(y * 1.6) + 1) * 0.5;
      }
    const n = fbmField(s, 8, 3, 12);
    for (let i = 0; i < h.length; i++) h[i] = h[i] * 0.4 + n[i] * 0.6;
    return toTexture(heightToNormal(h, s, 1.6), { srgb: false });
  });
}

export function leopardTex() {
  return cached('leopard', () => {
    const s = 256,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    ctx.fillStyle = '#e08a2e';
    ctx.fillRect(0, 0, s, s);
    const r = rng(71);
    for (let k = 0; k < 70; k++) {
      const x = r() * s,
        y = r() * s,
        rad = 6 + r() * 8;
      for (const dx of [0, -s, s])
        for (const dy of [0, -s, s]) {
          ctx.fillStyle = '#b4561a';
          ctx.beginPath();
          ctx.ellipse(x + dx, y + dy, rad, rad * 0.8, r() * 3, 0, 7);
          ctx.fill();
          ctx.strokeStyle = '#3a2412';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(x + dx, y + dy, rad, rad * 0.8, r() * 3, r() * 2, r() * 2 + 4);
          ctx.stroke();
        }
    }
    return c;
  });
}

export function plaidTex(c1 = '#b3262b', c2 = '#2b2b2b') {
  return cached('plaid' + c1 + c2, () => {
    const s = 128,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = c2;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(0, 40, s, 36);
    ctx.fillRect(40, 0, 36, s);
    ctx.globalAlpha = 0.3;
    ctx.fillRect(0, 100, s, 6);
    ctx.fillRect(100, 0, 6, s);
    ctx.globalAlpha = 1;
    return c;
  });
}

// ---------- Sprites ----------
export function glowSprite() {
  return cached('glow', () => {
    const s = 128,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    return toTexture(c, { wrap: false, srgb: false });
  });
}

export function puffSprite() {
  return cached('puff', () => {
    const s = 128,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    const r = rng(3);
    for (let k = 0; k < 14; k++) {
      const x = s / 2 + (r() - 0.5) * 50,
        y = s / 2 + (r() - 0.5) * 50,
        rad = 18 + r() * 26;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    }
    return toTexture(c, { wrap: false, srgb: false });
  });
}

export function flakeSprite() {
  return cached('flake', () => {
    const s = 64,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    return toTexture(c, { wrap: false, srgb: false });
  });
}

// Text sign texture
export function signTex(text, opts = {}) {
  const {
    w = 1024,
    h = 256,
    bg = '#1f3b5c',
    fg = '#ffffff',
    font = 'Lilita One',
    size = 150,
    border = '#f4c542',
    sub = null,
    subSize = 60,
    radius = 40,
    stroke = null,
  } = opts;
  const c = canvas(w, h),
    ctx = c.getContext('2d');
  if (bg) {
    ctx.fillStyle = bg;
    roundRect(ctx, 0, 0, w, h, radius);
    ctx.fill();
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.18)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.2)');
    ctx.fillStyle = g;
    roundRect(ctx, 0, 0, w, h, radius);
    ctx.fill();
  }
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 16;
    roundRect(ctx, 12, 12, w - 24, h - 24, radius * 0.7);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${size}px "${font}", "Arial Black", sans-serif`;
  const ty = sub ? h * 0.42 : h * 0.54;
  if (stroke) {
    ctx.lineWidth = 14;
    ctx.strokeStyle = stroke;
    ctx.strokeText(text, w / 2, ty, w * 0.9);
  }
  ctx.fillStyle = fg;
  ctx.fillText(text, w / 2, ty, w * 0.9);
  if (sub) {
    ctx.font = `${subSize}px "${font}", sans-serif`;
    ctx.fillText(sub, w / 2, h * 0.78, w * 0.9);
  }
  return toTexture(c, { wrap: false, aniso: 4 });
}

export function windowTex() {
  return cached('window', () => {
    const s = 128,
      c = canvas(s, s),
      ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(s * 0.5, s * 0.7, 4, s * 0.5, s * 0.5, s * 0.75);
    g.addColorStop(0, '#ffe7a8');
    g.addColorStop(0.6, '#f0a95a');
    g.addColorStop(1, '#7a4a2a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    // curtains
    ctx.fillStyle = 'rgba(170,60,50,0.85)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(s * 0.28, 0);
    ctx.quadraticCurveTo(s * 0.12, s * 0.5, s * 0.22, s);
    ctx.lineTo(0, s);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(s * 0.72, 0);
    ctx.quadraticCurveTo(s * 0.88, s * 0.5, s * 0.78, s);
    ctx.lineTo(s, s);
    ctx.fill();
    return toTexture(c, { wrap: false });
  });
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// Canvas -> texture helpers with repeat
export const T = {
  asphalt: (rep) => toTexture(asphaltTex(), { repeat: rep }),
  pavers: (rep) => toTexture(paversTex(), { repeat: rep }),
  concrete: (rep) => toTexture(concreteTex(), { repeat: rep }),
  cobble: (rep) => toTexture(cobbleTex(), { repeat: rep }),
  deck: (rep) => toTexture(woodDeckTex(), { repeat: rep }),
  ice: (rep) => toTexture(iceTex(), { repeat: rep }),
  road: (rep) => toTexture(roadTex(), { repeat: rep }),
  siding: (rep) => toTexture(sidingTex(), { repeat: rep }),
  shingle: (rep) => toTexture(shingleTex(), { repeat: rep }),
  brick: (rep) => toTexture(brickTex(), { repeat: rep }),
  plank: (rep) => toTexture(woodPlankTex(), { repeat: rep }),
  knit: (rep) => toTexture(knitTex(), { repeat: rep }),
  leopard: (rep) => toTexture(leopardTex(), { repeat: rep }),
  plaid: (rep, a, b) => toTexture(plaidTex(a, b), { repeat: rep }),
};
