import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { checkAuth, FailureLimiter, sessionCookie } from './auth.js';
import type { Collector } from './collector.js';
import { moduleDir } from './module-dir.js';
import { isIpAllowed, isLocalHostHeader, normalizeIp } from './net.js';
import { SseHub } from './sse.js';
import { deleteShared, peekShared, shared } from './state.js';
import { fallbackPage, sendJson, sendText, serveStatic } from './static.js';
import type { ResolvedOptions } from './types.js';
import { VERSION } from './version.js';

export interface DashboardInfo {
  url: string;
  port: number;
  host: string;
}

interface ServerState {
  server: Server;
  hub: SseHub;
  ready: Promise<DashboardInfo | undefined>;
}

const BASE_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

const log = (opts: ResolvedOptions, msg: string): void => {
  if (!opts.silent) console.log(`[spreadpulse] ${msg}`);
};

/** Starts the dashboard server once per process. Safe to call many times. */
export function startPulseServer(collector: Collector, opts: ResolvedOptions): void {
  if (opts.port === false) return;
  const port = opts.port;
  shared<ServerState>('server', () => createPulseServer(collector, opts, port));
}

function createPulseServer(collector: Collector, opts: ResolvedOptions, port: number): ServerState {
  const uiDir = opts.uiDir ?? join(moduleDir, '..', 'ui');
  const hasUi = existsSync(join(uiDir, 'index.html')); // once at startup, never per request
  const failures = new FailureLimiter();
  const hub = new SseHub(collector, () => collector.snapshot());

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    for (const [k, v] of Object.entries(BASE_HEADERS)) res.setHeader(k, v);
    const ip = normalizeIp(req.socket.remoteAddress);

    // 1) Network guard: the socket's real address. X-Forwarded-For is ignored on purpose (anyone can send it).
    if (!isIpAllowed(ip, opts.allowIps)) return sendText(res, 403, 'Forbidden: this IP is not in allowIps');
    // 2) DNS-rebinding guard (only matters without a secret).
    if (!opts.secret && !isLocalHostHeader(req.headers.host)) return sendText(res, 403, 'Forbidden: unexpected Host header');
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendText(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });

    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = url.pathname;

    // 3) Token guard
    if (failures.blocked(ip)) return sendText(res, 429, 'Too many wrong tokens. Wait a minute.', { 'Retry-After': '60' });
    const auth = checkAuth(req, url, opts.secret);
    if (auth === 'denied') {
      failures.fail(ip);
      return sendText(res, 401, 'Unauthorized: open the dashboard with ?token=<your secret>', {
        'WWW-Authenticate': 'Bearer realm="spreadpulse"',
      });
    }
    if (auth === 'login' && opts.secret) {
      res.setHeader('Set-Cookie', sessionCookie(opts.secret));
      if (!path.startsWith('/api/') && path !== '/sse') {
        url.searchParams.delete('token'); // keep the secret out of history, bookmarks and screenshots
        return sendText(res, 302, 'Signed in', { Location: url.pathname + url.search });
      }
    }

    // 4) Routes
    if (path === '/sse') {
      const header = req.headers['last-event-id'] ?? url.searchParams.get('lastEventId') ?? undefined;
      const last = header === undefined ? undefined : Number(header);
      return hub.handle(req, res, last !== undefined && Number.isInteger(last) && last >= 0 ? last : undefined);
    }
    if (path === '/api/health') return sendJson(res, 200, { ok: true, version: VERSION, clients: hub.size });
    if (path === '/api/snapshot') return sendJson(res, 200, collector.snapshot());
    if (path === '/api/stats') {
      // Aggregates only (no event log) — the dashboard polls this every few seconds.
      return sendJson(res, 200, {
        version: VERSION,
        routes: collector.routeStats(),
        queries: collector.queryStats(),
        security: collector.auditor.report(),
        process: { pid: process.pid, node: process.version, uptimeS: Math.round(process.uptime()) },
      });
    }
    if (path.startsWith('/api/')) return sendJson(res, 404, { error: 'Not found' });

    if (hasUi) {
      // On the agent the dashboard IS the app — the docs landing page lives on pulse.spreadapps.in.
      if (path === '/') return sendText(res, 302, 'Dashboard', { Location: '/dashboard' + url.search });
      return serveStatic(req, res, uiDir, path);
    }
    if (path === '/' || path === '/dashboard') {
      const nonce = randomBytes(16).toString('base64');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'`,
      });
      return void res.end(fallbackPage(nonce));
    }
    return sendText(res, 404, 'Not found');
  };

  const server = createServer((req, res) => {
    handle(req, res).catch(() => {
      if (!res.headersSent) sendText(res, 500, 'Internal error');
      else res.destroy();
    });
  });
  server.on('clientError', (_err, socket) => socket.destroy());
  server.headersTimeout = 10_000;
  server.requestTimeout = 0; // SSE responses are long-lived on purpose
  server.keepAliveTimeout = 5_000;

  const ready = new Promise<DashboardInfo | undefined>((resolveReady) => {
    server.once('listening', () => {
      const addr = server.address() as AddressInfo;
      const shownHost = opts.host === '0.0.0.0' || opts.host === '::' ? 'localhost' : opts.host;
      const info: DashboardInfo = { host: opts.host, port: addr.port, url: `http://${shownHost.includes(':') ? `[${shownHost}]` : shownHost}:${addr.port}/dashboard` };
      log(opts, `dashboard → ${info.url}${opts.secret ? '?token=<secret>' : ''}${hasUi ? '' : ' (basic view: UI not built)'}`);
      resolveReady(info);
    });
    server.once('error', (err: NodeJS.ErrnoException) => {
      // Never crash the host app because of the dashboard. Common case: several workers / a restart overlap.
      const why = err.code === 'EADDRINUSE' ? `port ${port} is already in use` : err.message;
      log(opts, `dashboard not started: ${why}. Metrics are still collected. Set { port: <other> } or { port: false }.`);
      resolveReady(undefined);
    });
  });

  server.listen(port, opts.host);
  server.unref(); // the dashboard alone never keeps the process alive
  return { server, hub, ready };
}

/** Resolves with the dashboard address once listening (undefined when disabled or the port was busy). */
export function dashboardReady(): Promise<DashboardInfo | undefined> {
  return peekShared<ServerState>('server')?.ready ?? Promise.resolve(undefined);
}

/** Closes the dashboard server and live connections. Metrics collection is stopped by `closePulse()`. */
export function stopPulseServer(): Promise<void> {
  const state = peekShared<ServerState>('server');
  if (!state) return Promise.resolve();
  deleteShared('server');
  state.hub.close();
  return new Promise((resolveClose) => {
    state.server.close(() => resolveClose());
    state.server.closeAllConnections?.();
  });
}
