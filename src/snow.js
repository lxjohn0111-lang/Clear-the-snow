// Snow rendering: sparkly static snow material + the deformable SnowField used by every job lot.
import * as THREE from 'three';
import { snowNormal } from './tex.js';

const SPARKLE_GLSL = /* glsl */ `
float snowHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
vec3 snowSparkle(vec3 wp, vec3 viewDirW, float dist){
  vec3 cell = floor(wp * 34.0);
  float h = snowHash(cell);
  if (h < 0.9) return vec3(0.0);
  vec3 rd = normalize(vec3(snowHash(cell+1.3)-0.5, snowHash(cell+7.1)-0.5, snowHash(cell+3.7)-0.5));
  float s = pow(max(dot(rd, viewDirW), 0.0), 28.0);
  float fade = 1.0 - smoothstep(6.0, 28.0, dist);
  return vec3(0.9,0.95,1.0) * s * fade * 2.2;
}
`;

function injectSparkle(shader, { instanced = false } = {}) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vSnowW;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      #ifdef USE_INSTANCING
        vSnowW = (modelMatrix * instanceMatrix * vec4(transformed,1.0)).xyz;
      #else
        vSnowW = (modelMatrix * vec4(transformed,1.0)).xyz;
      #endif`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vSnowW;\n' + SPARKLE_GLSL)
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        vec3 vdw = cameraPosition - vSnowW; float dd = length(vdw);
        totalEmissiveRadiance += snowSparkle(vSnowW, vdw/dd, dd);
      }`,
    );
}

let _snowMat = null;
export function snowMaterial() {
  if (_snowMat) return _snowMat;
  const nm = snowNormal();
  nm.repeat.set(1, 1);
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.93, 0.95, 1.0),
    roughness: 0.82,
    metalness: 0,
    normalMap: nm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    emissive: new THREE.Color(0.035, 0.045, 0.075),
  });
  m.onBeforeCompile = (s) => {
    injectSparkle(s);
    // world-space triplanar-ish uv for the normal map so it tiles at constant density
    s.vertexShader = s.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      #ifdef USE_NORMALMAP
        vec4 snowWp0 = modelMatrix * vec4(position,1.0);
        vNormalMapUv = snowWp0.xz * 0.35 + snowWp0.y*0.2;
      #endif`,
    );
  };
  m.customProgramCacheKey = () => 'snowStatic';
  _snowMat = m;
  return m;
}

// Snow material for instanced meshes (piles, drifts) - same look.
let _snowMatI = null;
export function snowMaterialInstanced() {
  if (_snowMatI) return _snowMatI;
  const m = snowMaterial().clone();
  m.onBeforeCompile = (s) => {
    injectSparkle(s, { instanced: true });
    s.vertexShader = s.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      #ifdef USE_NORMALMAP
        vNormalMapUv = position.xz * 0.9 + position.y*0.3;
      #endif`,
    );
  };
  m.customProgramCacheKey = () => 'snowInst';
  _snowMatI = m;
  return m;
}

export const CLEAR_T = 0.035; // depth (m) under which a cell counts as cleared

/**
 * A rectangular deformable snow layer on top of a lot surface.
 * Depth lives in a CPU Float32Array and is mirrored into an RGBA8 DataTexture
 * that the vertex shader samples for displacement and normals.
 */
