// Runs the workers: look through every photo first, then cut out the most promising cats.
const FILES = { wasm: ['vendor/ort-wasm-simd-threaded.wasm', 14848852], det: ['models/yolos-tiny.onnx', 9661148], enc: ['models/sam-encoder.onnx', 8882165], dec: ['models/sam-decoder.onnx', 4903810] };
const TOTAL = Object.values(FILES).reduce((a, f) => a + f[1], 0);

const PHONE = matchMedia('(pointer:coarse)').matches; // phones get fewer cut-outs at first, and sooner

export class Finder {
  constructor(on) { Object.assign(this, { on, photos: [], looks: [], cuts: [], workers: [], limit: PHONE ? 30 : 200, looked: 0, cut: 0, cats: 0, unread: 0, busy: 0, paused: false }); }
  async load() {
    if (this.loading) return this.loading;
    let got = 0; const files = {};
    return this.loading = (async () => {
      await Promise.all(Object.entries(FILES).map(async ([k, [url]]) => {
        const r = await fetch(new URL('../' + url, import.meta.url)); if (!r.ok) throw new Error(`Couldn't load ${url}`);
        const parts = []; for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; this.on.load?.(got / TOTAL); }
        files[k] = await new Blob(parts).arrayBuffer();
      }));
      // Several cores need an isolated page (see sw.js). If that fails or crashed the page last time, use one core per worker.
      const hw = navigator.hardwareConcurrency || 4, flag = v => { try { return v === undefined ? localStorage.getItem('cores') : v ? localStorage.setItem('cores', v) : localStorage.removeItem('cores'); } catch { return null; } };
      const many = globalThis.crossOriginIsolated && hw > 2 && flag() !== 'trying' && !(Date.now() - flag() < 864e5); // after a failure, try again a day later
      if (many) { flag('trying'); this.proved = () => { flag(''); this.proved = null; }; document.addEventListener('visibilitychange', () => { if (this.proved) flag(document.hidden ? '' : 'trying'); }); /* closing or leaving the page isn't a crash */ } else if (flag() === 'trying') flag(Date.now());
      const single = () => this.start(files, PHONE ? 1 : Math.max(1, Math.min((navigator.deviceMemory || 8) >= 8 ? 4 : 2, hw - 2)), 1);
      if (!many) return single();
      const n = !PHONE && hw >= 8 ? 2 : 1;
      try { await this.start(files, n, Math.min(4, Math.max(2, Math.floor((hw - 1) / n)))); } catch { flag(Date.now()); this.proved = null; await single(); }
    })().catch(e => { this.loading = null; throw e; });
  }
  start(files, n, threads) {
    return new Promise((ok, no) => {
      let bad = 0; const made = [], stop = m => { clearTimeout(slow); if (this.workers.length) return; made.forEach(w => w.terminate()); no(new Error(m)); };
      const slow = setTimeout(() => threads > 1 && stop('too slow'), 25000);
      for (let i = 0; i < n; i++) {
        const w = new Worker(new URL('./worker.js?v=7', import.meta.url), { type: 'module' }); made.push(w);
        const fail = m => { if (++bad === n) stop(m); };
        w.onerror = e => { e.preventDefault(); if (w.ready) this.finish(w, { error: e.message }); else fail(e.message || 'The cat finder could not start in this browser.'); };
        w.onmessage = ({ data }) => {
          if (data.ready) { clearTimeout(slow); w.ready = true; this.workers.push(w); ok(); this.next(w); }
          else if (data.fail) fail(data.fail); else this.finish(w, data);
        };
        w.postMessage({ files: { ...files, threads } });
      }
    });
  }
  async add(photos) {
    for (const p of photos) { p.id = this.photos.length; this.photos.push(p); this.looks.push(p); }
    await this.load(); this.workers.forEach(w => w.task || this.next(w)); this.report();
  }
  more(n = PHONE ? 30 : 200) { this.limit += n; this.workers.forEach(w => w.task || this.next(w)); this.report(); }
  pause(v) { this.paused = v; if (!v) this.workers.forEach(w => w.task || this.next(w)); this.report(); }
  async next(w) {
    if (this.paused || w.task) return;
    const room = this.cut < this.limit && this.cuts.length, cutting = this.workers.filter(v => v.task?.job === 'cut').length;
    const cutNow = room && (!this.looks.length || (this.looked > (PHONE ? 8 : 30) && (!PHONE || this.looked > this.cut * 3) && cutting < Math.ceil(this.workers.length / 3)));
    let t;
    if (cutNow) {
      const worth = c => c.worth - (c.photo.done?.size ? .2 : 0) - (this.photos.length > 60 && this.taken?.some(x => Math.abs(x - c.photo.time) < 8000) ? .7 : 0);
      let b = 0, bv = -1e9; this.cuts.forEach((c, i) => { const v = worth(c); if (v > bv) { bv = v; b = i; } });
      t = this.cuts.splice(b, 1)[0]; this.cut++; (this.taken ||= []).push(t.photo.time); (t.photo.done ||= new Set()).add(t); t = { ...t, job: 'cut' };
    } else if (this.looks.length) t = { job: 'look', photo: this.looks.shift() };
    else return;
    w.task = t; this.busy++;
    try { w.postMessage({ job: t.job, id: t.photo.id, blob: await t.photo.read(), cat: t.cat, others: t.others }); }
    catch (e) { this.finish(w, { error: String(e) }); }
  }
  async finish(w, r) {
    const t = w.task; if (!t || t.ended) return; t.ended = true;
    if (t.job === 'look') {
      this.looked++;
      if (r.error) this.unread++;
      for (const c of r.found || []) {
        const a = (c.x1 - c.x0) * (c.y1 - c.y0), edge = [c.x0 < .012, c.y0 < .012, c.x1 > .988, c.y1 > .988].filter(Boolean).length, others = r.found.filter(o => o !== c);
        const touch = others.some(o => o.x0 < c.x1 && o.x1 > c.x0 && o.y0 < c.y1 && o.y1 > c.y0);
        this.cats++; this.cuts.push({ photo: t.photo, cat: c, others, worth: c.p + Math.min(.3, a) * 1.5 - edge * .35 - (touch ? .35 : 0) });
      }
    } else if (r.cat) { this.proved?.(); await this.on.cat({ ...r.cat, name: t.photo.name, photo: t.photo.name + ':' + t.photo.size, time: t.photo.time }); }
    w.task = null; this.busy--; // only now, so "done" is never reported before the last cat is in
    this.report(); this.next(w);
  }
  report() { const done = !this.looks.length && !this.busy && (!this.cuts.length || this.cut >= this.limit); this.on.progress({ photos: this.photos.length, looked: this.looked, cats: this.cats, cut: this.cut, want: Math.min(this.limit, this.cut + this.cuts.length), left: this.cuts.length, unread: this.unread, paused: this.paused, done }); }
}
