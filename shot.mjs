#!/usr/bin/env node
// Screenshot + render metrics. Usage: node shot.mjs [--url U] [--viewport mobile,desktop] [--headed] [--clip '#app'] [--wait-for '.card'] [--tag base] [--cookie 'k=v'] [--storage-state file] [--timeout 30000]
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig, playwrightEntry, browserExecutable, shotsDir } from './lib/config.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const cfg = await readConfig(HERE);
const shots = cfg.shots || {};
const cmp = cfg.compare || {};

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  if (v === undefined || v.startsWith('--')) return true;
  return v;
}
const has = (name) => process.argv.includes('--' + name);

const URL_ARG = arg('url', cfg.target && cfg.target.url);
const HEADED = has('headed') || process.env.UI_LOOP_HEADED === '1';
const CLIPS = [].concat(arg('clip', [])).filter(Boolean);
const WAIT_FOR = arg('wait-for', null);
const TAG = arg('tag', null);
const TIMEOUT = Number(arg('timeout', 30000));
const SETTLE = Number(arg('settle', shots.settleMs || 800));
const FULL = arg('full', shots.fullPage !== false);
const MAXH = Number(shots.maxFullPageHeight || 16000);
const STATE = arg('storage-state', (cfg.auth && cfg.auth.storageState) || null);
const DPSCALE = Number(arg('dpr', shots.deviceScaleFactor || 1));
const COLOR = arg('color-scheme', shots.colorScheme || 'light');
const LOCALE = shots.locale || 'zh-CN';
const REDUCED = shots.reducedMotion || 'reduce';
const COOKIE_ARG = arg('cookie', null);

const VP_LIST = (shots.viewports && shots.viewports.length ? shots.viewports : [{ name: 'desktop', width: 1440, height: 900 }]);
const want = arg('viewport', null);
const selected = want ? VP_LIST.filter((v) => String(want).split(',').includes(v.name)) : VP_LIST;

if (!URL_ARG) { console.error(JSON.stringify({ ok: false, error: 'no url: pass --url or set target.url' })); process.exit(2); }

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
const runId = TAG || stamp;
const outDir = path.resolve(shotsDir(cfg, HERE), runId);
await fsp.mkdir(outDir, { recursive: true });

const entry = playwrightEntry(cfg, HERE);
let mod;
try { mod = await import(entry); }
catch (e) { console.error(JSON.stringify({ ok: false, error: 'playwright-core import failed: ' + e.message, entry })); process.exit(3); }
const chromium = (mod.default && mod.default.chromium) || mod.chromium;
if (!chromium) { console.error(JSON.stringify({ ok: false, error: 'chromium export missing', entry })); process.exit(3); }

const exe = browserExecutable(cfg);
let browser;
try {
  browser = await chromium.launch({
    executablePath: exe,
    headless: !HEADED,
    args: (cfg.browser && cfg.browser.args) || ['--no-sandbox', '--disable-gpu']
  });
} catch (e) {
  console.error(JSON.stringify({ ok: false, error: 'launch failed: ' + e.message, executable: exe }));
  process.exit(4);
}