export class SnowField {
  constructor({ x, z, w, d, y, res = 10, maxDepth = 0.5, depthFn, iceFloor = 0, iceFn = null, seed = 1 }) {
    this.x = x;
    this.z = z;
    this.w = w;
    this.d = d;
    this.y = y;
    this.maxDepth = maxDepth;
    const r = Math.min(res, 220 / Math.max(w, d));
    this.nx = Math.max(6, Math.round(w * r) + 1);
    this.nz = Math.max(6, Math.round(d * r) + 1);
    this.dx = w / (this.nx - 1);
    this.dz = d / (this.nz - 1);
    this.cellArea = this.dx * this.dz;
    const N = this.nx * this.nz;
    this.depth = new Float32Array(N);
    this.base = new Float32Array(N);
    this.floor = new Float32Array(N);
    this.baseFloor = new Float32Array(N);
    this.yellow = new Float32Array(N);
    this.border = new Uint8Array(N);
    this.texData = new Uint8Array(N * 4);
    this.tex = new THREE.DataTexture(this.texData, this.nx, this.nz, THREE.RGBAFormat);
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.generateMipmaps = false;

    let total = 0;
    for (let j = 0; j < this.nz; j++)
      for (let i = 0; i < this.nx; i++) {
        const k = j * this.nx + i;
        const isB = i === 0 || j === 0 || i === this.nx - 1 || j === this.nz - 1;
        this.border[k] = isB ? 1 : 0;
        const wx = this.x - w / 2 + i * this.dx;
        const wz = this.z + d / 2 - j * this.dz;
        let dep = depthFn ? depthFn(wx, wz, i / (this.nx - 1), j / (this.nz - 1)) : 0.3;
        dep = Math.min(maxDepth * 0.98, Math.max(0, dep));
        const fl = iceFn ? iceFn(wx, wz) : iceFloor;
        this.base[k] = isB ? 0 : dep;
        this.baseFloor[k] = isB ? 0 : Math.min(fl, dep);
        if (!isB) total++;
      }
    this.total = total;
    this.cleared = 0;
    this.reset(1);
    this.dirty = true;
    this.onCellCleared = null; // (count) => void
    this.mesh = this._makeMesh();
  }

