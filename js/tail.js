// Tail finding and bending. Points are [x, y] in cut-out pixels.
function edt(on, w, h) { // distance (px) to the nearest pixel where on[i] is true
  const INF = 1e12, n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = on[i] ? 0 : INF;
  const pass = len => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s; do { s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); } while (s <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; }
  };
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; pass(h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; pass(w); for (let x = 0; x < w; x++) g[y * w + x] = Math.sqrt(d[x]); }
  return g;
}

// Thin parts sticking out of the body, longest first: [{pts, half, len}]. Could be a tail, leg or ear; the person can step through them.
export function findTails(mask, w, h) {
  const pw = w + 2, ph = h + 2, m = new Uint8Array(pw * ph);
  let area = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { m[(y + 1) * pw + x + 1] = 1; area++; }
  const r = Math.sqrt(area), R = r * .135, inner = edt(m.map(v => 1 - v), pw, ph);
  const core = inner.map(v => v > R ? 1 : 0), grown = edt(core, pw, ph);
  const thin = m.map((v, i) => v && grown[i] > R * 1.02 ? 1 : 0), body = m.map((v, i) => v && !thin[i] ? 1 : 0);
  const seen = new Uint8Array(pw * ph), found = [], nb = [1, -1, pw, -pw, pw + 1, pw - 1, -pw + 1, -pw - 1];
  for (let i0 = 0; i0 < thin.length; i0++) {
    if (!thin[i0] || seen[i0]) continue;
    const comp = [i0]; seen[i0] = 1;
    for (let k = 0; k < comp.length; k++) for (const o of nb) { const j = comp[k] + o; if (thin[j] && !seen[j]) { seen[j] = 1; comp.push(j); } }
    if (comp.length < area * .01) continue;
    const dist = new Map(); let front = comp.filter(i => nb.some(o => body[i + o]));
    if (!front.length) continue;
    const root = front.reduce((a, i) => [a[0] + i % pw / front.length, a[1] + (i / pw | 0) / front.length], [0, 0]);
    front.forEach(i => dist.set(i, 0));
    for (let step = 1; front.length; step++) { const next = []; for (const i of front) for (const o of nb) { const j = i + o; if (thin[j] && !dist.has(j)) { dist.set(j, step); next.push(j); } } front = next; }
    let len = 0; for (const v of dist.values()) len = Math.max(len, v);
    const half = comp.length / (len + 1) / 2;
    if (len < r * .25 || len < half * 2.2) continue;
    const bins = Array.from({ length: 5 }, () => [0, 0, 0]);
    for (const [i, v] of dist) { const b = bins[Math.min(4, v / (len + 1) * 5 | 0)]; b[0] += i % pw; b[1] += i / pw | 0; b[2]++; }
    const mid = bins.filter(b => b[2]).map(b => [b[0] / b[2] - 1, b[1] / b[2] - 1]);
    const a = mid[0], z = mid.at(-1), y = mid.at(-2) || a, zl = Math.hypot(z[0] - y[0], z[1] - y[1]) || 1;
    const tip = [z[0] + (z[0] - y[0]) / zl * len * .09, z[1] + (z[1] - y[1]) / zl * len * .09];
    const dx = root[0] - 1 - a[0], dy = root[1] - 1 - a[1], dl = Math.hypot(dx, dy) || 1, back = dl + half * .9;
    found.push({ pts: [[a[0] + dx / dl * back, a[1] + dy / dl * back], ...mid, tip], half, len });
  }
  return found.sort((p, q) => q.len - p.len).slice(0, 6);
}

