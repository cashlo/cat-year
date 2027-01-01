// The parts of the picture that aren't photos: the drawn cats on the start page, the greeting, and the link with its QR code.

export const LINK = 'cashlo.github.io/cat-year';
// QR code for https://cashlo.github.io/cat-year/ , one hex number per row. Make a new one if the address changes.
const QR = '1fd9ef7f 105a9941 1749155d 17526a5d 1748535d 1045be41 1fd5557f 153f00 16e6ba4b 1326eff1 eee94e6 f842751 9c8490c 11036a47 19c49ab7 172f4052 4ed571a 902612e 144bf474 2a6cc64 a4adffc 1c131f 1fd15f5a 105fc118 174e2df6 175233b9 175c8725 1048212a 1fd4f7e2'.split(' ').map(r => parseInt(r, 16).toString(2).padStart(29, '0'));
const FONT = 'ui-rounded,"SF Pro Rounded","Arial Rounded MT Bold",Nunito,system-ui,sans-serif';

/* ---- start page cats: everyday poses that happen to echo the digit ---- */
const line = (g, d, w, color) => { g.strokeStyle = color; g.lineWidth = w; g.stroke(new Path2D(d)); };
const shape = (g, d, color) => { g.fillStyle = color; g.fill(new Path2D(d)); };
const oval = (g, x, y, rx, ry, color, turn = 0) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, turn, 0, 7); g.fill(); };
function head(g, c, x, y, { turn = 0, asleep = false, back = false } = {}) {
  g.save(); g.translate(x, y); g.rotate(turn);
  shape(g, 'M-15 -3C-17 -12 -16 -19 -14 -21C-12 -22 -6 -16 -4 -13L4 -13C6 -16 12 -22 14 -21C16 -19 17 -12 15 -3Z', c.coat); oval(g, 0, 0, 16.5, 13.5, c.coat);
  if (!back) {
    shape(g, 'M-13 -10L-12.6 -17L-7.5 -13Z', c.ear); shape(g, 'M13 -10L12.6 -17L7.5 -13Z', c.ear);
    if (c.pale) oval(g, 0, 5.5, 7.5, 5.6, c.pale);
    if (asleep) { line(g, 'M-10 0Q-7 2.6 -4 0M4 0Q7 2.6 10 0', 1.3, c.line); } else for (const s of [-1, 1]) { oval(g, s * 6.8, -1, 2.7, 3, c.eye); oval(g, s * 6.8, -1, 1.1, 2.4, '#1d1622'); }
    oval(g, 0, 3.6, 1.7, 1.2, '#f2a8a0'); line(g, 'M-3.6 6.2Q-1.6 8 0 6Q1.6 8 3.6 6.2', .9, c.line);
  }
  g.restore();
}
const POSES = {
  sit(g, c) { // sitting, tail swept out along the floor
    line(g, 'M70 126C86 133 101 128 98 112', 9, c.coat); line(g, 'M98.6 117C98.8 115 98.6 113.500 98 112', 9, c.tip);
    shape(g, 'M29 42C20 66 23 96 20 123C19 132 25 133 32 133L74 133C88 132 90 114 84 97C78 79 62 68 57 42Z', c.coat);
    if (c.pale) shape(g, 'M33 50C27 68 29 82 36 92C45 84 50 66 50 50Z', c.pale);
    line(g, 'M37 104L37 131M52 112C55 122 52 128 47 131M81 104C66 98 56 110 60 127', 1.5, c.detail); line(g, 'M84 92Q78 93 74 96M79 82Q73 84 69 88M72 73Q67 75 64 80', 2.4, c.detail);
    if (c.pale) { oval(g, 28, 130, 8, 4, c.pale); oval(g, 43, 130, 7, 4, c.pale); }
    head(g, c, 41, 36, { turn: -.06 });
  },
  curl(g, c) { // asleep in a ring
    oval(g, 50, 77, 35, 50, c.coat);
    line(g, 'M70 41Q62 46 58 54M79 55Q70 58 65 65M83 72Q74 73 68 78M54 33Q50 40 49 48', 2.6, c.detail);
    line(g, 'M24 62C13 92 28 121 56 120C66 119 71 113 72 107', 13, c.detail); line(g, 'M24 62C13 92 28 121 56 120C66 119 71 113 72 107', 10.500, c.coat); line(g, 'M70 112C71 110.500 71.700 109 72 107', 10.500, c.tip);
    g.save(); g.translate(50, 97); g.scale(1.09, 1.09); head(g, { ...c, coat: c.detail }, 0, 0, { turn: .25, back: true }); g.restore();
    head(g, c, 50, 97, { turn: .25, asleep: true });
  },
  lounge(g, c, d) { // lying along the top, tail hanging down
    line(g, d === '9' ? 'M78 42C88 66 70 92 54 112C47 121 37 128 30 120' : 'M80 28C84 52 66 76 58 98C53 113 46 124 36 118', 9, c.coat); line(g, d === '9' ? 'M33 122.500C32 122 31 121.500 30 120' : 'M39 119.300C38 119 37 118.700 36 118', 9, c.tip);
    shape(g, 'M14 34C12 16 34 10 54 11C76 11 93 20 91 35C90 43 80 44 70 44L26 44C18 44 15 41 14 34Z', c.coat);
    line(g, 'M58 12Q60 18 59 24M68 13Q71 19 70 25M78 17Q81 22 80 28', 2.6, c.detail); line(g, 'M86 41C72 44 66 32 74 26', 1.5, c.detail);
    line(g, 'M42 38C43 46 42 52 41 57', 8.500, c.coat); oval(g, 41, 58, 4.600, 4.200, c.pale || c.coat); oval(g, 55, 42, 7, 3.800, c.pale || c.coat);
    head(g, c, 25, 27, { turn: -.08, asleep: !c.pale });
  },
  back(g, c, d) { // sitting with its back to us
    const x = d === '1' ? 55 : d === '4' ? 62 : 50;
    g.save(); g.translate(x - 50, 0);
    shape(g, 'M36 40C32 62 20 78 20 106C20 126 30 133 50 133C70 133 80 126 80 106C80 78 68 62 64 40Z', c.coat);
    line(g, 'M44 62Q50 65 56 62M41 73Q50 77 59 73M38 85Q50 89 62 85', 2.6, c.detail);
    line(g, 'M58 127C74 139 92 130 86 112', 9, c.coat); line(g, 'M87.300 117C87.200 115.500 86.800 114 86 112', 9, c.tip); line(g, 'M28 122C26 108 31 100 38 97M72 122C74 108 69 100 62 97', 1.5, c.detail);
    head(g, c, 50, 34, { back: true }); g.restore();
  },
};
const POSE = { 0: 'curl', 1: 'back', 2: 'sit', 3: 'sit', 4: 'back', 5: 'sit', 6: 'curl', 7: 'lounge', 8: 'back', 9: 'lounge' };
export function drawCat(g, d, ginger) { // in digit units, 100 x 150
  const c = ginger ? { coat: '#d98a45', detail: '#b5652a', pale: '#fff6e6', tip: '#fff6e6', ear: '#f2b8a0', eye: '#8fb85a', line: '#5a3216' } : { coat: '#2b2130', detail: '#55485e', pale: null, tip: '#2b2130', ear: '#8a6670', eye: '#ffd84a', line: '#cfc4d6' };
  g.lineCap = g.lineJoin = 'round'; POSES[POSE[d]](g, c, d);
}

