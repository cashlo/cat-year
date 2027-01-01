import { STROKES } from './pose.js';
import { bendTail, curve } from './tail.js';
import { collect, dropped } from './photos.js';
import { Finder } from './finder.js?v=7';
import { fur, pickSet } from './pick.js';
import { track } from './track.js';
import { bandHeight, drawBand, drawCat } from './extras.js?v=6';

const $ = id => document.getElementById(id), view = $('view');
const PALETTES = [
  ['Peach and mint', '#fff8ec', ['#ffbe9e', '#a8d8c2']], ['Sky and butter', '#f4faff', ['#a9d2f5', '#ffdf8a']], ['Lilac and lime', '#fbf7ff', ['#d3bdf2', '#cfe79a']],
  ['Red and gold', '#fff3df', ['#f08a7b', '#f6c95c']], ['Pink', '#fff5f7', ['#ffb3c7', '#ffb3c7']], ['Night', '#2b2744', ['#8d86d6', '#f2a8b8']],
];
const PHONE = matchMedia('(pointer:coarse)').matches;
const MID = 75, MARGIN = 15, GAP = 4; // digit units: the box is 100 x 150
let state = { year: '2027', greet: 'Happy New Year', link: true, shape: matchMedia('(pointer:coarse)').matches ? 'post' : 'wide', palette: 0, weight: 46, slots: [{}, {}, {}, {}] };
let cats = new Map(), sel = 0, mode = null, shown = 24, touched = false, history = [], unsaved = new Map();

/* ---- keeping work in this browser ---- */
let db = null;
const openDb = () => new Promise(ok => { try { const r = indexedDB.open('cat-year', 1); r.onupgradeneeded = () => { r.result.createObjectStore('cats', { keyPath: 'id' }); r.result.createObjectStore('kv'); }; r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } });
const put = (store, v, k) => { try { db?.transaction(store, 'readwrite').objectStore(store).put(v, k); } catch { /* storage full or blocked */ } };
const all = store => new Promise(ok => { if (!db) return ok([]); const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => ok([]); });
let saveT; const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => put('kv', JSON.parse(JSON.stringify(state)), 'state'), 300); };

function change(fn, tag) { // one undoable step; repeated slider moves with the same tag merge
  const last = history.at(-1);
  if (!tag || last?.tag !== tag) { history.push({ tag, state: JSON.stringify(state) }); if (history.length > 60) history.shift(); }
  fn(); touched = true; persist(); refresh();
}
$('undo').onclick = () => { const h = history.pop(); if (!h) return; if (h.pixels) { const c = cats.get(h.id); c.px = h.pixels; c.ver = (c.ver || 0) + 1; storePixels(c); } else state = JSON.parse(h.state); sel = Math.min(sel, state.slots.length - 1); persist(); refresh(); };

/* ---- layout ---- */
// Picture shapes: height / width, output width in pixels, and the share of the height kept clear for a phone app's own buttons
const SHAPES = { wide: {}, post: { tall: 5 / 4, px: 1440, clear: 0 }, story: { tall: 16 / 9, px: 1440, clear: .24 } };
function layout() {
  const w = state.weight, high = 110 + w, greet = state.greet.trim(), link = state.link && cats.size > 0, form = SHAPES[cats.size ? state.shape : 'wide'] || SHAPES.wide;
  const all = [...state.year].map(d => { const xs = STROKES[d].flat().map(p => p[0]), lo = Math.min(...xs) - w / 2, hi = Math.max(...xs) + w / 2; return { d, lo, hi, wide: Math.max(hi - lo, 72) }; });
  let best = null;
  for (let rows = 1; rows <= (form.tall ? all.length : 1); rows++) { // tall shapes stack the digits in whichever rows leave them biggest
    const per = Math.ceil(all.length / rows), lines = Array.from({ length: rows }, (_, r) => all.slice(r * per, r * per + per)).filter(l => l.length), gap = 12;
    const across = Math.max(...lines.map(l => l.reduce((s, c) => s + c.wide + GAP, -GAP))) + MARGIN * 2, digits = lines.length * (high + gap) - gap, below = form.tall ? 8 : MARGIN;
    let W = across, band = 0, stack, H;
    for (let k = 0; k < 4; k++) { stack = !!form.tall || W < 300; band = bandHeight(W, greet, link, stack); H = digits + MARGIN * 2 + (band ? band + below - (form.tall ? 0 : MARGIN) + 2 : 0); if (form.tall) W = Math.max(across, H / (1 - form.clear) / form.tall); }
    if (!best || W < best.w) best = { lines, w: W, h: form.tall ? W * form.tall : H, used: H, digits, below, gap, stack };
  }
  const y0 = (best.h - best.used) / 2 + MARGIN, cells = [];
  best.lines.forEach((l, r) => { let x = (best.w - l.reduce((s, c) => s + c.wide + GAP, -GAP)) / 2; const y = y0 + r * (high + best.gap); for (const c of l) { cells.push({ d: c.d, x, y, high, wide: c.wide, dx: x + (c.wide - c.hi - c.lo) / 2, cx: x + c.wide / 2, top: y + w / 2 - 20 }); x += c.wide + GAP; } });
  return { cells, w: best.w, h: best.h, band: y0 + best.digits + best.below, greet, link, stack: best.stack, px: form.px };
}
const rotBox = (c, rot, flip) => { // extent of the turned cat, in cut-out pixels from its centre
  const a = rot * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), f = flip ? -1 : 1, k = c.w / c.mw; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let y = 0; y < c.mh; y++) for (let x = 0; x < c.mw; x++) if (c.mask[y * c.mw + x]) { const u = f * (x + .5 - c.mw / 2), v = y + .5 - c.mh / 2, X = co * u - si * v, Y = si * u + co * v; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
  return { x0: x0 * k, x1: x1 * k, y0: y0 * k, y1: y1 * k };
};
function place(id, d) { // starting position for a cat on a digit
  const c = cats.get(id), s = c.scores[d] || { ang: 0, flip: 0 }, b = rotBox(c, s.ang, s.flip), L = layout(), cell = L.cells[sel] || L.cells[0];
  const k = Math.min((110 + state.weight) * .87 / (b.y1 - b.y0), Math.max(72, cell.wide) * 1.04 / (b.x1 - b.x0));
  return { cat: id, rot: s.ang, flip: s.flip, k, x: -(b.x0 + b.x1) / 2 * k, y: -(b.y0 + b.y1) / 2 * k };
}
const matrix = (i, L = layout()) => { const s = state.slots[i], c = cats.get(s.cat), m = new DOMMatrix(); m.translateSelf(L.cells[i].cx + s.x, L.cells[i].top + MID + s.y); m.rotateSelf(s.rot); m.scaleSelf(s.flip ? -s.k : s.k, s.k); m.translateSelf(-c.w / 2, -c.h / 2); return m; };

