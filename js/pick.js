// Chooses one cat for every digit together, rather than digit by digit.
// A set scores the sum of its pose fits, minus a little for cats with the same fur and a lot for near-identical shots.
const SAME_FUR = .07, TWIN = .6, WIDTH = 300;

// Shares of dark, warm (orange, brown, cream), light and grey fur. rgba: pixels of a small cut-out.
export function fur(rgba) {
  const f = [0, 0, 0, 0]; let n = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 200) continue;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2], top = Math.max(r, g, b), sat = (top - Math.min(r, g, b)) / (top || 1); n++;
    f[top < 75 ? 0 : sat > .27 && r > b ? 1 : top > 165 ? 2 : 3]++;
  }
  return f.map(v => v / (n || 1));
}
// How alike two kinds of fur are. Warm and light are fairly close: one orange and white cat shows both.
const ALIKE = [[1, .05, 0, .45], [.05, 1, .65, .3], [0, .65, 1, .4], [.45, .3, .4, 1]];
const mix = (a, b) => { let s = 0; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) s += a[i] * b[j] * ALIKE[i][j]; return s; };
export const sameFur = (a, b) => a && b ? mix(a, b) / Math.sqrt(mix(a, a) * mix(b, b) || 1) : .5;

const M = 20, small = new WeakMap();
function shape(c) { // silhouette on a small grid
  let s = small.get(c.mask); if (s) return s;
  s = new Uint8Array(M * M); const k = Math.max(c.mw, c.mh) / M;
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const u = Math.floor((x + .5 - M / 2) * k + c.mw / 2), v = Math.floor((y + .5 - M / 2) * k + c.mh / 2); if (u >= 0 && v >= 0 && u < c.mw && v < c.mh) s[y * M + x] = c.mask[v * c.mw + u]; }
  small.set(c.mask, s); return s;
}
export function twins(a, b) { // the same cat in nearly the same pose, moments apart
  const gap = Math.abs(a.time - b.time); if (!(gap < 600000) || sameFur(a.fur, b.fur) < .8) return false;
  const p = shape(a), q = shape(b); let both = 0, any = 0; for (let i = 0; i < p.length; i++) { both += p[i] & q[i]; any += p[i] | q[i]; }
  return both / any > (gap < 8000 ? .6 : .85);
}

// digits: string. cats: array. value(cat, digit): pose fit. fixed: cat or null for each digit. Returns a cat or null for each digit.
export function pickSet(digits, cats, value, fixed = []) {
  const n = digits.length, like = SAME_FUR * 4 / Math.max(4, n);
  const clash = (a, b) => like * sameFur(a.fur, b.fur) + (twins(a, b) ? TWIN : 0);
  const given = [...digits].map((_, i) => fixed[i] || null), kept = given.filter(Boolean);
  let sets = [{ s: 0, picks: [] }];
  for (let i = 0; i < n; i++) {
    if (given[i]) { for (const t of sets) t.picks.push(given[i]); continue; }
    const list = cats.map(c => ({ c, v: value(c, digits[i]) - kept.reduce((s, k) => s + clash(c, k), 0) })).filter(o => !kept.some(k => k.photo === o.c.photo)).sort((a, b) => b.v - a.v);
    const kinds = [0, 0, 0, 0], pool = list.filter((o, r) => { const k = o.c.fur ? o.c.fur.indexOf(Math.max(...o.c.fur)) : 0; return kinds[k]++ < 12 || r < 50; }); // always keep some of each fur
    const next = [];
    for (const t of sets) {
      const mine = t.picks.filter((_, j) => !given[j]); let any = false;
      for (const { c, v } of pool) { if (mine.some(p => p && p.photo === c.photo)) continue; any = true; next.push({ s: t.s + v - mine.reduce((s, p) => s + (p ? clash(c, p) : 0), 0), from: t, c }); }
      if (!any) next.push({ s: t.s - 1, from: t, c: null }); // fewer photos than digits
    }
    sets = next.sort((a, b) => b.s - a.s).slice(0, WIDTH).map(o => ({ s: o.s, picks: [...o.from.picks, o.c] }));
  }
  return sets[0].picks;
}
