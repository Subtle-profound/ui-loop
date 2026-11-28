#!/usr/bin/env node
// Sign in once and persist the browser session (storageState); later shot/diff runs pick it up automatically.
// Usage: node login.mjs [--url U] [--user u --pass p] [--user-sel S] [--pass-sel S] [--submit-sel S] [--need TEXT] [--headless] [--out FILE]
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig, playwrightEntry, browserExecutable } from './lib/config.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const cfg = await readConfig(HERE);

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  if (v === undefined || v.startsWith('--')) return true;
  return v;
}
const has = (n) => process.argv.includes('--' + n);

const URL_ARG = arg('url', (cfg.target && cfg.target.url) || null);
if (!URL_ARG) { console.error(JSON.stringify({ ok: false, error: 'no url: pass --url or set target.url' })); process.exit(2); }
const USER = arg('user', null);
const PASS = arg('pass', null);
const USER_SEL = arg('user-sel', 'input#user,input[name="user"],input[name="username"],input[type="text"],input[type="email"]');
const PASS_SEL = arg('pass-sel', 'input#pass,input[type="password"]');
const SUBMIT_SEL = arg('submit-sel', 'button#go,button[type="submit"],input[type="submit"]');
const NEED = arg('need', null);
const HEADLESS = has('headless') || process.env.UI_LOOP_HEADLESS === '1';
const TIMEOUT = Number(arg('timeout', 20000));

const host = new URL(URL_ARG).host.replace(/[^a-z0-9.-]+/gi, '_');
const out = path.resolve(HERE, arg('out', '.auth/' + host + '.json'));

const mod = await import(playwrightEntry(cfg, HERE));
const chromium = (mod.default && mod.default.chromium) || mod.chromium;
const browser = await chromium.launch({
  executablePath: browserExecutable(cfg),
  headless: HEADLESS,
  args: (cfg.browser && cfg.browser.args) || ['--no-sandbox', '--disable-gpu']
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN' });
const page = await ctx.newPage();
const log = [];
let ok = true;
try {
  await page.goto(URL_ARG, { waitUntil: 'load', timeout: TIMEOUT });
  log.push('goto ' + page.url());
  if (USER !== null && PASS !== null) {
    await page.locator(USER_SEL).first().fill(String(USER), { timeout: TIMEOUT });
    await page.locator(PASS_SEL).first().fill(String(PASS), { timeout: TIMEOUT });
    log.push('filled credentials');
    await page.locator(SUBMIT_SEL).first().click({ timeout: TIMEOUT });
    log.push('submitted');
    await page.waitForLoadState('load', { timeout: TIMEOUT }).catch(() => {});
  }
  if (NEED) {
    const hit = await page.waitForFunction((t) => document.body && document.body.innerText.indexOf(t) > -1, String(NEED), { timeout: TIMEOUT }).then(() => true).catch(() => false);
    log.push('need ' + (hit ? 'matched' : 'timeout') + ': ' + NEED);
    if (!hit) ok = false;
  }
  if (!HEADLESS) {
    process.stdout.write(String.fromCharCode(10) + '[login] Browser is open. Finish signing in, then press Enter here to save the session...' + String.fromCharCode(10));
    await new Promise((r) => process.stdin.once('data', r));
  } else {
    await page.waitForTimeout(600);
  }
  await fsp.mkdir(path.dirname(out), { recursive: true });
  await ctx.storageState({ path: out });
  const st = JSON.parse(await fsp.readFile(out, 'utf8'));
  const names = (st.cookies || []).map((c) => c.name);
  console.log(JSON.stringify({ ok, url: page.url(), out, cookies: names.length, cookieNames: names, origins: (st.origins || []).length, log }, null, 2));
} catch (e) {
  console.log(JSON.stringify({ ok: false, error: String(e && e.message || e).slice(0, 400), log }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}