/* ---- pixels ---- */
function pixels(c) { // cut-out pixels, loaded on demand
  if (c.px) return c.px;
  if (!c.loading) c.loading = createImageBitmap(c.blob).then(b => { const k = new OffscreenCanvas(c.w, c.h), g = k.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); c.px = g.getImageData(0, 0, c.w, c.h); c.loading = null; draw(); });
  return null;
}
const toCanvas = img => { const k = new OffscreenCanvas(img.width, img.height); k.getContext('2d').putImageData(img, 0, 0); return k; };
function shrink(img, f) { const s = toCanvas(img), k = new OffscreenCanvas(Math.round(img.width * f), Math.round(img.height * f)), g = k.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, k.width, k.height); return g.getImageData(0, 0, k.width, k.height); }
const baked = new Map();
function sprite(s, quick) { // the cat, with its tail bent if asked
  const c = cats.get(s.cat), px = pixels(c); if (!px) return null;
  const t = s.tail?.to ? s.tail : null, key = s.cat + ':' + (c.ver || 0) + (t ? JSON.stringify(t) + (quick ? 'q' : '') : '');
  if (baked.has(key)) return baked.get(key);
  let r;
  if (!t) r = { img: toCanvas(px), ox: 0, oy: 0, f: 1 };
  else {
    const f = quick ? Math.min(1, (PHONE ? 260 : 420) / Math.max(c.w, c.h)) : 1, src = f < 1 ? (c.small?.ver === (c.ver || 0) ? c.small.img : (c.small = { ver: c.ver || 0, img: shrink(px, f) }).img) : px, sc = a => a.map(p => [p[0] * f, p[1] * f]);
    const b = bendTail(src, sc(t.from), sc(t.to), t.half * f); r = { img: toCanvas(b.image), ox: b.ox, oy: b.oy, f };
  }
  if (quick && t) return r; // in-between shapes while a tail is being dragged aren't worth keeping
  if (baked.size > 12) baked.delete(baked.keys().next().value);
  baked.set(key, r); return r;
}

