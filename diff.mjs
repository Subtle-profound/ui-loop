#!/usr/bin/env node
// Pixel comparison. Usage: node diff.mjs <runA> <runB> [--viewport desktop] [--tol 8] [--assert]
// Output: <runA>-vs-<runB>/*.diff.png heatmaps + diff.json + a one-line JSON summary on stdout
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig, playwrightEntry, browserExecutable, shotsDir } from './lib/config.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const cfg = await readConfig(HERE);
const cmp = cfg.compare || {};
const shotsRoot = shotsDir(cfg, HERE);

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  if (v === undefined || v.startsWith('--')) return true;
  return v;
}
const has = (n) => process.argv.includes('--' + n);

const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const A = path.isAbsolute(String(arg('a', pos[0] || ''))) ? arg('a', pos[0]) : path.resolve(shotsRoot, arg('a', pos[0] || ''));
const B = path.isAbsolute(String(arg('b', pos[1] || ''))) ? arg('b', pos[1]) : path.resolve(shotsRoot, arg('b', pos[1] || ''));
const TOL = Number(arg('tol', cmp.pixelTolerance || 8));
const ONLY = arg('viewport', arg('file', null));
const MAXR = Number(arg('max-ratio', cmp.maxDiffRatio || 0.001));
const WANT_ASSERT = has('assert');

if (!pos[0] || !pos[1]) { console.error(JSON.stringify({ ok: false, error: 'usage: node diff.mjs <runA> <runB> [--viewport name]' })); process.exit(2); }

const listPng = async (dir) => {
  const names = await fsp.readdir(dir);
  return names.filter((n) => n.endsWith('.png')).sort();
};

let filesA, filesB;
try { filesA = await listPng(A); } catch (e) { console.error(JSON.stringify({ ok: false, error: 'runA not found: ' + A })); process.exit(2); }
try { filesB = await listPng(B); } catch (e) { console.error(JSON.stringify({ ok: false, error: 'runB not found: ' + B })); process.exit(2); }

let pairs = filesA.filter((n) => filesB.includes(n));
if (ONLY) {
  const want = String(ONLY).split(',');
  pairs = pairs.filter((n) => want.some((w) => n.includes(w)));
}
const onlyA = filesA.filter((n) => !filesB.includes(n));
const onlyB = filesB.filter((n) => !filesA.includes(n));

if (!pairs.length) {
  console.error(JSON.stringify({ ok: false, error: 'no common png between runs', filesA, filesB }));
  process.exit(3);
}

const entry = playwrightEntry(cfg, HERE);
const mod = await import(entry);
const chromium = (mod.default && mod.default.chromium) || mod.chromium;
const browser = await chromium.launch({ executablePath: browserExecutable(cfg), headless: true, args: (cfg.browser && cfg.browser.args) || ['--no-sandbox', '--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
const page = await ctx.newPage();
await page.setContent('<!doctype html><meta charset=utf-8><body style="margin:0;background:#222"><canvas id="c"></canvas></body>');

const DIFF = async ({ a, b, tol }) => {
  const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image decode failed')); i.src = src; });
  const [ia, ib] = await Promise.all([load('data:image/png;base64,' + a), load('data:image/png;base64,' + b)]);
  const w = Math.min(ia.naturalWidth, ib.naturalWidth);
  const h = Math.min(ia.naturalHeight, ib.naturalHeight);
  const grab = (img) => {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0, w, h, 0, 0, w, h);
    return cx.getImageData(0, 0, w, h);
  };
  const da = grab(ia), db = grab(ib);
  const pa = da.data, pb = db.data;
  let diff = 0;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  const bands = new Array(5).fill(0);
  const bandTot = new Array(5).fill(0);
  for (let y = 0; y < h; y++) {
    const band = Math.min(4, Math.floor((y * 5) / h));
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      bandTot[band]++;
      const dr = Math.abs(pa[i] - pb[i]);
      const dg = Math.abs(pa[i + 1] - pb[i + 1]);
      const db2 = Math.abs(pa[i + 2] - pb[i + 2]);
      if (dr > tol || dg > tol || db2 > tol) {
        diff++;
        bands[band]++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  const heat = document.createElement('canvas');
  heat.width = w; heat.height = h;
  const hx = heat.getContext('2d');
  const hd = hx.createImageData(w, h);
  const hpd = hd.data;
  for (let i = 0; i < pa.length; i += 4) {
    const g = Math.round((pa[i] * 0.299 + pa[i + 1] * 0.587 + pa[i + 2] * 0.114) * 0.25 + 40);
    const changed = Math.abs(pa[i] - pb[i]) > tol || Math.abs(pa[i + 1] - pb[i + 1]) > tol || Math.abs(pa[i + 2] - pb[i + 2]) > tol;
    if (changed) { hpd[i] = 255; hpd[i + 1] = 40; hpd[i + 2] = 60; hpd[i + 3] = 255; }
    else { hpd[i] = g; hpd[i + 1] = g; hpd[i + 2] = g; hpd[i + 3] = 255; }
  }
  hx.putImageData(hd, 0, 0);
  return {
    w, h,
    sizeA: { w: ia.naturalWidth, h: ia.naturalHeight },
    sizeB: { w: ib.naturalWidth, h: ib.naturalHeight },
    sizeMismatch: ia.naturalWidth !== ib.naturalWidth || ia.naturalHeight !== ib.naturalHeight,
    diffPixels: diff,
    total: w * h,
    ratio: diff / (w * h),
    bbox: diff ? { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 } : null,
    bands: bands.map((c, i) => ({ band: i, changed: c, total: bandTot[i], ratio: c / bandTot[i] })),
    heat: heat.toDataURL('image/png')
  };
};

const outName = path.basename(A) + '-vs-' + path.basename(B);
const outDir = path.join(shotsRoot, outName);
await fsp.mkdir(outDir, { recursive: true });

const results = [];
for (const name of pairs) {
  const aBuf = await fsp.readFile(path.join(A, name));
  const bBuf = await fsp.readFile(path.join(B, name));
  let r;
  try {
    r = await page.evaluate(DIFF, { a: aBuf.toString('base64'), b: bBuf.toString('base64'), tol: TOL });
  } catch (e) {
    results.push({ file: name, error: String(e.message || e).slice(0, 300) });
    continue;
  }
  const heatPath = path.join(outDir, name.replace(/\.png$/, '') + '.diff.png');
  await fsp.writeFile(heatPath, Buffer.from(String(r.heat).replace(/^data:image\/png;base64,/, ''), 'base64'));
  delete r.heat;
  results.push(Object.assign({ file: name, heat: heatPath }, r));
}

await ctx.close();
await browser.close();

const changed = results.filter((r) => !r.error && r.ratio > MAXR);
const summary = {
  ok: true,
  a: A, b: B, outDir, tolerance: TOL, maxRatio: MAXR,
  pairs: pairs.length,
  onlyA, onlyB,
  results: results.map((r) => ({
    file: r.file, error: r.error,
    ratio: r.ratio == null ? null : Number(r.ratio.toFixed(6)),
    diffPixels: r.diffPixels, sizeMismatch: r.sizeMismatch, sizeA: r.sizeA, sizeB: r.sizeB,
    bbox: r.bbox, bands: r.bands, heat: r.heat
  })),
  changedCount: changed.length,
  verdict: changed.length ? 'changed' : 'identical'
};
await fsp.writeFile(path.join(outDir, 'diff.json'), JSON.stringify(summary, null, 2), 'utf8');
console.log(JSON.stringify(summary));
if (WANT_ASSERT && changed.length) process.exit(1);
