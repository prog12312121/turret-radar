// 포탑형 레이더 아이소메트릭 도면. 모든 점은 월드 좌표(100단위 = 1m)에서 계산한다.
import { projector, frame } from './iso.js?v=7';

export const PARTS = [
  { id: 'antenna', name: '위상배열 안테나', value: '60개 소자 · 1.10×0.76 m' },
  { id: 'eo', name: 'EO/IR 센서', value: '보조 추적' },
  { id: 'housing', name: '포탑 하우징', value: '0.86×0.68×0.34 m' },
  { id: 'ring', name: '선회 링 베어링', value: '지름 0.88 m · 360°' },
  { id: 'pedestal', name: '받침대', value: '1.70×1.20 m · 전원·냉각' },
];

const pedestal = { x: 0, y: 0, z: 0, w: 170, d: 120, h: 16, r: 4 };
const ring = { x: 85, y: 60, z: 16, radius: 44, h: 8 };
const housing = { x: 42, y: 26, z: 24, w: 86, d: 68, h: 34, r: 8 };
const mast = { x: 74, y: 44, z: 58, w: 22, d: 20, h: 8 };
const eo = { x: 108, y: 76, z: 58, w: 16, d: 14, h: 11, r: 2 };
const A = { x0: 30, x1: 140, yb: 72, zb: 64, len: 76, t: 7 };
// 분해도에서 각 층이 뜨는 높이 (explode = 1일 때)
const LIFT = { pedestal: 0, ring: 18, housing: 46, eo: 46, antenna: 86 };

function antennaBox(tilt, dz = 0) {
  const s = Math.sin(tilt), c = Math.cos(tilt);
  return { x: A.x0, y: A.yb - A.len * s - A.t, z: A.zb - A.t + dz, w: A.x1 - A.x0, d: A.len * s + A.t, h: A.len * c + A.t };
}

/**
 * @param {{ tilt?: number, explode?: number, labels?: boolean, selected?: string|null,
 *           width?: number, room?: 'assembled'|'exploded'|'tilt' }} o
 */