/* ---- drawing ---- */
function backdrop(g, scale, L, sample) { // paper, digits, greeting and link
  const [, paper, ink] = PALETTES[state.palette];
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = paper; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  g.lineCap = g.lineJoin = 'round'; g.lineWidth = state.weight;
  L.cells.forEach((c, i) => {
    g.setTransform(scale, 0, 0, scale, c.dx * scale, c.top * scale); g.strokeStyle = g.fillStyle = ink[i % ink.length];
    for (const l of STROKES[c.d]) { g.beginPath(); l.forEach((p, j) => j ? g.lineTo(...p) : g.moveTo(...p)); if ('08'.includes(c.d)) { g.closePath(); } g.stroke(); }
  });
  if (sample) L.cells.forEach((c, i) => { g.setTransform(scale, 0, 0, scale, c.dx * scale, c.top * scale); drawCat(g, c.d, i % 2); });
  g.setTransform(scale, 0, 0, scale, 0, 0); drawBand(g, { ...L, margin: MARGIN + 3, dark: state.palette === 5 });
}
function drawSlot(g, scale, m, p, shadow = true) { // one cat; m places it in digit units
  g.setTransform(new DOMMatrix([scale, 0, 0, scale, 0, 0]).multiply(m)); g.imageSmoothingQuality = 'high';
  if (shadow) { g.shadowColor = '#3c281e66'; g.shadowBlur = 4.2 * scale; g.shadowOffsetX = 1.2 * scale; g.shadowOffsetY = 2.2 * scale; }
  g.drawImage(p.img, -p.ox / p.f, -p.oy / p.f, p.img.width / p.f, p.img.height / p.f); g.shadowColor = 'transparent';
}
function paint(g, scale) { // the whole picture, for saving
  const L = layout(); let missing = false; backdrop(g, scale, L);
  state.slots.forEach((s, i) => { if (!cats.has(s.cat)) return; const p = sprite(s); if (p) drawSlot(g, scale, matrix(i, L), p); else missing = true; });
  return { L, missing };
}
// On screen, each cat is drawn once with its shadow and then only moved about, so dragging stays smooth on phones.
const cards = []; let under = {};
function card(i, px, L, quick) {
  const s = state.slots[i], c = cats.get(s.cat), key = [s.cat, s.rot, s.flip, s.k, px, c.ver || 0, s.tail?.to ? JSON.stringify(s.tail) : '', quick && s.tail?.to ? 'q' : ''].join(); if (cards[i]?.key === key) return cards[i];
  const p = sprite(s, quick); if (!p) return null;
  const m = new DOMMatrix(); m.rotateSelf(s.rot); m.scaleSelf(s.flip ? -s.k : s.k, s.k); m.translateSelf(-c.w / 2, -c.h / 2);
  const x0 = -p.ox / p.f, y0 = -p.oy / p.f, x1 = x0 + p.img.width / p.f, y1 = y0 + p.img.height / p.f, q = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => m.transformPoint({ x, y })), pad = 12;
  const X = Math.min(...q.map(v => v.x)) - pad, Y = Math.min(...q.map(v => v.y)) - pad, w = Math.max(...q.map(v => v.x)) + pad - X, h = Math.max(...q.map(v => v.y)) + pad - Y, k = new OffscreenCanvas(Math.ceil(w * px), Math.ceil(h * px));
  drawSlot(k.getContext('2d'), px, new DOMMatrix([1, 0, 0, 1, -X, -Y]).multiply(m), p, !quick);
  return cards[i] = { key, img: k, X, Y };
}
let queued = false, quickNext = false;
function draw(quick = false) { quickNext = quick; if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; render(quickNext); }); }
let scale = 1;
function render(quick) {
  const L = layout(), cssW = view.clientWidth, maxH = Math.max(230, innerHeight * (cats.size ? .64 : .5)), fit = Math.min(cssW / L.w, maxH / L.h), dpr = Math.min(2, devicePixelRatio || 1), px = fit * dpr;
  const h = Math.round(L.h * fit), W = Math.round(cssW * dpr), H = Math.round(h * dpr); scale = fit;
  if (view.style.height !== h + 'px') view.style.height = h + 'px';
  if (view.width !== W || view.height !== H) { view.width = W; view.height = H; }
  const key = [W, H, px, state.year, state.weight, state.palette, L.greet, L.link, state.shape, !cats.size].join('|');
  if (under.key !== key) { const k = new OffscreenCanvas(Math.round(L.w * px), H); backdrop(k.getContext('2d'), px, L, !cats.size); under = { key, img: k }; }
  const g = view.getContext('2d'), pad = Math.round((W - under.img.width) / 2); view.pad = pad / dpr; g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = PALETTES[state.palette][1]; g.fillRect(0, 0, W, H); g.drawImage(under.img, pad, 0);
  state.slots.forEach((s, i) => { if (!cats.has(s.cat)) return; const c = card(i, px, L, quick && i === sel); if (c) g.drawImage(c.img, pad + (L.cells[i].cx + s.x + c.X) * px, (L.cells[i].top + MID + s.y + c.Y) * px); });
  if (!cats.size) return;
  const s = state.slots[sel], dark = state.palette === 5 ? '#fff' : '#2b2130';
  g.setTransform(dpr * fit, 0, 0, dpr * fit, pad, 0);
  const cell = L.cells[sel]; if (cell && !mode) { g.strokeStyle = dark; g.lineWidth = 1.2; g.lineCap = 'round'; g.beginPath(); const y = cell.y + cell.high + 6; g.moveTo(cell.x + 8, y); g.lineTo(cell.x + cell.wide - 8, y); g.stroke(); }
  if ((mode === 'bend' || mode === 'mark') && s?.tail && cats.has(s.cat)) {
    const m = matrix(sel, L), pts = mode === 'mark' ? s.tail.from : s.tail.to || s.tail.from, cv = curve(pts, 0, 60);
    g.strokeStyle = mode === 'mark' ? '#e0218a' : '#1f6feb'; g.lineWidth = 2.5 / fit; g.beginPath(); for (let i = 0; i < cv.n; i++) { const p = m.transformPoint({ x: cv.x[i], y: cv.y[i] }); i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } g.stroke();
    pts.forEach((q, i) => { const p = m.transformPoint({ x: q[0], y: q[1] }); g.beginPath(); g.arc(p.x, p.y, 8 / fit, 0, 7); g.fillStyle = '#fff'; g.fill(); g.stroke(); });
  }
}

