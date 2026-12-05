import { createReadStream, promises as fsp } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

/** Angular output names like main-ABCD1234.js are content-hashed → safe to cache forever. */
const HASHED = /[.-][A-Za-z0-9]{8,}\.(?:js|mjs|css|woff2?)$/;

export const UI_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
  "font-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; " +
  "frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

/**
 * Turns a URL path into a file path INSIDE `root`, or null.
 * `/../../etc/passwd`, `/%2e%2e/secret`, `/a%00.js` and Windows `\..\` tricks all return null.
 */
export function safeJoin(root: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null; // malformed %-encoding
  }
  if (decoded.includes('\0')) return null;
  const base = resolve(root);
  const file = resolve(join(base, normalize(decoded)));
  return file === base || file.startsWith(base + sep) ? file : null;
}

async function fileStat(file: string): Promise<import('node:fs').Stats | null> {
  try {
    const s = await fsp.stat(file);
    return s.isFile() ? s : null;
  } catch {
    return null;
  }
}

/** Serves `root` as a single-page app: unknown extension-less paths get index.html. */
export async function serveStatic(req: IncomingMessage, res: ServerResponse, root: string, urlPath: string): Promise<void> {
  let file = safeJoin(root, urlPath === '/' ? '/index.html' : urlPath);
  if (!file) return sendText(res, 400, 'Bad path');
  let stat = await fileStat(file);
  if (!stat && !extname(file)) {
    file = join(resolve(root), 'index.html'); // client-side route like /dashboard
    stat = await fileStat(file);
  }
  if (!stat) return sendText(res, 404, 'Not found');

  const isIndex = file.endsWith(`${sep}index.html`);
  res.writeHead(200, {
    'Content-Type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': HASHED.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache',
    ...(isIndex ? { 'Content-Security-Policy': UI_CSP } : {}),
  });
  if (req.method === 'HEAD') return void res.end();
  // Streamed in 64 KB chunks: never loads a whole file into memory, never blocks the loop.
  const stream = createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

export function sendText(res: ServerResponse, status: number, body: string, headers: Record<string, string> = {}): void {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(json),
    'Cache-Control': 'no-store',
  });
  res.end(json);
}

/**
 * Shown when dist/ui is missing (agent built without the UI, or during development).
 * A tiny live view of the SSE stream so the agent is still useful on its own.
 */
export function fallbackPage(nonce: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Spread Pulse · Spread Apps</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;margin:0;background:#0b1020;color:#e5e7eb}
header{padding:16px 20px;border-bottom:1px solid #1f2937;display:flex;gap:16px;align-items:baseline;flex-wrap:wrap}
h1{font-size:18px;margin:0}small{color:#9ca3af}main{padding:16px 20px;display:grid;gap:16px}
.stats{display:flex;gap:12px;flex-wrap:wrap}.stat{background:#111827;border:1px solid #1f2937;border-radius:8px;padding:10px 14px;min-width:120px}
.stat b{display:block;font-size:20px}.alert{background:#1c1917;border-left:4px solid #f59e0b;border-radius:6px;padding:10px 14px}
.alert.critical{border-color:#ef4444}.alert.info{border-color:#3b82f6}pre{white-space:pre-wrap;background:#030712;padding:10px;border-radius:6px;overflow:auto;font-size:12px}
table{border-collapse:collapse;width:100%;font-size:13px}td,th{text-align:left;padding:4px 8px;border-bottom:1px solid #1f2937}
</style></head><body>
<header><h1>Spread Pulse</h1><small id="status">connecting…</small><small>Full dashboard not built — run <code>npm run build</code> in the spreadpulse repo.</small></header>
<main>
<div class="stats">
<div class="stat"><small>Event loop p99</small><b id="lag">–</b></div>
<div class="stat"><small>Heap used</small><b id="heap">–</b></div>
<div class="stat"><small>CPU</small><b id="cpu">–</b></div>
<div class="stat"><small>Requests seen</small><b id="reqs">0</b></div>
</div>
<section><h2>Alerts</h2><div id="alerts"><small>None yet.</small></div></section>
<section><h2>Recent requests</h2><table><thead><tr><th>Method</th><th>Route</th><th>Status</th><th>TTFB</th><th>Node</th><th>DB</th><th>Client</th></tr></thead><tbody id="rows"></tbody></table></section>
</main>
<script nonce="${nonce}">
const $ = (id) => document.getElementById(id);
let reqs = 0;
function cell(tr, text) { const td = document.createElement('td'); td.textContent = text; tr.appendChild(td); }
function onRequest(e) {
  reqs++; $('reqs').textContent = reqs;
  const tr = document.createElement('tr');
  [e.method, e.route, e.status, e.ttfbMs + ' ms', e.nodeMs + ' ms', e.dbMs + ' ms', e.client.name].forEach((t) => cell(tr, String(t)));
  $('rows').prepend(tr);
  while ($('rows').children.length > 50) $('rows').lastChild.remove();
}
function onAlert(a) {
  if ($('alerts').querySelector('small')) $('alerts').textContent = '';
  const div = document.createElement('div'); div.className = 'alert ' + a.severity;
  const h = document.createElement('b'); h.textContent = a.title;
  const p = document.createElement('p'); p.textContent = a.cause;
  const pre = document.createElement('pre'); pre.textContent = a.fix;
  div.append(h, p, pre); $('alerts').prepend(div);
}
function onSample(s) {
  $('lag').textContent = s.loop.lagP99Ms + ' ms';
  $('heap').textContent = s.memory.heapUsedMb + ' MB';
  $('cpu').textContent = s.cpuPercent + ' %';
}
const es = new EventSource('/sse');
es.onopen = () => { $('status').textContent = 'live'; };
es.onerror = () => { $('status').textContent = 'reconnecting…'; };
es.addEventListener('snapshot', (m) => {
  const snap = JSON.parse(m.data);
  $('status').textContent = 'live · v' + snap.version + ' · ' + snap.process.node;
  snap.events.forEach((e) => (e.type === 'request' ? onRequest(e) : e.type === 'alert' ? onAlert(e) : null));
  const last = snap.samples[snap.samples.length - 1]; if (last) onSample(last);
});
es.addEventListener('request', (m) => onRequest(JSON.parse(m.data)));
es.addEventListener('alert', (m) => onAlert(JSON.parse(m.data)));
es.addEventListener('sample', (m) => onSample(JSON.parse(m.data)));
</script></body></html>`;
}
