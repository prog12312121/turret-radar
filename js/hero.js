// 3D 보기: 섬과 등대가 있는 항구 앞바다에서 함정 레이더가 주변 선박을 탐지하는 장면.
// 단위는 미터. 함정·레이더 모델은 Blender에서 만든 models/ship-radar.glb (레이더 치수는 도면과 같다).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const host = document.getElementById('stage');
const hud = document.getElementById('hud');
const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);
const scene = new THREE.Scene();

// ── 지형 함수: 북서쪽 큰 섬, 북동쪽 작은 바위섬 ───────────────────
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z, oct = 5) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; } return s; }
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const VILLAGE = new THREE.Vector2(-345, -285);
function landField(x, z) {
  const main = 1 - Math.hypot((x + 900) / 900, (z + 700) / 700) + (fbm(x / 210, z / 210) - 0.5) * 0.42;
  const islet = 1 - Math.hypot((x - 420) / 75, (z + 560) / 58) + (fbm(x / 40 + 9, z / 40) - 0.5) * 0.45;
  const rock = 1 - Math.hypot((x - 250) / 26, (z + 330) / 20) + (fbm(x / 15, z / 15 + 3) - 0.5) * 0.5;
  return Math.max(main, islet, rock);
}
function height(x, z) {
  const f = landField(x, z);
  const small = Math.hypot(x - 420, z + 560) < 160 || Math.hypot(x - 250, z + 330) < 70;
  if (f < 0) return f * 150;                                   // 바닷속 경사
  const h = smooth(0, 0.07, f) * 2.6 + Math.pow(Math.max(f - 0.05, 0), 1.15) * (small ? 38 : 170) * (0.55 + 0.9 * fbm(x / 95, z / 95));
  const w = 1 - smooth(80, 170, Math.hypot(x - VILLAGE.x, z - VILLAGE.y)); // 마을 자리는 평평하게
  return h * (1 - w) + Math.min(h, 3.6) * w;
}

// ── 하늘·빛 ──────────────────────────────────────────────────────
const SUN_DIR = new THREE.Vector3(0.45, 0.72, 0.53).normalize();
const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { low: { value: new THREE.Color(0xd5e2e6) }, top: { value: new THREE.Color(0x6c9cc6) } },
  vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: 'uniform vec3 low; uniform vec3 top; varying vec3 p; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(0., .5, max(p.y,0.))), 1.);\n#include <colorspace_fragment>\n}',
}));
scene.add(sky);
scene.fog = new THREE.FogExp2(0xcbdbe1, 0.00042);
const pm = new THREE.PMREMGenerator(renderer);
const envS = new THREE.Scene(); envS.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), sky.material));
scene.environment = pm.fromScene(envS, 0.03).texture;
scene.environmentIntensity = 0.7;
const sun = new THREE.DirectionalLight(0xfff1dc, 2.8);
sun.position.copy(SUN_DIR).multiplyScalar(900); sun.target.position.set(-150, 0, -200);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.6;
Object.assign(sun.shadow.camera, { left: -750, right: 750, top: 750, bottom: -750, near: 100, far: 2200 });
scene.add(sun, sun.target, new THREE.HemisphereLight(0xcfe3f0, 0x2c3d33, 0.45));

// ── 지형 메시 ────────────────────────────────────────────────────
const T = { x0: -1900, x1: 1300, z0: -1700, z1: 900 };
const tw = T.x1 - T.x0, td = T.z1 - T.z0;
const terrainGeo = new THREE.PlaneGeometry(tw, td, 420, 340).rotateX(-Math.PI / 2);
terrainGeo.translate((T.x0 + T.x1) / 2, 0, (T.z0 + T.z1) / 2);
{
  const pos = terrainGeo.attributes.position, colors = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(0xc9b994), rock = new THREE.Color(0x6f6a62), grass = new THREE.Color(0x4f6b3a),
    forest = new THREE.Color(0x2c4a2a), bed = new THREE.Color(0x3e6a6a), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = height(x, z);
    pos.setY(i, h);
    const slope = Math.abs(height(x + 4, z) - h) + Math.abs(height(x, z + 4) - h);
    if (h < 0) c.copy(bed).lerp(sand, Math.max(0, 1 + h / 6));
    else if (h < 2.2) c.copy(sand).lerp(rock, smooth(1.2, 5, slope));
    else c.copy(grass).lerp(forest, smooth(6, 30, h) * (0.6 + 0.4 * fbm(x / 30, z / 30))).lerp(rock, smooth(4, 9, slope) * 0.85);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
}
const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
terrain.receiveShadow = terrain.castShadow = true;
scene.add(terrain);