/* ---- touching the picture ---- */
const at = e => { const r = view.getBoundingClientRect(); return { x: (e.clientX - r.left - (view.pad || 0)) / scale, y: (e.clientY - r.top) / scale }; };
const local = (i, p) => matrix(i).inverse().transformPoint(p);
function hit(p) {
  for (const i of [sel, ...state.slots.keys()]) { const s = state.slots[i]; if (!s?.cat || !cats.has(s.cat)) continue; const c = cats.get(s.cat), q = local(i, p), x = q.x / c.w * c.mw | 0, y = q.y / c.h * c.mh | 0; if (q.x >= 0 && q.y >= 0 && x < c.mw && y < c.mh && c.mask[y * c.mw + x]) return { i, cat: true }; }
  const L = layout(); if (p.y > L.band) return null;
  const i = L.cells.findIndex(c => p.y >= c.y - 6 && p.y < c.y + c.high + 6 && p.x >= c.x - GAP / 2 && p.x < c.x + c.wide + GAP / 2); return i < 0 ? null : { i };
}
let drag = null;
view.addEventListener('touchstart', e => { // swiping the picture scrolls the page, except on the selected cat or while bending or erasing
  const h = cats.size && e.touches.length === 1 && hit(at(e.touches[0])); if (cats.size && (mode || (h && h.cat && h.i === sel))) e.preventDefault();
}, { passive: false });
view.addEventListener('pointerdown', e => {
  if (!cats.size) return; const p = at(e), s = state.slots[sel], h = hit(p), s0 = sel;
  if ((mode === 'bend' || mode === 'mark') && s?.tail) {
    const pts = mode === 'mark' ? s.tail.from : s.tail.to || s.tail.from, m = matrix(sel); let b = -1, bd = 24 / scale;
    pts.forEach((q, i) => { const w = m.transformPoint({ x: q[0], y: q[1] }), d = Math.hypot(w.x - p.x, w.y - p.y); if (d < bd) { bd = d; b = i; } });
    if (b >= 0) { snap(); if (mode === 'bend' && !s.tail.to) s.tail.to = structuredClone(s.tail.from); drag = { point: b }; }
  }
  if (drag) { /* holding a tail dot */ }
  else if (mode === 'erase' && (!h || h.i === sel) && s?.cat && pixels(cats.get(s.cat))) {
    const c = cats.get(s.cat); history.push({ id: c.id, pixels: new ImageData(new Uint8ClampedArray(c.px.data), c.w, c.h) });
    if (history.filter(h => h.pixels).length > 8) history.splice(history.findIndex(h => h.pixels), 1);
    drag = { erase: c }; rub(c, p, p); drag.last = p;
  } else {
    if (!h) return;
    if (h.i !== sel) { sel = h.i; mode = null; shown = 24; refresh(); } // another digit: switch to it, whatever was being edited
    else if (!h.cat && mode) { mode = null; refresh(); } // beside the cat: finished bending
    if (h.cat && !(e.pointerType === 'touch' && h.i !== s0)) { snap(); const q = state.slots[sel]; drag = { move: [p.x - q.x, p.y - q.y] }; }
  }
  if (drag) { view.setPointerCapture(e.pointerId); e.preventDefault(); }
});
view.addEventListener('click', e => { const L = layout(), p = at(e); if (p.y > L.band && L.greet && (!L.link || (L.stack ? p.y < L.band + Math.min(52, L.w * .16) : p.x < L.w * .6))) { $('greet').focus(); $('greet').select(); } }); // click the greeting to edit it
const snap = () => { history.push({ state: JSON.stringify(state) }); if (history.length > 60) history.shift(); };
view.addEventListener('pointermove', e => {
  if (!drag) return; const p = at(e), s = state.slots[sel];
  if (drag.move) { s.x = p.x - drag.move[0]; s.y = p.y - drag.move[1]; draw(); }
  else if (drag.erase) { rub(drag.erase, drag.last, p); drag.last = p; }
  else { const q = local(sel, p); (mode === 'mark' ? s.tail.from : s.tail.to)[drag.point] = [q.x, q.y]; draw(true); }
});
const drop = () => { if (!drag) return; if (drag.erase) storePixels(drag.erase); else if (history.at(-1)?.state === JSON.stringify(state)) history.pop(); /* a plain click is nothing to undo */ else track('cat_adjusted', { action: drag.move ? 'move' : 'tail_dot' }); drag = null; touched = true; persist(); refresh(); };
view.addEventListener('pointerup', drop); view.addEventListener('pointercancel', drop);
function rub(c, a, b) {
  const r = +$('brush').value / 10 / state.slots[sel].k, p = local(sel, a), q = local(sel, b), n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / (r * .4))), d = c.px.data;
  for (let i = 0; i <= n; i++) { const X = p.x + (q.x - p.x) * i / n, Y = p.y + (q.y - p.y) * i / n;
    for (let y = Math.max(0, Y - r | 0); y < Math.min(c.h, Y + r); y++) for (let x = Math.max(0, X - r | 0); x < Math.min(c.w, X + r); x++) { const o = Math.hypot(x - X, y - Y); if (o < r) { const t = (y * c.w + x) * 4 + 3; d[t] = Math.min(d[t], 255 * Math.max(0, (o - r * .85) / (r * .15))); } } }
  c.ver = (c.ver || 0) + 1; draw();
}
async function storePixels(c) {
  const k = c.mw / c.w; for (let y = 0; y < c.mh; y++) for (let x = 0; x < c.mw; x++) c.mask[y * c.mw + x] = c.px.data[((Math.min(c.h - 1, (y + .5) / k | 0)) * c.w + Math.min(c.w - 1, (x + .5) / k | 0)) * 4 + 3] > 127 ? 1 : 0;
  c.blob = await toCanvas(c.px).convertToBlob({ type: 'image/webp', quality: .92 }); remember(c);
}
const remember = c => { c.cutter = 2; const { px, small, loading, pic, ver, ...rest } = c; put('cats', rest); };
view.addEventListener('keydown', e => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], s = state.slots[sel]; if (!d || !s?.cat) return;
  e.preventDefault(); change(() => { s.x += d[0] * (e.shiftKey ? 5 : 1); s.y += d[1] * (e.shiftKey ? 5 : 1); }, 'nudge' + sel);
});

