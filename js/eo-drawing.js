// EO/IR 보조 추적 도면: 렌즈가 방위각으로 선회하며 주변을 촬영하고,
// 레이더에 잘 잡히지 않는 스텔스 표적을 영상으로 찾아내는 개념을 아이소메트릭으로 그린다.
// 모든 점은 월드 좌표에서 계산한다 (축척은 설명용이며 실제 거리와 다르다).
import { projector, frame } from './iso.js?v=7';

export const FOV = 9;                         // 시야 반각(°)
const SENSOR = { x: 75, y: 75 };              // 센서 위치 (도면 뒤쪽)
const PLATE = { x: 0, y: 0, z: 0, w: 390, d: 320, h: 0 };
const PED = { x: 45, y: 45, z: 0, w: 60, d: 60, h: 34 };
const BASE = { x: SENSOR.x, y: SENSOR.y, z: 34, radius: 22, h: 7 };
const HEAD_Z = 41, HEAD_H = 30;
export const TARGETS = {
  plane: { x: 320, y: 150, z: 112, name: '스텔스 표적', heading: -2.6 },
  boat: { x: 165, y: 280, z: 0, name: '선박' },
};
export const bearingOf = (t) => (Math.atan2(t.y - SENSOR.y, t.x - SENSOR.x) * 180) / Math.PI;

// 위에서 본 날개 모양(전익기): 뱃머리 +x
const WING = [[22, 0], [-6, 42], [-12, 36], [-6, 24], [-12, 12], [-6, 0], [-12, -12], [-6, -24], [-12, -36], [-6, -42]];