/* ---- greeting, and a small link with its QR code, under the digits ---- */
// Sizes follow the picture's width w, so they look the same in every shape. stack: link goes under the greeting, not beside it.
const qrSize = w => w * .062, bigType = (w, stack) => stack ? Math.min(40, w * .125) : 38;
export const bandHeight = (w, greet, link, stack) => stack ? (greet ? bigType(w, stack) * 1.3 : 0) + (link ? qrSize(w) + 4 : 0) : greet ? 48 : link ? qrSize(w) + 4 : 0;
export function drawBand(g, { w, band, greet, link, dark, margin, stack }) { // g is scaled to digit units; band is the top edge
  const ink = dark ? '#fff' : '#2b2130', high = bigType(w, stack) * 1.3; let right = w - margin;
  g.textBaseline = 'middle';
  if (link) {
    const q = qrSize(w), cell = q / 29, x = right - q, top = band + (stack ? (greet ? high : 0) + 2 : greet ? 48 - q - 2 : 2), size = w * .0145;
    g.globalAlpha = .72; g.fillStyle = ink; g.textAlign = 'right'; g.font = `600 ${size}px ${FONT}`;
    g.fillText('Make yours at', x - cell * 4, top + q - size * 1.85); g.fillText(LINK, x - cell * 4, top + q - size * .6); right = x - cell * 4 - g.measureText(LINK).width - 14;
    g.globalAlpha = 1;
    if (dark) { g.fillStyle = '#ffffffd9'; g.beginPath(); g.roundRect(x - cell * 2, top - cell * 2, q + cell * 4, q + cell * 4, cell * 2); g.fill(); } // phones read dark on light
    g.fillStyle = dark ? '#2b2744' : '#5a5060'; g.beginPath(); QR.forEach((r, j) => [...r].forEach((v, i) => { if (v === '1') g.rect(x + i * cell, top + j * cell, cell * 1.02, cell * 1.02); })); g.fill();
  }
  if (greet) {
    const beside = link && !stack, room = beside ? right - margin : w - margin * 2; let size = bigType(w, stack);
    g.fillStyle = ink; g.font = `800 ${size}px ${FONT}`; const need = g.measureText(greet).width; if (need > room) { size *= room / need; g.font = `800 ${size}px ${FONT}`; }
    g.textAlign = beside ? 'left' : 'center'; g.fillText(greet, beside ? margin : w / 2, band + (stack ? high / 2 : 24));
  }
}
