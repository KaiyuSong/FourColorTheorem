'use strict';
// Four Color Theorem V2 — standalone launcher (Node single executable application).
// Serves the embedded game from 127.0.0.1 and opens it in an app-style browser window.
// Exits automatically when the game window is closed.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const PORT = 51730; // fixed so saves (localStorage is per-origin) persist between launches
const PING = '/__fct_v2_ping';
const BEAT = '/__fct_v2_beat';
const DATA_DIR = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'FourColorTheoremV2');
const LOG = path.join(DATA_DIR, 'launcher.log');

fs.mkdirSync(DATA_DIR, { recursive: true });
function log(...a) {
  try { fs.appendFileSync(LOG, new Date().toISOString() + ' ' + a.join(' ') + '\n'); } catch {}
}

// ---------- assets ----------
let getAsset;
try {
  const sea = require('node:sea');
  if (sea.isSea()) getAsset = (k) => Buffer.from(sea.getRawAsset(k));
} catch {}
if (!getAsset) {
  // dev fallback: node packaging/launcher.cjs  (serves ../dist)
  const root = path.join(__dirname, '..', 'dist');
  getAsset = (k) => fs.readFileSync(path.join(root, k));
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff2': 'font/woff2',
};

// Heartbeat: the page pings every 2 s; if it goes silent the launcher quits.
const BYE = '/__fct_v2_bye';
const HEARTBEAT_JS = `<script>(function(){function b(){fetch('${BEAT}',{cache:'no-store'}).catch(function(){})}b();setInterval(b,2000);addEventListener('pagehide',function(e){if(!e.persisted&&navigator.sendBeacon)navigator.sendBeacon('${BYE}')});})();</script>`;
let byeTimer = null;

let lastBeat = Date.now();
let everBeat = false;

function serve(req, res) {
  const url = new URL(req.url, 'http://x');
  let p = decodeURIComponent(url.pathname);
  if (p === PING) { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('fct-v2'); }
  if (p === BEAT) {
    lastBeat = Date.now(); everBeat = true;
    if (byeTimer) { clearTimeout(byeTimer); byeTimer = null; }
    res.writeHead(204); return res.end();
  }
  if (p === BYE) {
    // Window closed (or reloaded). A reload sends a new beat within ~1 s and cancels this.
    if (byeTimer) clearTimeout(byeTimer);
    byeTimer = setTimeout(() => { log('window closed, exiting'); process.exit(0); }, 4000);
    res.writeHead(204); return res.end();
  }
  if (p === '/' || p === '') p = '/index.html';
  const key = path.posix.normalize(p).replace(/^\/+/, '');
  if (key.startsWith('..')) { res.writeHead(403); return res.end(); }
  let body;
  try { body = getAsset(key); } catch { res.writeHead(404); return res.end('not found'); }
  const ext = path.extname(key).toLowerCase();
  if (key === 'index.html') body = Buffer.from(body.toString('utf8').replace('</body>', HEARTBEAT_JS + '</body>'));
  res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'no-cache' });
  res.end(body);
}

// ---------- browser ----------
function findBrowser() {
  const pf = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
  const rel = [
    ['Microsoft', 'Edge', 'Application', 'msedge.exe'],
    ['Google', 'Chrome', 'Application', 'chrome.exe'],
  ];
  for (const r of rel) for (const base of pf) {
    const f = path.join(base, ...r);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

function openWindow(url) {
  if (process.env.FCT_NO_BROWSER === '1') { log('FCT_NO_BROWSER set, not opening', url); return; }
  const exe = findBrowser();
  if (exe) {
    const profile = path.join(DATA_DIR, 'browser-profile');
    const args = [
      `--app=${url}`, `--user-data-dir=${profile}`, '--window-size=1280,880',
      '--no-first-run', '--no-default-browser-check', '--disable-features=Translate',
      '--autoplay-policy=no-user-gesture-required',
    ];
    log('open app window', exe);
    const child = spawn(exe, args, { detached: false, stdio: 'ignore', windowsHide: false });
    child.on('error', (e) => { log('browser error', e.message); fallbackOpen(url); });
    return;
  }
  fallbackOpen(url);
}

function fallbackOpen(url) {
  log('fallback default browser');
  spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', windowsHide: true, detached: true }).unref();
}

// ---------- main ----------
const url = `http://127.0.0.1:${PORT}/`;
const server = http.createServer(serve);

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    // Another copy is already running? Then just open another window onto it.
    http.get(`http://127.0.0.1:${PORT}${PING}`, (r) => {
      let s = ''; r.on('data', (d) => (s += d)); r.on('end', () => {
        if (s === 'fct-v2') { log('already running, reopening'); openWindow(url); setTimeout(() => process.exit(0), 3000); }
        else { log('port busy by another program'); startOnRandomPort(); }
      });
    }).on('error', () => startOnRandomPort());
    return;
  }
  log('server error', err.stack || err.message);
  process.exit(1);
});

function startOnRandomPort() {
  const s2 = http.createServer(serve);
  s2.listen(0, '127.0.0.1', () => {
    const u = `http://127.0.0.1:${s2.address().port}/`;
    log('listening (random port, saves may not persist)', u);
    openWindow(u);
    watchdog();
  });
}

function watchdog() {
  setInterval(() => {
    const silent = Date.now() - lastBeat;
    // 90 s grace before the first heartbeat; afterwards 75 s of silence (minimised windows
    // may throttle timers to ~1/min) means the window is gone.
    if ((everBeat && silent > 75000) || (!everBeat && silent > 90000)) {
      log('no heartbeat, exiting');
      process.exit(0);
    }
  }, 1000);
}

server.listen(PORT, '127.0.0.1', () => {
  log('listening', url);
  openWindow(url);
  watchdog();
});