/** yaw: 렌즈 방위각(°, 월드 x축 기준). 반환: { svg, seen: { plane, boat } } */
export function drawEO({ yaw = 20, width = 620, labels = true } = {}) {
  const labelCol = labels ? 175 : 0, drawW = width - labelCol;
  const P = TARGETS.plane, B = TARGETS.boat;
  const fr = frame([PLATE, PED, { x: P.x - 45, y: P.y - 45, z: P.z - 4, w: 90, d: 90, h: 10 }], { width: drawW, pad: 16 });
  const k = projector({ scale: fr.scale, origin: [fr.origin[0], fr.origin[1] + 8] });
  const { iso, face, line, quad } = k;
  const solid = ({ left, right, edges, top }, cls = '') =>
    `<g class="${cls}"><path class="left" d="${left}"/><path class="right" d="${right}"/><path class="edges" d="${edges}"/><path class="top" d="${top}"/></g>`;
  const rad = (d) => (d * Math.PI) / 180;
  const inView = (t) => Math.abs(((bearingOf(t) - yaw + 540) % 360) - 180) <= FOV;
  const seen = { plane: inView(P), boat: inView(B) };

  // 바다 판과 잔물결
  let waves = '';
  for (let i = 0; i < 24; i++) {
    const x = 20 + ((i * 97) % 350), y = 20 + ((i * 61) % 285);
    if (x < 120 && y < 120) continue;
    waves += line([x, y, 0], [x + 10, y, 0]);
  }
  const sea = `<path class="top sea" d="${quad(0, 0, PLATE.w, PLATE.d, 0)}"/><path class="etch" d="${waves}"/>`;

  // 시야 부채꼴(바닥에 투영한 방위 범위)
  const L = 290, a0 = rad(yaw - FOV), a1 = rad(yaw + FOV);
  const ap = [SENSOR.x + Math.cos(rad(yaw)) * 26, SENSOR.y + Math.sin(rad(yaw)) * 26];
  const fan = [[ap[0], ap[1], 0.5]];
  for (let i = 0; i <= 12; i++) { const a = a0 + ((a1 - a0) * i) / 12; fan.push([SENSOR.x + Math.cos(a) * L, SENSOR.y + Math.sin(a) * L, 0.5]); }
  const fov = `<clipPath id="eoPlate"><path d="${quad(0, 0, PLATE.w, PLATE.d, 0)}"/></clipPath><g clip-path="url(#eoPlate)"><path class="fov" d="${face(fan)}"/><path class="fov-edge" d="${line(fan[0], fan[1])}${line(fan[0], fan[fan.length - 1])}"/></g>`;

  // 선박 (레이더에도 잡히는 표적)
  const boatOutline = [[B.x - 16, B.y - 5], [B.x + 10, B.y - 5], [B.x + 18, B.y], [B.x + 10, B.y + 5], [B.x - 16, B.y + 5]];
  const boat = solid(k.prism(boatOutline, 0, 5), seen.boat ? 'hit2' : '') + solid(k.block({ x: B.x - 10, y: B.y - 3.5, z: 5, w: 10, d: 7, h: 5 }), seen.boat ? 'hit2' : '');

  // 스텔스 표적: 고도에 뜬 전익기, 바다에 떨어진 그림자, 고도 표시선
  const c = Math.cos(P.heading), s = Math.sin(P.heading);
  const wing = WING.map(([u, v]) => [P.x + u * c - v * s, P.y + u * s + v * c]);
  const shadow = `<path class="shadow" d="${face(wing.map(([x, y]) => [x, y, 0.3]))}"/>`;
  const plane = solid(k.prism(wing, P.z, 3), seen.plane ? 'sel' : '');
  const drop = `<path class="drop" d="${line([P.x, P.y, 0.3], [P.x, P.y, P.z])}"/>`;
  // 레이더 전파가 거의 반사되지 않음을 나타내는 점선 호
  let echo = '';
  for (const r of [26, 38]) {
    const pts = []; for (let i = 0; i <= 10; i++) { const a = rad(150 + i * 6); pts.push([P.x + Math.cos(a) * r, P.y + Math.sin(a) * r, P.z]); }
    echo += k.path(pts.map((p) => iso(...p)), false);
  }

  // 센서: 받침대, 선회 베이스, 회전하는 머리, 렌즈
  const u = [Math.cos(rad(yaw)), Math.sin(rad(yaw))], v = [-u[1], u[0]];
  const at = (f, sd) => [SENSOR.x + u[0] * f + v[0] * sd, SENSOR.y + u[1] * f + v[1] * sd];
  const head = [at(-20, -18), at(26, -18), at(26, 18), at(-20, 18)];
  const ring = (sd, r) => { const c0 = at(26.3, sd), cz = HEAD_Z + HEAD_H / 2; return face(Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2;
    return [c0[0] + v[0] * r * Math.cos(a), c0[1] + v[1] * r * Math.cos(a), cz + r * Math.sin(a)];
  })); };
  const lensVisible = u[0] + u[1] > 0;
  const sensor = solid(k.block(PED)) + solid(k.drum(BASE)) +
    solid(k.prism(head, HEAD_Z, HEAD_H), seen.plane ? 'sel' : '') +
    (lensVisible ? `<path class="lens" d="${ring(-5, 9.5)}"/><path class="lens-in" d="${ring(-5, 5)}"/><path class="lens" d="${ring(11.5, 4.5)}"/><path class="lens-ir" d="${ring(11.5, 2.2)}"/>` : '') +
    solid(k.prism([at(12, -17), at(34, -17), at(34, 17), at(12, 17)], HEAD_Z + HEAD_H, 2.5)) +
    `<path class="etch" d="${line([...at(-16, -18.2), HEAD_Z + 6], [...at(8, -18.2), HEAD_Z + 6])}${line([...at(-16, 18.2), HEAD_Z + 6], [...at(8, 18.2), HEAD_Z + 6])}"/>` +
    `<path class="turn" d="${k.path(Array.from({ length: 25 }, (_, i) => { const a = rad(yaw + 120 + i * 5); return iso(SENSOR.x + Math.cos(a) * 34, SENSOR.y + Math.sin(a) * 34, HEAD_Z); }), false)}"/>`;

  // 라벨
  let lab = '';
  if (labels) {
    const lx = drawW + 12;
    const items = [
      [iso(P.x + 8, P.y + 8, P.z + 3), seen.plane ? '스텔스 표적 · 영상으로 발견' : '스텔스 표적', '레이더 반사 거의 없음', seen.plane],
      [iso(...at(4, 18), HEAD_Z + HEAD_H), 'EO/IR 센서', `렌즈 방향 ${Math.round(yaw)}°`, false],
      [iso(SENSOR.x + Math.cos(rad(yaw)) * 250, SENSOR.y + Math.sin(rad(yaw)) * 250, 0.5), '시야 범위', `좌우 ${FOV * 2}°`, false],
      [iso(B.x + 14, B.y + 4, 5), '선박', seen.boat ? '촬영 중 · 레이더 표적과 일치' : '레이더 탐지됨', seen.boat],
    ];
    let prev = -1e9;
    lab = items.sort((p, q) => p[0][1] - q[0][1]).map(([a, name, value, hot]) => {
      const y = Math.max(a[1], prev + 36); prev = y;
      return `<g class="label${hot ? ' sel' : ''}"><path class="leader" d="M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${lx - 22} ${a[1].toFixed(1)}L${lx - 6} ${y.toFixed(1)}"/>
        <circle class="anchor" cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="2.5"/>
        <text class="name" x="${lx}" y="${(y - 3).toFixed(1)}">${name}</text><text class="value" x="${lx}" y="${(y + 12).toFixed(1)}">${value}</text></g>`;
    }).join('');
  }

  // 그리는 순서: 바다 → 그림자·시야 → 선박 → 센서 → 고도선 → 비행체
  const H = Math.max(fr.height + 8, labels ? 300 : 0);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="iso" viewBox="0 0 ${width} ${H}" role="img" aria-label="EO/IR 센서가 선회하며 스텔스 표적을 영상으로 찾는 개념도">
    ${sea}${shadow}${fov}${boat}${sensor}${drop}<path class="echo" d="${echo}"/>${plane}${lab}</svg>`;
  return { svg, seen };
}

export const EO_CSS = `
.iso .sea{fill:color-mix(in oklab,var(--iso-surface),#2b7a8c 7%);stroke:var(--iso-etch)}
.iso .fov{fill:color-mix(in oklab,transparent,var(--iso-accent) 13%);stroke:none}
.iso .fov-edge{fill:none;stroke:var(--iso-accent);stroke-dasharray:4 3}
.iso .shadow{fill:color-mix(in oklab,var(--iso-surface),var(--iso-ink) 12%);stroke:none}
.iso .drop{fill:none;stroke:var(--iso-etch);stroke-dasharray:2 3}
.iso .echo{fill:none;stroke:var(--iso-etch);stroke-dasharray:3 4}
.iso .lens{fill:color-mix(in oklab,var(--iso-surface),var(--iso-ink) 70%);stroke:var(--iso-edge)}
.iso .lens-in{fill:color-mix(in oklab,var(--iso-surface),#2b7a8c 55%);stroke:none}
.iso .lens-ir{fill:color-mix(in oklab,var(--iso-surface),#8a2b3a 60%);stroke:none}
.iso .turn{fill:none;stroke:var(--iso-accent);stroke-dasharray:3 3;stroke-width:1.2}
.iso .hit2{--iso-edge:color-mix(in oklab,var(--iso-ink),#2b7a8c 50%)}
`;
