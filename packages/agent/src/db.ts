import { peekCollector } from './collector.js';
import { beginDb, currentContext, endDb } from './context.js';
import { labelFromSql, sanitizeSql } from './sql.js';
import { now, nsToMs, round1 } from './time.js';

interface QueryTimer {
  end(err?: unknown): void;
}

function errorMessage(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).slice(0, 200);
}

function startQuery(label: string, rawSql: string | undefined): QueryTimer {
  const ctx = currentContext();
  const startNs = now();
  if (ctx) beginDb(ctx);
  let ended = false;
  return {
    end(err?: unknown) {
      if (ended) return;
      ended = true;
      if (ctx) endDb(ctx);
      const collector = peekCollector();
      if (!collector) return; // nodePulse() never called → stay a no-op
      collector.recordQuery({
        label,
        durationMs: round1(nsToMs(now() - startNs)),
        ...(rawSql ? { sql: sanitizeSql(rawSql) } : {}),
        ...(ctx ? { requestId: ctx.id } : {}),
        ...(err ? { error: errorMessage(err) } : {}),
      });
    },
  };
}

export interface TrackQueryOptions {
  /** SQL text, shown (with literals stripped) in the Slow Queries tab. */
  sql?: string;
}

/**
 * Time any database call — Prisma, Mongoose, Knex, Drizzle, Redis, an HTTP API… anything async.
 *
 *   const users = await trackQuery('users.list', () => prisma.user.findMany());
 *
 * The time is added to the current request's `db` Server-Timing and slow calls raise an alert.
 */
export async function trackQuery<T>(
  label: string,
  run: () => PromiseLike<T> | T,
  options: TrackQueryOptions = {},
): Promise<T> {
  const timer = startQuery(label, options.sql);
  try {
    const result = await run();
    timer.end();
    return result;
  } catch (err) {
    timer.end(err ?? new Error('query failed'));
    throw err;
  }
}

// ── node-postgres (pg) ─────────────────────────────────────────────────────

const TRACKED = Symbol.for('@spreadapps/node-pulse:pg');

type AnyFn = (...args: unknown[]) => unknown;
interface Queryable {
  query: AnyFn;
  [TRACKED]?: true;
}
interface PoolLike extends Queryable {
  on(event: 'connect', listener: (client: unknown) => void): unknown;
  totalCount: number;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isQueryable = (v: unknown): v is Queryable => isObject(v) && typeof v['query'] === 'function';
const isPool = (v: Queryable): v is PoolLike =>
  typeof (v as Partial<PoolLike>).on === 'function' && typeof (v as Partial<PoolLike>).totalCount === 'number';

function sqlOf(first: unknown): string | undefined {
  if (typeof first === 'string') return first;
  if (isObject(first) && typeof first['text'] === 'string') return first['text'];
  return undefined;
}

function patchQuery(target: Queryable): void {
  if (target[TRACKED]) return; // never double-wrap
  const original = target.query;
  target.query = function queryWithPulse(this: unknown, ...args: unknown[]): unknown {
    const sql = sqlOf(args[0]);
    const timer = startQuery(`pg: ${labelFromSql(sql)}`, sql);

    // Callback styles: query(text, cb) / query(text, values, cb) / query({ text, callback })
    const lastIndex = args.length - 1;
    const last = args[lastIndex];
    if (typeof last === 'function') {
      args[lastIndex] = function (this: unknown, err: unknown, ...rest: unknown[]) {
        timer.end(err || undefined);
        return (last as AnyFn).call(this, err, ...rest);
      };
    } else if (isObject(args[0]) && typeof args[0]['callback'] === 'function') {
      const cb = args[0]['callback'] as AnyFn;
      args[0] = {
        ...args[0],
        callback(this: unknown, err: unknown, ...rest: unknown[]) {
          timer.end(err || undefined);
          return cb.call(this, err, ...rest);
        },
      };
    }

    let result: unknown;
    try {
      result = original.apply(this, args);
    } catch (err) {
      timer.end(err);
      throw err;
    }
    if (isObject(result) && typeof result['then'] === 'function') {
      // Observe only. The caller still gets the original promise (and its rejection).
      (result as unknown as PromiseLike<unknown>).then(
        () => timer.end(),
        (err: unknown) => timer.end(err ?? new Error('query failed')),
      );
    } else if (isObject(result) && typeof result['once'] === 'function') {
      // Submittable (pg-cursor, pg-query-stream)
      const emitter = result as unknown as { once(e: string, l: (...a: unknown[]) => void): void };
      emitter.once('end', () => timer.end());
      emitter.once('error', (err) => timer.end(err));
    }
    return result;
  };
  target[TRACKED] = true;
}

/**
 * One line to time every node-postgres query:
 *
 *   const pool = trackPg(new Pool());     // or trackPg(client)
 *
 * For a Pool, every client it creates is patched (covers pool.query AND pool.connect() transactions).
 * Call it right after creating the pool, before the first query.
 */
export function trackPg<T extends object>(poolOrClient: T): T {
  if (!isQueryable(poolOrClient)) {
    throw new TypeError('node-pulse: trackPg() expects a pg Pool or Client');
  }
  if (isPool(poolOrClient)) {
    if (!poolOrClient[TRACKED]) {
      poolOrClient.on('connect', (client) => {
        if (isQueryable(client)) patchQuery(client);
      });
      poolOrClient[TRACKED] = true;
    }
  } else {
    patchQuery(poolOrClient);
  }
  return poolOrClient;
}