/* ---- poses ---- */
const value = (c, d) => (c.scores[d]?.s ?? -1) + (c.tails.length && '1234579'.includes(d) ? .04 : 0) - Math.min(.5, c.cut * 2.5) + (c.quality - .8) * .25;
const ranked = d => [...cats.values()].sort((a, b) => value(b, d) - value(a, d));
async function addFur(c) { // fur colour, read from the small cut-out
  if (c.fur) return; try { c.pic ||= await createImageBitmap(c.thumb); const k = new OffscreenCanvas(48, 48), g = k.getContext('2d', { willReadFrequently: true }); g.drawImage(c.pic, 0, 0, 48, 48); c.fur = fur(g.getImageData(0, 0, 48, 48).data); } catch { /* picked without it */ }
}
function choose(keep) { // best set of cats for the whole number; keep = leave filled digits alone
  const was = sel, fixed = state.slots.map(s => keep && cats.get(s.cat) || null), picks = pickSet(state.year, [...cats.values()], value, fixed);
  picks.forEach((c, i) => { if (c && !fixed[i]) { sel = i; state.slots[i] = place(c.id, state.year[i]); } }); sel = was;
}
const autofill = () => { choose(false); persist(); };
$('pickall').onclick = () => { const was = state.slots.map(s => s.cat).join(); mode = null; change(() => choose(false)); if (was === state.slots.map(s => s.cat).join()) $('hint').textContent = 'These are already the best set of cats.'; };
const gridObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { gridObs.unobserve(e.target); thumb(e.target); } }), { rootMargin: '200px' });
async function thumb(cv) {
  const c = cats.get(cv.dataset.id); if (!c) return; c.pic ||= await createImageBitmap(c.thumb);
  const s = c.scores[cv.dataset.d] || { ang: 0, flip: 0 }, b = rotBox(c, s.ang, s.flip), k = Math.min(200 / (b.x1 - b.x0), 224 / (b.y1 - b.y0)), g = cv.getContext('2d');
  g.translate(110 - (b.x0 + b.x1) / 2 * k, 121 - (b.y0 + b.y1) / 2 * k); g.rotate(s.ang * Math.PI / 180); g.scale(s.flip ? -k : k, k); g.drawImage(c.pic, -c.w / 2, -c.h / 2, c.w, c.h);
}
let gridKey = '';
function grid() {
  const d = state.year[sel]; if (!d) return; const list = ranked(d), key = d + sel + shown + cats.size + state.slots[sel]?.cat;
  $('ptitle').textContent = `Poses for the ${d}`; if (key === gridKey) return; gridKey = key;
  $('grid').replaceChildren(...list.slice(0, shown).map((c, i) => {
    const b = document.createElement('button'), cv = document.createElement('canvas'); cv.width = 220; cv.height = 242; cv.dataset.id = c.id; cv.dataset.d = d; b.type = 'button'; b.append(cv);
    b.setAttribute('aria-label', `Pose ${i + 1}, from ${c.name.split('/').pop()}`); b.title = c.name.split('/').pop(); b.setAttribute('aria-pressed', state.slots[sel]?.cat === c.id);
    b.onclick = () => { track('pose_chosen'); change(() => { mode = null; state.slots[sel] = place(c.id, d); }); }; gridObs.observe(cv); return b;
  }));
  if (!list.length) { const p = document.createElement('p'); p.textContent = 'Poses appear here as cats are cut out.'; $('grid').append(p); }
  $('showmore').hidden = list.length <= shown;
}
$('showmore').onclick = () => { shown += 36; grid(); };

