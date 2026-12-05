import type { AlertKind, Severity } from './types.js';

/** Plain-English diagnosis + a fix you can paste. Every alert the agent raises goes through here. */
export interface Advice {
  kind: AlertKind;
  severity: Severity;
  title: string;
  cause: string;
  fix: string;
}

const ms = (n: number): string => `${Math.round(n)} ms`;

export function eventLoopLagAdvice(
  p99: number,
  max: number,
  utilization: number,
  culprit?: { route: string; nodeMs: number },
): Advice {
  const busy = Math.round(utilization * 100);
  const suspect = culprit
    ? ` Likely culprit: ${culprit.route} spent ${ms(culprit.nodeMs)} of pure Node.js time in this window.`
    : '';
  return {
    kind: 'event-loop-lag',
    severity: max >= 500 ? 'critical' : 'warn',
    title: `Event loop blocked (p99 ${ms(p99)}, max ${ms(max)})`,
    cause:
      `Node.js runs your JavaScript on one thread. Something ran synchronously for up to ${ms(max)}, and every ` +
      `other request (and health check) waited behind it. The loop was busy ${busy}% of the time.${suspect} ` +
      'Common causes: big JSON.parse/stringify, sync crypto (pbkdf2Sync, bcrypt sync), fs.*Sync, heavy loops or regex on large input.',
    fix: `// Move CPU-heavy work off the event loop with a worker thread.
// report-worker.js
const { parentPort, workerData } = require('node:worker_threads');
parentPort.postMessage(buildReport(workerData)); // the heavy function

// route
const { Worker } = require('node:worker_threads');
function runInWorker(file, data) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(file, { workerData: data });
    worker.once('message', resolve);
    worker.once('error', reject);
  });
}
app.post('/report', async (req, res, next) => {
  try { res.json(await runInWorker(require.resolve('./report-worker.js'), req.body)); }
  catch (err) { next(err); }
});

// And swap sync APIs for async ones:
// fs.readFileSync(p)          -> await fs.promises.readFile(p)
// crypto.pbkdf2Sync(...)      -> await util.promisify(crypto.pbkdf2)(...)
// bcrypt.hashSync(pw, 12)     -> await bcrypt.hash(pw, 12)`,
  };
}

export function memoryGrowthAdvice(slopePerMin: number, r2: number, heapUsedMb: number): Advice {
  return {
    kind: 'memory-growth',
    severity: slopePerMin >= 10 ? 'critical' : 'warn',
    title: `Heap growing steadily (+${slopePerMin.toFixed(1)} MB/min)`,
    cause:
      `The JS heap is ${heapUsedMb} MB and has climbed in an almost straight line for 5 minutes (R² ${r2.toFixed(2)}). ` +
      'Garbage collection runs but cannot free it, so something keeps references alive: an unbounded cache/Map, ' +
      'arrays that only grow, event listeners added per request, or timers/closures that are never cleared. ' +
      'Left alone the process will slow down and finally crash with "JavaScript heap out of memory".',
    fix: `// 1) Bound every cache (simple LRU with a Map)
class LruCache {
  constructor(max = 1000) { this.max = max; this.map = new Map(); }
  get(key) {
    if (!this.map.has(key)) return undefined;
    const value = this.map.get(key);
    this.map.delete(key); this.map.set(key, value); // mark as recently used
    return value;
  }
  set(key, value) {
    this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
  }
}

// 2) Never add listeners per request — add once, or remove them
// BAD:  app.use((req, res, next) => { bus.on('price', send); next(); });
// GOOD: const off = () => bus.off('price', send); res.on('close', off);

// 3) Find the leak: take two heap snapshots a few minutes apart and compare in Chrome DevTools
const v8 = require('node:v8');
process.on('SIGUSR2', () => console.log('heap snapshot:', v8.writeHeapSnapshot()));`,
  };
}

