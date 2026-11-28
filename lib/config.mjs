// Shared config loader + install discovery.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';

const USER_CONFIG = path.join(os.homedir(), '.ui-loop.json');

async function readJson(p) {
  try {
    return JSON.parse(await fsp.readFile(p, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw new Error('config not readable: ' + p + ' :: ' + e.message);
  }
}

// Repo config.json is the shared baseline; ~/.ui-loop.json is the machine-local
// overlay (per-user paths, credentials-free), so absolute paths never enter the repo.
export async function readConfig(hereDir, overridePath) {
  const flagIdx = process.argv.indexOf('--config');
  const p = overridePath || (flagIdx > -1 ? process.argv[flagIdx + 1] : null) || path.join(hereDir, 'config.json');
  const base = await readJson(p);
  if (!base) throw new Error('config not readable: ' + p);
  const local = await readJson(USER_CONFIG);
  if (!local) return base;
  return { ...base, ...local, browser: { ...(base.browser || {}), ...(local.browser || {}) } };
}

function firstExisting(candidates) {
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return null;
}

// Resolve playwright-core without bundling it: an explicit path wins, then a local
// node_modules install, then whatever the current Node resolution would load.
export function playwrightEntry(cfg, hereDir) {
  const configured = process.env.REA_PLAYWRIGHT_PATH || (cfg.browser && cfg.browser.playwrightPath) || '';
  const candidates = [];
  if (configured) candidates.push(path.isAbsolute(configured) ? configured : path.resolve(hereDir, configured));
  candidates.push(path.join(hereDir, 'node_modules', 'playwright-core', 'index.js'));
  try {
    candidates.push(createRequire(path.join(hereDir, 'resolve-probe.cjs')).resolve('playwright-core'));
  } catch {
    // not installed locally or in any parent node_modules
  }
  for (const dir of (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)) {
    candidates.push(path.join(dir, 'playwright-core', 'index.js'));
  }
  const home = process.env.USERPROFILE || process.env.HOME || '';
  candidates.push(
    process.env.APPDATA && path.join(process.env.APPDATA, 'npm', 'node_modules', 'playwright-core', 'index.js'),
    home && path.join(home, '.npm-global', 'lib', 'node_modules', 'playwright-core', 'index.js'),
    '/usr/local/lib/node_modules/playwright-core/index.js',
    '/usr/lib/node_modules/playwright-core/index.js'
  );
  const hit = firstExisting(candidates);
  if (!hit) {
    throw new Error(
      'playwright-core not found. Run `npm i playwright-core`, or set browser.playwrightPath in config.json (or REA_PLAYWRIGHT_PATH).'
    );
  }
  return 'file:///' + hit.replace(/\\/g, '/').replace(/^\//, '');
}

// An explicit executable always wins; otherwise probe the usual install locations.
// Returning undefined lets Playwright use its own bundled Chromium, if any.
export function browserExecutable(cfg) {
  const configured = process.env.REA_BROWSER_EXECUTABLE || (cfg.browser && cfg.browser.executable) || '';
  if (configured) return configured;
  const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    localAppData && path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge'
  ];
  return firstExisting(candidates) || undefined;
}

export function shotsDir(cfg, hereDir) {
  const raw = (cfg.shots && cfg.shots.outDir) || 'shots';
  return path.isAbsolute(raw) ? raw : path.resolve(hereDir, raw);
}