export function drawRadar({ tilt = 20, explode = 0, labels = true, selected = null, width = 560, room = 'assembled' } = {}) {
  const T = (tilt * Math.PI) / 180, S = Math.sin(T), C = Math.cos(T);
  const P = (x, v, back = 0) => [x, A.yb - v * S - back * C, A.zb + v * C - back * S];

  // 프레임: 이 도면이 가질 수 있는 모든 위치를 넣어 고정한다
  const lifts = room === 'exploded' ? [0, 1] : [0];
  const tilts = room === 'tilt' ? [5, 45] : [tilt];
  const boxes = [pedestal];
  for (const e of lifts) {
    boxes.push({ x: 41, y: 16, z: 16 + LIFT.ring * e, w: 88, d: 88, h: 8 });
    boxes.push({ ...housing, z: housing.z + LIFT.housing * e });
    for (const t of tilts) boxes.push(antennaBox((t * Math.PI) / 180, LIFT.antenna * e));
  }
  const labelCol = labels ? 170 : 0;
  const drawW = width - labelCol;
  const fr = frame(boxes, { width: drawW, pad: 16 });
  const k = projector({ scale: fr.scale, origin: fr.origin });
  const { iso, face, line, quad } = k;

  const solid = ({ left, right, edges, top }) =>
    `<path class="left" d="${left}"/><path class="right" d="${right}"/><path class="edges" d="${edges}"/><path class="top" d="${top}"/>`;
  const etch = (d) => `<path class="etch" d="${d}"/>`;
  const off = (id) => k.shift(0, 0, LIFT[id] * explode);
  const group = (id, body) => {
    const [dx, dy] = off(id);
    return `<g class="part${selected === id ? ' sel' : ''}" data-part="${id}" transform="translate(${dx} ${dy})">${body}</g>`;
  };

  // 받침대: 통풍구, 점검 패널, 고정 볼트
  const pd = pedestal;
  const vents = Array.from({ length: 12 }, (_, n) => 92 + n * 5).map((x) => line([x, pd.d, 4], [x, pd.d, 12])).join('');
  const pedDetail =
    vents +
    face([[14, pd.d, 12], [52, pd.d, 12], [52, pd.d, 4], [14, pd.d, 4]]) +
    face([[pd.w, 18, 12], [pd.w, 50, 12], [pd.w, 50, 4], [pd.w, 18, 4]]) +
    face([[pd.w, 66, 12], [pd.w, 100, 12], [pd.w, 100, 4], [pd.w, 66, 4]]) +
    [[10, 10], [160, 10], [10, 110], [160, 110]].map(([x, y]) => k.disc('z', [x, y, pd.h], 2.5)).join('');

  // 하우징: 해치, 루버, 상태등, 측면 패널과 냉각팬
  const hy = housing.y + housing.d, hx = housing.x + housing.w;
  const housingDetail =
    face([[52, hy, 52], [76, hy, 52], [76, hy, 30], [52, hy, 30]]) +
    Array.from({ length: 6 }, (_, n) => 46 - n * 3.2).map((z) => line([86, hy, z], [116, hy, z])).join('') +
    face([[hx, 36, 52], [hx, 84, 52], [hx, 84, 30], [hx, 36, 30]]) +
    k.disc('x', [hx, 60, 41], 7) + k.disc('x', [hx, 60, 41], 2.5);
  const light = face([[56, hy, 49], [60, hy, 49], [60, hy, 45], [56, hy, 45]]);

  // 안테나 판과 방사 소자 10×6
  const cols = 10, rows = 6, cw = (A.x1 - A.x0 - 14) / cols, ch = (A.len - 14) / rows;
  let cells = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = A.x0 + 7 + c * cw + 1.2, v = 7 + r * ch + 1.2;
    cells += face([P(x, v), P(x + cw - 2.4, v), P(x + cw - 2.4, v + ch - 2.4), P(x, v + ch - 2.4)]);
  }
  const antenna =
    solid(k.block(mast)) +
    `<path class="right" d="${face([P(A.x1, 0), P(A.x1, A.len), P(A.x1, A.len, A.t), P(A.x1, 0, A.t)])}"/>` +
    `<path class="top" d="${face([P(A.x0, A.len), P(A.x1, A.len), P(A.x1, A.len, A.t), P(A.x0, A.len, A.t)])}"/>` +
    `<path class="left" d="${face([P(A.x0, 0), P(A.x1, 0), P(A.x1, A.len), P(A.x0, A.len)])}"/>` +
    etch(face([P(A.x0 + 5, 5), P(A.x1 - 5, 5), P(A.x1 - 5, A.len - 5), P(A.x0 + 5, A.len - 5)])) +
    `<path class="cell" d="${cells}"/>`;

  const body = [
    group('pedestal', solid(k.block(pedestal)) + etch(pedDetail)),
    group('ring', solid(k.drum(ring)) + etch(k.disc('z', [ring.x, ring.y, ring.z + ring.h], 38))),
    group('housing', solid(k.block(housing)) + etch(housingDetail) + `<path class="light" d="${light}"/>`),
    group('antenna', antenna),
    group('eo', solid(k.block(eo)) + etch(k.disc('y', [eo.x + 6, eo.y + eo.d, eo.z + 5.5], 3.5))),
  ].join('');

  // 라벨: 오른쪽 열, 앵커 높이에 맞추고 서로 겹치지 않게
  let lab = '';
  if (labels) {
    const at = (id, p) => { const q = iso(...p), [dx, dy] = off(id); return [r(q[0] + dx), r(q[1] + dy)]; };
    const anchors = {
      antenna: at('antenna', P(A.x1 - 6, A.len - 10)),
      eo: at('eo', [eo.x + eo.w, eo.y + eo.d / 2, eo.z + eo.h * 0.6]),
      housing: at('housing', [hx, 70, 44]),
      ring: at('ring', [ring.x + 30, ring.y + 32, ring.z + 4]),
      pedestal: at('pedestal', [pd.w, 108, 8]),
    };
    const lx = drawW + 12;
    let prev = -1e9;
    lab = PARTS.map((p) => ({ ...p, a: anchors[p.id] }))
      .sort((p, q) => p.a[1] - q.a[1])
      .map(({ id, name, value, a }) => {
        const y = Math.max(a[1], prev + 36); prev = y;
        return `<g class="label${selected === id ? ' sel' : ''}" data-part="${id}">
          <path class="leader" d="M${a[0]} ${a[1]}L${lx - 22} ${a[1]}L${lx - 6} ${y}"/>
          <circle class="anchor" cx="${a[0]}" cy="${a[1]}" r="2.5"/>
          <text class="name" x="${lx}" y="${y - 3}">${name}</text><text class="value" x="${lx}" y="${y + 12}">${value}</text></g>`;
      }).join('');
  }
  const H = Math.max(fr.height, labels ? 300 : 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" class="iso" viewBox="0 0 ${width} ${H}" role="img" aria-label="포탑형 레이더 아이소메트릭 도면">${body}${lab}</svg>`;
}
const r = (v) => Math.round(v * 100) / 100;