// 숲: 나무 덩어리를 인스턴스로 흩뿌린다
{
  const geo = new THREE.IcosahedronGeometry(1, 0), mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
  const N = 9000, trees = new THREE.InstancedMesh(geo, mat, N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  let n = 0;
  for (let i = 0; n < N && i < N * 8; i++) {
    const x = T.x0 + hash(i, 1) * tw, z = T.z0 + hash(i, 2) * td, h = height(x, z);
    if (h < 6 || Math.hypot(x - VILLAGE.x, z - VILLAGE.y) < 150) continue;
    const slope = Math.abs(height(x + 4, z) - h) + Math.abs(height(x, z + 4) - h);
    if (slope > 9) continue;
    const r = 4 + hash(i, 3) * 4;
    p.set(x, h + r * 0.55, z); s.set(r, r * (0.8 + hash(i, 4) * 0.5), r); q.setFromAxisAngle(up, hash(i, 5) * 6);
    trees.setMatrixAt(n, m.compose(p, q, s)); trees.setColorAt(n, col.setHSL(0.28 + hash(i, 6) * 0.06, 0.42, 0.075 + hash(i, 7) * 0.06)); n++;
  }
  trees.count = n; trees.castShadow = trees.receiveShadow = true; scene.add(trees);
}

// 해안 마을
{
  const wall = new THREE.MeshStandardMaterial({ color: 0xecebe6, roughness: 0.8 });
  const roofs = [0xb34a3a, 0x3d6f9a, 0x8a8f94, 0x2f5f86].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
  let k = 0;
  for (let gx = -6; gx <= 6; gx++) for (let gz = -6; gz <= 6; gz++) {
    const x = VILLAGE.x + gx * 19 + (hash(gx, gz) - 0.5) * 7, z = VILLAGE.y + gz * 17 + (hash(gz, gx) - 0.5) * 7;
    if (Math.hypot(x - VILLAGE.x, z - VILLAGE.y) > 105 || landField(x, z) < 0.025 || hash(gx + 3, gz) < 0.45) continue;
    const h = height(x, z), w = 8 + hash(gx, gz + 7) * 7, d = 7 + hash(gx + 7, gz) * 5, fl = hash(gx, gz + 2) > 0.7 ? 2 : 1;
    const g = new THREE.Group(); g.position.set(x, h, z); g.rotation.y = 0.6 + (hash(gx, gz + 9) - 0.5) * 0.3;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, 3.2 * fl, d), wall); body.position.y = 1.6 * fl;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.6, d + 0.6), roofs[k++ % 4]); roof.position.y = 3.2 * fl + 0.3;
    for (const o of [body, roof]) { o.castShadow = o.receiveShadow = true; g.add(o); }
    scene.add(g);
  }
}

