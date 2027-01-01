// Finds cats in one photo and cuts them out. Everything runs on this device.
import { scorePose } from './pose.js';
import { findTails } from './tail.js';
const base = new URL('../', import.meta.url);
let ort, det, enc, dec;
const MEAN = [.485, .456, .406], STD = [.229, .224, .225];

async function init(files) {
  ort = await import(new URL('vendor/ort.wasm.min.mjs', base).href);
  ort.env.wasm.numThreads = files.threads || 1; ort.env.logLevel = 'error';
  ort.env.wasm.wasmPaths = { mjs: new URL('vendor/ort-wasm-simd-threaded.mjs', base).href };
  ort.env.wasm.wasmBinary = files.wasm;
  const make = b => ort.InferenceSession.create(new Uint8Array(b), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  det = await make(files.det); enc = await make(files.enc); dec = await make(files.dec);
}
const canvas = (w, h) => { const c = new OffscreenCanvas(w, h); return [c, c.getContext('2d', { willReadFrequently: true })]; };
function tensor(rgba, w, h, W = w, H = h) {
  const t = new Float32Array(3 * W * H);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) t[c * W * H + y * W + x] = (rgba[(y * w + x) * 4 + c] / 255 - MEAN[c]) / STD[c];
  return new ort.Tensor('float32', t, [1, 3, H, W]);
}
async function detect(bmp) {
  const k = Math.min(384 / Math.min(bmp.width, bmp.height), 640 / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * k / 16) * 16, h = Math.round(bmp.height * k / 16) * 16;
  const [, g] = canvas(w, h); g.drawImage(bmp, 0, 0, w, h);
  const r = await det.run({ pixel_values: tensor(g.getImageData(0, 0, w, h).data, w, h) }), L = r.logits.data, B = r.pred_boxes.data, C = r.logits.dims[2], cats = [];
  for (let q = 0; q < r.logits.dims[1]; q++) {
    let sum = 0, top = 0, alt = 0, m = -1e9; for (let c = 0; c < C; c++) m = Math.max(m, L[q * C + c]);
    for (let c = 0; c < C; c++) { const e = Math.exp(L[q * C + c] - m); sum += e; if (c === 17) top += e; else if ((c > 15 && c < 26) || c === 88) alt += e; }
    const p = (top + alt * .8) / sum, // odd poses often read as some other animal
      [cx, cy, bw, bh] = B.slice(q * 4, q * 4 + 4);
    if (p > .4 && bw * bh > .015) cats.push({ p, x0: Math.max(0, cx - bw / 2), y0: Math.max(0, cy - bh / 2), x1: Math.min(1, cx + bw / 2), y1: Math.min(1, cy + bh / 2) });
  }
  return cats.sort((a, b) => b.p - a.p).filter((c, i, all) => !all.slice(0, i).some(o => iou(o, c) > .5 || within(o, c) > .8)).slice(0, 3);
}
const within = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)) / Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0)); // same cat boxed twice
const iou = (a, b) => { const w = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)), h = Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)), i = w * h; return i / ((a.x1 - a.x0) * (a.y1 - a.y0) + (b.x1 - b.x0) * (b.y1 - b.y0) - i); };