/* ---- controls ---- */
function refresh() {
  const s = state.slots[sel], c = s?.cat && cats.get(s.cat), has = !!c; if (!has) mode = null;
  const p = PALETTES[state.palette]; document.documentElement.style.setProperty('--paper', p[1]);
  $('start').hidden = cats.size > 0 || finder.photos.length > 0; $('work').hidden = !cats.size; $('undo').disabled = !history.length; $('save').disabled = !state.slots.some(s => cats.has(s.cat));
  if ($('year') !== document.activeElement) $('year').value = state.year;
  if ($('greet') !== document.activeElement) $('greet').value = state.greet; $('link').checked = state.link;
  $('tabs').replaceChildren(...[...state.year].map((d, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = d; b.setAttribute('aria-pressed', i === sel); b.setAttribute('aria-label', `Digit ${i + 1}: ${d}`); b.onclick = () => { sel = i; mode = null; shown = 24; refresh(); }; return b; }));
  $('catTools').disabled = $('tailTools').disabled = !has;
  if (has) {
    const b = place(s.cat, state.year[sel]); $('size').value = Math.round(s.k / b.k * 100); $('tilt').value = s.rot; if (s.tail) $('thick').value = Math.round(s.tail.half / s.tail.base * 100);
  }
  $('straight').disabled = !s?.tail?.to; $('tailMore').hidden = !(mode === 'bend' || mode === 'mark'); $('brushRow').hidden = mode !== 'erase'; $('other').hidden = !(c?.tails.length > 1);
  for (const [id, m] of [['bend', 'bend'], ['mark', 'mark'], ['erase', 'erase']]) $(id).setAttribute('aria-pressed', mode === m || (id === 'bend' && mode === 'mark'));
  $('weight').value = state.weight;
  $('hint').textContent = mode === 'mark' ? 'Drag the pink dots so the line runs along the real tail, from body to tip.' : mode === 'bend' ? 'Drag the blue dots to shape the tail. If that isn’t the tail, press Use another part.' : mode === 'erase' ? 'Rub over anything that isn’t cat.' : '';
  $('hint').style.color = state.palette === 5 ? '#fff' : ''; 
  for (const b of $('shapes').children) b.setAttribute('aria-pressed', b.value === state.shape); $('shapes').hidden = !cats.size; $('share').hidden = !canShare; $('share').disabled = $('save').disabled;
  [...$('palettes').children].forEach((b, i) => b.setAttribute('aria-pressed', i === state.palette));
  grid(); draw();
}
PALETTES.forEach(([name, paper, ink], i) => { const b = document.createElement('button'); b.type = 'button'; b.title = name; b.setAttribute('aria-label', name); b.style.background = `linear-gradient(90deg,${ink[0]} 40%,${paper} 40% 60%,${ink[1]} 60%)`; b.onclick = () => change(() => { state.palette = i; }); $('palettes').append(b); });
$('year').oninput = e => {
  const y = e.target.value.replace(/\D/g, '').slice(0, 6); if (e.target.value !== y) e.target.value = y; if (!y || y === state.year) return;
  const old = state.year, slots = state.slots; change(() => { state.year = y; state.slots = [...y].map((d, i) => old[i] === d ? slots[i] : {}); sel = Math.min(sel, y.length - 1); fillEmpty(); }, 'year');
};
$('year').onblur = $('greet').onblur = refresh;
$('greet').oninput = e => change(() => { state.greet = e.target.value; }, 'greet');
$('link').onchange = e => change(() => { state.link = e.target.checked; });
function fillEmpty() { choose(true); }
const cur = () => state.slots[sel], slide = (id, fn) => { $(id).oninput = e => cur()?.cat && change(() => fn(cur(), +e.target.value), id + sel); };
const keepCentre = (s, fn) => { const c = cats.get(s.cat), a = rotBox(c, s.rot, s.flip), k = s.k, X = s.x + (a.x0 + a.x1) / 2 * k, Y = s.y + (a.y0 + a.y1) / 2 * k; fn(); const b = rotBox(c, s.rot, s.flip); s.x = X - (b.x0 + b.x1) / 2 * s.k; s.y = Y - (b.y0 + b.y1) / 2 * s.k; };
slide('size', (s, v) => keepCentre(s, () => { s.k = place(s.cat, state.year[sel]).k * v / 100; }));
slide('tilt', (s, v) => keepCentre(s, () => { s.rot = v; }));
slide('thick', (s, v) => { if (s.tail) s.tail.half = s.tail.base * v / 100; });
$('weight').oninput = e => change(() => { state.weight = +e.target.value; }, 'weight');
$('flip').onclick = () => change(() => keepCentre(cur(), () => { cur().flip = cur().flip ? 0 : 1; cur().rot = -cur().rot; }));
$('half').onclick = () => change(() => keepCentre(cur(), () => { cur().rot = cur().rot > 0 ? cur().rot - 180 : cur().rot + 180; }));
$('remove').onclick = () => change(() => { state.slots[sel] = {}; });
$('erase').onclick = () => { mode = mode === 'erase' ? null : 'erase'; refresh(); };
function needTail(n = 0) { // returns false when the person has to mark it first
  const s = cur(), c = cats.get(s.cat), t = c.tails[n % (c.tails.length || 1)];
  if (t) { s.tail = { n, from: structuredClone(t.pts), half: t.half, base: t.half }; return true; }
  const h = Math.max(c.w, c.h) * .05; s.tail = { n: 0, from: [0, 1, 2, 3, 4, 5].map(i => [c.w / 2 + i * c.w * .06, c.h * .7]), half: h, base: h }; return false;
}
$('bend').onclick = () => { if (mode === 'bend' || mode === 'mark') { mode = null; return refresh(); } if (cur().tail) { mode = 'bend'; return refresh(); } change(() => { mode = needTail() ? 'bend' : 'mark'; }); };
$('mark').onclick = () => { mode = mode === 'mark' ? 'bend' : 'mark'; refresh(); };
$('other').onclick = () => change(() => { const bent = !!cur().tail?.to; needTail((cur().tail?.n || 0) + 1); if (bent) cur().tail.to = follow(cur()); mode = 'bend'; });
$('straight').onclick = () => change(() => { delete cur().tail.to; });
$('follow').onclick = () => change(() => { if (!cur().tail && !needTail()) { mode = 'mark'; return; } cur().tail.to = follow(cur()); mode = 'bend'; });
function follow(s) { // lay the tail along the nearest open end of the digit's stroke
  const L = layout(), cell = L.cells[sel], inv = matrix(sel, L).inverse(), from = s.tail.from, len = curve(from).len, base = from[1];
  let best = null;
  for (const l of STROKES[state.year[sel]]) for (const dir of [1, -1]) {
    const q = (dir > 0 ? l : [...l].reverse()).map(([x, y]) => { const p = inv.transformPoint({ x: x + cell.dx, y: y + cell.top }); return [p.x, p.y]; }), dense = [];
    for (let i = 1; i < q.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]) / (len / 40))); for (let j = 0; j < n; j++) dense.push([q[i - 1][0] + (q[i][0] - q[i - 1][0]) * j / n, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * j / n]); }
    dense.push(q.at(-1)); const run = [0]; for (let i = 1; i < dense.length; i++) run.push(run[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
    for (let i = 0; i < dense.length - 2; i++) {
      const left = run.at(-1) - run[i], gap = Math.hypot(dense[i][0] - base[0], dense[i][1] - base[1]), v = gap + Math.abs(left - len) * .55; // prefer ending where the stroke ends
      if (!best || v < best.v) best = { v, dense, run, i, left };
    }
  }
  const go = Math.min(len * 1.15, Math.max(len * .8, best.left)), n = from.length, dx = base[0] - best.dense[best.i][0], dy = base[1] - best.dense[best.i][1];
  const on = d => { let i = best.i; const want = best.run[best.i] + d; while (i < best.run.length - 1 && best.run[i] < want) i++; const over = want - best.run.at(-1), e = best.dense.length - 1; if (over > 0) { const a = best.dense[Math.max(0, e - 4)], b = best.dense[e], h = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [b[0] + (b[0] - a[0]) / h * over, b[1] + (b[1] - a[1]) / h * over]; } return best.dense[i]; };
  const raw = from.map((p, i) => { if (i < 2) return [...p]; const u = (i - 1) / (n - 2), q = on(go * u), w = (1 - u) ** 2; return [q[0] + dx * w, q[1] + dy * w]; });
  return raw.map((p, i) => i < 2 || i === n - 1 ? p : [0, 1].map(a => raw[i - 1][a] * .18 + p[a] * .64 + raw[i + 1][a] * .18)); // ease the corners
}