// 방파제와 등대
const PIER = [new THREE.Vector2(-300, -240), new THREE.Vector2(-190, -150), new THREE.Vector2(-118, -104)];
const concrete = new THREE.MeshStandardMaterial({ color: 0xb9b7b0, roughness: 0.9 });
for (let i = 0; i < PIER.length - 1; i++) {
  const a = PIER[i], b = PIER[i + 1], len = a.distanceTo(b);
  const seg = new THREE.Mesh(new THREE.BoxGeometry(len + 8, 9, 14), concrete);
  seg.position.set((a.x + b.x) / 2, -2.5, (a.y + b.y) / 2); seg.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
  seg.castShadow = seg.receiveShadow = true; scene.add(seg);
}
const TIP = PIER[PIER.length - 1];
let beacon;
{
  const tetra = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(2.2, 0), new THREE.MeshStandardMaterial({ color: 0xa9a7a1, roughness: 1, flatShading: true }), 140);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 140; i++) {
    const a = hash(i, 11) * Math.PI * 2, r = 9 + hash(i, 12) * 12;
    q.setFromEuler(e.set(hash(i, 13) * 6, hash(i, 14) * 6, hash(i, 15) * 6));
    tetra.setMatrixAt(i, m.compose(new THREE.Vector3(TIP.x + Math.cos(a) * r, -0.5 + hash(i, 16) * 2.5, TIP.y + Math.sin(a) * r), q, one));
  }
  tetra.castShadow = tetra.receiveShadow = true; scene.add(tetra);
  const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.5 });
  const lh = new THREE.Group(); lh.position.set(TIP.x, 2, TIP.y);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.4, 2, 24), concrete); base.position.y = 1;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.6, 16, 24), white); tower.position.y = 10;
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.5, 24), white); deck.position.y = 18.2;
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 2, 16), new THREE.MeshStandardMaterial({ color: 0x223038, metalness: 0.6, roughness: 0.2 })); lamp.position.y = 19.5;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1.6, 16), new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: 0.5 })); cap.position.y = 21.3;
  beacon = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff2c0 })); beacon.position.y = 19.5;
  for (const o of [base, tower, deck, lamp, cap]) { o.castShadow = o.receiveShadow = true; lh.add(o); }
  lh.add(beacon); scene.add(lh);
}

// ── 바다 ─────────────────────────────────────────────────────────
// 얕은 바다 색과 해안 거품을 위해 지형 높이를 텍스처로 넘긴다
const HT = 384, hdata = new Float32Array(HT * HT);
for (let j = 0; j < HT; j++) for (let i = 0; i < HT; i++) hdata[j * HT + i] = height(T.x0 + ((i + 0.5) / HT) * tw, T.z0 + ((j + 0.5) / HT) * td);
const htex = new THREE.DataTexture(hdata, HT, HT, THREE.RedFormat, THREE.FloatType);
htex.magFilter = htex.minFilter = THREE.LinearFilter; htex.needsUpdate = true;
const SWELL = [[1, 0.3, 0.22, 48, 8.5], [0.5, -0.9, 0.14, 29, 6.7], [-0.4, 1, 0.08, 17, 5.1]]
  .map(([dx, dz, a, l, v]) => { const n = Math.hypot(dx, dz); return { dx: dx / n, dz: dz / n, a, k: (2 * Math.PI) / l, v }; });
