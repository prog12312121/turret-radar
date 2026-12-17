// 도면 섹션: 구성(부품 선택), 분해도, 안테나 기울기
import { drawRadar, PARTS, ISO_CSS } from './radar-drawing.js?v=7';
import { drawEO, EO_CSS, TARGETS as EO_T, FOV, bearingOf } from './eo-drawing.js?v=7';

const style = document.createElement('style');
style.textContent = ISO_CSS + EO_CSS;
document.head.appendChild(style);

const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => innerWidth < 640;

// 1. 구성: 부품 목록과 도면이 같은 선택 상태를 공유
let selected = 'antenna';
const notes = {
  antenna: '가로 10개, 세로 6개, 모두 60개의 방사 소자를 판 하나에 배열했습니다. 판은 아래쪽 모서리를 축으로 5°에서 45°까지 뒤로 기웁니다.',
  eo: '하우징 앞쪽 위에 얹은 광학·적외선 카메라입니다. 렌즈를 돌리며 주변을 촬영하고, AI가 영상을 판별해 레이더에 잘 잡히지 않는 표적을 찾아냅니다. 아래 \'보조 추적\' 섹션에서 동작을 볼 수 있습니다.',
  housing: '안테나 구동부와 처리 장치를 담는 상자입니다. 정면에 점검 해치와 루버, 오른쪽 면에 냉각팬이 있습니다.',
  ring: '하우징 아래의 둥근 베어링입니다. 위쪽 부품 전체를 방위각 방향으로 360° 돌립니다.',
  pedestal: '전체를 받치는 판입니다. 안에 전원과 냉각 장치를 넣고, 네 모서리 볼트로 바닥에 고정합니다.',
};
const list = $('partList');
list.innerHTML = PARTS.map((p) => `<li><button type="button" data-part="${p.id}"><b></b><span></span></button></li>`).join('');
list.querySelectorAll('button').forEach((b) => {
  const p = PARTS.find((q) => q.id === b.dataset.part);
  b.querySelector('b').textContent = p.name;
  b.querySelector('span').textContent = p.value;
});
function renderParts() {
  $('drawParts').innerHTML = drawRadar({ selected, labels: !narrow(), width: narrow() ? 420 : 620 });
  list.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.part === selected)));
  $('partNote').textContent = notes[selected];
}
function pick(id) { if (id) { selected = id; renderParts(); } }
list.addEventListener('click', (e) => pick(e.target.closest('button')?.dataset.part));
$('drawParts').addEventListener('click', (e) => pick(e.target.closest('[data-part]')?.dataset.part));

// 2. 분해도: 슬라이더 0~100%
let explode = reduce ? 1 : 0;
function renderExplode() {
  $('drawExplode').innerHTML = drawRadar({ explode, room: 'exploded', labels: !narrow(), width: narrow() ? 420 : 620 });
  $('explodeV').textContent = Math.round(explode * 100) + '%';
}
$('explode').addEventListener('input', (e) => { explode = +e.target.value / 100; renderExplode(); });

// 3. 기울기: 도면과 수치
let tilt = 20;
function renderTilt() {
  $('drawTilt').innerHTML = drawRadar({ tilt, room: 'tilt', labels: false, width: 520 });
  $('tiltV').textContent = tilt + '°';
  const h = (64 + 76 * Math.cos((tilt * Math.PI) / 180)) / 100;
  $('tiltH').textContent = h.toFixed(2) + ' m';
}
$('tilt').addEventListener('input', (e) => { tilt = +e.target.value; renderTilt(); });
document.querySelectorAll('[data-tilt]').forEach((b) => b.addEventListener('click', () => {
  tilt = +b.dataset.tilt; $('tilt').value = tilt; renderTilt();
}));

function renderAll() { renderParts(); renderExplode(); renderTilt(); }
renderAll();
let wasNarrow = narrow();
addEventListener('resize', () => { if (narrow() !== wasNarrow) { wasNarrow = narrow(); renderAll(); } });

// 분해도가 화면에 들어오면 한 번 펼쳐지는 동작
if (!reduce) {
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min((t - t0) / 1400, 1), ease = 1 - (1 - p) ** 3;
      explode = ease; $('explode').value = Math.round(explode * 100); renderExplode();
      if (p < 1) requestAnimationFrame(step);
    };
    setTimeout(() => requestAnimationFrame(step), 300);
  }, { threshold: 0.5 });
  io.observe($('drawExplode'));
}