/* ---- saving the picture ---- */
const downloads = Promise.resolve(globalThis.claude?.use?.('downloads')).catch(() => null);
async function picture(forSharing) { // tall shapes and shared pictures are JPEGs small enough for phones; the wide one saves as a large PNG
  const L = layout(), jpg = !!L.px || forSharing, k = jpg ? (L.px || 2160) / L.w : Math.min(15, 8000 / L.w, Math.sqrt(16e6 / (L.w * L.h))), c = document.createElement('canvas'); c.width = Math.round(L.w * k); c.height = Math.round(L.h * k);
  while (paint(c.getContext('2d'), k).missing) await new Promise(r => setTimeout(r, 60));
  const blob = await new Promise(r => c.toBlob(r, jpg ? 'image/jpeg' : 'image/png', .92));
  return { blob, size: `${c.width} × ${c.height}`, filename: `cats-${state.year}${L.px ? '-' + state.shape : ''}.${jpg ? 'jpg' : 'png'}` };
}
const canShare = (() => { try { return !globalThis.claude && navigator.canShare({ files: [new File(['x'], 'x.jpg', { type: 'image/jpeg' })] }); } catch { return false; } })();
let ready = null; // a picture made for sharing, kept in case the phone wants a second tap
const about = () => ({ shape: state.shape, colours: PALETTES[state.palette][0], greeting: state.greet.trim() ? 'yes' : 'no', link: state.link ? 'yes' : 'no', bent_tails: state.slots.filter(s => s.tail?.to).length });
$('share').onclick = async () => {
  const key = JSON.stringify(state) + state.slots.map(s => cats.get(s.cat)?.ver || 0); let note = '';
  try {
    if (ready?.key !== key) ready = { key, ...await picture(true) };
    await navigator.share({ files: [new File([ready.blob], ready.filename, { type: 'image/jpeg' })] }); track('share', { method: 'phone', ...about() });
  } catch (e) { if (!['AbortError', 'NotAllowedError'].includes(e.name)) track('problem', { action: 'share' }); note = e.name === 'AbortError' ? '' : e.name === 'NotAllowedError' ? 'Your picture is ready. Press Share once more.' : 'Sharing didn’t work here. Press Save picture instead.'; }
  $('hint').textContent = note;
};
for (const b of $('shapes').children) b.onclick = () => change(() => { state.shape = b.value; });
$('save').onclick = async () => {
  const b = $('save'); b.disabled = true; b.textContent = 'Saving…'; await new Promise(r => setTimeout(r, 30));
  let note = '';
  try {
    const { blob, size, filename } = await picture(false), d = await Promise.race([downloads, new Promise(r => setTimeout(r, globalThis.claude ? 4000 : 0))]);
    if (d) await d.save({ filename, data: blob });
    else if (globalThis.claude) { // downloads are blocked in this view: show the picture so it can be saved by hand
      let im = $('result'); if (!im) { im = new Image(); im.id = 'result'; im.alt = `The finished ${state.year} picture`; $('stage').after(im); }
      im.src = URL.createObjectURL(blob); b.textContent = 'Save picture'; refresh(); $('hint').textContent = 'Downloads are blocked here. Right-click or press and hold the picture below to save it.'; return;
    } else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
    track('picture_saved', about()); note = `Saved as ${filename}, ${size} pixels.`;
  } catch { track('problem', { action: 'save' }); note = 'The picture wasn’t saved. Press Save picture to try again.'; }
  b.textContent = 'Save picture'; refresh(); $('hint').textContent = note;
};

