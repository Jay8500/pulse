import { eventLoopLagAdvice, memoryGrowthAdvice, slowQueryAdvice, slowTtfbAdvice, type Advice } from '@agent/advisor';
import {
  authBurstAdvice,
  authNoRateLimitAdvice,
  corsReflectAdvice,
  missingHeadersAdvice,
  poweredByAdvice,
} from '@agent/security-advice';
import type {
  AlertEvent,
  ClientInfo,
  PulseMessage,
  QueryStats,
  RequestEvent,
  RouteStats,
  SampleEvent,
  SecurityCheck,
} from '@agent/types';
import type { Stats } from './pulse-store';

/**
 * A pretend online shop API running inside this browser tab.
 * It emits exactly the same messages as the real agent, and the alert texts come from the agent's own
 * advisor files — so what you see here is what the npm package shows on your server.
 */

export type Scenario = 'block' | 'leak' | 'slow-query' | 'attack' | 'cors';

interface RouteDef {
  method: string;
  route: string;
  path: () => string;
  weight: number;
  node: [number, number];
  db: [number, number];
  queries: number;
  sql: string;
}

const id = () => Math.floor(Math.random() * 9000 + 100);
const ROUTES: RouteDef[] = [
  { method: 'GET', route: '/api/products', path: () => '/api/products', weight: 30, node: [2, 9], db: [6, 22], queries: 2, sql: 'SELECT id, name, price FROM products WHERE active = ? LIMIT ?' },
  { method: 'GET', route: '/api/products/:id', path: () => `/api/products/${id()}`, weight: 22, node: [1, 5], db: [3, 12], queries: 1, sql: 'SELECT * FROM products WHERE id = $1' },
  { method: 'GET', route: '/api/users/me', path: () => '/api/users/me', weight: 14, node: [1, 4], db: [2, 8], queries: 1, sql: 'SELECT id, name, email FROM users WHERE id = $1' },
  { method: 'POST', route: '/api/orders', path: () => '/api/orders', weight: 8, node: [8, 22], db: [25, 70], queries: 3, sql: 'INSERT INTO orders (user_id, total) VALUES ($1, $2)' },
  { method: 'GET', route: '/api/reports/sales', path: () => '/api/reports/sales', weight: 3, node: [30, 80], db: [120, 320], queries: 6, sql: 'SELECT date_trunc(?, created_at), sum(total) FROM orders GROUP BY ?' },
  { method: 'POST', route: '/api/login', path: () => '/api/login', weight: 5, node: [55, 85], db: [3, 9], queries: 1, sql: 'SELECT id, password_hash FROM users WHERE email = $1' },
  { method: 'GET', route: '/health', path: () => '/health', weight: 10, node: [0.2, 0.8], db: [0, 0], queries: 0, sql: '' },
];
const TOTAL_WEIGHT = ROUTES.reduce((s, r) => s + r.weight, 0);

const CLIENTS: Array<[ClientInfo, number]> = [
  [{ kind: 'browser', name: 'Chrome', framework: 'Angular (ng serve)', origin: 'http://localhost:4200' }, 34],
  [{ kind: 'browser', name: 'Safari', framework: 'React / Next.js (dev)', origin: 'http://localhost:3000' }, 16],
  [{ kind: 'mobile-app', name: 'Android (OkHttp)' }, 18],
  [{ kind: 'mobile-app', name: 'Flutter (Dart)' }, 10],
  [{ kind: 'api-tool', name: 'Postman' }, 8],
  [{ kind: 'server', name: 'Server client' }, 6],
  [{ kind: 'unknown', name: 'No User-Agent' }, 2],
];
const CLIENT_WEIGHT = CLIENTS.reduce((s, [, w]) => s + w, 0);
const IPS = ['127.0.0.1', '10.0.0.21', '10.0.0.37', '10.0.0.52', '192.168.1.14'];

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const r1 = (n: number) => Math.round(n * 10) / 10;

function pickWeighted<T>(items: Array<[T, number]>, total: number): T {
  let r = Math.random() * total;
  for (const [item, w] of items) if ((r -= w) < 0) return item;
  return items[0]![0];
}