const swellAt = (x, z, t) => SWELL.reduce((y, w) => y + w.a * Math.sin(w.k * (w.dx * x + w.dz * z - w.v * t)), 0);
const sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000, 360, 360).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  fog: true,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    t: { value: 0 }, sunDir: { value: SUN_DIR }, hmap: { value: null }, rect: { value: new THREE.Vector4(T.x0, T.z0, tw, td) },
    deep: { value: new THREE.Color(0x0f3c52) }, mid: { value: new THREE.Color(0x1b6175) }, shallow: { value: new THREE.Color(0x4fa3a2) },
    skyC: { value: new THREE.Color(0xa9c4d1) },
  }]),
  vertexShader: `
    uniform float t; varying vec3 wp; varying vec3 nrm;
    #include <fog_pars_vertex>
    void w(vec2 d, float a, float k, float v, vec2 p, inout float y, inout vec2 g){ float f = k * (dot(d, p) - v * t); y += a * sin(f); g += a * k * d * cos(f); }
    void main(){
      vec4 world = modelMatrix * vec4(position, 1.); vec2 p = world.xz; float y = 0.; vec2 g = vec2(0.);
      ${SWELL.map((s) => `w(vec2(${s.dx.toFixed(4)},${s.dz.toFixed(4)}),${s.a.toFixed(3)},${s.k.toFixed(4)},${s.v.toFixed(2)},p,y,g);`).join('')}
      world.y += y; wp = world.xyz; nrm = normalize(vec3(-g.x, 1., -g.y));
      vec4 mvPosition = viewMatrix * world; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform float t; uniform vec3 sunDir; uniform sampler2D hmap; uniform vec4 rect;
    uniform vec3 deep; uniform vec3 mid; uniform vec3 shallow; uniform vec3 skyC;
    varying vec3 wp; varying vec3 nrm;
    #include <fog_pars_fragment>
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ return n2(p)*.5 + n2(p*2.07+5.)*.27 + n2(p*4.3-2.)*.15 + n2(p*8.9+1.)*.08; }
    void main(){
      vec2 uv = (wp.xz - rect.xy) / rect.zw;
      float ground = (uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) ? texture2D(hmap, uv).r : -80.;
      float depth = max(-ground, 0.);
      vec2 q = wp.xz * .06;
      float e = .35, a = fbm(q + t*.18), b = fbm(q + vec2(e,0.) + t*.18), c = fbm(q + vec2(0.,e) - t*.13);
      vec2 q2 = wp.xz * .3; float a2 = n2(q2 - t*.5), b2 = n2(q2 + vec2(.2,0.) - t*.5), c2 = n2(q2 + vec2(0.,.2) + t*.4);
      vec3 n = normalize(nrm + vec3(a - b, 0., a - c) * .3 + vec3(a2 - b2, 0., a2 - c2) * .1);
      vec3 v = normalize(cameraPosition - wp);
      float fr = .02 + .98 * pow(1. - max(dot(n, v), 0.), 5.);
      vec3 water = mix(mid, deep, smoothstep(6., 45., depth));
      water = mix(shallow, water, smoothstep(.5, 9., depth));
      water *= .94 + .12 * fbm(wp.xz * .01);
      vec3 col = mix(water, skyC, fr * .6);
      vec3 r = reflect(-v, n);
      col += vec3(1., .97, .9) * pow(max(dot(r, sunDir), 0.), 400.) * 1.2;
      float shore = (1. - smoothstep(.15, 1.6, depth)) * smoothstep(.38, .72, fbm(wp.xz * .25 + vec2(t*.15, -t*.1)));
      col = mix(col, vec3(.93, .96, .96), shore * .8);
      gl_FragColor = vec4(col, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
}));
sea.material.uniforms.hmap.value = htex;
scene.add(sea);

// ── 선박 ─────────────────────────────────────────────────────────
function boatMesh(stripe) {
  const g = new THREE.Group();
  const shape = new THREE.Shape(); // 위에서 본 선체 (뱃머리 +x)
  shape.moveTo(-6, -2); shape.lineTo(3, -2); shape.quadraticCurveTo(6.5, -1.4, 7.5, 0); shape.quadraticCurveTo(6.5, 1.4, 3, 2); shape.lineTo(-6, 2); shape.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(shape, { depth: 1.8, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 2 }).rotateX(-Math.PI / 2);
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f3f1, roughness: 0.45 });
  const hull = new THREE.Mesh(hullGeo, white); hull.position.y = -0.6;
  const band = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.35, 4.3), new THREE.MeshStandardMaterial({ color: stripe, roughness: 0.5 })); band.position.set(-0.4, 0.15, 0);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 3), white); cabin.position.set(-1.2, 2.3, 0);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 2.6), new THREE.MeshStandardMaterial({ color: 0x1c2c38, roughness: 0.1, metalness: 0.5 })); glass.position.set(0.95, 2.7, 0);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3, 6), white); mast.position.set(-1.8, 4.6, 0);
  for (const o of [hull, band, cabin, glass, mast]) { o.castShadow = o.receiveShadow = true; g.add(o); }
  return g;
}
const wakeMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { t: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform float t; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      float along = vUv.x;                       // 0 = 배 꼬리, 1 = 끝
      float across = abs(vUv.y - .5) * 2.;
      float edge = smoothstep(.55, .95, across) * (1. - smoothstep(.95, 1., across));
      float core = (1. - smoothstep(0., .35, across)) * (1. - smoothstep(0., .35, along));
      float speck = step(.5, h(floor(vUv * vec2(60., 8.) + vec2(t * 6., 0.))));
      float a = (edge * .8 + core) * (1. - along) * (.55 + .45 * speck);
      gl_FragColor = vec4(vec3(.96, .98, 1.), a * .85);
    }`,
});
function wakeMesh(len) {
  const geo = new THREE.PlaneGeometry(1, 1, 24, 1).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, side = p.getZ(i) * 2;   // u: 0..1, side: -1..1
    p.setX(i, -u * len); p.setZ(i, side * (2.2 + u * len * 0.32));
  }
  const m = new THREE.Mesh(geo, wakeMat); m.position.set(-5.5, 0.35, 0); m.renderOrder = 2;
  return m;
}
const TARGETS = [];
const MOVERS = [
  { name: '어선 1', x: -420, z: -40, hd: -0.28, v: 7.5, c: 0x2f6fa8 },
  { name: '어선 2', x: -330, z: 110, hd: 0.12, v: 6.2, c: 0x3a8f7a },
  { name: '여객선', x: 160, z: -470, hd: 0.55, v: 9.0, c: 0x264f86 },
  { name: '어선 3', x: -60, z: 300, hd: -0.05, v: 6.8, c: 0xb24a3a },
  { name: '어선 4', x: 380, z: 190, hd: 2.9, v: 5.6, c: 0x2f6fa8 },
];
for (const b of MOVERS) {
  const g = boatMesh(b.c); g.scale.setScalar(b.name === '여객선' ? 2.6 : 1.8);
  g.add(wakeMesh(b.name === '여객선' ? 70 : 48)); scene.add(g);
  TARGETS.push({ ...b, obj: g, kind: '선박', range: 0, hit: -99 });
}
// 방파제 안쪽에 정박한 배
[[-255, -190, 0.68], [-238, -176, 0.68], [-221, -163, 0.7], [-170, -122, 0.66]].forEach(([x, z, r], i) => {
  const g = boatMesh([0x2f6fa8, 0xb24a3a, 0x3a8f7a, 0x2f6fa8][i]); g.position.set(x, 0, z - 13); g.rotation.y = -r; g.scale.setScalar(0.85); scene.add(g);
});
// 부표
const buoyMat = new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.5 });
[['부표 A', 175, -140], ['부표 B', -250, 150], ['부표 C', 300, -40]].forEach(([name, x, z]) => {
  const g = new THREE.Group();
  const b1 = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 2.2, 16), buoyMat); b1.position.y = 0.6;
  const b2 = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.2, 12), buoyMat); b2.position.y = 2.8;
  for (const o of [b1, b2]) { o.castShadow = true; g.add(o); }
  g.position.set(x, 0, z); scene.add(g);
  TARGETS.push({ name, x, z, obj: g, kind: '부표', range: 0, hit: -99, still: true });
});