async function outline(bmp, cat, others) {
  const W = bmp.width, H = bmp.height, mx = (cat.x1 - cat.x0) * .14, my = (cat.y1 - cat.y0) * .14;
  const X = Math.max(0, (cat.x0 - mx) * W | 0), Y = Math.max(0, (cat.y0 - my) * H | 0), cw = Math.min(W, (cat.x1 + mx) * W | 0) - X, ch = Math.min(H, (cat.y1 + my) * H | 0) - Y;
  const k = 1024 / Math.max(cw, ch), w = Math.round(cw * k), h = Math.round(ch * k), [, g] = canvas(w, h);
  g.imageSmoothingQuality = 'high'; g.drawImage(bmp, X, Y, cw, ch, 0, 0, w, h);
  const rgba = g.getImageData(0, 0, w, h), emb = await enc.run({ pixel_values: tensor(rgba.data, w, h, 1024, 1024) });
  const at = (u, v) => [((cat.x0 + (cat.x1 - cat.x0) * u) * W - X) * k, ((cat.y0 + (cat.y1 - cat.y0) * v) * H - Y) * k];
  const neg = others.map(o => [(((o.x0 + o.x1) / 2) * W - X) * k, (((o.y0 + o.y1) / 2) * H - Y) * k]).filter(([x, y]) => x > 0 && y > 0 && x < w && y < h);
  const sets = [[[.5, .5]], [[.5, .5], [.3, .5]], [[.5, .5], [.7, .5]], [[.5, .5], [.5, .3]], [[.5, .5], [.5, .7]], [[.35, .4], [.65, .6]], [[.35, .6], [.65, .4]]];
  const n = 2 + neg.length, pts = new Float32Array(sets.length * n * 2), lab = new BigInt64Array(sets.length * n).fill(-1n);
  sets.forEach((s, i) => { s.forEach((q, j) => { pts.set(at(...q), (i * n + j) * 2); lab[i * n + j] = 1n; }); neg.forEach((q, j) => { pts.set(q, (i * n + 2 + j) * 2); lab[i * n + 2 + j] = 0n; }); });
  const r = await dec.run({ input_points: new ort.Tensor('float32', pts, [1, sets.length, n, 2]), input_labels: new ort.Tensor('int64', lab, [1, sets.length, n]), image_embeddings: emb.image_embeddings, image_positional_embeddings: emb.image_positional_embeddings });
  const M = r.pred_masks.data, S = r.iou_scores.data, mw = Math.ceil(w / 4), mh = Math.ceil(h / 4), want = { x0: at(0, 0)[0] / 4, y0: at(0, 0)[1] / 4, x1: at(1, 1)[0] / 4, y1: at(1, 1)[1] / 4 };
  let best = null;
  for (let i = 0; i < S.length; i++) {
    const o = i * 65536; let n = 0, sure = 0, maybe = 0; const cx = new Uint16Array(256), cy = new Uint16Array(256);
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { const l = M[o + y * 256 + x]; if (l > 1) sure++; if (l > -1) maybe++; if (l > 0) { n++; cx[x]++; cy[y]++; } }
    if (n < 200) continue;
    const lo = a => { let s = 0, i = 0; while ((s += a[i]) < n * .005) i++; return i; }, hi = a => { let s = 0, i = 255; while ((s += a[i]) < n * .005) i--; return i + 1; };
    const q = iou({ x0: lo(cx), y0: lo(cy), x1: hi(cx), y1: hi(cy) }, want), v = q + S[i] + 1.5 * sure / maybe;
    if (!best || v > best.v) best = { v, o, q, s: S[i] };
  }
  if (!best || best.q < .5) return null;
  const a = new Float32Array(w * h); // smooth upscale of the 256px mask
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = Math.max(0, x / 4 - .375), fy = Math.max(0, y / 4 - .375), ix = Math.min(254, fx | 0), iy = Math.min(254, fy | 0), u = fx - ix, v = fy - iy, p = best.o + iy * 256 + ix;
    a[y * w + x] = Math.max(0, Math.min(1, 1.1 * ((M[p] * (1 - u) + M[p + 1] * u) * (1 - v) + (M[p + 256] * (1 - u) + M[p + 257] * u) * v) + .5));
  }
  biggest(a, w, h); fillHoles(a, rgba.data, w, h); const solid = a.slice(); refine(a, rgba.data, w, h); keepInside(a, solid, w, h); fillHoles(a, rgba.data, w, h);
  return { a, rgba, w, h, X, Y, cw, ch, W, H, quality: best.q * best.s };
}
function biggest(a, w, h) { // keep the main piece, drop specks
  const id = new Int32Array(w * h), size = [0]; const stack = new Int32Array(w * h);
  for (let i = 0; i < a.length; i++) if (a[i] > .5 && !id[i]) {
    const n = size.length; let top = 0, c = 0; stack[top++] = i; id[i] = n;
    while (top) { const p = stack[--top], x = p % w; c++; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < a.length && a[q] > .5 && !id[q]) { id[q] = n; stack[top++] = q; } }
    size.push(c);
  }
  const max = Math.max(...size); for (let i = 0; i < a.length; i++) if (id[i] && size[id[i]] < max * .12) a[i] = 0;
}
// Eyes, noses and shiny fur can look like background. Small gaps enclosed by the cat are filled.
// Bigger ones are filled only if their colours don't match the real background, so the gap inside a curled tail stays open.
function looksLikeBackground(hole, a, d) {
  const seen = new Uint32Array(4096), key = i => (d[i * 4] >> 4) << 8 | (d[i * 4 + 1] >> 4) << 4 | d[i * 4 + 2] >> 4, own = new Set(hole); let n = 0, same = 0;
  for (let i = 0; i < a.length; i += 3) if (a[i] < .1 && !own.has(i)) { seen[key(i)]++; n++; }
  for (const i of hole) if (seen[key(i)] > n * .002) same++;
  return same > hole.length * .3;
}
function fillHoles(a, d, w, h) {
  const seen = new Uint8Array(w * h), stack = new Int32Array(w * h); let area = 0;
  for (let i = 0; i < a.length; i++) if (a[i] > .5) area++;
  for (let i = 0; i < a.length; i++) if (a[i] <= .5 && !seen[i]) {
    const hole = []; let top = 0, open = false; stack[top++] = i; seen[i] = 1;
    while (top) { const p = stack[--top], x = p % w; hole.push(p); if (!x || x === w - 1 || p < w || p >= a.length - w) open = true; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < a.length && a[q] <= .5 && !seen[q]) { seen[q] = 1; stack[top++] = q; } }
    if (!open && (hole.length < area * .012 || (hole.length < area * .035 && !looksLikeBackground(hole, a, d)))) for (const p of hole) for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const q = p + y * w + x; if (q >= 0 && q < a.length) a[q] = 1; } // include the soft rim
  }
}
function keepInside(a, solid, w, h) { // edge refining may only touch the edge
  const near = box(solid.map(v => v > .5 ? 1 : 0), w, h, 7); for (let i = 0; i < a.length; i++) if (near[i] > .995) a[i] = 1;
}
function box(s, w, h, r) {
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let sum = 0, n = 0; for (let x = -r; x < w; x++) { if (x + r < w) { sum += s[y * w + x + r]; n++; } if (x - r - 1 >= 0) { sum -= s[y * w + x - r - 1]; n--; } if (x >= 0) t[y * w + x] = sum / n; } }
  for (let x = 0; x < w; x++) { let sum = 0, n = 0; for (let y = -r; y < h; y++) { if (y + r < h) { sum += t[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { sum -= t[(y - r - 1) * w + x]; n--; } if (y >= 0) o[y * w + x] = sum / n; } }
  return o;
}
function refine(a, d, w, h, r = 6, eps = 4e-4) { // guided filter: pull the edge onto the fur
  const n = w * h, I = new Float32Array(n), II = new Float32Array(n), Ip = new Float32Array(n);
  for (let i = 0; i < n; i++) { I[i] = (.3 * d[i * 4] + .59 * d[i * 4 + 1] + .11 * d[i * 4 + 2]) / 255; II[i] = I[i] * I[i]; Ip[i] = I[i] * a[i]; }
  const mI = box(I, w, h, r), mp = box(a, w, h, r), mII = box(II, w, h, r), mIp = box(Ip, w, h, r);
  for (let i = 0; i < n; i++) { const A = (mIp[i] - mI[i] * mp[i]) / (mII[i] - mI[i] * mI[i] + eps); II[i] = A; Ip[i] = mp[i] - A * mI[i]; }
  const mA = box(II, w, h, r), mB = box(Ip, w, h, r);
  for (let i = 0; i < n; i++) a[i] = Math.max(0, Math.min(1, (mA[i] * I[i] + mB[i] - .38) / .4));
}
async function finish(o) {
  const { a, rgba, w, h } = o; let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { rgba.data[(y * w + x) * 4 + 3] = a[y * w + x] * 255; if (a[y * w + x] > .4) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1; if (cw < 60 || ch < 60) return null;
  // how much of the outline is cut by the photo's own edge
  let cut = 0; const L = o.X === 0, T = o.Y === 0, R = o.X + o.cw >= o.W - 1, D = o.Y + o.ch >= o.H - 1;
  for (let y = 0; y < h; y++) { if (L && a[y * w + 2] > .5) cut++; if (R && a[y * w + w - 3] > .5) cut++; }
  for (let x = 0; x < w; x++) { if (T && a[2 * w + x] > .5) cut++; if (D && a[(h - 3) * w + x] > .5) cut++; }
  const [c, g] = canvas(cw, ch); g.putImageData(rgba, -x0, -y0);
  const k = 110 / Math.max(cw, ch), sw = Math.round(cw * k), sh = Math.round(ch * k), m = new Uint8Array(sw * sh), k2 = 220 / Math.max(cw, ch), tw = Math.round(cw * k2), th = Math.round(ch * k2), m2 = new Uint8Array(tw * th);
  const sample = (m, sw, sh) => { for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) m[y * sw + x] = a[(y0 + Math.min(ch - 1, (y + .5) / sh * ch | 0)) * w + x0 + Math.min(cw - 1, (x + .5) / sw * cw | 0)] > .5 ? 1 : 0; };
  sample(m, sw, sh); sample(m2, tw, th);
  const tails = findTails(m2, tw, th).map(t => ({ half: t.half / k2, len: t.len / k2, pts: t.pts.map(([x, y]) => [x / k2, y / k2]) }));
  const blob = await c.convertToBlob({ type: 'image/webp', quality: .92 });
  const tk = 260 / Math.max(cw, ch), [tc, tg] = canvas(Math.round(cw * tk), Math.round(ch * tk)); tg.imageSmoothingQuality = 'high'; tg.drawImage(c, 0, 0, tc.width, tc.height);
  return { w: cw, h: ch, mask: m, mw: sw, mh: sh, blob, thumb: await tc.convertToBlob({ type: 'image/webp', quality: .85 }), tails, scores: scorePose(m, sw, sh), cut: cut / (2 * (cw + ch)), quality: o.quality };
}
let held = null; // the last decoded photo, in case several cats come from it
async function open(id, blob) {
  if (held?.id === id) return held.bmp;
  held?.bmp.close(); held = null;
  let bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const k = 2400 / Math.max(bmp.width, bmp.height);
  if (k < 1) { const s = await createImageBitmap(bmp, { resizeWidth: Math.round(bmp.width * k), resizeHeight: Math.round(bmp.height * k), resizeQuality: 'high' }); bmp.close(); bmp = s; }
  held = { id, bmp }; return bmp;
}
onmessage = async ({ data }) => {
  if (data.files) { try { await init(data.files); postMessage({ ready: true }); } catch (e) { postMessage({ fail: String(e?.message || e) }); } return; }
  const out = { job: data.job, id: data.id };
  try {
    const bmp = await open(data.id, data.blob);
    if (data.job === 'look') out.found = await detect(bmp);
    else { const o = await outline(bmp, data.cat, data.others); out.cat = o && await finish(o); }
  } catch (e) { out.error = String(e?.message || e); }
  postMessage(out);
};
