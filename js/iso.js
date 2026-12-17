// 아이소메트릭 투영 도구 (이 사이트용으로 새로 작성).
// 월드 좌표: x는 화면 오른쪽 아래, y는 왼쪽 아래, z는 위. 보는 사람은 x·y가 큰 모서리 위에서 내려다본다.
const C30 = Math.cos(Math.PI / 6);
const r2 = (v) => Math.round(v * 100) / 100;

export function projector({ scale = 1, origin = [0, 0] } = {}) {
  const [ox, oy] = origin;
  const iso = (x, y, z = 0) => [ox + (x - y) * C30 * scale, oy + ((x + y) / 2 - z) * scale];
  const path = (pts, close = true) => 'M' + pts.map((p) => `${r2(p[0])} ${r2(p[1])}`).join('L') + (close ? 'Z' : '');
  const face = (ws) => path(ws.map((p) => iso(...p)));
  const line = (a, b) => path([iso(...a), iso(...b)], false);
  const quad = (x, y, w, d, z) => face([[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]]);

  // 바닥 윤곽선(pts)을 z에서 h만큼 세운 각기둥. 보이는 벽만 만든다.
  function prism(pts, z, h) {
    let area = 0;
    pts.forEach(([ax, ay], i) => { const [bx, by] = pts[(i + 1) % pts.length]; area += ax * by - bx * ay; });
    const s = Math.sign(area) || 1;
    const walls = pts.map((a, i) => {
      const b = pts[(i + 1) % pts.length];
      const nx = (b[1] - a[1]) * s, ny = -(b[0] - a[0]) * s;
      return { a, b, nx, ny, seen: nx + ny > 1e-6 };
    });
    let left = '', right = '', edges = '';
    walls.forEach((w, i) => {
      const prev = walls[(i - 1 + walls.length) % walls.length];
      if (w.seen) {
        const q = face([[...w.a, z], [...w.b, z], [...w.b, z + h], [...w.a, z + h]]);
        if (Math.abs(w.ny) >= Math.abs(w.nx)) left += q; else right += q;
        edges += line([...w.a, z], [...w.b, z]);
      }
      const turn = Math.abs(Math.atan2(prev.nx * w.ny - prev.ny * w.nx, prev.nx * w.nx + prev.ny * w.ny));
      if (w.seen !== prev.seen || (w.seen && turn > 0.5)) edges += line([...w.a, z], [...w.a, z + h]);
    });
    return { left, right, edges, top: face(pts.map(([x, y]) => [x, y, z + h])) };
  }

  const block = ({ x, y, z, w, d, h, r = 0 }) => prism(roundRect(x, y, w, d, r), z, h);
  const drum = ({ x, y, z, radius, h }) => prism(circle(x, y, radius, 56), z, h);

  // 면 위의 원: 'x'는 +x를 보는 면, 'y'는 +y를 보는 면, 'z'는 수평면
  function disc(plane, [cx, cy, cz], r, n = 32) {
    return face(Array.from({ length: n }, (_, k) => {
      const t = (k / n) * 2 * Math.PI, u = r * Math.cos(t), v = r * Math.sin(t);
      return plane === 'x' ? [cx, cy + u, cz + v] : plane === 'y' ? [cx + u, cy, cz + v] : [cx + u, cy + v, cz];
    }));
  }

  // 월드 축 방향 이동량을 화면 px로
  const shift = (dx = 0, dy = 0, dz = 0) => {
    const a = iso(0, 0, 0), b = iso(dx, dy, dz);
    return [r2(b[0] - a[0]), r2(b[1] - a[1])];
  };

  return { iso, path, face, line, quad, prism, block, drum, disc, shift };
}

export function roundRect(x, y, w, d, r = 0, n = 5) {
  if (!r) return [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];
  const corners = [[x + w - r, y + r, -90], [x + w - r, y + d - r, 0], [x + r, y + d - r, 90], [x + r, y + r, 180]];
  return corners.flatMap(([cx, cy, a0]) => Array.from({ length: n + 1 }, (_, k) => {
    const t = ((a0 + (90 * k) / n) * Math.PI) / 180;
    return [cx + r * Math.cos(t), cy + r * Math.sin(t)];
  }));
}

export function circle(cx, cy, r, n = 48) {
  return Array.from({ length: n }, (_, k) => {
    const t = (k / n) * 2 * Math.PI;
    return [cx + r * Math.cos(t), cy + r * Math.sin(t)];
  });
}

// 상자들이 width px 안에 들어가는 배율과 원점
export function frame(boxes, { width, pad = 0 }) {
  const u = projector();
  const pts = boxes.flatMap(({ x, y, z, w, d, h }) =>
    [0, w].flatMap((a) => [0, d].flatMap((b) => [0, h].map((c) => u.iso(x + a, y + b, z + c)))));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = (width - 2 * pad) / (maxX - minX);
  return { scale, origin: [pad - minX * scale, pad - minY * scale], width, height: Math.ceil((maxY - minY) * scale + 2 * pad) };
}