export function slowTtfbAdvice(
  route: string,
  ttfbMs: number,
  dbMs: number,
  nodeMs: number,
  dbCount: number,
): Advice {
  const dbShare = ttfbMs > 0 ? dbMs / ttfbMs : 0;
  if (dbShare >= 0.6) {
    return {
      kind: 'slow-ttfb-db',
      severity: ttfbMs >= 2000 ? 'critical' : 'warn',
      title: `${route} slow: ${ms(ttfbMs)}, ${Math.round(dbShare * 100)}% waiting on the database`,
      cause:
        `Of ${ms(ttfbMs)} before the first byte, ${ms(dbMs)} was spent waiting on ${dbCount} database ` +
        `quer${dbCount === 1 ? 'y' : 'ies'} and only ${ms(nodeMs)} in Node.js. Node is not the bottleneck — the queries are. ` +
        'Usual reasons: queries running one after another that could run together, a missing index, or an N+1 loop.',
      fix: `// 1) Independent queries: run them in parallel, not one after another
// BEFORE
const user = await db.query('SELECT * FROM users WHERE id = $1', [id]);
const orders = await db.query('SELECT * FROM orders WHERE user_id = $1', [id]);
// AFTER
const [user, orders] = await Promise.all([
  db.query('SELECT * FROM users WHERE id = $1', [id]),
  db.query('SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [id]),
]);

// 2) N+1: one query with IN / ANY instead of a query per row
const items = await db.query('SELECT * FROM items WHERE order_id = ANY($1)', [orderIds]);

// 3) Index the column you filter on (PostgreSQL, no table lock):
// CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_orders_user_id ON orders (user_id);`,
    };
  }
  return {
    kind: 'slow-ttfb-node',
    severity: ttfbMs >= 2000 ? 'critical' : 'warn',
    title: `${route} slow: ${ms(ttfbMs)}, mostly Node.js processing`,
    cause:
      `Of ${ms(ttfbMs)} before the first byte, ${ms(nodeMs)} was Node.js work and only ${ms(dbMs)} was database. ` +
      'The handler itself is slow: heavy computation, large JSON being built, slow external HTTP calls made in series, ' +
      'or awaiting things that could run in parallel. If queries are not wrapped with trackQuery/trackPg their time also lands here.',
    fix: `// 1) Cache results that don't change per request
const cache = new Map(); // bound it in real code (see LRU fix)
app.get('/stats', async (req, res) => {
  const hit = cache.get('stats');
  if (hit && hit.expires > Date.now()) return res.json(hit.value);
  const value = await computeStats();
  cache.set('stats', { value, expires: Date.now() + 30_000 });
  res.json(value);
});

// 2) Call external APIs in parallel and with a timeout
const [rates, weather] = await Promise.all([
  fetch(RATES_URL, { signal: AbortSignal.timeout(2000) }).then((r) => r.json()),
  fetch(WEATHER_URL, { signal: AbortSignal.timeout(2000) }).then((r) => r.json()),
]);

// 3) Make DB time visible so it is not counted as Node time
const { trackPg } = require('@spreadapps/node-pulse');
trackPg(pool);`,
  };
}

export function slowQueryAdvice(label: string, sql: string | undefined, durationMs: number, threshold: number): Advice {
  return {
    kind: 'slow-query',
    severity: durationMs >= threshold * 10 ? 'critical' : 'warn',
    title: `Slow query: ${label} took ${ms(durationMs)}`,
    cause:
      `This query took ${ms(durationMs)} (limit ${ms(threshold)}). ` +
      (sql ? `Statement: ${sql}. ` : '') +
      'Most slow queries scan the whole table because the WHERE/JOIN/ORDER BY column has no index, ' +
      'or they return far more rows than the page needs.',
    fix: `-- 1) See what the database actually does (PostgreSQL)
EXPLAIN (ANALYZE, BUFFERS) ${sql ?? 'SELECT ...'};
-- "Seq Scan" on a big table = missing index.

-- 2) Add the index for the filtered / sorted columns
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_table_column ON table_name (column_name);

-- 3) Only fetch what you show
SELECT id, name, created_at FROM table_name WHERE ... ORDER BY created_at DESC LIMIT 50;

// 4) In Node, give queries a deadline so one slow query can't pile up connections
const pool = new Pool({ statement_timeout: 5000, query_timeout: 6000 });`,
  };
}
