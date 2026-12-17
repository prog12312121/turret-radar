// 도면 섹션: 구성(부품 선택), 분해도, 안테나 기울기
import { drawRadar, PARTS, ISO_CSS } from './radar-drawing.js';

const style = document.createElement('style');
style.textContent = ISO_CSS;
document.head.appendChild(style);

const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => innerWidth < 640;

// 1. 구성: 부품 목록과 도면이 같은 선택 상태를 공유
let selected = 'antenna';
const notes = {
  antenna: '가로 10개, 세로 6개, 모두 60개의 방사 소자를 판 하나에 배열했습니다. 판은 아래쪽 모서리를 축으로 5°에서 45°까지 뒤로 기웁니다.',
  eo: '하우징 앞쪽 위에 얹은 작은 광학 센서입니다. 포탑과 함께 돌며 레이더가 잡은 표적을 영상으로 보조 추적합니다.',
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
