#!/usr/bin/env node
// Single entry point: node run.mjs serve|shot|login|diff|loop|check [args...]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NODE = process.execPath;
const cmd = process.argv[2];
const rest = process.argv.slice(3);

function spawnScript(script, args, inherit = true) {
  return spawn(NODE, [path.join(HERE, script), ...args], { cwd: HERE, stdio: inherit ? 'inherit' : 'pipe' });
}

if (cmd === 'serve') {
  spawnScript('serve.mjs', rest);
} else if (cmd === 'shot') {
  spawnScript('shot.mjs', rest);
} else if (cmd === 'login') {
  spawnScript('login.mjs', rest);
} else if (cmd === 'diff') {
  spawnScript('diff.mjs', rest);
} else if (cmd === 'loop') {
  const srv = spawnScript('serve.mjs', [], false);
  let buf = '';
  srv.stdout.on('data', (d) => {
    const s = d.toString();
    buf += s;
    process.stdout.write(s);
    const m = buf.match(/"url":"([^"]+)"/);
    if (m && !started) { started = true; begin(m[1]); }
  });
  srv.stderr.on('data', (d) => process.stderr.write(d));
  process.on('SIGINT', () => { try { srv.kill(); } catch {} process.exit(0); });
} else if (cmd === 'check') {
  spawnScript('shot.mjs', rest.concat(['--tag', 'check']));
} else {
  console.log('usage: ui serve|shot|login|diff|loop [args]');
  console.log('  serve           static server + SSE hot reload');
  console.log('  shot  [args]    screenshot + metrics (--tag x --viewport mobile --clip "#app" --headed)');
  console.log('  login [args]    sign in once and persist the session (--user u --pass p --need TEXT --headless)');
  console.log('  diff  <a> <b>   pixel comparison (--viewport desktop.full --assert)');
  console.log('  loop            serve, then re-shoot whenever a file changes');
}

let started = false;
let busy = false;
async function begin(url) {
  const { readConfig } = await import('./lib/config.mjs');
  const cfg = await readConfig(HERE);
  const dir = path.resolve(HERE, (cfg.target && cfg.target.serve && cfg.target.serve.dir) || 'demo');
  const shoot = (tag) => new Promise((resolve) => {
    const p = spawnScript('shot.mjs', ['--url', url, '--tag', tag], false);
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('close', () => {
      process.stdout.write(out);
      if (err.trim()) process.stderr.write(err);
      resolve(out);
    });
  });
  const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
  await shoot('loop-' + stamp());
  console.log('[loop] watching ' + dir);
  let t = null;
  fs.watch(dir, { recursive: true }, (_e, f) => {
    if (!f) return;
    const p = String(f).replace(/\\/g, '/');
    if (/(^|\/)(shots|node_modules|\.git)(\/|$)/.test(p)) return;
    clearTimeout(t);
    t = setTimeout(async () => {
      if (busy) return;
      busy = true;
      console.log('[loop] change: ' + p);
      await shoot('loop-' + stamp());
      busy = false;
    }, 500);
  });
}