const METRICS = () => {
  const sel = (el) => {
    const parts = [];
    let n = el;
    let d = 0;
    while (n && n.nodeType === 1 && d < 4) {
      let s = n.tagName.toLowerCase();
      if (n.id) { s += '#' + n.id; parts.unshift(s); break; }
      const c = (n.className && typeof n.className === 'string') ? n.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
      if (c) s += '.' + c;
      const p = n.parentElement;
      if (p) { const sib = Array.from(p.children).filter((x) => x.tagName === n.tagName); if (sib.length > 1) s += ':nth-of-type(' + (sib.indexOf(n) + 1) + ')'; }
      parts.unshift(s);
      n = n.parentElement; d++;
    }
    return parts.join(' > ');
  };
  const vis = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const vw = document.documentElement.clientWidth;
  const de = document.documentElement;
  const body = document.body;
  const out = {
    title: document.title,
    href: location.href,
    dpr: window.devicePixelRatio,
    inner: { w: window.innerWidth, h: window.innerHeight },
    clientW: de.clientWidth,
    scroll: { w: de.scrollWidth, h: de.scrollHeight },
    bodyScroll: { w: body ? body.scrollWidth : 0, h: body ? body.scrollHeight : 0 },
    scrollsX: de.scrollWidth > de.clientWidth + 1,
    fonts: document.fonts ? document.fonts.status : 'n/a',
    elements: document.querySelectorAll('*').length,
    overflowX: [], smallTargets: [], truncated: [], brokenImages: [], keyRects: {}
  };
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.right > vw + 1 && out.overflowX.length < 12) {
      out.overflowX.push({ sel: sel(el), right: Math.round(r.right), width: Math.round(r.width) });
    }
  }
  const interactive = 'button,a[href],input,select,textarea,[role="button"],[role="tab"],[tabindex]';
  for (const el of document.querySelectorAll(interactive)) {
    if (!vis(el)) continue;
    const r = el.getBoundingClientRect();
    if (Math.min(r.width, r.height) < 24 && out.smallTargets.length < 12) {
      out.smallTargets.push({ sel: sel(el), w: Math.round(r.width), h: Math.round(r.height), text: (el.textContent || '').trim().slice(0, 30) });
    }
  }
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el)) continue;
    const cs = getComputedStyle(el);
    const hides = cs.overflow === 'hidden' || cs.overflowY === 'hidden' || cs.textOverflow === 'ellipsis';
    if (!hides) continue;
    if (el.scrollHeight > el.clientHeight + 2 && (el.textContent || '').trim().length > 0 && out.truncated.length < 12) {
      out.truncated.push({ sel: sel(el), sh: el.scrollHeight, ch: el.clientHeight });
    }
  }
  for (const img of document.images) {
    if (img.complete && img.naturalWidth === 0 && out.brokenImages.length < 8) {
      out.brokenImages.push({ src: String(img.currentSrc || img.src).slice(0, 120), alt: img.alt || '' });
    }
  }
  for (const [k, s] of [['header', 'header,.topbar,header *'], ['main', 'main'], ['firstCard', '.card, article, li, [role="listitem"]'], ['footer', 'footer']]) {
    const el = document.querySelector(s);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    out.keyRects[k] = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  }
  return out;
};

const slug = (s) => String(s).replace(/[^a-z0-9._-]+/gi, '_').slice(0, 40);

async function autoState(url) {
  try {
    const host = new URL(url).host.replace(/[^a-z0-9.-]+/gi, '_');
    const p = path.resolve(HERE, '.auth', host + '.json');
    await fsp.access(p);
    return p;
  } catch { return null; }
}

function parseCookieHeader(spec, url) {
  const u = new URL(url);
  return String(spec).split(';').map((s) => s.trim()).filter(Boolean).map((kv) => {
    const i = kv.indexOf('=');
    return { name: kv.slice(0, i).trim(), value: kv.slice(i + 1).trim(), domain: u.hostname, path: '/', httpOnly: true, secure: u.protocol === 'https:' };
  });
}
const results = [];

