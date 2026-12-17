// 히어로: three.js 3D 모델 (도면과 같은 치수, 도면 100단위 = 1m)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const host = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// 하늘: 수평선은 밝고 위로 갈수록 짙은 남색
const HORIZON = new THREE.Color(0x6f9cc0), ZENITH = new THREE.Color(0x0a2540);
scene.fog = new THREE.FogExp2(HORIZON, 0.0042);
const sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { h: { value: HORIZON }, z: { value: ZENITH } },
  vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: 'uniform vec3 h; uniform vec3 z; varying vec3 p; void main(){ float t = smoothstep(0.03, 0.85, p.y); gl_FragColor = vec4(mix(h,z,t),1.);\n#include <colorspace_fragment>\n}',
}));
scene.add(sky);

const isoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 600);
const perspCam = new THREE.PerspectiveCamera(32, 1, 0.1, 1200);
let camera = perspCam;
const target = new THREE.Vector3(0, 4.2, 0);
const isoDir = new THREE.Vector3(1, Math.SQRT2 * Math.tan(Math.asin(1 / Math.sqrt(3))), 1).normalize();
function resetCams() {
  isoCam.position.copy(target).addScaledVector(isoDir, 80); isoCam.zoom = 1;
  perspCam.position.set(30, 16, 33);
  isoCam.lookAt(target); perspCam.lookAt(target);
}
resetCams();
let controls;
function makeControls() {
  controls?.dispose();
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target); controls.enableDamping = true; controls.enablePan = false;
  controls.minDistance = 16; controls.maxDistance = 80; controls.maxPolarAngle = Math.PI * 0.46;
  controls.enableZoom = false; // 페이지 스크롤을 막지 않도록
}
makeControls();

scene.add(new THREE.HemisphereLight(0xdfefff, 0x0a2540, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(-10, 30, 14); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22 });
scene.add(sun);
const rim = new THREE.DirectionalLight(0x8fd3ff, 0.9); rim.position.set(14, 8, -16); scene.add(rim);

// 바다: 여러 방향의 파도를 더해 정점을 움직이는 셰이더
const WAVES = [ // 방향(x,z), 진폭, 파장, 속도
  [1.0, 0.3, 0.45, 26, 3.2], [0.6, -0.8, 0.3, 17, 2.6], [-0.4, 1.0, 0.22, 11, 2.1],
  [0.9, 0.9, 0.12, 6.5, 1.6], [-1.0, 0.2, 0.07, 3.7, 1.2], [0.2, -1.0, 0.05, 2.3, 0.9],
];
const waveGLSL = WAVES.map(([dx, dz, a, l, v]) => {
  const n = Math.hypot(dx, dz), k = (2 * Math.PI / l).toFixed(4);
  return `w(vec2(${(dx / n).toFixed(3)},${(dz / n).toFixed(3)}),${a.toFixed(3)},${k},${v.toFixed(2)},p,y,g);`;
}).join('');
const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400, 400, 400).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  fog: true,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    t: { value: 0 }, sunDir: { value: new THREE.Vector3(-10, 30, 14).normalize() },
    deep: { value: new THREE.Color(0x021829) }, shallow: { value: new THREE.Color(0x0c3d62) }, skyC: { value: HORIZON },
  }]),
  vertexShader: `
    uniform float t; varying vec3 wp; varying vec3 nrm; varying float crest;
    #include <fog_pars_vertex>
    void w(vec2 d, float a, float k, float v, vec2 p, inout float y, inout vec2 g){
      float f = k * (dot(d, p) - v * t); y += a * sin(f); g += a * k * d * cos(f);
    }
    void main(){
      vec4 world = modelMatrix * vec4(position, 1.);
      vec2 p = world.xz; float y = 0.; vec2 g = vec2(0.);
      ${waveGLSL}
      float fade = smoothstep(9., 16., length(p)); // 갑판 바로 옆은 잔잔하게
      y *= mix(0.35, 1., fade); g *= mix(0.35, 1., fade);
      world.y += y; wp = world.xyz; crest = y;
      nrm = normalize(vec3(-g.x, 1., -g.y));
      vec4 mvPosition = viewMatrix * world;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform vec3 sunDir; uniform vec3 deep; uniform vec3 shallow; uniform vec3 skyC; uniform float t;
    varying vec3 wp; varying vec3 nrm; varying float crest;
    #include <fog_pars_fragment>
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    void main(){
      // 잔물결: 시간에 따라 흐르는 노이즈로 법선을 흔든다
      vec2 q = wp.xz * 1.3;
      float e = 0.15, a = n2(q + t*0.6), b = n2(q + vec2(e,0) + t*0.6), c = n2(q + vec2(0,e) - t*0.4);
      vec3 n = normalize(nrm + vec3(a - b, 0., a - c) * 0.9);
      vec3 v = normalize(cameraPosition - wp);
      float fr = 0.04 + 0.96 * pow(1. - max(dot(n, v), 0.), 5.);
      vec3 body = mix(deep, shallow, clamp(crest * 0.9 + 0.35, 0., 1.) * 0.55);
      vec3 col = mix(body, skyC * 0.8, fr * 0.85);
      float sp = pow(max(dot(reflect(-sunDir, n), v), 0.), 180.) * 2.2;
      col += vec3(1.) * sp;
      col += smoothstep(0.55, 0.8, crest) * 0.18; // 파도 꼭대기 흰 기운
      gl_FragColor = vec4(col, 1.);
      #include <fog_fragment>
      #include <colorspace_fragment>
    }`,
}));
sea.position.y = -3.4;
scene.add(sea);

