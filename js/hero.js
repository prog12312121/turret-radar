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
scene.background = new THREE.Color(0x0a2540);

const isoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
const perspCam = new THREE.PerspectiveCamera(32, 1, 0.1, 300);
let camera = perspCam;
const target = new THREE.Vector3(0, 4.2, 0);
const isoDir = new THREE.Vector3(1, Math.SQRT2 * Math.tan(Math.asin(1 / Math.sqrt(3))), 1).normalize();
function resetCams() {
  isoCam.position.copy(target).addScaledVector(isoDir, 80); isoCam.zoom = 1;
  perspCam.position.set(24, 15, 26);
  isoCam.lookAt(target); perspCam.lookAt(target);
}
resetCams();
let controls;
function makeControls() {
  controls?.dispose();
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target); controls.enableDamping = true; controls.enablePan = false;
  controls.minDistance = 14; controls.maxDistance = 60; controls.maxPolarAngle = Math.PI * 0.48;
  controls.enableZoom = false; // 페이지 스크롤을 막지 않도록
}
makeControls();

scene.add(new THREE.HemisphereLight(0xdfefff, 0x0a2540, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(-10, 30, 14); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18 });
scene.add(sun);
const rim = new THREE.DirectionalLight(0x8fd3ff, 0.9); rim.position.set(14, 8, -16); scene.add(rim);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.ShadowMaterial({ opacity: 0.35 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const grid = new THREE.PolarGridHelper(22, 12, 6, 96, 0x8fd3ff, 0x8fd3ff);
grid.material.transparent = true; grid.material.opacity = 0.14; grid.position.y = 0.01; scene.add(grid);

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

const BASE = new THREE.Vector3(24, 15, 26).sub(target).length();
function resize() {
  const w = host.clientWidth, h = host.clientHeight, a = w / h, wide = a > 1.15;
  renderer.setSize(w, h);
  // 넓은 화면은 모델을 오른쪽으로, 세로 화면은 아래쪽으로 비켜 제목과 겹치지 않게
  const ox = wide ? -w * 0.24 : 0, oy = wide ? 0 : -h * 0.16;
  const s = Math.max(13.5, 20 / a);
  Object.assign(isoCam, { left: -s * a, right: s * a, top: s, bottom: -s });
  perspCam.aspect = a; perspCam.fov = wide ? 32 : 45;
  const factor = (wide ? 1.3 : 1) * Math.max(1, 0.43 / (Math.tan((perspCam.fov * Math.PI) / 360) * a));
  const dir = perspCam.position.clone().sub(target).normalize();
  perspCam.position.copy(target).addScaledVector(dir, BASE * factor);
  controls.maxDistance = 60 * factor; controls.minDistance = 14;
  for (const c of [isoCam, perspCam]) { c.setViewOffset(w, h, ox, oy, w, h); c.updateProjectionMatrix(); }
}
const ro = new ResizeObserver(resize); ro.observe(host); resize();

const clock = new THREE.Clock();
let visible = true;
const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(host);
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (!visible) return;
  if (spinning) turret.rotation.y += 0.21 * dt;
  controls.update();
  renderer.render(scene, camera);
});
host.classList.add('ready');