for (const vp of selected) {
  const errors = [];
  const warns = [];
  const pageErrors = [];
  const failedReq = [];
  const httpErr = [];
  const ctxOpts = {
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: DPSCALE,
    colorScheme: COLOR,
    locale: LOCALE,
    reducedMotion: REDUCED
  };
  const statePath = STATE ? (path.isAbsolute(STATE) ? STATE : path.resolve(HERE, STATE)) : await autoState(URL_ARG);
  if (statePath) ctxOpts.storageState = statePath;
  const ctx = await browser.newContext(ctxOpts);
  if (COOKIE_ARG && COOKIE_ARG !== true) await ctx.addCookies(parseCookieHeader(COOKIE_ARG, URL_ARG));
  const page = await ctx.newPage();
  page.on('console', (m) => {
    const t = m.type();
    const rec = { type: t, text: m.text().slice(0, 400) };
    if (t === 'error') errors.push(rec); else if (t === 'warning') warns.push(rec);
  });
  page.on('pageerror', (e) => pageErrors.push({ message: String(e && e.message || e).slice(0, 400) }));
  page.on('requestfailed', (r) => failedReq.push({ url: r.url().slice(0, 200), err: (r.failure() && r.failure().errorText) || '' }));
  page.on('response', (r) => { if (r.status() >= 400) httpErr.push({ url: r.url().slice(0, 200), status: r.status() }); });

  const rec = { name: vp.name, width: vp.width, height: vp.height, stateUsed: statePath || null, files: {}, metrics: null, console: { errors, warns }, pageErrors, failedReq, httpErr };
  const t0 = Date.now();
  try {
    await page.goto(URL_ARG, { waitUntil: 'load', timeout: TIMEOUT });
  } catch (e) {
    rec.gotoError = String(e.message || e).slice(0, 400);
  }
  try { await page.evaluate(() => (document.fonts ? document.fonts.ready.then(() => true) : true)); } catch {}
  try { await page.waitForTimeout(SETTLE); } catch {}
  if (WAIT_FOR) {
    try { await page.waitForSelector(WAIT_FOR, { timeout: TIMEOUT }); }
    catch (e) { rec.waitForError = 'selector not found: ' + WAIT_FOR; }
  }
  try { await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))); } catch {}

  try { rec.metrics = await page.evaluate(METRICS); } catch (e) { rec.metricsError = String(e.message || e).slice(0, 300); }

  const foldPath = path.join(outDir, vp.name + '.fold.png');
  try {
    await page.screenshot({ path: foldPath, fullPage: false, animations: 'disabled' });
    rec.files.fold = foldPath;
  } catch (e) { rec.foldError = String(e.message || e).slice(0, 200); }

  if (FULL) {
    const h = (rec.metrics && rec.metrics.scroll && rec.metrics.scroll.h) || vp.height;
    const w = (rec.metrics && rec.metrics.clientW) || vp.width;
    try {
      if (h <= MAXH) {
        const p = path.join(outDir, vp.name + '.full.png');
        await page.screenshot({ path: p, fullPage: true, animations: 'disabled' });
        rec.files.full = p;
      } else {
        const parts = [];
        const bandH = Math.min(vp.height * 2, Math.floor(MAXH / 2));
        let y = 0, i = 0;
        while (y < h && i < 12) {
          const ph = Math.min(bandH, h - y);
          const p = path.join(outDir, vp.name + '.part' + (i + 1) + '.png');
          await page.screenshot({ path: p, fullPage: true, animations: 'disabled', clip: { x: 0, y, width: w, height: ph } });
          parts.push(p);
          y += ph; i++;
        }
        rec.files.parts = parts;
        rec.fullPageSplit = { total: h, parts: parts.length, bandH };
      }
    } catch (e) { rec.fullError = String(e.message || e).slice(0, 300); }
  }

  for (const c of CLIPS) {
    try {
      const loc = page.locator(c).first();
      const n = await loc.count();
      if (!n) { rec.clipErrors = (rec.clipErrors || []).concat([{ sel: c, error: 'no match' }]); continue; }
      const p = path.join(outDir, vp.name + '.' + slug(c) + '.clip.png');
      await loc.screenshot({ path: p, animations: 'disabled' });
      rec.files['clip:' + c] = p;
    } catch (e) {
      rec.clipErrors = (rec.clipErrors || []).concat([{ sel: c, error: String(e.message || e).slice(0, 200) }]);
    }
  }

  rec.ms = Date.now() - t0;
  await ctx.close();
  results.push(rec);
}

await browser.close();

const meta = {
  ok: true, runId, outDir, url: URL_ARG, at: new Date().toISOString(),
  viewports: results.map((r) => ({
    name: r.name, width: r.width, height: r.height, ms: r.ms,
    files: r.files, metrics: r.metrics, gotoError: r.gotoError, waitForError: r.waitForError,
    metricsError: r.metricsError, foldError: r.foldError, fullError: r.fullError, fullPageSplit: r.fullPageSplit,
    clipErrors: r.clipErrors,
    console: r.console, pageErrors: r.pageErrors, failedReq: r.failedReq, httpErr: r.httpErr
  }))
};
await fsp.writeFile(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8');

const brief = {
  ok: true, runId, outDir,
  viewports: results.map((r) => ({
    name: r.name,
    files: Object.fromEntries(Object.entries(r.files).map(([k, v]) => [k, v])),
    scrollsX: r.metrics ? r.metrics.scrollsX : null,
    scrollW: r.metrics ? r.metrics.scroll.w : null,
    clientW: r.metrics ? r.metrics.clientW : null,
    overflowX: r.metrics ? r.metrics.overflowX.length : null,
    smallTargets: r.metrics ? r.metrics.smallTargets : [],
    truncated: r.metrics ? r.metrics.truncated.length : null,
    consoleErrors: r.console.errors.length,
    pageErrors: r.pageErrors.length,
    failedReq: r.failedReq.length,
    httpErr: r.httpErr.length,
    overflowList: r.metrics ? r.metrics.overflowX.slice(0, 4) : []
  }))
};
console.log(JSON.stringify(brief));
