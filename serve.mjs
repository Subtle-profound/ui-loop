#!/usr/bin/env node
// Zero-dependency static server + SSE hot reload. Usage: node serve.mjs [--dir demo] [--port 5173] [--config config.json] [--gate user:pass]
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { readConfig } from './lib/config.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const cfg = await readConfig(HERE);

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const ROOT = path.resolve(HERE, arg('dir', (cfg.target && cfg.target.serve && cfg.target.serve.dir) || 'demo'));
const START_PORT = Number(arg('port', (cfg.target && cfg.target.serve && cfg.target.serve.port) || 5173));
const PORT_MAX = Number((cfg.target && cfg.target.serve && cfg.target.serve.portMax) || START_PORT + 10);
const GATE = arg('gate', (cfg.target && cfg.target.serve && cfg.target.serve.gate) || null);

const LOGIN_HTML = [
'<!doctype html>',
'<html lang="en"><head><meta charset="utf-8">',
'<meta name="viewport" content="width=device-width,initial-scale=1">',
'<title>Sign in · ui-loop gate</title>',
'<link rel="icon" href="data:,">',
'<style>',
'*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f6f8;font:14px/1.5 system-ui,"Microsoft YaHei",sans-serif;color:#111}',
'.box{width:min(92vw,360px);background:#fff;border:1px solid #e6e8ec;border-radius:12px;padding:22px;box-shadow:0 8px 24px rgba(16,24,40,.06)}',
'h1{margin:0 0 4px;font-size:18px}p.sub{margin:0 0 16px;color:#6b7280;font-size:12px}',
'label{display:block;font-size:12px;color:#374151;margin:0 0 6px}',
'input{width:100%;height:38px;border:1px solid #d5d9e0;border-radius:8px;padding:0 10px;font:inherit;margin:0 0 12px}',
'button{width:100%;height:38px;border:0;border-radius:8px;background:#2563eb;color:#fff;font:inherit;font-weight:600;cursor:pointer}',
'.err{color:#b91c1c;font-size:12px;margin:0 0 10px;display:none}.err.on{display:block}',
'</style></head><body>',
'<form class="box" method="POST" action="/__login">',
'<h1>Protected page</h1><p class="sub">ui-loop demo: sign in to reach the real UI</p>',
'<p class="err" id="err">Wrong account or password</p>',
'<label for="user">Account</label><input id="user" name="user" autocomplete="username" value="">',
'<label for="pass">Password</label><input id="pass" name="pass" type="password" autocomplete="current-password" value="">',
'<button type="submit" id="go">Sign in</button>',
'</form>',
'<script>if(location.search.indexOf("e=1")>-1)document.getElementById("err").classList.add("on");</script>',
'</body></html>'
].join(String.fromCharCode(10));

