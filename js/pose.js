// Digit shapes and pose scoring. Digits are centre-line strokes in a 100 x 150 box.
const TAU = Math.PI * 2;
const arc = (cx, cy, rx, ry, a0, a1, n = 28) =>
  Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
const six = [[74, 20], [58, 26], [42, 40], [29, 60], [20, 82], ...arc(50, 99, 32, 31, 195, -165, 40)];

export const BOX = { w: 100, h: 150 };
export const STROKES = {
  0: [arc(50, 75, 33, 55, -90, 270, 48)],
  1: [[[30, 42], [55, 20], [55, 130]]],
  2: [[...arc(50, 52, 33, 32, 190, 392), [60, 88], [18, 130], [86, 130]]],
  3: [[...arc(47, 47, 30, 27, 205, 450), ...arc(47, 102, 35, 28, 270, 515)]],
  4: [[[68, 130], [68, 20], [16, 98], [90, 98]]],
  5: [[[80, 20], [28, 20], [23, 68], ...arc(48, 93, 35, 37, 228, 510)]],
  6: [six],
  7: [[[14, 20], [86, 20], [44, 130]]],
  8: [arc(50, 46, 27, 26, 0, 360, 36), arc(50, 101, 33, 29, 0, 360, 36)],
  9: [six.map(([x, y]) => [100 - x, 150 - y])],
};
const SOLID = new Set(['0', '6', '8', '9']); // a cat fills the hole, so score against the filled outline
const N = 48;

const segDist = (x, y, line) => {
  let best = 1e9;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
};
const inside = (x, y, line) => {
  let c = false;
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const [xi, yi] = line[i], [xj, yj] = line[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
};

let templates;
function build() {
  templates = {};
  for (const d of Object.keys(STROKES)) {
    templates[d] = [];
    for (const aspect of [0.72, 0.95, 1.2]) for (const half of SOLID.has(d) ? [18] : [14, 20]) {
      const lines = STROKES[d].map(l => l.map(([x, y]) => [x * aspect, y]));
      const pts = lines.flat(), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const x0 = Math.min(...xs) - half, x1 = Math.max(...xs) + half, y0 = Math.min(...ys) - half, y1 = Math.max(...ys) + half;
      const k = Math.max(x1 - x0, y1 - y0) / (N - 2), ox = (x0 + x1) / 2, oy = (y0 + y1) / 2;
      const thin = new Float32Array(N * N), bad = new Float32Array(N * N);
      let nThin = 0, area = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = ox + (i + .5 - N / 2) * k, y = oy + (j + .5 - N / 2) * k, q = j * N + i;
        let r = 1e9; for (const l of lines) r = Math.min(r, segDist(x, y, l));
        if (SOLID.has(d) && lines.some(l => inside(x, y, l))) r = 0;
        if (r < half) area++;
        if (SOLID.has(d)) { thin[q] = r < half ? 1 : 0; }
        else { thin[q] = r < k * .8 ? 1 : 0; bad[q] = Math.max(0, Math.min(1, (r - half * .8) / 10)); }
        nThin += thin[q];
      }
      templates[d].push({ solid: SOLID.has(d), thin, bad, nThin, area });
    }
  }
}

// mask: Uint8Array of 0/1. Returns {digit: {s, ang, flip}} with ang in degrees, clockwise on screen, applied after the flip.
export function scorePose(mask, w, h) {
  if (!templates) build();
  const px = [], py = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { px.push(x - w / 2); py.push(y - h / 2); }
  const out = {}, n = px.length, cell = new Uint8Array(N * N), on = new Uint16Array(N * N);
  if (n < 50) return out;
  for (const flip of [0, 1]) for (let ang = -180; ang < 180; ang += 12) {
    const c = Math.cos(ang / 360 * TAU), s = Math.sin(ang / 360 * TAU), f = flip ? -1 : 1;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < n; i++) { const x = c * f * px[i] - s * py[i], y = s * f * px[i] + c * py[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const k = (N - 2) / Math.max(x1 - x0, y1 - y0), ox = (x0 + x1) / 2, oy = (y0 + y1) / 2;
    cell.fill(0);
    for (let i = 0; i < n; i++) {
      const x = (c * f * px[i] - s * py[i] - ox) * k + N / 2 | 0, y = (s * f * px[i] + c * py[i] - oy) * k + N / 2 | 0, q = y * N + x;
      if (cell[q] < 255) cell[q]++;
    }
    let m = 0; for (let q = 0; q < N * N; q++) if (cell[q]) on[m++] = q;
    const tilt = .09 * Math.abs(ang) / 180; // a little preference for the way up it was taken
    for (const d in templates) for (const t of templates[d]) {
      let hit = 0, miss = 0;
      for (let i = 0; i < m; i++) { hit += t.thin[on[i]]; miss += t.bad[on[i]]; }
      const v = (t.solid ? hit / (m + t.nThin - hit) : hit / t.nThin - miss / t.area) - tilt;
      if (!out[d] || v > out[d].s) out[d] = { s: v, ang, flip };
    }
  }
  return out;
}
