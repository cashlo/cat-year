// Turns picked files, folders and zips into a list of photos: [{name, time, read(): Promise<Blob>}]
const PHOTO = /\.(jpe?g|png|webp|heic|heif|avif|gif)$/i;
const type = n => /\.png$/i.test(n) ? 'image/png' : /\.webp$/i.test(n) ? 'image/webp' : /\.hei[cf]$/i.test(n) ? 'image/heic' : /\.avif$/i.test(n) ? 'image/avif' : 'image/jpeg';
const stamp = (n, fallback) => { const m = n.match(/(20\d\d)(\d\d)(\d\d)[_-]?(\d\d)(\d\d)(\d\d)/); return m ? Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]) : fallback; };

export async function collect(files) {
  const list = [], seen = new Set();
  const add = p => { const k = p.name.split('/').pop() + ':' + p.size; if (!seen.has(k)) { seen.add(k); list.push(p); } };
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) for (const e of await zipEntries(f)) add(e);
    else if (PHOTO.test(f.name) || f.type.startsWith('image/')) add({ name: f.name, size: f.size, time: stamp(f.name, f.lastModified), read: async () => f });
  }
  return list;
}
export async function dropped(dt) { // files and folders dragged in
  const roots = [...dt.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!roots.length) return [...dt.files];
  const out = [];
  const walk = async e => {
    if (e.isFile) out.push(await new Promise((y, n) => e.file(y, n)));
    else { const r = e.createReader(); for (;;) { const b = await new Promise((y, n) => r.readEntries(y, n)); if (!b.length) break; for (const c of b) await walk(c); } }
  };
  for (const e of roots) await walk(e);
  return out;
}
async function zipEntries(file) {
  const view = async (a, n) => new DataView(await file.slice(a, a + n).arrayBuffer());
  const tailLen = Math.min(file.size, 66000), t = await view(file.size - tailLen, tailLen);
  let p = tailLen - 22; while (p >= 0 && t.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw new Error(`${file.name} doesn't look like a complete zip file.`);
  let size = t.getUint32(p + 12, true), at = t.getUint32(p + 16, true);
  if (p >= 20 && t.getUint32(p - 20, true) === 0x07064b50) { // zip64, for archives over 4 GB
    const e = await view(Number(t.getBigUint64(p - 12, true)), 56); size = Number(e.getBigUint64(40, true)); at = Number(e.getBigUint64(48, true));
  }
  const d = await view(at, size), text = new TextDecoder(), out = [];
  for (let i = 0; i + 46 <= d.byteLength && d.getUint32(i, true) === 0x02014b50;) {
    const method = d.getUint16(i + 10, true), n = d.getUint16(i + 28, true), x = d.getUint16(i + 30, true), c = d.getUint16(i + 32, true), date = d.getUint16(i + 14, true), tm = d.getUint16(i + 12, true);
    let packed = d.getUint32(i + 20, true), full = d.getUint32(i + 24, true), off = d.getUint32(i + 42, true);
    const name = text.decode(new Uint8Array(d.buffer, i + 46, n));
    for (let q = i + 46 + n, end = q + x; q + 4 <= end;) {
      const id = d.getUint16(q, true), len = d.getUint16(q + 2, true); let r = q + 4;
      if (id === 1) { if (full === 0xffffffff) { full = Number(d.getBigUint64(r, true)); r += 8; } if (packed === 0xffffffff) { packed = Number(d.getBigUint64(r, true)); r += 8; } if (off === 0xffffffff) off = Number(d.getBigUint64(r, true)); }
      q += 4 + len;
    }
    i += 46 + n + x + c;
    if (!PHOTO.test(name) || name.includes('__MACOSX') || (method && method !== 8)) continue;
    const when = Date.UTC(1980 + (date >> 9), (date >> 5 & 15) - 1, date & 31, tm >> 11, tm >> 5 & 63, (tm & 31) * 2);
    out.push({
      name, size: full, time: stamp(name, when), read: async () => {
        const h = await view(off, 30), a = off + 30 + h.getUint16(26, true) + h.getUint16(28, true), body = file.slice(a, a + packed);
        return new Blob([method ? await new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer() : body], { type: type(name) });
      },
    });
  }
  return out;
}