// ── 함정과 레이더 ─────────────────────────────────────────────────
const ship = new THREE.Group(); scene.add(ship);
const RADAR = new THREE.Vector3(-6.2, 6.0, 0);
let turret = null, pivot = null, tilt = 20;
const setTilt = (v) => { tilt = v; if (pivot) pivot.rotation.x = (v * Math.PI) / 180; $('heroTiltV').textContent = v + '°'; };
new GLTFLoader().load(new URL('../models/ship-radar.glb', import.meta.url).href, (gltf) => {
  gltf.scene.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  gltf.scene.getObjectByName('Boot')?.removeFromParent(); // 표지용 흘수선 도료판은 뱃머리 밖으로 튀어나와 뺀다
  turret = gltf.scene.getObjectByName('Turret'); pivot = gltf.scene.getObjectByName('Pivot');
  ship.add(gltf.scene); setTilt(tilt);
});

// 레이더 화면: 거리 링, 방위선, 회전하는 탐지 부채꼴
const RANGE = 600;
const overlay = new THREE.Group(); overlay.position.set(RADAR.x, 1.2, RADAR.z); scene.add(overlay);
const lineMat = new THREE.LineBasicMaterial({ color: 0xbff3ff, transparent: true, opacity: 0.45, depthWrite: false, fog: false });
const faintMat = new THREE.LineBasicMaterial({ color: 0xbff3ff, transparent: true, opacity: 0.16, depthWrite: false, fog: false });
for (let r = 100; r <= RANGE; r += 100) {
  const pts = Array.from({ length: 181 }, (_, i) => { const a = (i / 180) * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r); });
  overlay.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
}
for (let k = 0; k < 12; k++) {
  const a = (k / 12) * Math.PI * 2, r0 = k % 3 === 0 ? 0 : 100;
  overlay.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(Math.cos(a) * r0, 0, Math.sin(a) * r0), new THREE.Vector3(Math.cos(a) * RANGE, 0, Math.sin(a) * RANGE)]), k % 3 === 0 ? lineMat : faintMat));
}
const SPAN = 0.75; // 부채꼴 폭(rad). 앞쪽 가장자리는 -z 방향, 회전하면 -x 쪽으로 돈다
const sweep = new THREE.Mesh(new THREE.CircleGeometry(RANGE, 96, Math.PI / 2 - SPAN, SPAN).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { span: { value: SPAN }, R: { value: RANGE } },
  vertexShader: 'varying vec3 lp; void main(){ lp = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform float span; uniform float R; varying vec3 lp;
    void main(){
      float behind = atan(lp.x, -lp.z);
      float r = length(lp.xz) / R;
      float trail = pow(1. - clamp(behind / span, 0., 1.), 2.2);
      float lead = 1. - smoothstep(0., .02, behind);
      float a = (trail * .42 + lead * .6) * (1. - smoothstep(.92, 1., r));
      gl_FragColor = vec4(vec3(.62, .95, 1.), a);
    }`,
}));
overlay.add(sweep);
overlay.add(new THREE.Mesh(new THREE.CircleGeometry(3, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xbff3ff, transparent: true, opacity: 0.8, fog: false })));

// 표적 표시(HTML): 부채꼴이 지나가면 밝아지고 서서히 흐려진다
for (const tg of TARGETS) {
  const el = document.createElement('div'); el.className = 'tgt' + (tg.kind === '부표' ? ' buoy' : '');
  el.innerHTML = '<i></i><span></span>'; hud.appendChild(el); tg.el = el; tg.label = el.querySelector('span');
}

// ── 카메라 ───────────────────────────────────────────────────────
const persp = new THREE.PerspectiveCamera(40, 1, 1, 9000);
const top = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 3000);
top.position.set(-40, 1500, -60); top.up.set(0, 0, -1); top.lookAt(-40, 0, -60);
let camera = persp;
const VIEWS = {
  wide: { pos: new THREE.Vector3(300, 250, 430), at: new THREE.Vector3(-100, 0, -150) },
  radar: { pos: new THREE.Vector3(-0.8, 8.4, 6.8), at: new THREE.Vector3(-6.2, 6.5, 0) },
};
persp.position.copy(VIEWS.wide.pos);
const controls = new OrbitControls(persp, renderer.domElement);
controls.target.copy(VIEWS.wide.at); controls.enableDamping = true; controls.enablePan = false; controls.enableZoom = false;
controls.maxPolarAngle = Math.PI * 0.47; controls.minDistance = 6; controls.maxDistance = 1400;
let fly = null;
function setView(name) {
  const ids = { wide: 'viewWide', radar: 'viewRadar', top: 'viewTop' };
  for (const [k, id] of Object.entries(ids)) $(id).setAttribute('aria-pressed', String(k === name));
  if (name === 'top') { camera = top; controls.enabled = false; scene.fog.density = 0; resize(); return; }
  camera = persp; controls.enabled = true; scene.fog.density = 0.00042;
  fly = { t0: performance.now(), p0: persp.position.clone(), a0: controls.target.clone(), p1: VIEWS[name].pos, a1: VIEWS[name].at };
  resize();
}
$('viewWide').addEventListener('click', () => setView('wide'));
$('viewRadar').addEventListener('click', () => setView('radar'));
$('viewTop').addEventListener('click', () => setView('top'));
$('heroTilt').addEventListener('input', (e) => setTilt(+e.target.value));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let scanning = true;
const spinBtn = $('spin');
const showSpin = () => { spinBtn.textContent = scanning ? '스캔 멈춤' : '스캔 시작'; spinBtn.setAttribute('aria-pressed', String(scanning)); };
showSpin();
spinBtn.addEventListener('click', () => { scanning = !scanning; showSpin(); });

function resize() {
  const w = host.clientWidth, h = host.clientHeight, a = w / h;
  renderer.setSize(w, h);
  persp.aspect = a; persp.fov = a < 1 ? 58 : 40; persp.updateProjectionMatrix();
  const half = a >= 1 ? 660 : 660 / a; // 위에서 보기: 레이더 범위가 화면에 다 들어오게
  top.top = half; top.bottom = -half; top.left = -half * a; top.right = half * a; top.updateProjectionMatrix();
}
const ro = new ResizeObserver(resize); ro.observe(host); resize();

// ── 움직임 ───────────────────────────────────────────────────────
const clock = new THREE.Clock();
let visible = true, t = 0, sweepA = 0.6;
new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(host);
const v3 = new THREE.Vector3(), TAU = Math.PI * 2;
host.classList.add('ready');
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (!visible) return;
  if (!calm) t += dt;
  sea.material.uniforms.t.value = t; wakeMat.uniforms.t.value = t;
  beacon.visible = calm || (t % 4) < 0.6;

  const bow = swellAt(12, 0, t), stern = swellAt(-14, 0, t), port = swellAt(-2, -4, t), stbd = swellAt(-2, 4, t);
  ship.position.y = swellAt(-2, 0, t) * 0.5; ship.rotation.z = Math.atan2(bow - stern, 26) * 0.5; ship.rotation.x = Math.atan2(stbd - port, 8) * 0.4;

  for (const b of TARGETS) {
    if (b.still) { b.obj.position.y = swellAt(b.x, b.z, t) * 0.8; b.obj.rotation.z = Math.sin(t * 1.3 + b.x) * 0.08; continue; }
    const L = 1300, s = (((t + 60) * b.v) % L) - L / 2;
    const x = b.x + Math.cos(b.hd) * s, z = b.z - Math.sin(b.hd) * s;
    b.obj.position.set(x, swellAt(x, z, t) * 0.7, z); b.obj.rotation.y = b.hd;
  }

  const prevA = sweepA, step = scanning && !calm ? dt * 1.15 : 0;
  sweepA = (sweepA + step) % TAU;
  if (turret) turret.rotation.y = sweepA;
  sweep.rotation.y = sweepA;
  const now = performance.now() / 1000, W = host.clientWidth, H = host.clientHeight;
  for (const tg of TARGETS) {
    const p = tg.obj.position, dx = p.x - RADAR.x, dz = p.z - RADAR.z;
    tg.range = Math.hypot(dx, dz);
    const inRange = tg.range < RANGE - 10;
    const ang = (Math.atan2(-dx, -dz) + TAU) % TAU;           // 부채꼴 회전과 같은 기준
    if (inRange && step > 0 && (ang - prevA + TAU) % TAU <= step) tg.hit = now;   // 이번 프레임에 부채꼴이 지나갔는가
    const age = now - tg.hit;
    const strength = calm ? (inRange ? 1 : 0) : (inRange ? Math.max(Math.exp(-age / 3.2), age < 7 ? 0.3 : 0) : 0);
    v3.set(p.x, p.y + 3, p.z).project(camera);
    const sx = (v3.x * 0.5 + 0.5) * W, sy = (-v3.y * 0.5 + 0.5) * H;
    const on = strength > 0.02 && v3.z < 1 && sx > -40 && sx < W + 40 && sy > -40 && sy < H + 40;
    tg.el.style.opacity = on ? (0.3 + 0.7 * strength).toFixed(2) : '0';
    if (on) {
      tg.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) scale(${(1 + Math.max(0, 0.5 - age) * 0.6).toFixed(2)})`;
      const deg = Math.round(((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360); // 북쪽(-z) 기준 시계방향
      tg.label.textContent = `${tg.name} · ${Math.round(tg.range)} m · ${String(deg).padStart(3, '0')}°`;
    }
  }

  if (fly) {
    const k = Math.min((performance.now() - fly.t0) / 1400, 1), e = 1 - (1 - k) ** 3;
    persp.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.a0, fly.a1, e);
    if (k >= 1) fly = null;
  }
  if (camera === persp) controls.update();
  renderer.render(scene, camera);
});