interface RouteAgg { def: Pick<RouteDef, 'method' | 'route'>; count: number; s4: number; s5: number; ttfb: number; max: number; db: number; node: number; recent: number[]; last: number }
interface QueryAgg { label: string; sql: string; count: number; slow: number; total: number; max: number; last: number }

export class Sandbox {
  private seq = 0;
  private timers: ReturnType<typeof setInterval>[] = [];
  private heap = 46;
  private sinceGc = 0;
  private leakUntil = 0;
  private leakAlerted = false;
  private pendingBlock = 0;
  private readonly routes = new Map<string, RouteAgg>();
  private readonly queries = new Map<string, QueryAgg>();
  private readonly checks = new Map<SecurityCheck['id'], SecurityCheck>();
  private authFailures = new Map<string, number>();
  private rateLimited = 0;

  constructor(
    private readonly emit: (m: PulseMessage) => void,
    private readonly setStats: (s: Stats) => void,
  ) {}

  start(): void {
    // History so the charts are not empty on first paint: 2 minutes of samples + a few hundred requests.
    const now = Date.now();
    for (let i = 120; i > 0; i--) this.sample(now - i * 1000);
    for (let i = 240; i > 0; i--) this.request(now - i * 500);
    this.setCheck('security-headers', 'Security headers (Helmet)', 'fail', 'Missing: x-content-type-options, x-frame-options, strict-transport-security, content-security-policy.');
    this.setCheck('x-powered-by', 'X-Powered-By hidden', 'warn', 'Sends "X-Powered-By: Express".');
    this.setCheck('cors', 'CORS policy', 'pass', 'Specific origin allowed (http://localhost:4200).');
    this.setCheck('rate-limit', 'Rate limiting', 'warn', 'No RateLimit headers seen yet.');
    this.alert(missingHeadersAdvice(['x-content-type-options', 'x-frame-options', 'strict-transport-security', 'content-security-policy'], 'GET /api/products'), now - 90_000, 'GET /api/products');
    this.alert(poweredByAdvice('Express'), now - 89_000);
    this.publishStats();

    this.timers.push(setInterval(() => {
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) this.request(Date.now());
    }, 300));
    this.timers.push(setInterval(() => this.sample(Date.now()), 1000));
    this.timers.push(setInterval(() => this.publishStats(), 2000));
  }

  stop(): void {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
  }

  trigger(s: Scenario): void {
    const t = Date.now();
    switch (s) {
      case 'block': {
        this.pendingBlock = rand(380, 460);
        const e = this.request(t, { method: 'GET', route: '/api/reports/export', path: '/api/reports/export', node: this.pendingBlock, db: 12, queries: 1 });
        this.alert(slowTtfbAdvice(`${e.method} ${e.route}`, e.ttfbMs, e.dbMs, e.nodeMs, e.dbCount), t, `${e.method} ${e.route}`, e.id);
        break;
      }
      case 'leak':
        this.leakUntil = t + 40_000;
        this.leakAlerted = false;
        break;
      case 'slow-query': {
        const sql = 'SELECT * FROM orders WHERE customer_email = ? ORDER BY created_at DESC';
        const dur = rand(520, 780);
        const e = this.request(t, { method: 'GET', route: '/api/orders/history', path: '/api/orders/history', node: 6, db: dur, queries: 1, sql });
        this.emit({ type: 'query', seq: ++this.seq, ts: t, requestId: e.id, label: 'SELECT orders', sql, durationMs: r1(dur), slow: true });
        this.alert(slowQueryAdvice('SELECT orders', sql, dur, 100), t, undefined, e.id);
        this.alert(slowTtfbAdvice(`${e.method} ${e.route}`, e.ttfbMs, e.dbMs, e.nodeMs, e.dbCount), t + 1, `${e.method} ${e.route}`, e.id);
        break;
      }
      case 'attack': {
        const ip = '203.0.113.45';
        for (let i = 0; i < 30; i++) {
          this.request(t + i * 20, {
            method: 'POST', route: '/api/login', path: '/api/login', node: rand(55, 80), db: rand(3, 6), queries: 1,
            status: 401, ip, client: { kind: 'server', name: 'Server client' },
          });
        }
        this.authFailures.set(ip, (this.authFailures.get(ip) ?? 0) + 30);
        this.alert(authNoRateLimitAdvice('POST /api/login', 30), t + 700, 'POST /api/login');
        this.alert(authBurstAdvice(ip, 30), t + 701, 'POST /api/login');
        this.setCheck('rate-limit', 'Rate limiting', 'fail', 'No limit on: POST /api/login.');
        this.publishStats();
        break;
      }
      case 'cors': {
        const origins = ['https://shop.example', 'https://partner.example', 'https://evil.example'];
        for (const origin of origins) {
          this.request(t, { method: 'GET', route: '/api/users/me', path: '/api/users/me', node: 2, db: 4, queries: 1, client: { kind: 'browser', name: 'Chrome', origin } });
        }
        this.alert(corsReflectAdvice(origins), t + 1, 'GET /api/users/me');
        this.setCheck('cors', 'CORS policy', 'fail', 'Echoes 3 different origins with credentials.');
        this.publishStats();
        break;
      }
    }
  }

  // ── generators ──────────────────────────────────────────────────────────

  private request(
    ts: number,
    o: Partial<{ method: string; route: string; path: string; node: number; db: number; queries: number; status: number; ip: string; client: ClientInfo; sql: string }> = {},
  ): RequestEvent {
    const def = o.route ? undefined : pickWeighted(ROUTES.map((r): [RouteDef, number] => [r, r.weight]), TOTAL_WEIGHT);
    const node = o.node ?? rand(...def!.node);
    const db = o.db ?? (def!.queries ? rand(...def!.db) : 0);
    let status = o.status ?? 200;
    if (o.status === undefined) {
      const roll = Math.random();
      if (def?.route === '/api/login' && roll < 0.15) status = 401;
      else if (roll < 0.01) status = 500;
      else if (roll < 0.03) status = 404;
      else if (def?.method === 'POST') status = 201;
    }
    const ttfb = node + db;
    const e: RequestEvent = {
      type: 'request',
      seq: ++this.seq,
      ts,
      id: crypto.randomUUID(),
      method: o.method ?? def!.method,
      route: o.route ?? def!.route,
      path: o.path ?? def!.path(),
      status,
      ttfbMs: r1(ttfb),
      totalMs: r1(ttfb + rand(0.2, 2)),
      nodeMs: r1(node),
      dbMs: r1(db),
      dbCount: o.queries ?? def!.queries,
      bytes: Math.round(rand(200, 9000)),
      aborted: false,
      client: o.client ?? pickWeighted(CLIENTS, CLIENT_WEIGHT),
      ip: o.ip ?? IPS[Math.floor(Math.random() * IPS.length)]!,
    };
    this.emit(e);
    this.aggregate(e, o.sql ?? def?.sql ?? '');
    return e;
  }

  private sample(ts: number): void {
    const leaking = ts < this.leakUntil;
    this.sinceGc++;
    if (leaking) {
      this.heap += rand(2.4, 3.2); // steady climb, GC cannot free it
    } else if (this.sinceGc > 18 + Math.random() * 6) {
      this.heap = Math.max(44, this.heap - rand(10, 16)); // major GC: saw-tooth drop
      this.sinceGc = 0;
    } else {
      this.heap += rand(0.3, 0.8);
    }
    const blocked = this.pendingBlock;
    this.pendingBlock = 0;
    const lagP99 = blocked ? blocked : rand(0.4, 3.5);
    const s: SampleEvent = {
      type: 'sample',
      seq: ++this.seq,
      ts,
      loop: {
        lagP50Ms: r1(rand(0.1, 0.9)),
        lagP99Ms: r1(lagP99),
        lagMaxMs: r1(blocked ? blocked + rand(2, 10) : lagP99 + rand(0.5, 4)),
        lagMeanMs: r1(rand(0.2, 1.2)),
        utilization: Math.round((blocked ? rand(0.92, 0.99) : rand(0.08, 0.28)) * 1000) / 1000,
      },
      memory: {
        rssMb: r1(this.heap * 1.9 + 38),
        heapUsedMb: r1(this.heap),
        heapTotalMb: r1(this.heap * 1.3 + 8),
        externalMb: r1(rand(2, 4)),
        arrayBuffersMb: r1(rand(0.4, 1.2)),
        gcCount: Math.floor(rand(0, 4)),
        gcPauseMs: r1(rand(0.3, 3)),
        heapGrowthMbPerMin: r1(leaking ? rand(150, 190) : rand(-4, 6)),
        heapGrowthR2: leaking ? 0.97 : Math.round(rand(0.02, 0.4) * 100) / 100,
      },
      cpuPercent: r1(blocked ? rand(95, 100) : rand(4, 22)),
      activeRequests: Math.floor(rand(0, 6)),
    };
    this.emit(s);
    if (blocked) {
      this.alert(eventLoopLagAdvice(s.loop.lagP99Ms, s.loop.lagMaxMs, s.loop.utilization, { route: 'GET /api/reports/export', nodeMs: blocked }), ts);
    }
    // The real agent waits for 5 full minutes of steady growth; the sandbox speeds that up to ~15 s.
    if (leaking && !this.leakAlerted && this.leakUntil - ts < 25_000) {
      this.leakAlerted = true;
      this.alert(memoryGrowthAdvice(s.memory.heapGrowthMbPerMin, s.memory.heapGrowthR2, s.memory.heapUsedMb), ts);
    }
  }

  private alert(a: Advice, ts: number, route?: string, requestId?: string): void {
    const e: AlertEvent = { type: 'alert', seq: ++this.seq, ts, ...a };
    if (route) e.route = route;
    if (requestId) e.requestId = requestId;
    this.emit(e);
  }

  // ── aggregates (same shape as the agent's /api/stats) ───────────────────

  private aggregate(e: RequestEvent, sql: string): void {
    const key = `${e.method} ${e.route}`;
    let r = this.routes.get(key);
    if (!r) {
      r = { def: { method: e.method, route: e.route }, count: 0, s4: 0, s5: 0, ttfb: 0, max: 0, db: 0, node: 0, recent: [], last: 0 };
      this.routes.set(key, r);
    }
    r.count++;
    if (e.status >= 500) r.s5++;
    else if (e.status >= 400) r.s4++;
    r.ttfb += e.ttfbMs;
    r.max = Math.max(r.max, e.ttfbMs);
    r.db += e.dbMs;
    r.node += e.nodeMs;
    r.recent.push(e.ttfbMs);
    if (r.recent.length > 100) r.recent.shift();
    r.last = e.ts;
    if (e.status === 429) this.rateLimited++;

    if (sql && e.dbCount) {
      const label = `pg: ${sql.split(' ')[0]} ${/\b(?:from|into)\s+(\w+)/i.exec(sql)?.[1] ?? ''}`.trim();
      let q = this.queries.get(sql);
      if (!q) {
        q = { label, sql, count: 0, slow: 0, total: 0, max: 0, last: 0 };
        this.queries.set(sql, q);
      }
      const each = e.dbMs / e.dbCount;
      q.count += e.dbCount;
      q.total += e.dbMs;
      q.max = Math.max(q.max, each);
      if (each >= 100) q.slow++;
      q.last = e.ts;
    }
  }

  private setCheck(id: SecurityCheck['id'], title: string, status: SecurityCheck['status'], detail: string): void {
    this.checks.set(id, { id, title, status, detail });
  }

  private publishStats(): void {
    const routes: RouteStats[] = [...this.routes.values()].map((r) => {
      const sorted = [...r.recent].sort((a, b) => a - b);
      return {
        method: r.def.method,
        route: r.def.route,
        count: r.count,
        status4xx: r.s4,
        status5xx: r.s5,
        avgTtfbMs: r1(r.ttfb / r.count),
        p95TtfbMs: r1(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0),
        maxTtfbMs: r1(r.max),
        avgDbMs: r1(r.db / r.count),
        avgNodeMs: r1(r.node / r.count),
        lastSeen: r.last,
      };
    });
    const queries: QueryStats[] = [...this.queries.values()].map((q) => ({
      label: q.label,
      sql: q.sql,
      count: q.count,
      slowCount: q.slow,
      errorCount: 0,
      avgMs: r1(q.total / q.count),
      maxMs: r1(q.max),
      lastSeen: q.last,
    }));
    const authFailures = [...this.authFailures].map(([ip, count]) => ({ ip, count })).sort((a, b) => b.count - a.count);
    this.setStats({
      routes,
      queries,
      security: { checks: [...this.checks.values()], authFailures, rateLimited: this.rateLimited },
    });
  }
}