// 함정 갑판: 레이더 받침대가 놓이는 철판과 수면 아래까지 내려가는 선체
const deckMat = new THREE.MeshStandardMaterial({ color: 0x5d6873, roughness: 0.85, metalness: 0.25 });
const hullMat = new THREE.MeshStandardMaterial({ color: 0x3b4652, roughness: 0.6, metalness: 0.3 });
const deck = new THREE.Mesh(new RoundedBoxGeometry(26, 1.2, 20, 3, 0.4), deckMat);
deck.position.y = -0.6; deck.receiveShadow = deck.castShadow = true; scene.add(deck);
const hull = new THREE.Mesh(new THREE.BoxGeometry(25.4, 6, 19.4), hullMat);
hull.position.y = -4.2; hull.castShadow = true; scene.add(hull);
// 갑판 가장자리 안전선과 난간 기둥
const stripe = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.02, 18.6), new THREE.MeshStandardMaterial({ color: 0xd9b23c, roughness: 0.7 }));
stripe.position.y = 0.011; scene.add(stripe);
const inner = new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.03, 18.0), deckMat);
inner.position.y = 0.015; inner.receiveShadow = true; scene.add(inner);
const postGeo = new THREE.CylinderGeometry(0.07, 0.07, 1.1, 8), postMat = new THREE.MeshStandardMaterial({ color: 0xc9d1d8, roughness: 0.5, metalness: 0.4 });
for (let i = 0; i <= 10; i++) for (const z of [-9.6, 9.6]) {
  const p = new THREE.Mesh(postGeo, postMat); p.position.set(-12.4 + i * 2.48, 0.55, z); p.castShadow = true; scene.add(p);
}
for (let i = 0; i <= 8; i++) for (const x of [-12.6, 12.6]) {
  const p = new THREE.Mesh(postGeo, postMat); p.position.set(x, 0.55, -9.6 + i * 2.4); p.castShadow = true; scene.add(p);
}
for (const [a, b, horiz] of [[-9.6, 0, 1], [9.6, 0, 1], [-12.6, 0, 0], [12.6, 0, 0]]) {
  const len = horiz ? 25.2 : 19.2;
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 8), postMat);
  rail.rotation[horiz ? 'z' : 'x'] = Math.PI / 2;
  rail.position.set(horiz ? 0 : a, 1.1, horiz ? a : 0); scene.add(rail);
}

const mat = (c, r = 0.7, m = 0.1) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
const M = { body: mat(0xe6e9ec), dark: mat(0xb9c0c8), cell: mat(0xc9d3dd, 0.35, 0.35), lens: mat(0x101418, 0.15, 0.6) };
const edgeMat = new THREE.LineBasicMaterial({ color: 0x0a2540, transparent: true, opacity: 0.35 });
function part(geo, m, parent, edges = true) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.castShadow = mesh.receiveShadow = true;
  if (edges) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat));
  parent.add(mesh); return mesh;
}
const U = 0.1, CX = 85, CY = 60;

const ped = part(new RoundedBoxGeometry(170 * U, 16 * U, 120 * U, 3, 0.35), M.body, scene);
ped.position.y = 8 * U;
const pPanel = part(new THREE.BoxGeometry(38 * U, 8 * U, 0.05), M.dark, ped, false); pPanel.position.set((33 - CX) * U, 0, 60 * U);
for (let n = 0; n < 12; n++) {
  const v = part(new THREE.BoxGeometry(0.12, 8 * U, 0.06), M.dark, ped, false); v.position.set((92 + n * 5 - CX) * U, 0, 60 * U);
}

