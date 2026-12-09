// Sky dome, sun/moon lighting, day–night cycle, fog, environment reflections and falling snow.
import * as THREE from 'three';
import { flakeSprite } from './tex.js';

const SKY_VS = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const SKY_FS = /* glsl */ `
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom; uniform vec3 uSunDir; uniform vec3 uSunColor;
uniform float uStars; uniform float uTime; uniform float uCloud;
varying vec3 vDir;
float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  float a=fract(sin(dot(i,vec2(12.9898,78.233)))*43758.5453), b=fract(sin(dot(i+vec2(1,0),vec2(12.9898,78.233)))*43758.5453),
  c=fract(sin(dot(i+vec2(0,1),vec2(12.9898,78.233)))*43758.5453), d=fract(sin(dot(i+vec2(1,1),vec2(12.9898,78.233)))*43758.5453);
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*noise(p); p*=2.03; a*=0.5;} return s; }
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = h > 0.0 ? mix(uHorizon, uTop, pow(clamp(h,0.0,1.0), 0.55)) : mix(uHorizon, uBottom, clamp(-h*4.0,0.0,1.0));
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (pow(sd, 900.0) * 6.0 + pow(sd, 18.0) * 0.35 + pow(sd, 3.0) * 0.12);
  // clouds
  if (h > 0.0) {
    vec2 uv = d.xz / (h + 0.18) * 1.4 + vec2(uTime*0.004, uTime*0.0015);
    float c = smoothstep(0.45, 0.85, fbm(uv)) * uCloud;
    vec3 cc = mix(uHorizon*1.05, vec3(1.0), 0.35) + uSunColor * pow(sd, 6.0) * 0.4;
    col = mix(col, cc, c * smoothstep(0.0, 0.12, h) * 0.85);
    // stars
    vec3 sp = floor(d * 260.0);
    float st = step(0.9965, hash(sp)) * uStars * smoothstep(0.05, 0.3, h) * (1.0 - c);
    col += vec3(st) * (0.6 + 0.4*sin(uTime*3.0 + hash(sp)*40.0));
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Key frames over the day (t in 0..1). Colors are linear-ish sRGB hex.
const KEYS = [
  { t: 0.0, top: '#0b1530', hor: '#2a3558', bot: '#1a2238', sun: '#7a8cc0', sunI: 0.25, hemiSky: '#6d84c4', hemiGnd: '#2a2f45', hemiI: 0.75, fog: '#26304f', exp: 1.0, stars: 1, win: 1.0 },
  { t: 0.22, top: '#2a3c78', hor: '#e8a0a8', bot: '#4a4a6a', sun: '#ffb38a', sunI: 1.1, hemiSky: '#a8b8e8', hemiGnd: '#7a6a7a', hemiI: 0.9, fog: '#c9a6b6', exp: 1.0, stars: 0.2, win: 0.6 },
  { t: 0.32, top: '#4f86d1', hor: '#cfe2f5', bot: '#a8b8c8', sun: '#fff1d8', sunI: 2.4, hemiSky: '#cfe3ff', hemiGnd: '#9a9aa8', hemiI: 1.05, fog: '#d4e3f2', exp: 1.0, stars: 0, win: 0.12 },
  { t: 0.55, top: '#5a8fd8', hor: '#d8e6f4', bot: '#a8b8c8', sun: '#fff4e0', sunI: 2.5, hemiSky: '#d6e6ff', hemiGnd: '#a0a0ac', hemiI: 1.05, fog: '#d8e6f4', exp: 1.0, stars: 0, win: 0.12 },
  { t: 0.68, top: '#4a6ab8', hor: '#f5c08a', bot: '#8a7a8a', sun: '#ffc07a', sunI: 1.9, hemiSky: '#c8c8f0', hemiGnd: '#9a8890', hemiI: 0.95, fog: '#e6c8b8', exp: 1.0, stars: 0, win: 0.45 },
  { t: 0.76, top: '#2e3a7a', hor: '#c98ac0', bot: '#5a4a7a', sun: '#ff9a8a', sunI: 1.0, hemiSky: '#a8a0e0', hemiGnd: '#6a5a80', hemiI: 0.9, fog: '#9a86b8', exp: 1.0, stars: 0.25, win: 0.85 },
  { t: 0.86, top: '#141c45', hor: '#4a4a8a', bot: '#2a2a4a', sun: '#8aa0e0', sunI: 0.45, hemiSky: '#7a8ad0', hemiGnd: '#353a5a', hemiI: 0.8, fog: '#3a3f6a', exp: 1.0, stars: 0.8, win: 1.0 },
  { t: 1.0, top: '#0b1530', hor: '#2a3558', bot: '#1a2238', sun: '#7a8cc0', sunI: 0.25, hemiSky: '#6d84c4', hemiGnd: '#2a2f45', hemiI: 0.75, fog: '#26304f', exp: 1.0, stars: 1, win: 1.0 },
];

const c1 = new THREE.Color(),
  c2 = new THREE.Color();
function lerpKey(t, field, out) {
  let a = KEYS[0],
    b = KEYS[KEYS.length - 1];
  for (let i = 0; i < KEYS.length - 1; i++)
    if (t >= KEYS[i].t && t <= KEYS[i + 1].t) {
      a = KEYS[i];
      b = KEYS[i + 1];
      break;
    }
  const k = (t - a.t) / Math.max(1e-6, b.t - a.t);
  const s = k * k * (3 - 2 * k);
  if (typeof a[field] === 'number') return a[field] + (b[field] - a[field]) * s;
  c1.set(a[field]);
  c2.set(b[field]);
  return out.copy(c1).lerp(c2, s);
}

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.time = 0.62; // start: golden late afternoon
    this.dayLength = 600; // seconds per full day
    this.blizzard = 0; // 0..1
    this.uniforms = {
      uTop: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uBottom: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color() },
      uStars: { value: 0 },
      uTime: { value: 0 },
      uCloud: { value: 0.7 },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    scene.add(this.dome);

    this.hemi = new THREE.HemisphereLight('#cfe3ff', '#9a9aa8', 1);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff1dd', 2.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -42;
    sc.right = 42;
    sc.top = 42;
    sc.bottom = -42;
    sc.near = 1;
    sc.far = 260;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun);
    scene.add(this.sun.target);
    scene.fog = new THREE.FogExp2('#d8e6f4', 0.0085);

    // environment map from a tiny sky scene
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene();
    this.envDome = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false }));
    this.envScene.add(this.envDome);
    const gnd = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: '#c8d4e6' }));
    gnd.rotation.x = -Math.PI / 2;
    gnd.position.y = -1;
    this.envGround = gnd;
    this.envScene.add(gnd);
    this.envTimer = 0;
    this.envRT = null;
    this.windowGlow = 0.3;
    this.nightFactor = 0;
    this._snow();
    this.update(0, new THREE.Vector3());
    this._refreshEnv();
  }

  _snow() {
    const N = 4200;
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3),
      seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = Math.random() * 60 - 30;
      pos[i * 3 + 1] = Math.random() * 30;
      pos[i * 3 + 2] = Math.random() * 60 - 30;
      seed[i] = Math.random();
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.snowU = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uMap: { value: flakeSprite() }, uDensity: { value: 0.45 }, uWind: { value: new THREE.Vector2(0.6, 0.2) }, uScale: { value: 150 }, uBright: { value: 1 } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.snowU,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uTime; uniform vec3 uCam; uniform float uDensity; uniform vec2 uWind; uniform float uScale;
        varying float vA;
        void main(){
          vec3 p = position;
          float fall = 1.2 + seed * 1.1;
          p.y = mod(p.y - uTime * fall, 30.0);
          p.x += sin(uTime * (0.6 + seed) + seed * 40.0) * 0.6 + uWind.x * uTime * (0.6 + seed);
          p.z += cos(uTime * (0.5 + seed) + seed * 30.0) * 0.6 + uWind.y * uTime * (0.6 + seed);
          vec3 rel = mod(p - uCam + vec3(30.0, 8.0, 30.0), vec3(60.0, 30.0, 60.0)) - vec3(30.0, 8.0, 30.0);
          vec3 wp = uCam + rel;
          vec4 mv = modelViewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mv;
          float vis = step(seed, uDensity);
          gl_PointSize = min(34.0, (0.6 + seed * 1.4) * uScale / -mv.z) * vis;
          vA = vis * smoothstep(55.0, 6.0, -mv.z) * smoothstep(1.6, 4.0, -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uBright; varying float vA;
        void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(vec3(uBright), t.a * vA * 0.9); }`,
    });
    this.flakes = new THREE.Points(g, m);
    this.flakes.frustumCulled = false;
    this.scene.add(this.flakes);
  }

  _refreshEnv() {
    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromScene(this.envScene, 0.02);
    this.scene.environment = this.envRT.texture;
  }

  get hour() {
    return (this.time * 24 + 0) % 24;
  }

  update(dt, center) {
    this.time = (this.time + dt / this.dayLength) % 1;
    const t = this.time;
    const u = this.uniforms;
    u.uTime.value += dt;
    lerpKey(t, 'top', u.uTop.value);
    lerpKey(t, 'hor', u.uHorizon.value);
    lerpKey(t, 'bot', u.uBottom.value);
    const sunI = lerpKey(t, 'sunI');
    lerpKey(t, 'sun', u.uSunColor.value);
    u.uSunColor.value.multiplyScalar(Math.min(1, sunI));
    u.uStars.value = lerpKey(t, 'stars');
    // sun path: rises at t~0.25 in the east, sets ~0.8 in the west; at night we use moonlight from above
    const ang = (t - 0.25) / 0.55; // 0..1 during the day
    let dir;
    if (ang >= 0 && ang <= 1) {
      const a = ang * Math.PI;
      dir = new THREE.Vector3(Math.cos(a) * 0.85, Math.sin(a) * 0.75 + 0.08, -0.45).normalize();
      this.nightFactor = 0;
    } else {
      dir = new THREE.Vector3(-0.35, 0.8, 0.45).normalize(); // moon
      this.nightFactor = 1;
    }
    const night = lerpKey(t, 'stars');
    this.nightFactor = night;
    u.uSunDir.value.copy(dir);
    const bl = this.blizzard;
    this.sun.color.copy(u.uSunColor.value).multiplyScalar(1 / Math.max(0.001, Math.min(1, sunI)));
    this.sun.intensity = sunI * (1 - bl * 0.6);
    this.sun.position.copy(center).add(dir.clone().multiplyScalar(120));
    this.sun.target.position.copy(center);
    // snap shadow camera to texels to avoid shimmering
    const texel = 84 / 2048;
    this.sun.target.position.x = Math.round(this.sun.target.position.x / texel) * texel;
    this.sun.target.position.z = Math.round(this.sun.target.position.z / texel) * texel;
    this.sun.position.x = this.sun.target.position.x + dir.x * 120;
    this.sun.position.z = this.sun.target.position.z + dir.z * 120;
    this.hemi.color.copy(lerpKey(t, 'hemiSky', new THREE.Color()));
    this.hemi.groundColor.copy(lerpKey(t, 'hemiGnd', new THREE.Color()));
    this.hemi.intensity = lerpKey(t, 'hemiI') * (1 + bl * 0.1);
    const fogC = lerpKey(t, 'fog', new THREE.Color());
    fogC.lerp(new THREE.Color('#e6ecf4'), bl * 0.7 * (1 - night * 0.6));
    this.scene.fog.color.copy(fogC);
    this.scene.fog.density = 0.0075 + bl * 0.03;
    u.uHorizon.value.lerp(fogC, 0.35 + bl * 0.5);
    u.uCloud.value = 0.6 + bl * 0.4;
    this.windowGlow = lerpKey(t, 'win');
    // snow particles follow the camera
    this.snowU.uTime.value += dt;
    this.snowU.uCam.value.copy(center);
    this.snowU.uDensity.value = 0.35 + bl * 0.65;
    this.snowU.uWind.value.set(0.6 + bl * 5, 0.2 + bl * 1.5);
    this.snowU.uBright.value = 0.75 + (1 - night) * 0.25;
    this.dome.position.copy(center);
    this.envTimer -= dt;
    if (this.envTimer <= 0) {
      this.envTimer = 8;
      this.envGround.material.color.copy(this.hemi.groundColor).lerp(new THREE.Color('#ffffff'), 0.5);
      this._refreshEnv();
    }
  }
}