// Smooth curve through points, evenly sampled, extended past the tip.
export function curve(pts, extra = 0, n = 180) {
  const p = pts, m = p.length, t = [0];
  for (let i = 1; i < m; i++) t.push(t[i - 1] + Math.max(1e-3, Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) ** .5));
  const raw = [];
  for (const ax of [0, 1]) { // natural cubic spline
    const h = t.slice(1).map((v, i) => v - t[i]), M = new Float64Array(m), c = new Float64Array(m), d = new Float64Array(m);
    for (let i = 1; i < m - 1; i++) {
      const b = 2 * (h[i - 1] + h[i]) - h[i - 1] * c[i - 1], r = 6 * ((p[i + 1][ax] - p[i][ax]) / h[i] - (p[i][ax] - p[i - 1][ax]) / h[i - 1]);
      c[i] = h[i] / b; d[i] = (r - h[i - 1] * d[i - 1]) / b;
    }
    for (let i = m - 2; i > 0; i--) M[i] = d[i] - c[i] * M[i + 1];
    const o = []; let k = 0;
    for (let q = 0; q <= 600; q++) {
      const u = t[m - 1] * q / 600; while (k < m - 2 && u > t[k + 1]) k++;
      const H = h[k], a = t[k + 1] - u, b = u - t[k];
      o.push((M[k] * a ** 3 + M[k + 1] * b ** 3) / (6 * H) + (p[k][ax] / H - M[k] * H / 6) * a + (p[k + 1][ax] / H - M[k + 1] * H / 6) * b);
    }
    raw.push(o);
  }
  const X = raw[0], Y = raw[1], e = X.length - 1, ex = X[e] - X[e - 12], ey = Y[e] - Y[e - 12], el = Math.hypot(ex, ey) || 1;
  if (extra) for (let i = 1; i <= 20; i++) { X.push(X[e] + ex / el * extra * i / 20); Y.push(Y[e] + ey / el * extra * i / 20); }
  const s = [0]; for (let i = 1; i < X.length; i++) s.push(s[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]));
  const len = s.at(-1), x = new Float32Array(n), y = new Float32Array(n), tx = new Float32Array(n), ty = new Float32Array(n);
  for (let i = 0, k = 0; i < n; i++) { const v = len * i / (n - 1); while (k < s.length - 2 && s[k + 1] < v) k++; const f = (v - s[k]) / (s[k + 1] - s[k] || 1); x[i] = X[k] + (X[k + 1] - X[k]) * f; y[i] = Y[k] + (Y[k + 1] - Y[k]) * f; }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3), dx = x[b] - x[a], dy = y[b] - y[a], l = Math.hypot(dx, dy) || 1; tx[i] = dx / l; ty[i] = dy / l; }
  return { x, y, tx, ty, len, n };
}

const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
// Visit every pixel within reach of the curve: fn(index, u along 0..1, signed offset, position in samples)
function near(c, reach, w, h, ox, oy, fn) {
  const { x, y, tx, ty, n, len } = c, step = len / (n - 1);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, x[i]); x1 = Math.max(x1, x[i]); y0 = Math.min(y0, y[i]); y1 = Math.max(y1, y[i]); }
  const X0 = Math.max(0, x0 - reach + ox | 0), X1 = Math.min(w - 1, x1 + reach + ox | 0), Y0 = Math.max(0, y0 - reach + oy | 0), Y1 = Math.min(h - 1, y1 + reach + oy | 0);
  const reach2 = reach * reach;
  for (let j = Y0; j <= Y1; j++) for (let i = X0; i <= X1; i++) {
    const px = i - ox, py = j - oy; let b = reach2, k = -1;
    for (let q = 0; q < n; q += 6) { const dx = px - x[q], dy = py - y[q], d = dx * dx + dy * dy; if (d < b + 40 * step * step && (k < 0 || d < b)) { b = d; k = q; } }
    if (k < 0) continue;
    for (let q = Math.max(0, k - 5), e = Math.min(n - 1, k + 5); q <= e; q++) { const dx = px - x[q], dy = py - y[q], d = dx * dx + dy * dy; if (d < b) { b = d; k = q; } }
    const dx = px - x[k], dy = py - y[k], along = dx * tx[k] + dy * ty[k];
    if (Math.abs(along) > step * 2.5 + 1) continue;
    const at = clamp(k + along / step, 0, n - 1);
    fn(j * w + i, at / (n - 1), dy * tx[k] - dx * ty[k], at);
  }
}

