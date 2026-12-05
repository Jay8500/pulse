import type { IncomingMessage, ServerResponse } from 'node:http';
import { classifyClient } from './client.js';
import { getCollector, peekCollector, type Collector } from './collector.js';
import { startPulseServer, stopPulseServer } from './server.js';
import { deleteShared } from './state.js';
import { createContext, dbWallMs, storage, type RequestContext } from './context.js';
import { resolveOptions } from './options.js';
import { pathOf, resolveRoute } from './route.js';
import { now, nsToMs, round1 } from './time.js';
import type { SpreadPulseOptions, ResolvedOptions } from './types.js';

export type NextFn = (err?: unknown) => void;
export type PulseMiddleware = (req: IncomingMessage, res: ServerResponse, next?: NextFn) => void;

/**
 * Express / Connect / plain-http middleware.
 *
 *   app.use(spreadPulse());            // first middleware, before routes
 *
 * Per request it only: reads the clock, picks a correlation id, wraps `res.writeHead` once, and runs
 * the rest of the chain inside AsyncLocalStorage. Everything else happens after the response is sent.
 */
export function spreadPulse(options: SpreadPulseOptions = {}): PulseMiddleware {
  const opts = resolveOptions(options);
  if (!opts.enabled) {
    return function spreadPulseDisabled(_req, _res, next) {
      next?.();
    };
  }
  const collector = getCollector(opts);
  collector.start();
  startPulseServer(collector, collector.options); // first call's options win, like the collector

  return function spreadPulseMiddleware(req, res, next) {
    const ctx = createContext(req, opts.correlationHeader);
    if (!res.headersSent) res.setHeader(opts.correlationHeader, ctx.id);
    instrument(req, res, ctx, opts, collector);
    if (next) storage.run(ctx, next);
  };
}

/**
 * Stops sampling, closes the dashboard and forgets all collected data.
 * Use it in tests or graceful shutdown; a later `spreadPulse()` starts fresh.
 */
export async function closePulse(): Promise<void> {
  peekCollector()?.stop();
  deleteShared('collector');
  await stopPulseServer();
}

/** For plain `node:http` servers: `http.createServer(withPulse((req, res) => { ... }))`. */
export function withPulse<Req extends IncomingMessage, Res extends ServerResponse>(
  handler: (req: Req, res: Res) => void,
  options?: SpreadPulseOptions,
): (req: Req, res: Res) => void {
  const middleware = spreadPulse(options);
  return (req, res) => middleware(req, res, () => handler(req, res));
}

function instrument(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: RequestContext,
  opts: ResolvedOptions,
  collector: Collector,
): void {
  collector.requestStarted();
  let ttfbNs: bigint | undefined;
  let route: string | undefined;

  // Every response — res.end(), res.send(), res.json(), streams — goes through writeHead exactly once,
  // right before the status line + headers hit the socket. That moment is the server-side TTFB, and it is
  // the last moment headers can still be changed, so we add Server-Timing here.
  const originalWriteHead = res.writeHead as (...args: unknown[]) => ServerResponse;
  res.writeHead = function writeHeadWithPulse(this: ServerResponse, ...args: unknown[]): ServerResponse {
    if (ttfbNs === undefined) {
      ttfbNs = now();
      route = resolveRoute(req); // Express has matched the route by now
      if (opts.serverTiming) addServerTiming(this, ctx, ttfbNs);
    }
    return originalWriteHead.apply(this, args);
  } as ServerResponse['writeHead'];

  let done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    res.removeListener('finish', finish);
    res.removeListener('close', finish);

    const endNs = now();
    const firstByte = ttfbNs ?? endNs;
    const ttfbMs = nsToMs(firstByte - ctx.startNs);
    const dbMs = Math.min(dbWallMs(ctx, firstByte), ttfbMs);
    const length = Number(res.getHeader('content-length'));
    const ip = req.socket?.remoteAddress;

    const event = collector.requestFinished({
      id: ctx.id,
      method: req.method ?? 'GET',
      route: route ?? resolveRoute(req),
      path: pathOf(req),
      status: res.statusCode,
      ttfbMs: round1(ttfbMs),
      totalMs: round1(nsToMs(endNs - ctx.startNs)),
      nodeMs: round1(ttfbMs - dbMs),
      dbMs: round1(dbMs),
      dbCount: ctx.dbCount,
      ...(Number.isFinite(length) ? { bytes: length } : {}),
      aborted: !res.writableFinished,
      client: classifyClient(req),
      ...(ip ? { ip } : {}),
    });
    if (opts.audit) collector.auditor.inspect(req, res, event);
  };
  // 'finish' = last byte handed to the OS. 'close' also fires when the client disconnects early.
  res.once('finish', finish);
  res.once('close', finish);
}

/** `Server-Timing: node;dur=4.2;desc="Node.js", db;dur=38.1;desc="DB (2 queries)", total;dur=42.3` */
function addServerTiming(res: ServerResponse, ctx: RequestContext, atNs: bigint): void {
  if (res.headersSent) return;
  const total = nsToMs(atNs - ctx.startNs);
  const db = Math.min(dbWallMs(ctx, atNs), total);
  const node = total - db;
  const q = ctx.dbCount === 1 ? 'query' : 'queries';
  const value =
    `node;dur=${node.toFixed(1)};desc="Node.js", ` +
    `db;dur=${db.toFixed(1)};desc="DB (${ctx.dbCount} ${q})", ` +
    `total;dur=${total.toFixed(1)}`;
  const existing = res.getHeader('server-timing');
  res.setHeader('Server-Timing', existing ? `${String(existing)}, ${value}` : value);
}
