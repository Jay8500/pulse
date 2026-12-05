import { arch, cpus, freemem, loadavg, platform, totalmem } from 'node:os';
import {
  eventLoopLagAdvice,
  memoryGrowthAdvice,
  slowQueryAdvice,
  slowTtfbAdvice,
  type Advice,
} from './advisor.js';
import { SecurityAuditor } from './auditor.js';
import { RingBuffer } from './ring-buffer.js';
import { VERSION } from './version.js';
import { CpuSampler, LoopSampler, MemorySampler } from './samplers.js';
import { peekShared, shared } from './state.js';
import { now, nsToMs, round1, toMb } from './time.js';
import type {
  AlertEvent,
  PulseEvent,
  PulseListener,
  PulseMessage,
  PulseSnapshot,
  QueryEvent,
  QueryStats,
  RequestEvent,
  ResolvedOptions,
  RouteStats,
  SampleEvent,
} from './types.js';

const MAX_ROUTES = 500;
const MAX_QUERIES = 500;
const MAX_ALERT_KEYS = 500;
const ALERT_COOLDOWN_MS = 60_000;
/** Metric samples kept: 10 minutes at the default 1 s interval. */
const SAMPLE_CAPACITY = 600;

interface RouteAgg {
  method: string;
  route: string;
  count: number;
  status4xx: number;
  status5xx: number;
  ttfbTotal: number;
  ttfbMax: number;
  dbTotal: number;
  nodeTotal: number;
  recent: RingBuffer<number>; // last 100 TTFBs for p95
  lastSeen: number;
}

interface QueryAgg {
  label: string;
  sql?: string;
  count: number;
  slowCount: number;
  errorCount: number;
  total: number;
  max: number;
  lastSeen: number;
}

export type RequestInput = Omit<RequestEvent, 'type' | 'seq' | 'ts'>;
export type QueryInput = Omit<QueryEvent, 'type' | 'seq' | 'ts' | 'slow'>;

/**
 * Holds everything the agent measured. One per process (see `getCollector`).
 * All work here is O(1) or O(small bounded n); nothing grows without a cap.
 */
export class Collector {
  readonly startedAt = Date.now();
  readonly events: RingBuffer<PulseEvent>;
  readonly samples = new RingBuffer<SampleEvent>(SAMPLE_CAPACITY);

  private seq = 0;
  private activeRequests = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly listeners = new Set<PulseListener>();
  private readonly routes = new Map<string, RouteAgg>();
  private readonly queries = new Map<string, QueryAgg>();
  private readonly lastAlertAt = new Map<string, number>();
  private readonly loop = new LoopSampler();
  private readonly memory: MemorySampler;
  private readonly cpu = new CpuSampler();
  private readonly cpuCount = cpus().length;
  /** Request with the most Node.js time in the current sample window — the event-loop-lag suspect. */
  private windowTop: { route: string; nodeMs: number } | undefined;

  readonly auditor: SecurityAuditor;

  constructor(readonly options: ResolvedOptions) {
    this.events = new RingBuffer<PulseEvent>(options.bufferSize);
    this.memory = new MemorySampler(options.sampleIntervalMs);
    this.auditor = new SecurityAuditor((advice, key, extra, cooldownMs) => this.raise(advice, key, extra, cooldownMs));
  }

  /** Sequence number of the newest message (0 before anything happened). */
  get latestSeq(): number {
    return this.seq;
  }

  /**
   * Oldest sequence number still held in memory. A client that last saw a seq older than this
   * has missed messages that were overwritten, so it needs a fresh snapshot instead of a replay.
   */
  oldestSeq(): number {
    const e = this.events.toArray()[0]?.seq ?? Infinity;
    const s = this.samples.toArray()[0]?.seq ?? Infinity;
    const oldest = Math.min(e, s);
    return oldest === Infinity ? this.seq + 1 : oldest;
  }

  get running(): boolean {
    return this.timer !== undefined;
  }

  start(): void {
    if (this.timer) return;
    this.loop.enable();
    this.memory.enable();
    const interval = this.options.sampleIntervalMs;
    let lastTick = now();
    this.timer = setInterval(() => {
      // If JS blocked the loop, this callback itself fires late — that lateness is lag too.
      const tick = now();
      const driftMs = nsToMs(tick - lastTick) - interval - this.loop.baselineMs;
      lastTick = tick;
      // Read in the "check" phase, after ALL expired timers ran. After a long block, our JS timer and the
      // histogram's native timer are both overdue; if we read first, reset() would discard the very
      // interval that recorded the block. setImmediate guarantees the histogram tick happens first.
      setImmediate(() => this.sampleNow(driftMs));
    }, interval);
    this.timer.unref(); // never keep the app alive just for sampling
  }

  stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = undefined;
    this.loop.disable();
    this.memory.disable();
  }

  /** Live feed (used by the SSE server). Returns an unsubscribe function. */
  subscribe(listener: PulseListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Everything newer than `seq` — lets a reconnecting SSE client catch up. */
  since(seq: number): PulseMessage[] {
    const out: PulseMessage[] = [];
    for (const e of this.events.toArray()) if (e.seq > seq) out.push(e);
    for (const s of this.samples.toArray()) if (s.seq > seq) out.push(s);
    return out.sort((a, b) => a.seq - b.seq);
  }

  // ── requests ────────────────────────────────────────────────────────────

  requestStarted(): void {
    this.activeRequests++;
  }

  requestFinished(input: RequestInput): RequestEvent {
    this.activeRequests = Math.max(0, this.activeRequests - 1);
    const event: RequestEvent = { type: 'request', seq: ++this.seq, ts: Date.now(), ...input };
    this.events.push(event);
    this.updateRoute(event);
    if (!this.windowTop || event.nodeMs > this.windowTop.nodeMs) {
      this.windowTop = { route: `${event.method} ${event.route}`, nodeMs: event.nodeMs };
    }
    this.publish(event);

    if (!event.aborted && event.ttfbMs >= this.options.slowRequestMs) {
      const key = `${event.method} ${event.route}`;
      this.raise(
        slowTtfbAdvice(key, event.ttfbMs, event.dbMs, event.nodeMs, event.dbCount),
        key,
        { route: key, requestId: event.id },
      );
    }
    return event;
  }

  private updateRoute(e: RequestEvent): void {
    const key = `${e.method} ${e.route}`;
    let agg = this.routes.get(key);
    if (!agg) {
      if (this.routes.size >= MAX_ROUTES) return; // cap: unknown routes past 500 are only in the event log
      agg = {
        method: e.method, route: e.route, count: 0, status4xx: 0, status5xx: 0,
        ttfbTotal: 0, ttfbMax: 0, dbTotal: 0, nodeTotal: 0, recent: new RingBuffer(100), lastSeen: 0,
      };
      this.routes.set(key, agg);
    }
    agg.count++;
    if (e.status >= 500) agg.status5xx++;
    else if (e.status >= 400) agg.status4xx++;
    agg.ttfbTotal += e.ttfbMs;
    agg.ttfbMax = Math.max(agg.ttfbMax, e.ttfbMs);
    agg.dbTotal += e.dbMs;
    agg.nodeTotal += e.nodeMs;
    agg.recent.push(e.ttfbMs);
    agg.lastSeen = e.ts;
  }

  // ── queries ─────────────────────────────────────────────────────────────

  recordQuery(input: QueryInput): void {
    const slow = input.durationMs >= this.options.dbSlowThresholdMs;
    const key = input.sql ?? input.label;
    let agg = this.queries.get(key);
    if (!agg && this.queries.size < MAX_QUERIES) {
      agg = { label: input.label, count: 0, slowCount: 0, errorCount: 0, total: 0, max: 0, lastSeen: 0 };
      if (input.sql) agg.sql = input.sql;
      this.queries.set(key, agg);
    }
    if (agg) {
      agg.count++;
      if (slow) agg.slowCount++;
      if (input.error) agg.errorCount++;
      agg.total += input.durationMs;
      agg.max = Math.max(agg.max, input.durationMs);
      agg.lastSeen = Date.now();
    }

    // Only slow or failed queries go to the event log — fast ones would flush requests out of the buffer.
    if (!slow && !input.error) return;
    const event: QueryEvent = { type: 'query', seq: ++this.seq, ts: Date.now(), slow, ...input };
    this.events.push(event);
    this.publish(event);
    if (slow) {
      this.raise(
        slowQueryAdvice(input.label, input.sql, input.durationMs, this.options.dbSlowThresholdMs),
        key,
        input.requestId ? { requestId: input.requestId } : {},
      );
    }
  }

  // ── sampling ────────────────────────────────────────────────────────────

  /**
   * Take one loop/memory/CPU sample now (normally called by the interval timer).
   * @param driftMs how late the sampling timer fired; the timer passes it, manual calls leave it 0.
   */
  sampleNow(driftMs = 0): SampleEvent {
    const sample: SampleEvent = {
      type: 'sample',
      seq: ++this.seq,
      ts: Date.now(),
      loop: this.loop.read(driftMs),
      memory: this.memory.read(),
      cpuPercent: this.cpu.read(),
      activeRequests: this.activeRequests,
    };
    this.samples.push(sample);
    this.publish(sample);

    const { loop, memory } = sample;
    if (loop.lagP99Ms >= this.options.eventLoopLagMs) {
      this.raise(eventLoopLagAdvice(loop.lagP99Ms, loop.lagMaxMs, loop.utilization, this.windowTop), 'loop');
    }
    if (
      this.memory.windowFull &&
      memory.heapGrowthMbPerMin >= this.options.memoryGrowthMbPerMin &&
      memory.heapGrowthR2 >= 0.8
    ) {
      this.raise(memoryGrowthAdvice(memory.heapGrowthMbPerMin, memory.heapGrowthR2, memory.heapUsedMb), 'heap');
    }
    this.windowTop = undefined;
    return sample;
  }

  // ── alerts ──────────────────────────────────────────────────────────────

  /** Emits an alert unless the same kind+key fired within the cooldown (no alert storms). */
  private raise(
    advice: Advice,
    key: string,
    extra: { route?: string; requestId?: string } = {},
    cooldownMs = ALERT_COOLDOWN_MS,
  ): void {
    const throttleKey = `${advice.kind}|${key}`;
    const t = Date.now();
    const last = this.lastAlertAt.get(throttleKey);
    if (last !== undefined && t - last < cooldownMs) return;
    if (this.lastAlertAt.size >= MAX_ALERT_KEYS) this.lastAlertAt.clear();
    this.lastAlertAt.set(throttleKey, t);
    const alert: AlertEvent = { type: 'alert', seq: ++this.seq, ts: t, ...advice, ...extra };
    this.events.push(alert);
    this.publish(alert);
  }

  private publish(message: PulseMessage): void {
    for (const listener of this.listeners) {
      try {
        listener(message);
      } catch {
        // a broken listener must never break the app
      }
    }
  }

  // ── read side ───────────────────────────────────────────────────────────

  routeStats(): RouteStats[] {
    return [...this.routes.values()].map((r) => {
      const recent = r.recent.toArray().sort((a, b) => a - b);
      const p95 = recent.length ? recent[Math.min(recent.length - 1, Math.floor(recent.length * 0.95))]! : 0;
      return {
        method: r.method,
        route: r.route,
        count: r.count,
        status4xx: r.status4xx,
        status5xx: r.status5xx,
        avgTtfbMs: round1(r.ttfbTotal / r.count),
        p95TtfbMs: round1(p95),
        maxTtfbMs: round1(r.ttfbMax),
        avgDbMs: round1(r.dbTotal / r.count),
        avgNodeMs: round1(r.nodeTotal / r.count),
        lastSeen: r.lastSeen,
      };
    });
  }

  queryStats(): QueryStats[] {
    return [...this.queries.values()].map((q) => {
      const s: QueryStats = {
        label: q.label,
        count: q.count,
        slowCount: q.slowCount,
        errorCount: q.errorCount,
        avgMs: round1(q.total / q.count),
        maxMs: round1(q.max),
        lastSeen: q.lastSeen,
      };
      if (q.sql) s.sql = q.sql;
      return s;
    });
  }

  snapshot(): PulseSnapshot {
    const { secret: _secret, allowIps: _allowIps, uiDir: _uiDir, ...publicOptions } = this.options;
    return {
      version: VERSION,
      security: this.auditor.report(),
      startedAt: this.startedAt,
      process: {
        pid: process.pid,
        node: process.version,
        platform: platform(),
        arch: arch(),
        uptimeS: Math.round(process.uptime()),
      },
      system: { cpus: this.cpuCount, totalMemMb: toMb(totalmem()), freeMemMb: toMb(freemem()), loadAvg: loadavg() },
      options: publicOptions,
      events: this.events.toArray(),
      samples: this.samples.toArray(),
      routes: this.routeStats(),
      queries: this.queryStats(),
    };
  }
}

const KEY = 'collector';

/**
 * The process-wide collector. The first call creates it with `options`;
 * later calls return the same instance (options of later calls are ignored).
 */
export function getCollector(options?: ResolvedOptions): Collector {
  return shared(KEY, () => {
    if (!options) throw new Error('spreadpulse: call spreadPulse() before getCollector()');
    return new Collector(options);
  });
}

/** The collector if `spreadPulse()` has been called, else undefined (DB hooks stay no-ops). */
export function peekCollector(): Collector | undefined {
  return peekShared<Collector>(KEY);
}