function readBody(req, limit) {
  return new Promise((resolve) => {
    let n = 0; const chunks = [];
    req.on('data', (c) => { n += c.length; if (n <= (limit || 65536)) chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => resolve(''));
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.map': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm', '.mp4': 'video/mp4', '.webm': 'video/webm'
};

const LIVE_RELOAD = `<script data-ui-loop="livereload">(()=>{try{const es=new EventSource('/__lr');es.onmessage=e=>{if(e.data==='reload')location.reload()};}catch(_){}})();</script>`;

const clients = new Set();
let watcher = null;
let debounce = null;

function broadcast() {
  for (const res of clients) {
    try { res.write('data: reload\n\n'); } catch { clients.delete(res); }
  }
}

function watchDir() {
  if (watcher || !fs.existsSync(ROOT)) return;
  try {
    watcher = fs.watch(ROOT, { recursive: true }, (_evt, file) => {
      if (!file) return;
      const p = String(file).replace(/\\/g, '/');
      if (/(^|\/)(shots|node_modules|\.git)(\/|$)/.test(p)) return;
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        console.log('[lr] ' + p + ' -> reload');
        broadcast();
      }, 150);
    });
  } catch (e) {
    console.warn('[lr] watch unavailable: ' + e.message);
  }
}

async function statSafe(p) { try { return await fsp.stat(p); } catch { return null; } }

async function handle(req, res) {
  const url = new URL(req.url, 'http://127.0.0.1');
  const pathname = decodeURIComponent(url.pathname);

  if (GATE) {
    const sep = String(GATE).indexOf(':');
    const gu = sep === -1 ? String(GATE) : String(GATE).slice(0, sep);
    const gp = sep === -1 ? '' : String(GATE).slice(sep + 1);
    const token = Buffer.from(gu, 'utf8').toString('base64url') + '.' + crypto.createHash('sha256').update(gu + '|' + gp).digest('hex').slice(0, 32);
    if (pathname === '/__login' && req.method === 'POST') {
      const form = new URLSearchParams(await readBody(req));
      const okLogin = form.get('user') === gu && form.get('pass') === gp;
      res.writeHead(302, okLogin
        ? { 'Set-Cookie': 'ui_loop_auth=' + token + '; Path=/; HttpOnly; SameSite=Lax', Location: '/' }
        : { Location: '/login.html?e=1' });
      res.end();
      return;
    }
    if (pathname === '/login.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : LOGIN_HTML);
      return;
    }
    const jar = String(req.headers.cookie || '').split(';').map((s) => s.trim());
    if (!pathname.startsWith('/__') && jar.indexOf('ui_loop_auth=' + token) === -1) {
      res.writeHead(302, { Location: '/login.html', 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
  }

  if (pathname === '/__lr') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(': connected\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  if (pathname === '/__ping') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, root: ROOT, clients: clients.size }));
    return;
  }

  if (pathname === '/favicon.ico') {
    const fav = path.join(ROOT, 'favicon.ico');
    if (!(await statSafe(fav))) { res.writeHead(204).end(); return; }
  }

  let file = path.resolve(ROOT, '.' + pathname);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end('forbidden'); return; }

  let st = await statSafe(file);
  if (st && st.isDirectory()) { file = path.join(file, 'index.html'); st = await statSafe(file); }
  if (!st && !path.extname(file)) {
    const alt = file + '.html';
    if (await statSafe(alt)) { file = alt; st = await statSafe(alt); }
  }
  if (!st || !st.isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 ' + pathname);
    return;
  }

  const ext = path.extname(file).toLowerCase();
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-store');

  if (ext === '.html' || ext === '.htm') {
    let html = await fsp.readFile(file, 'utf8');
    if (html.indexOf('</body>') > -1) html = html.replace('</body>', LIVE_RELOAD + '</body>');
    else html += LIVE_RELOAD;
    res.writeHead(200, { 'Content-Length': Buffer.byteLength(html) });
    res.end(req.method === 'HEAD' ? undefined : html);
    return;
  }

  res.writeHead(200, { 'Content-Length': st.size });
  if (req.method === 'HEAD') { res.end(); return; }
  fs.createReadStream(file).pipe(res);
}

function makeServer() {
  return http.createServer((req, res) => {
    handle(req, res).catch((e) => { try { res.writeHead(500).end('500 ' + e.message); } catch {} });
  });
}

function tryListen(server, port) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

let port = START_PORT;
let server = null;
while (port <= PORT_MAX) {
  const s = makeServer();
  try { server = await tryListen(s, port); break; }
  catch (e) {
    try { s.close(); } catch {}
    if (e.code !== 'EADDRINUSE') throw e;
    console.log('[server] port ' + port + ' busy, trying ' + (port + 1));
    port++;
  }
}
if (!server) { console.error('[server] no free port in ' + START_PORT + '..' + PORT_MAX); process.exit(1); }

watchDir();
const BASE = 'http://127.0.0.1:' + port;
console.log(JSON.stringify({ ok: true, url: BASE, root: ROOT, liveReload: true }));
console.log('[server] ' + ROOT + ' -> ' + BASE);

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    try { if (watcher) watcher.close(); } catch {}
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 500);
  });
}