// img: {data, width, height} straight-alpha RGBA. Returns {image, ox, oy}: ox/oy is where the original's corner now sits.
export function bendTail(img, from, to, half, taper = .12) {
  const { data, width: w, height: h } = img, reach = half * 1.45, extra = half * .8;
  const a = curve(from, extra), b = curve(to, extra);
  let l = 0, t = 0, r = w, d = h;
  for (let i = 0; i < b.n; i++) { l = Math.min(l, b.x[i] - reach); t = Math.min(t, b.y[i] - reach); r = Math.max(r, b.x[i] + reach); d = Math.max(d, b.y[i] + reach); }
  const ox = Math.ceil(-l), oy = Math.ceil(-t), W = Math.ceil(r) + ox + 1, H = Math.ceil(d) + oy + 1, out = new Uint8ClampedArray(W * H * 4);
  const end = from.at(-1), edge = Math.min(end[0], end[1], w - end[0], h - end[1]) < half * .6; // tail runs off the photo: give it a round tip
  const keep = new Float32Array(w * h).fill(1);
  const s0 = Math.min(.3, half * .9 / a.len);
  near(a, reach, w, h, 0, 0, (i, u, o) => { keep[i] = 1 - clamp((u - s0) * a.len / 3) * clamp((reach - Math.abs(o)) / 2); });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, q = ((y + oy) * W + x + ox) * 4; out[q] = data[i]; out[q + 1] = data[i + 1]; out[q + 2] = data[i + 2]; out[q + 3] = data[i + 3] * keep[i >> 2]; }
  near(b, reach, W, H, ox, oy, (i, u, o, at) => {
    const off = o / (1 - taper * clamp((u - .4) / .5));
    if (Math.abs(off) > reach) return;
    let tip = 1;
    if (edge) { const z = (u * a.len - (a.len - extra - half * 1.3)) / (half * 1.3); if (z > 0) tip = clamp((half * 1.15 * Math.sqrt(Math.max(0, 1 - z * z)) - Math.abs(off)) / 2.5); if (!tip) return; }
    const k = Math.min(a.n - 2, at | 0), f = at - k, tx = a.tx[k] + (a.tx[k + 1] - a.tx[k]) * f, ty = a.ty[k] + (a.ty[k + 1] - a.ty[k]) * f;
    const sx = a.x[k] + (a.x[k + 1] - a.x[k]) * f - ty * off, sy = a.y[k] + (a.y[k + 1] - a.y[k]) * f + tx * off;
    if (sx < 0 || sy < 0 || sx >= w - 1 || sy >= h - 1) return;
    const X = sx | 0, Y = sy | 0, fx = sx - X, fy = sy - Y, p = (Y * w + X) * 4;
    let R = 0, G = 0, B = 0, A = 0;
    for (const [q, g] of [[p, (1 - fx) * (1 - fy)], [p + 4, fx * (1 - fy)], [p + w * 4, (1 - fx) * fy], [p + w * 4 + 4, fx * fy]]) { const al = data[q + 3] / 255 * g; R += data[q] * al; G += data[q + 1] * al; B += data[q + 2] * al; A += al; }
    if (A < .004) return;
    const gate = tip * clamp((reach - Math.abs(off)) / 2) * clamp(u / Math.max(.02, s0 * .55)), fa = A * gate, q = i * 4, ba = out[q + 3] / 255, oa = fa + ba * (1 - fa);
    if (oa < .004) return;
    out[q] = (R / A * fa + out[q] * ba * (1 - fa)) / oa; out[q + 1] = (G / A * fa + out[q + 1] * ba * (1 - fa)) / oa; out[q + 2] = (B / A * fa + out[q + 2] * ba * (1 - fa)) / oa; out[q + 3] = oa * 255;
  });
  return { image: new ImageData(out, W, H), ox, oy };
}
