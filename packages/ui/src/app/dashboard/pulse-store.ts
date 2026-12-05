import { Injectable, computed, signal } from '@angular/core';
import type {
  AlertEvent,
  PulseEvent,
  PulseMessage,
  PulseSnapshot,
  QueryEvent,
  QueryStats,
  RequestEvent,
  RouteStats,
  SampleEvent,
  SecurityReport,
} from '@agent/types';
import { Sandbox, type Scenario } from './sandbox';

export type Mode = 'connecting' | 'live' | 'reconnecting' | 'sandbox' | 'locked';

export interface Stats {
  routes: RouteStats[];
  queries: QueryStats[];
  security: SecurityReport;
}

export interface AppInfo {
  version: string;
  node: string;
  platform: string;
  pid: number;
  startedAt: number;
  uptimeS: number;
  sandbox: boolean;
}

const MAX_EVENTS = 1000;
const MAX_SAMPLES = 600;
const FLUSH_MS = 500;
const STATS_MS = 5000;

export const EMPTY_SECURITY: SecurityReport = { checks: [], authFailures: [], rateLimited: 0 };

/** Hosts that only ever show the sandbox (the public docs portal). */
const PORTAL_HOSTS = /(^|\.)spreadapps\.in$|\.netlify\.app$/;

/**
 * All dashboard data, as signals.
 * Live: EventSource('/sse') from the agent on :4321. Sandbox: a simulated app running in this tab.
 * Incoming messages are queued and applied twice a second, so a busy API never re-renders the page 100×/s.
 */
@Injectable({ providedIn: 'root' })
export class PulseStore {
  readonly mode = signal<Mode>('connecting');
  readonly events = signal<PulseEvent[]>([]);
  readonly samples = signal<SampleEvent[]>([]);
  readonly stats = signal<Stats>({ routes: [], queries: [], security: EMPTY_SECURITY });
  readonly info = signal<AppInfo | null>(null);
  readonly paused = signal(false);
  /** Ticks every second so "x s ago" labels and rates stay fresh. */
  readonly now = signal(Date.now());

  readonly requests = computed(() => this.events().filter((e): e is RequestEvent => e.type === 'request'));
  readonly alerts = computed(() => this.events().filter((e): e is AlertEvent => e.type === 'alert').reverse());
  readonly slowQueries = computed(() => this.events().filter((e): e is QueryEvent => e.type === 'query').reverse());
  readonly lastSample = computed(() => this.samples().at(-1));
  readonly isSandbox = computed(() => this.mode() === 'sandbox');

  private started = false;
  private source: EventSource | undefined;
  private sandbox: Sandbox | undefined;
  private pending: PulseMessage[] = [];
  private timers: ReturnType<typeof setInterval>[] = [];

  start(forceSandbox = false): void {
    if (this.started) return;
    this.started = true;
    this.events.set([]);
    this.samples.set([]);
    this.pending = [];
    this.mode.set('connecting');
    this.timers.push(setInterval(() => this.flush(), FLUSH_MS));
    this.timers.push(setInterval(() => this.now.set(Date.now()), 1000));
    if (forceSandbox || PORTAL_HOSTS.test(location.hostname)) return this.startSandbox();

    fetch('/api/health', { cache: 'no-store' })
      .then((res) => {
        if (res.status === 401) return this.mode.set('locked');
        const type = res.headers.get('content-type') ?? '';
        if (res.ok && type.includes('application/json')) return this.startLive();
        return this.startSandbox();
      })
      .catch(() => this.startSandbox());
  }

  stop(): void {
    this.source?.close();
    this.sandbox?.stop();
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    this.started = false;
  }

  togglePause(): void {
    this.paused.update((p) => !p);
  }

  trigger(s: Scenario): void {
    this.sandbox?.trigger(s);
  }

  resetSandbox(): void {
    if (!this.sandbox) return;
    this.sandbox.stop();
    this.events.set([]);
    this.samples.set([]);
    this.pending = [];
    this.startSandbox();
  }

  // ── live ────────────────────────────────────────────────────────────────

  private startLive(): void {
    const es = new EventSource('/sse');
    this.source = es;
    es.onopen = () => this.mode.set('live');
    es.onerror = () => this.mode.set(es.readyState === EventSource.CLOSED ? 'locked' : 'reconnecting');
    es.addEventListener('snapshot', (m) => this.applySnapshot(JSON.parse((m as MessageEvent<string>).data) as PulseSnapshot));
    for (const type of ['request', 'query', 'alert', 'sample'] as const) {
      es.addEventListener(type, (m) => this.pending.push(JSON.parse((m as MessageEvent<string>).data) as PulseMessage));
    }
    const refresh = () =>
      fetch('/api/stats', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((s: (Stats & { process: AppInfo }) | null) => {
          if (!s) return;
          this.stats.set({ routes: s.routes, queries: s.queries, security: s.security });
          const info = this.info();
          if (info) this.info.set({ ...info, uptimeS: s.process.uptimeS });
        })
        .catch(() => undefined);
    this.timers.push(setInterval(refresh, STATS_MS));
  }

  private applySnapshot(s: PulseSnapshot): void {
    this.mode.set('live');
    this.events.set(s.events.slice(-MAX_EVENTS));
    this.samples.set(s.samples.slice(-MAX_SAMPLES));
    this.stats.set({ routes: s.routes, queries: s.queries, security: s.security });
    this.info.set({
      version: s.version,
      node: s.process.node,
      platform: `${s.process.platform} ${s.process.arch}`,
      pid: s.process.pid,
      startedAt: s.startedAt,
      uptimeS: s.process.uptimeS,
      sandbox: false,
    });
    this.pending = [];
  }

  // ── sandbox ─────────────────────────────────────────────────────────────

  private startSandbox(): void {
    this.mode.set('sandbox');
    this.sandbox = new Sandbox(
      (m) => this.pending.push(m),
      (s) => this.stats.set(s),
    );
    this.info.set({
      version: '0.2.0',
      node: 'v22.12.0',
      platform: 'linux x64',
      pid: 4242,
      startedAt: Date.now() - 3_600_000,
      uptimeS: 3600,
      sandbox: true,
    });
    this.sandbox.start();
    this.flush();
  }

  // ── batching ────────────────────────────────────────────────────────────

  private flush(): void {
    if (this.paused() || !this.pending.length) {
      if (this.pending.length > 5000) this.pending = this.pending.slice(-5000); // paused for long: keep it bounded
      return;
    }
    const batch = this.pending;
    this.pending = [];
    const events: PulseEvent[] = [];
    const samples: SampleEvent[] = [];
    for (const m of batch) (m.type === 'sample' ? samples : events).push(m as never);
    if (events.length) this.events.update((cur) => cur.concat(events).slice(-MAX_EVENTS));
    if (samples.length) this.samples.update((cur) => cur.concat(samples).slice(-MAX_SAMPLES));
    const info = this.info();
    if (info?.sandbox) this.info.set({ ...info, uptimeS: info.uptimeS + FLUSH_MS / 1000 });
  }
}