/* ---- finding cats ---- */
let gridT, told = '', began = 0;
const finder = new Finder({
  load: v => { $('ptext').textContent = `Loading the cat finder… ${Math.round(Math.min(1, v) * 100)}%`; bar(v); },
  cat: async c => {
    await addFur(c);
    c.id = c.photo + '#' + Math.random().toString(36).slice(2, 8); cats.set(c.id, c); remember(c);
    clearTimeout(gridT); gridT = setTimeout(refresh, cats.size < 8 ? 50 : 900);
    if (!touched && (cats.size === state.year.length * 3 || cats.size % 40 === 0)) autofill();
  },
  progress: p => {
    const n = v => v.toLocaleString(), many = (v, w) => `${n(v)} ${w}${v === 1 ? '' : 's'}`;
    $('progress').hidden = false; $('pause').hidden = p.done; $('pause').textContent = p.paused ? 'Carry on' : 'Pause'; $('more').hidden = !(p.done && p.left);
    const bad = p.unread ? ` ${n(p.unread)} couldn’t be opened${/Chrome|Firefox/.test(navigator.userAgent) ? ' (iPhone HEIC photos need Safari)' : ''}.` : '';
    $('ptext').textContent = p.done ? (p.cats ? `Looked at ${many(p.looked, 'photo')} and found ${many(p.cats, 'cat')}.${p.left ? ` The ${n(p.cut)} most promising are cut out.` : ''}` : `No cats found in ${many(p.looked, 'photo')}. Try some where the whole cat is in view.`) + bad
      : p.looked < p.photos ? `Looking for cats on your device: ${n(p.looked)} of ${n(p.photos)} photos, ${n(p.cats)} cats so far.${cats.size ? ' You can start choosing now.' : ''}` : `Cutting out cats on your device: ${n(p.cut)} of ${n(p.want)}. You can start choosing now.`;
    bar((p.looked / Math.max(1, p.photos)) * .5 + (p.cut / Math.max(1, p.want)) * .5);
    if (p.done && p.looked && told !== p.looked + ':' + p.cut) { told = p.looked + ':' + p.cut; track('cats_found', { photo_count: p.looked, cat_count: p.cats, unreadable_count: p.unread || 0, seconds: Math.round((performance.now() - began) / 1000), several_cores: globalThis.crossOriginIsolated ? 'yes' : 'no' }); }
    if (p.done && !touched && cats.size) { autofill(); refresh(); }
  },
});
const bar = v => { document.querySelector('.bar i').style.width = Math.min(100, v * 100) + '%'; };
async function take(files, how) {
  if (!files.length) return; $('progress').hidden = false; $('start').hidden = true; $('ptext').textContent = 'Reading your files…';
  try {
    const have = new Set([...cats.values()].map(c => c.photo)), list = (await collect(files)).filter(p => !have.has(p.name + ':' + p.size));
    if (!list.length) { $('ptext').textContent = have.size ? 'Those photos are already here.' : 'No photos in there. Add JPG, PNG or WebP photos, a folder or a zip.'; $('start').hidden = cats.size > 0; return; }
    for (let i = list.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [list[i], list[j]] = [list[j], list[i]]; } // mixed order gives varied poses early
    began = performance.now(); track('photos_added', { photo_count: list.length, method: how });
    await finder.add(list);
  } catch (e) { track('problem', { action: 'read_photos' }); $('ptext').textContent = e.message || 'Something went wrong while reading those files.'; $('start').hidden = cats.size > 0; }
}
for (const id of ['files', 'files2', 'folder']) $(id).onchange = e => { const f = [...e.target.files]; e.target.value = ''; take(f, id === 'folder' ? 'folder' : 'files'); };
if (!('webkitdirectory' in document.createElement('input')) || matchMedia('(pointer:coarse)').matches) $('folderBtn').hidden = true;
$('pause').onclick = () => finder.pause(!finder.paused); $('more').onclick = () => finder.more();
let sure = 0;
$('clear').onclick = e => { if (Date.now() - sure > 4000) { sure = Date.now(); e.target.textContent = 'Remove everything?'; setTimeout(() => { $('clear').textContent = 'Start over'; }, 4000); return; } try { const t = db?.transaction(['cats', 'kv'], 'readwrite'); if (t) { t.objectStore('cats').clear(); t.objectStore('kv').clear(); t.oncomplete = () => location.reload(); return; } } catch { /* nothing stored */ } location.reload(); };
let depth = 0;
addEventListener('dragenter', e => { if (e.dataTransfer?.types.includes('Files')) { depth++; $('drop').hidden = false; } });
addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; $('drop').hidden = true; } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', async e => { e.preventDefault(); depth = 0; $('drop').hidden = true; take(await dropped(e.dataTransfer), 'drop'); });
new ResizeObserver(() => draw()).observe($('stage'));

// Let the cat finder use several cores: a small service worker makes the page eligible, after one quick reload (not available inside claude.ai)
if (!globalThis.claude && !crossOriginIsolated && isSecureContext && 'serviceWorker' in navigator) (async () => {
  try {
    await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
    if (!sessionStorage.getItem('cores') && !finder.photos.length && !touched && !history.length) { sessionStorage.setItem('cores', '1'); location.reload(); }
  } catch { /* stays on one core */ }
})();

db = await openDb();
for (const c of await all('cats')) cats.set(c.id, c);
await Promise.all([...cats.values()].map(addFur));
if (cats.size && db) { const r = db.transaction('kv').objectStore('kv').get('state'); await new Promise(ok => { r.onsuccess = r.onerror = ok; }); if (r.result) { state = { ...state, ...r.result }; touched = true; } else autofill(); state.slots = state.slots.map(s => cats.has(s.cat) ? s : {}); $('progress').hidden = false; $('pause').hidden = true; $('ptext').textContent = `${cats.size} ${cats.size === 1 ? 'cat' : 'cats'} from last time, still saved on this device.` + ([...cats.values()].some(c => !c.cutter) ? ' Some were cut out before eyes were fixed: press Start over and add your photos again to redo them.' : ''); bar(1); }
refresh();
