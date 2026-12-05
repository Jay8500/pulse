import type { IncomingMessage } from 'node:http';

/** Express adds these to the request; plain `http` does not. */
type MaybeExpressRequest = IncomingMessage & {
  route?: { path?: unknown };
  baseUrl?: string;
  originalUrl?: string;
};

/** Path without the query string (query strings often carry tokens/emails — never stored). */
export function pathOf(req: IncomingMessage): string {
  const r = req as MaybeExpressRequest;
  const url = r.originalUrl ?? r.url ?? '/';
  const q = url.indexOf('?');
  return (q === -1 ? url : url.slice(0, q)).slice(0, 300) || '/';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC = /^\d+$/;
const OBJECT_ID = /^[0-9a-f]{24}$/i;

/** `/users/42/orders/9f1c…` → `/users/:id/orders/:uuid`, so stats group by endpoint, not by URL. */
export function normalizePath(path: string): string {
  return path
    .split('/')
    .map((seg) => {
      if (!seg) return seg;
      if (NUMERIC.test(seg) || OBJECT_ID.test(seg)) return ':id';
      if (UUID.test(seg)) return ':uuid';
      if (seg.length > 32) return ':token';
      return seg;
    })
    .join('/');
}

/** Route pattern: Express's matched route when available, else the normalized path. */
export function resolveRoute(req: IncomingMessage): string {
  const r = req as MaybeExpressRequest;
  const pattern = r.route?.path;
  if (typeof pattern === 'string') return (r.baseUrl ?? '') + pattern || '/';
  return normalizePath(pathOf(req));
}