  _makeMesh() {
    const g = new THREE.PlaneGeometry(this.w, this.d, this.nx - 1, this.nz - 1);
    g.rotateX(-Math.PI / 2);
    const nm = snowNormal();
    const m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0.93, 0.95, 1.0),
      roughness: 0.8,
      normalMap: nm,
      normalScale: new THREE.Vector2(0.5, 0.5),
      emissive: new THREE.Color(0.035, 0.045, 0.075),
    });
    const uniforms = {
      uSnow: { value: this.tex },
      uTexSize: { value: new THREE.Vector2(this.nx, this.nz) },
      uMaxDepth: { value: this.maxDepth },
      uCell: { value: new THREE.Vector2(this.dx, this.dz) },
    };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      injectSparkle(s);
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uSnow; uniform vec2 uTexSize; uniform float uMaxDepth; uniform vec2 uCell;
          varying float vDepth; varying float vYellow; varying float vIce;
          float snowH(vec2 uv){ return texture2D(uSnow, uv).r * uMaxDepth; }`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `vec2 sUv = (uv * (uTexSize - 1.0) + 0.5) / uTexSize;
          vec2 tx = 1.0 / uTexSize;
          vec4 sS = texture2D(uSnow, sUv);
          float hC = sS.r * uMaxDepth;
          float hL = snowH(sUv - vec2(tx.x, 0.0));
          float hR = snowH(sUv + vec2(tx.x, 0.0));
          float hD = snowH(sUv - vec2(0.0, tx.y));
          float hU = snowH(sUv + vec2(0.0, tx.y));
          vec3 objectNormal = normalize(vec3((hL - hR) / (2.0*uCell.x), 1.0, -(hD - hU) / (2.0*uCell.y)));
          #ifdef USE_TANGENT
            vec3 objectTangent = vec3( tangent.xyz );
          #endif`,
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = vec3(position);
          transformed.y += hC;
          vDepth = hC; vYellow = sS.g; vIce = sS.b;`,
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
          #ifdef USE_NORMALMAP
            vec4 sWp0 = modelMatrix * vec4(position,1.0);
            vNormalMapUv = sWp0.xz * 0.35;
          #endif`,
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vDepth; varying float vYellow; varying float vIce;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          if (vDepth < 0.012) discard;
          float thin = smoothstep(0.012, 0.09, vDepth);
          diffuseColor.rgb *= mix(0.80, 1.0, thin);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.70, 0.86, 0.98), vIce * (1.0 - smoothstep(0.03, 0.12, vDepth)) * 0.85);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.86, 0.28), clamp(vYellow, 0.0, 1.0) * 0.8);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.25, vIce * (1.0 - smoothstep(0.03, 0.12, vDepth)));`,
        );
    };
    m.customProgramCacheKey = () => 'snowField';
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(this.x, this.y, this.z);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // displaced in shader – bounding box is unreliable
    return mesh;
  }

  // t: 0..1 of full base depth
  reset(t = 1) {
    let cleared = 0;
    for (let k = 0; k < this.depth.length; k++) {
      this.depth[k] = this.base[k] * t;
      this.floor[k] = this.baseFloor[k] * Math.min(1, t * 1.5);
      if (t >= 1) this.yellow[k] = 0;
      if (!this.border[k] && this.depth[k] < CLEAR_T) cleared++;
    }
    this.cleared = cleared;
    this.dirty = true;
  }

  get progress() {
    return this.total ? this.cleared / this.total : 1;
  }

  contains(x, z, pad = 0) {
    return Math.abs(x - this.x) <= this.w / 2 + pad && Math.abs(z - this.z) <= this.d / 2 + pad;
  }

  _idx(x, z) {
    const i = Math.round((x - (this.x - this.w / 2)) / this.dx);
    const j = Math.round((this.z + this.d / 2 - z) / this.dz);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return -1;
    return j * this.nx + i;
  }

  sampleDepth(x, z) {
    const k = this._idx(x, z);
    return k < 0 ? 0 : this.depth[k];
  }

  _setDepth(k, nd) {
    const od = this.depth[k];
    if (nd === od) return;
    this.depth[k] = nd;
    if (this.border[k]) return;
    const wasC = od < CLEAR_T,
      isC = nd < CLEAR_T;
    if (!wasC && isC) {
      this.cleared++;
      if (this.onCellCleared) this.onCellCleared(1, k);
    } else if (wasC && !isC) this.cleared--;
  }

  _cellRange(cx, cz, rad) {
    const i0 = Math.max(0, Math.floor((cx - rad - (this.x - this.w / 2)) / this.dx));
    const i1 = Math.min(this.nx - 1, Math.ceil((cx + rad - (this.x - this.w / 2)) / this.dx));
    const j0 = Math.max(0, Math.floor((this.z + this.d / 2 - (cz + rad)) / this.dz));
    const j1 = Math.min(this.nz - 1, Math.ceil((this.z + this.d / 2 - (cz - rad)) / this.dz));
    return [i0, i1, j0, j1];
  }

  /**
   * Mechanical removal (shovel / blower / plow). Oriented rectangle centered at (cx,cz),
   * forward (fx,fz) normalized, `width` across, `thick` along. Removes snow down to the
   * ice floor. maxVol limits total removed volume (m^3). Returns removed volume.
   */
  scrape(cx, cz, fx, fz, width, thick, maxVol = Infinity, strength = 1) {
    const rad = Math.hypot(width, thick) / 2 + Math.max(this.dx, this.dz);
    const [i0, i1, j0, j1] = this._cellRange(cx, cz, rad);
    if (i0 > i1 || j0 > j1) return 0;
    const rx = -fz,
      rz = fx; // right vector
    const hw = width / 2,
      ht = thick / 2;
    // first pass: how much is removable
    let avail = 0;
    const cells = [];
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * this.nx + i;
        if (this.border[k]) continue;
        const wx = this.x - this.w / 2 + i * this.dx - cx;
        const wz = this.z + this.d / 2 - j * this.dz - cz;
        const a = wx * fx + wz * fz,
          s = wx * rx + wz * rz;
        if (Math.abs(a) > ht || Math.abs(s) > hw) continue;
        // soft edge across the blade so strips get a slightly rounded wall
        const edge = Math.min(1, (hw - Math.abs(s)) / (this.dx * 1.2) + 0.35);
        const rem = Math.max(0, this.depth[k] - this.floor[k]) * Math.min(1, strength * edge);
        if (rem > 0) {
          cells.push(k, rem);
          avail += rem;
        }
      }
    if (avail <= 0) return 0;
    const vol = avail * this.cellArea;
    const f = vol > maxVol ? maxVol / vol : 1;
    for (let c = 0; c < cells.length; c += 2) {
      const k = cells[c];
      this._setDepth(k, Math.max(this.floor[k], this.depth[k] - cells[c + 1] * f));
      if (this.depth[k] < 0.04) this.yellow[k] *= 0.5;
    }
    this.dirty = true;
    return vol * f;
  }

  /** Heat / pee melting – ignores the ice floor. amount in meters at center. */
  melt(cx, cz, radius, amount, yellow = 0) {
    const [i0, i1, j0, j1] = this._cellRange(cx, cz, radius);
    let vol = 0;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * this.nx + i;
        if (this.border[k]) continue;
        const wx = this.x - this.w / 2 + i * this.dx - cx;
        const wz = this.z + this.d / 2 - j * this.dz - cz;
        const dist = Math.hypot(wx, wz);
        if (dist > radius) {
          if (yellow > 0 && dist < radius * 1.9) this.yellow[k] = Math.min(1, this.yellow[k] + yellow * 0.5 * (1 - (dist - radius) / (radius * 0.9)));
          continue;
        }
        const fall = 1 - (dist / radius) * (dist / radius) * 0.7;
        const od = this.depth[k];
        if (od <= 0) continue;
        const nd = Math.max(0, od - amount * fall);
        vol += (od - nd) * this.cellArea;
        this._setDepth(k, nd);
        if (nd < this.floor[k]) this.floor[k] = nd;
        if (yellow > 0) this.yellow[k] = Math.min(1, this.yellow[k] + yellow);
      }
    if (vol > 0 || yellow > 0) this.dirty = true;
    return vol;
  }

  /** Finish: smoothly drop everything to zero. t in 0..1 (call repeatedly). */
  sweepAll(factor) {
    for (let k = 0; k < this.depth.length; k++) {
      if (this.depth[k] <= 0) continue;
      const nd = this.depth[k] < 0.004 ? 0 : this.depth[k] * factor;
      this._setDepth(k, nd);
      this.floor[k] = Math.min(this.floor[k], nd);
      this.yellow[k] *= factor;
    }
    this.dirty = true;
  }

  /** Random sample of a not-yet-cleared cell world position (for effects / AI). */
  randomSnowPoint(rand = Math.random) {
    for (let t = 0; t < 30; t++) {
      const i = 1 + Math.floor(rand() * (this.nx - 2));
      const j = 1 + Math.floor(rand() * (this.nz - 2));
      const k = j * this.nx + i;
      if (this.depth[k] >= CLEAR_T)
        return { x: this.x - this.w / 2 + i * this.dx, z: this.z + this.d / 2 - j * this.dz, d: this.depth[k] };
    }
    return null;
  }

  /** Remaining snow cells - list of world positions sampled on a grid step (for worker AI). */
  rowHasSnow(axis, coord, from, to) {
    // axis 'x' => row along x at z=coord
    const step = axis === 'x' ? this.dx : this.dz;
    for (let t = from; t <= to; t += step) {
      const k = axis === 'x' ? this._idx(t, coord) : this._idx(coord, t);
      if (k >= 0 && !this.border[k] && this.depth[k] >= CLEAR_T) return true;
    }
    return false;
  }

  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    const inv = 255 / this.maxDepth;
    const td = this.texData;
    for (let k = 0, p = 0; k < this.depth.length; k++, p += 4) {
      td[p] = Math.min(255, this.depth[k] * inv + 0.5);
      td[p + 1] = this.yellow[k] * 255;
      td[p + 2] = this.floor[k] > 0.001 ? 255 : 0;
      td[p + 3] = 255;
    }
    this.tex.needsUpdate = true;
  }
}
