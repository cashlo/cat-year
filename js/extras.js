// The parts of the picture that aren't photos: the drawn cats on the start page, the greeting, and the link with its QR code.
import { STROKES } from './pose.js';

export const LINK = 'cashlo.github.io/cat-year';
// QR code for https://cashlo.github.io/cat-year/ , one hex number per row. Make a new one if the address changes.
const QR = '1fd9ef7f 105a9941 1749155d 17526a5d 1748535d 1045be41 1fd5557f 153f00 16e6ba4b 1326eff1 eee94e6 f842751 9c8490c 11036a47 19c49ab7 172f4052 4ed571a 902612e 144bf474 2a6cc64 a4adffc 1c131f 1fd15f5a 105fc118 174e2df6 175233b9 175c8725 1048212a 1fd4f7e2'.split(' ').map(r => parseInt(r, 16).toString(2).padStart(29, '0'));
const FONT = 'ui-rounded,"SF Pro Rounded","Arial Rounded MT Bold",Nunito,system-ui,sans-serif';

/* ---- long cats: the body follows the digit's stroke, head at one end and tail at the other ---- */
const ring = (from, to, x, y) => Array.from({ length: 61 }, (_, i) => { const a = from + (to - from) * i / 60; return [x(a), y(a)]; });
const PATHS = {
  ...Object.fromEntries('12357'.split('').map(d => [d, STROKES[d][0]])), 6: STROKES[6][0], 9: [...STROKES[9][0]].reverse(),
  0: ring(-1.25, 4.35, a => 50 + 32 * Math.cos(a), a => 75 + 53 * Math.sin(a)),
  4: [[88, 98], [16, 98], [66, 20], [68, 130]],
  8: ring(.45, 6.1, a => 50 + 31 * Math.sin(2 * a) * (a > 1.57 && a < 4.71 ? 1.08 : .92), a => 75 - 56 * Math.cos(a)),
};
function spine(d) { // rounded corners, evenly spaced points
  let p = PATHS[d]; for (let k = 0; k < 3; k++) p = [p[0], ...p.slice(1).flatMap((b, i) => { const a = p[i]; return [[a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]]; }), p.at(-1)];
  const run = [0]; for (let i = 1; i < p.length; i++) run.push(run[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const out = []; for (let i = 0, k = 0; i <= 160; i++) { const s = run.at(-1) * i / 160; while (k < run.length - 2 && run[k + 1] < s) k++; const f = (s - run[k]) / (run[k + 1] - run[k] || 1); out.push([p[k][0] + (p[k + 1][0] - p[k][0]) * f, p[k][1] + (p[k + 1][1] - p[k][1]) * f]); }
  return out;
}
const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
export function drawLongCat(g, d, ginger) { // in digit units, 100 x 150
  const p = spine(d), coat = ginger ? '#d98a45' : '#2b2130', detail = ginger ? '#b5652a' : '#453a4d', n = p.length - 1;
  const wide = u => u < .6 ? 12 + 2.5 * Math.sin(u / .6 * Math.PI) : 12 - 7.5 * Math.min(1, (u - .6) / .2);
  const side = (i, o) => { const a = p[Math.max(0, i - 2)], b = p[Math.min(n, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[i][0] - (b[1] - a[1]) / l * o, p[i][1] + (b[0] - a[0]) / l * o]; };
  g.lineCap = g.lineJoin = 'round';
  for (const u of [.2, .27, .5, .57]) { const i = Math.round(u * n), a = side(i, 6), b = side(i, 19); g.strokeStyle = coat; g.lineWidth = 7.5; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.fillStyle = ginger ? '#fff6e6' : coat; dot(g, ...side(i, 20), 3.6); }
  for (let i = n; i >= 0; i--) { g.fillStyle = ginger && i > n * .95 ? '#fff6e6' : coat; dot(g, ...p[i], wide(i / n)); }
  g.strokeStyle = detail; g.lineWidth = 2.6;
  for (let u = .17; u < .62; u += .075) { const i = Math.round(u * n), a = side(i, -10), b = side(i, -1); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
  const [x, y] = p[0]; g.save(); g.translate(x, y); // head, always the right way up
  g.fillStyle = coat; g.strokeStyle = coat; g.lineWidth = 3;
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 15, -3); g.lineTo(s * 14, -20); g.lineTo(s * 3, -12); g.closePath(); g.fill(); g.stroke(); }
  g.beginPath(); g.ellipse(0, 0, 17.5, 14.5, 0, 0, 7); g.fill();
  g.fillStyle = '#f2a8a0'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 13, -9); g.lineTo(s * 12.6, -16); g.lineTo(s * 7.5, -12); g.closePath(); g.fill(); }
  if (ginger) { g.fillStyle = '#fff6e6'; g.beginPath(); g.ellipse(0, 6, 8.5, 6.5, 0, 0, 7); g.fill(); }
  g.fillStyle = ginger ? '#2b2130' : '#ffd84a'; for (const s of [-1, 1]) dot(g, s * 7, -1, ginger ? 2.3 : 3.2);
  if (!ginger) { g.fillStyle = '#2b2130'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 7, -1, 1, 2.6, 0, 0, 7); g.fill(); } }
  g.fillStyle = '#f2a8a0'; g.beginPath(); g.ellipse(0, 4, 2, 1.5, 0, 0, 7); g.fill();
  g.strokeStyle = ginger ? '#2b2130' : '#cfc4d6'; g.lineWidth = .9; g.beginPath(); g.arc(-2.3, 5.6, 2.3, .2, 2.7); g.stroke(); g.beginPath(); g.arc(2.3, 5.6, 2.3, .4, 2.9); g.stroke();
  for (const s of [-1, 1]) for (const k of [0, 1]) { g.beginPath(); g.moveTo(s * 11, 4 + k * 3); g.lineTo(s * 21, 2.5 + k * 5); g.stroke(); }
  g.restore();
}