const turret = new THREE.Group(); turret.position.y = 16 * U; scene.add(turret);
const ring = part(new THREE.CylinderGeometry(44 * U, 44 * U, 8 * U, 64), M.dark, turret); ring.position.y = 4 * U;
const housing = part(new RoundedBoxGeometry(86 * U, 34 * U, 68 * U, 4, 0.7), M.body, turret); housing.position.y = 25 * U;
const hatch = part(new THREE.BoxGeometry(24 * U, 22 * U, 0.06), M.body, housing); hatch.position.set((64 - CX) * U, 7 * U, 34 * U);
const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.08), new THREE.MeshBasicMaterial({ color: 0xff5c8a }));
lamp.position.set((58 - CX) * U, 13 * U, 34.1 * U); housing.add(lamp);
for (let n = 0; n < 6; n++) {
  const s = part(new THREE.BoxGeometry(30 * U, 0.1, 0.06), M.dark, housing, false); s.position.set((101 - CX) * U, (12 - n * 3.2) * U, 34 * U);
}
const fan = part(new THREE.CylinderGeometry(7 * U, 7 * U, 0.12, 32), M.dark, housing); fan.rotation.z = Math.PI / 2; fan.position.x = 43 * U;
const mast = part(new THREE.BoxGeometry(22 * U, 8 * U, 20 * U), M.dark, turret); mast.position.set(0, 46 * U, (54 - CY) * U);

const pivot = new THREE.Group(); pivot.position.set(0, 48 * U, (72 - CY) * U); turret.add(pivot);
const W = 110 * U, H = 76 * U, T = 7 * U;
const panel = part(new RoundedBoxGeometry(W, H, T, 2, 0.15), M.body, pivot); panel.position.set(0, H / 2, -T / 2);
const cw = (W - 1.4) / 10, ch = (H - 1.4) / 6, tile = new THREE.BoxGeometry(cw - 0.24, ch - 0.24, 0.12);
for (let r = 0; r < 6; r++) for (let c = 0; c < 10; c++) {
  const t = part(tile, M.cell, panel, false);
  t.position.set(-W / 2 + 0.7 + cw * (c + 0.5), -H / 2 + 0.7 + ch * (r + 0.5), T / 2 + 0.03);
}
const eo = part(new RoundedBoxGeometry(16 * U, 11 * U, 14 * U, 2, 0.15), M.body, turret); eo.position.set((116 - CX) * U, 47.5 * U, (83 - CY) * U);
const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.1, 24), M.lens); lens.rotation.x = Math.PI / 2; lens.position.set(-0.2, 0, 0.72); eo.add(lens);

// 조작
const $ = (id) => document.getElementById(id);
const setTilt = (v) => { pivot.rotation.x = -(v * Math.PI) / 180; $('heroTiltV').textContent = v + '°'; };
setTilt(20);
$('heroTilt').addEventListener('input', (e) => setTilt(+e.target.value));
let spinning = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const spinBtn = $('spin');
const showSpin = () => { spinBtn.textContent = spinning ? '선회 멈춤' : '선회 시작'; spinBtn.setAttribute('aria-pressed', String(spinning)); };
showSpin();
spinBtn.addEventListener('click', () => { spinning = !spinning; showSpin(); });
function useCam(c) {
  camera = c; resetCams(); makeControls(); resize();
  $('viewIso').setAttribute('aria-pressed', String(c === isoCam));
  $('viewPersp').setAttribute('aria-pressed', String(c === perspCam));
}
$('viewIso').addEventListener('click', () => useCam(isoCam));
$('viewPersp').addEventListener('click', () => useCam(perspCam));

const BASE = new THREE.Vector3(30, 16, 33).sub(target).length();
function resize() {
  const w = host.clientWidth, h = host.clientHeight, a = w / h, wide = a > 1.15;
  renderer.setSize(w, h);
  // 넓은 화면은 모델을 오른쪽으로, 세로 화면은 아래쪽으로 비켜 제목과 겹치지 않게
  const ox = wide ? -w * 0.24 : 0, oy = wide ? 0 : -h * 0.16;
  const s = Math.max(16, 24 / a);
  Object.assign(isoCam, { left: -s * a, right: s * a, top: s, bottom: -s });
  perspCam.aspect = a; perspCam.fov = wide ? 32 : 45;
  const factor = (wide ? 1.3 : 1) * Math.max(1, 0.43 / (Math.tan((perspCam.fov * Math.PI) / 360) * a));
  const dir = perspCam.position.clone().sub(target).normalize();
  perspCam.position.copy(target).addScaledVector(dir, BASE * factor);
  controls.maxDistance = 80 * factor; controls.minDistance = 16;
  for (const c of [isoCam, perspCam]) { c.setViewOffset(w, h, ox, oy, w, h); c.updateProjectionMatrix(); }
}
const ro = new ResizeObserver(resize); ro.observe(host); resize();

const clock = new THREE.Clock();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let visible = true;
const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(host);
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (!visible) return;
  if (spinning) turret.rotation.y += 0.21 * dt;
  if (!calm) sea.material.uniforms.t.value += dt;
  controls.update();
  renderer.render(scene, camera);
});
host.classList.add('ready');