// 4. 보조 추적: 렌즈가 선회하며 촬영 → AI 판별 → 레이더 목록과 대조
const feedEl = $('feed'), yawIn = $('eoYaw');
let eoYaw = 40, manual = false, eoT = 0, eoVisible = false;
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// 렌즈 화면: 시야 안의 물체를 화면 좌우 위치로 옮겨 그린다
function feedSVG(yaw, seen) {
  const W = 320, Hh = 180, rel = (t) => ((bearingOf(t) - yaw + 540) % 360) - 180, X = (t) => W / 2 + (rel(t) / FOV) * (W / 2);
  let objs = '';
  if (seen.boat) {
    const x = X(EO_T.boat);
    objs += `<path d="M${x - 22} 121h38l6-6h-50z" fill="#d9dee2"/><rect x="${x - 10}" y="110" width="12" height="6" fill="#e9edf0"/>
      <rect x="${x - 30}" y="102" width="62" height="26" fill="none" stroke="#8fd3ff" stroke-width="1.5"/>
      <text x="${x - 30}" y="140" fill="#8fd3ff" font-size="10">선박 0.97 · 레이더 일치</text>`;
  }
  if (seen.plane) {
    const x = X(EO_T.plane);
    objs += `<path d="M${x - 26} 58 L${x} 46 L${x + 26} 58 L${x + 20} 60 L${x + 13} 56 L${x + 6} 60 L${x} 57 L${x - 6} 60 L${x - 13} 56 L${x - 20} 60Z" fill="#1d2630"/>
      <rect x="${x - 34}" y="38" width="68" height="30" fill="none" stroke="#ff5c8a" stroke-width="1.5"/>
      <text x="${x - 34}" y="33" fill="#ff5c8a" font-size="10">스텔스기 추정 0.91</text>`;
  }
  return `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="EO/IR 렌즈 화면">
    <defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fa6c4"/><stop offset="1" stop-color="#d6e2e6"/></linearGradient>
    <linearGradient id="se" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f7b8c"/><stop offset="1" stop-color="#1a4a5c"/></linearGradient></defs>
    <rect width="${W}" height="96" fill="url(#sk)"/><rect y="96" width="${W}" height="${Hh - 96}" fill="url(#se)"/>
    <path d="M0 96H${W}" stroke="#e8f0f2" stroke-opacity=".6"/>
    ${objs}
    <g stroke="#e9fbff" stroke-opacity=".75" fill="none"><path d="M150 90h-12M170 90h12M160 80v-12M160 100v12"/><circle cx="160" cy="90" r="4"/></g>
    <text x="8" y="14" fill="#e9fbff" font-size="10">EO/IR · 렌즈 방향 ${Math.round(yaw)}°</text>
    <text x="${W - 8}" y="14" fill="#e9fbff" font-size="10" text-anchor="end">● 촬영 중</text></svg>`;
}
const PROBS = {
  plane: [['스텔스기(전익형)', 0.91], ['새 떼', 0.06], ['구름', 0.03]],
  boat: [['선박', 0.97], ['부표', 0.02], ['기타', 0.01]],
  none: [['물체 없음', 0.98], ['새 떼', 0.01], ['기타', 0.01]],
};
let lastKey = '';
function renderEO() {
  const { svg, seen } = drawEO({ yaw: eoYaw, labels: !narrow(), width: narrow() ? 420 : 640 });
  $('drawEO').innerHTML = svg;
  feedEl.innerHTML = feedSVG(eoYaw, seen);
  const key = seen.plane ? 'plane' : seen.boat ? 'boat' : 'none';
  if (key !== lastKey) {
    lastKey = key;
    const st = $('eoStatus');
    st.className = 'status' + (key === 'plane' ? '' : ' ok');
    st.innerHTML = key === 'plane' ? '레이더 반응 없음 · <b>영상에서 비행체 발견 → 스텔스 표적 경보</b>'
      : key === 'boat' ? '<b>선박 확인</b> · 레이더가 잡은 표적과 위치가 같습니다' : '<b>탐색 중</b> · 렌즈를 돌리며 주변을 촬영합니다';
    $('eoProbs').innerHTML = PROBS[key].map(([n, p], i) =>
      `<div class="prob${i === 0 && key === 'plane' ? ' top' : ''}"><span>${esc(n)}</span><i><u style="width:${p * 100}%"></u></i><b>${p.toFixed(2)}</b></div>`).join('');
    const on = key === 'plane' ? 4 : key === 'boat' ? 3 : 1;
    document.querySelectorAll('#eoSteps li').forEach((li, i) => li.classList.toggle('on', i < on));
  }
}
yawIn.addEventListener('input', (e) => { manual = true; eoYaw = +e.target.value; $('eoYawV').textContent = eoYaw + '°'; renderEO(); });
yawIn.addEventListener('dblclick', () => { manual = false; $('eoYawV').textContent = '자동'; });
let eoLast = performance.now();
function eoLoop(now) {
  const dt = Math.min((now - eoLast) / 1000, 0.1); eoLast = now;
  const rb = $('drawEO').getBoundingClientRect();
  eoVisible = rb.bottom > 0 && rb.top < innerHeight && !document.hidden;
  if (eoVisible && !manual && !reduce) {
    eoT += dt;
    eoYaw = 40 + 45 * Math.sin(eoT * 0.45);   // 좌우로 훑기
    yawIn.value = Math.round(eoYaw);
    renderEO();
  }
  requestAnimationFrame(eoLoop);
}
if (reduce) { eoYaw = Math.round(bearingOf(EO_T.plane)); yawIn.value = eoYaw; }
renderEO();
requestAnimationFrame(eoLoop);
addEventListener('resize', () => renderEO());