/* ---- greeting and link, in a band under the digits ---- */
const TILE = 44, WORDS = 23, NARROW = 300; // digit units
export function bandHeight(w, greet, link) { return w < NARROW ? (greet ? 34 : 0) + (link ? TILE + 6 : 0) : greet || link ? TILE + 6 : 0; }
export function drawBand(g, { w, band, greet, link, dark, margin }) { // g is scaled to digit units; band is the top edge
  const narrow = w < NARROW, ink = dark ? '#fff' : '#2b2130'; let right = w - margin;
  g.fillStyle = ink; g.textBaseline = 'middle';
  if (link) {
    const top = band + (narrow && greet ? 34 : 0), cell = TILE / 37; // four clear cells all round, so phones can read it
    let size = 11, x = right - TILE; g.font = `700 ${size}px ${FONT}`;
    const room = narrow ? w - margin * 2 - TILE - 7 : 150, need = g.measureText(LINK).width; if (need > room) size *= room / need;
    g.textAlign = 'right'; g.font = `600 ${size * .92}px ${FONT}`; g.fillText('Make yours at', x - 7, top + TILE / 2 - size * .68);
    g.font = `700 ${size}px ${FONT}`; g.fillText(LINK, x - 7, top + TILE / 2 + size * .68); right = x - 7 - g.measureText(LINK).width - 14;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x, top, TILE, TILE, 4); g.fill();
    g.fillStyle = '#1d1622'; g.beginPath(); QR.forEach((r, j) => [...r].forEach((v, i) => { if (v === '1') g.rect(x + (i + 4) * cell, top + (j + 4) * cell, cell * 1.02, cell * 1.02); })); g.fill();
  }
  if (greet) {
    const both = link && !narrow, room = both ? right - margin : w - margin * 2; let size = narrow ? 24 : 36;
    g.fillStyle = ink; g.font = `800 ${size}px ${FONT}`; const need = g.measureText(greet).width; if (need > room) { size *= room / need; g.font = `800 ${size}px ${FONT}`; }
    g.textAlign = both ? 'left' : 'center'; g.fillText(greet, both ? margin : w / 2, band + (narrow ? 15 : TILE / 2 + 1));
  }
}
