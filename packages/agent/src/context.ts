import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { shared } from './state.js';
import { now, nsToMs } from './time.js';

/** Per-request data that follows the request through every await, callback and timer. */
export interface RequestContext {
  readonly id: string;
  readonly startNs: bigint;
  /** Wall-clock ms spent with at least one query in flight (closed spans only). */
  dbMs: number;
  dbCount: number;
  /** Queries currently in flight. */
  dbActive: number;
  /** When `dbActive` went from 0 to 1. */
  dbSpanStartNs: bigint;
}

export const storage: AsyncLocalStorage<RequestContext> = shared(
  'als',
  () => new AsyncLocalStorage<RequestContext>(),
);

// Accept an incoming id only if it is short and plain — never echo arbitrary header content back.
const SAFE_ID = /^[A-Za-z0-9._:-]{8,128}$/;

export function createContext(req: IncomingMessage, header: string): RequestContext {
  const raw = req.headers[header] ?? req.headers['x-correlation-id'];
  const incoming = Array.isArray(raw) ? raw[0] : raw;
  return {
    id: incoming && SAFE_ID.test(incoming) ? incoming : randomUUID(),
    startNs: now(),
    dbMs: 0,
    dbCount: 0,
    dbActive: 0,
    dbSpanStartNs: 0n,
  };
}

export function currentContext(): RequestContext | undefined {
  return storage.getStore();
}

/** The correlation id of the request currently running, e.g. for your logger. `undefined` outside a request. */
export function getCorrelationId(): string | undefined {
  return storage.getStore()?.id;
}

/*
 * DB time is measured as the UNION of query spans, not the sum.
 * Two 40 ms queries run with Promise.all take 40 ms of wall time, not 80 — summing would make
 * "db" bigger than the whole request and "node" negative.
 */
export function beginDb(ctx: RequestContext): void {
  ctx.dbCount++;
  if (ctx.dbActive++ === 0) ctx.dbSpanStartNs = now();
}

export function endDb(ctx: RequestContext): void {
  if (ctx.dbActive > 0 && --ctx.dbActive === 0) ctx.dbMs += nsToMs(now() - ctx.dbSpanStartNs);
}

/** DB wall time up to `atNs`, including a span still open. */
export function dbWallMs(ctx: RequestContext, atNs: bigint): number {
  return ctx.dbMs + (ctx.dbActive > 0 ? nsToMs(atNs - ctx.dbSpanStartNs) : 0);
}