// 도면 역할별 색 (페이지 밖에서 SVG만 열어도 보이도록 기본값 제공)
export const ISO_CSS = `
.iso{--iso-surface:#fff;--iso-ink:#0a2540;--iso-accent:#ff5c8a;
--iso-top:var(--iso-surface);
--iso-left:color-mix(in oklab,var(--iso-surface),var(--iso-ink) 4%);
--iso-right:color-mix(in oklab,var(--iso-surface),var(--iso-ink) 9%);
--iso-edge:color-mix(in oklab,var(--iso-surface),var(--iso-ink) 38%);
--iso-etch:color-mix(in oklab,var(--iso-surface),var(--iso-ink) 18%);
--iso-cell:color-mix(in oklab,var(--iso-surface),var(--iso-ink) 6%);
width:100%;height:auto;display:block;stroke-width:1;stroke-linecap:round;stroke-linejoin:round;
font:12px 'Hanken Grotesk','Noto Sans KR',system-ui,sans-serif}
.iso .sel{--iso-top:color-mix(in oklab,var(--iso-surface),var(--iso-accent) 8%);
--iso-left:color-mix(in oklab,var(--iso-surface),var(--iso-accent) 16%);
--iso-right:color-mix(in oklab,var(--iso-surface),var(--iso-accent) 26%);
--iso-cell:color-mix(in oklab,var(--iso-surface),var(--iso-accent) 22%);
--iso-edge:var(--iso-accent);--iso-etch:color-mix(in oklab,var(--iso-surface),var(--iso-accent) 55%)}
.iso .top{fill:var(--iso-top);stroke:var(--iso-edge)}
.iso .left{fill:var(--iso-left);stroke:var(--iso-left)}
.iso .right{fill:var(--iso-right);stroke:var(--iso-right)}
.iso .edges,.iso .leader{fill:none;stroke:var(--iso-edge)}
.iso .etch{fill:none;stroke:var(--iso-etch)}
.iso .cell{fill:var(--iso-cell);stroke:var(--iso-etch)}
.iso .light{fill:var(--iso-accent)}
.iso .anchor{fill:var(--iso-surface);stroke:var(--iso-edge)}
.iso .name{fill:color-mix(in oklab,var(--iso-surface),var(--iso-ink) 55%)}
.iso .value{fill:var(--iso-ink)}
.iso .label.sel .name{fill:var(--iso-accent)}
.iso [data-part]{cursor:pointer}
`;
