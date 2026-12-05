/** Options accepted by `nodePulse(options)`. Every field is optional. */
export interface NodePulseOptions {
  /** Port of the local dashboard + SSE server (Phase 2). Default `4321`. */
  port?: number;
  /** A DB query slower than this is reported as slow. Default `100` ms. */
  dbSlowThresholdMs?: number;
  /** A request whose time-to-first-byte is above this raises an alert. Default `500` ms. */
  slowRequestMs?: number;
  /** Event-loop p99 lag above this raises an alert. Default `50` ms. */
  eventLoopLagMs?: number;
  /** Steady heap growth above this (MB per minute, over 5 minutes) raises a leak alert. Default `2`. */
  memoryGrowthMbPerMin?: number;
  /** Token required to open the dashboard / SSE stream (Phase 2). */
  secret?: string;
  /** IPs allowed to open the dashboard (Phase 2). Default: loopback only. */
  allowIps?: string[];
  /** How many events (requests, slow queries, alerts) the ring buffer keeps. Default `1000`. */
  bufferSize?: number;
  /** How often event loop / memory / CPU are sampled. Default `1000` ms (min 250). */
  sampleIntervalMs?: number;
  /** Add the W3C `Server-Timing` header to responses. Default `true`. */
  serverTiming?: boolean;
  /** Header used to read/echo the correlation id. Default `x-request-id`. */
  correlationHeader?: string;
  /** `false` turns the agent into a no-op. Default `true` unless env `NODE_PULSE=off`. */
  enabled?: boolean;
}

export interface ResolvedOptions {
  port: number;
  dbSlowThresholdMs: number;
  slowRequestMs: number;
  eventLoopLagMs: number;
  memoryGrowthMbPerMin: number;
  secret: string | undefined;
  allowIps: string[];
  bufferSize: number;
  sampleIntervalMs: number;
  serverTiming: boolean;
  correlationHeader: string;
  enabled: boolean;
}

export type ClientKind = 'browser' | 'mobile-app' | 'api-tool' | 'server' | 'bot' | 'unknown';

/** Who called the API, guessed from Origin + User-Agent (+ optional `x-client-app` header). */
export interface ClientInfo {
  kind: ClientKind;
  /** e.g. "Chrome", "Postman", "Android (OkHttp)". */
  name: string;
  /** Frontend hint, e.g. "Angular (ng serve)". Heuristic — browsers don't announce their framework. */
  framework?: string;
  origin?: string;
}

interface EventBase {
  /** Monotonic sequence number — used by SSE `Last-Event-ID` to resume. */
  seq: number;
  /** Epoch milliseconds. */
  ts: number;
}

export interface RequestEvent extends EventBase {
  type: 'request';
  /** Correlation id. */
  id: string;
  method: string;
  /** Route pattern, e.g. `/users/:id`. */
  route: string;
  /** Path without query string. */
  path: string;
  status: number;
  /** Time to first byte (headers written). */
  ttfbMs: number;
  /** Until the response finished (or the socket closed). */
  totalMs: number;
  /** TTFB minus DB time. */
  nodeMs: number;
  /** Wall-clock time waiting on the DB before the first byte (parallel queries are not double-counted). */
  dbMs: number;
  dbCount: number;
  bytes?: number;
  /** Client closed the connection before the response finished. */
  aborted: boolean;
  client: ClientInfo;
  ip?: string;
}

export interface QueryEvent extends EventBase {
  type: 'query';
  requestId?: string;
  label: string;
  /** SQL with literals replaced by `?`. */
  sql?: string;
  durationMs: number;
  slow: boolean;
  error?: string;
}

export type AlertKind =
  | 'event-loop-lag'
  | 'memory-growth'
  | 'slow-ttfb-db'
  | 'slow-ttfb-node'
  | 'slow-query';

export type Severity = 'info' | 'warn' | 'critical';

export interface AlertEvent extends EventBase {
  type: 'alert';
  kind: AlertKind;
  severity: Severity;
  title: string;
  /** Plain-English root cause, with the measured numbers. */
  cause: string;
  /** Copy-pasteable Node.js fix. */
  fix: string;
  route?: string;
  requestId?: string;
}

export interface LoopStats {
  /** Extra delay the event loop added on top of a timer, in ms. 0 = healthy. */
  lagP50Ms: number;
  lagP99Ms: number;
  lagMaxMs: number;
  lagMeanMs: number;
  /** 0..1 — share of the time the loop was busy running JS (not idle waiting for I/O). */
  utilization: number;
}

export interface MemoryStats {
  rssMb: number;
  heapUsedMb: number;
  heapTotalMb: number;
  externalMb: number;
  arrayBuffersMb: number;
  /** Garbage collections since the previous sample, and their total pause time. */
  gcCount: number;
  gcPauseMs: number;
  /** Linear-regression slope of heapUsed over the last 5 minutes. */
  heapGrowthMbPerMin: number;
  /** 0..1 — how straight that growth line is (1 = perfectly steady growth, typical of a leak). */
  heapGrowthR2: number;
}

export interface SampleEvent extends EventBase {
  type: 'sample';
  loop: LoopStats;
  memory: MemoryStats;
  /** Process CPU (user + system) as % of one core since the last sample. */
  cpuPercent: number;
  activeRequests: number;
}

export type PulseEvent = RequestEvent | QueryEvent | AlertEvent;
export type PulseMessage = PulseEvent | SampleEvent;
export type PulseListener = (message: PulseMessage) => void;

export interface RouteStats {
  method: string;
  route: string;
  count: number;
  status4xx: number;
  status5xx: number;
  avgTtfbMs: number;
  p95TtfbMs: number;
  maxTtfbMs: number;
  avgDbMs: number;
  avgNodeMs: number;
  lastSeen: number;
}

export interface QueryStats {
  label: string;
  sql?: string;
  count: number;
  slowCount: number;
  errorCount: number;
  avgMs: number;
  maxMs: number;
  lastSeen: number;
}

export interface PulseSnapshot {
  startedAt: number;
  process: { pid: number; node: string; platform: string; arch: string; uptimeS: number };
  system: { cpus: number; totalMemMb: number; freeMemMb: number; loadAvg: number[] };
  options: Omit<ResolvedOptions, 'secret' | 'allowIps'>;
  events: PulseEvent[];
  samples: SampleEvent[];
  routes: RouteStats[];
  queries: QueryStats[];
}
