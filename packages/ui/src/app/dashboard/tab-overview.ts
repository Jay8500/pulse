import { Component, computed, inject } from '@angular/core';
import { gauge, splitChart, timeChart } from './chart-options';
import { Chart, DB, NODE, PALETTE } from './charts';
import { clock, ms, pct, percentile } from './format';
import { PulseStore } from './pulse-store';
import { AlertCard, Kpi } from './widgets';

const BUCKET_MS = 5000;

@Component({
  selector: 'np-tab-overview',
  imports: [Kpi, Chart, AlertCard],
  template: `
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <np-kpi label="Requests / min" icon="activity" [value]="rpm()" hint="Last 60 seconds" />
      <np-kpi label="p95 response time" icon="timer" [value]="p95()" hint="95% of requests are faster" [tone]="p95Tone()" />
      <np-kpi label="Server errors" icon="warn" [value]="errorRate()" hint="5xx in the last 200 requests" [tone]="errorTone()" />
      <np-kpi label="Time in database" icon="database" [value]="dbShare()" hint="Share of response time" />
    </div>

    <section class="card mt-4 p-4 sm:p-5">
      <h2 class="text-lg font-bold">Health right now</h2>
      <p class="text-sm text-muted">Green is healthy. Each gauge updates every second.</p>
      <div class="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div><np-chart [options]="loopGauge()" [height]="170" label="Event loop delay gauge" /><p class="-mt-3 text-center text-xs font-semibold text-muted">Event loop delay</p></div>
        <div><np-chart [options]="cpuGauge()" [height]="170" label="CPU gauge" /><p class="-mt-3 text-center text-xs font-semibold text-muted">CPU (one core)</p></div>
        <div><np-chart [options]="errorGauge()" [height]="170" label="Server error rate gauge" /><p class="-mt-3 text-center text-xs font-semibold text-muted">Server errors</p></div>
      </div>
    </section>

    <section class="card mt-4 p-4 sm:p-5">
      <h2 class="text-lg font-bold">Where does the time go?</h2>
      <p class="text-sm text-muted">Last {{ splitRows().length }} requests. <b class="text-node">Blue</b> = your code, <b class="text-db">orange</b> = waiting for the database. Hover a bar for details.</p>
      <np-chart class="mt-3" [options]="split()" [height]="250" label="Node.js versus database time for recent requests" />
    </section>

    <section class="card mt-4 p-4 sm:p-5">
      <h2 class="text-lg font-bold">Traffic</h2>
      <p class="text-sm text-muted">Requests and server errors every 5 seconds. Drag on the chart or the slider to zoom.</p>
      <np-chart class="mt-3" [options]="traffic()" [height]="240" label="Requests and errors over time" />
    </section>

    <div class="mt-4 grid gap-4 2xl:grid-cols-2">
      <section>
        <h2 class="text-lg font-bold">Latest alerts</h2>
        <p class="text-sm text-muted">Tap an alert to see why it happens and how to fix it.</p>
        <div class="mt-3 space-y-3">
          @for (a of alerts(); track a.seq; let i = $index) {
            <np-alert [alert]="a" [now]="store.now()" [startOpen]="i === 0" />
          } @empty {
            <div class="card p-6 text-center text-sm text-muted">No alerts. Your API looks healthy. 🎉</div>
          }
        </div>
      </section>

      <section class="min-w-0">
        <h2 class="text-lg font-bold">Recent requests</h2>
        <p class="text-sm text-muted">Newest first. Query strings are never stored.</p>
        <div class="card mt-3 overflow-x-auto">
          <table class="w-full min-w-[620px] text-sm whitespace-nowrap">
            <thead class="border-b border-line text-left text-xs text-muted">
              <tr><th class="px-3 py-2 font-semibold">Time</th><th class="px-3 py-2 font-semibold">Request</th><th class="px-3 py-2 font-semibold">Status</th>
                <th class="px-3 py-2 text-right font-semibold">Total</th><th class="px-3 py-2 text-right font-semibold">Code</th><th class="px-3 py-2 text-right font-semibold">DB</th><th class="px-3 py-2 font-semibold">Client</th></tr>
            </thead>
            <tbody>
              @for (r of recent(); track r.seq) {
                <tr class="border-b border-line/60 last:border-0">
                  <td class="px-3 py-1.5 text-xs text-muted tnum">{{ clock(r.ts) }}</td>
                  <td class="max-w-56 truncate px-3 py-1.5" [title]="r.path"><b class="text-xs">{{ r.method }}</b> {{ r.route }}</td>
                  <td class="px-3 py-1.5 tnum" [class.text-bad]="r.status >= 500" [class.text-warn]="r.status >= 400 && r.status < 500">{{ r.status }}</td>
                  <td class="px-3 py-1.5 text-right font-semibold tnum">{{ ms(r.ttfbMs) }}</td>
                  <td class="px-3 py-1.5 text-right tnum text-muted">{{ ms(r.nodeMs) }}</td>
                  <td class="px-3 py-1.5 text-right tnum text-muted">{{ ms(r.dbMs) }}</td>
                  <td class="max-w-40 truncate px-3 py-1.5 text-xs" [title]="r.client.framework ?? r.client.name">{{ r.client.framework ?? r.client.name }}</td>
                </tr>
              } @empty {
                <tr><td colspan="7" class="px-3 py-6 text-center text-muted">Waiting for the first request…</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `,
})
export class TabOverview {
  protected readonly store = inject(PulseStore);
  protected readonly ms = ms;
  protected readonly clock = clock;

  private readonly last200 = computed(() => this.store.requests().slice(-200));

  protected readonly rpm = computed(() => {
    const since = this.store.now() - 60_000;
    return String(this.store.requests().filter((r) => r.ts >= since).length);
  });
  private readonly p95Value = computed(() => percentile(this.last200().map((r) => r.ttfbMs), 0.95));
  protected readonly p95 = computed(() => ms(this.p95Value()));
  protected readonly p95Tone = computed(() => (this.p95Value() >= 1000 ? 'bad' : this.p95Value() >= 300 ? 'warn' : 'ok'));
  private readonly errorValue = computed(() => {
    const l = this.last200();
    return l.length ? (l.filter((r) => r.status >= 500).length / l.length) * 100 : 0;
  });
  protected readonly errorRate = computed(() => pct(this.errorValue(), 1));
  protected readonly errorTone = computed(() => (this.errorValue() >= 5 ? 'bad' : this.errorValue() >= 1 ? 'warn' : 'ok'));
  protected readonly dbShare = computed(() => {
    const l = this.last200();
    const total = l.reduce((s, r) => s + r.ttfbMs, 0);
    return total ? pct((l.reduce((s, r) => s + r.dbMs, 0) / total) * 100) : '–';
  });

  // ── charts ─────────────────────────────────────────────────────────────
  protected readonly loopGauge = computed(() => gauge(this.store.lastSample()?.loop.lagP99Ms ?? 0, 200, 'ms', 50, 150));
  protected readonly cpuGauge = computed(() => gauge(this.store.lastSample()?.cpuPercent ?? 0, 100, '%', 70, 90));
  protected readonly errorGauge = computed(() => gauge(this.errorValue(), 20, '%', 1, 5));

  protected readonly splitRows = computed(() =>
    this.store.requests().slice(-60).map((r) => ({ label: `${r.method} ${r.route}`, node: r.nodeMs, db: r.dbMs, status: r.status })),
  );
  protected readonly split = computed(() => splitChart(this.splitRows()));

  protected readonly traffic = computed(() => {
    const now = this.store.now();
    const start = Math.floor((now - 180_000) / BUCKET_MS) * BUCKET_MS;
    const total = new Map<number, number>();
    const errors = new Map<number, number>();
    for (let t = start; t <= now; t += BUCKET_MS) {
      total.set(t, 0);
      errors.set(t, 0);
    }
    for (const r of this.store.requests()) {
      const b = Math.floor(r.ts / BUCKET_MS) * BUCKET_MS;
      if (!total.has(b)) continue;
      total.set(b, total.get(b)! + 1);
      if (r.status >= 500) errors.set(b, errors.get(b)! + 1);
    }
    return timeChart(
      [
        { name: 'Requests', color: PALETTE[2]!, data: [...total], area: true },
        { name: 'Server errors (5xx)', color: PALETTE[7]!, data: [...errors] },
      ],
      'count',
      { zoom: true, minMax: 5 },
    );
  });

  protected readonly alerts = computed(() => this.store.alerts().slice(0, 6));
  protected readonly recent = computed(() => this.store.requests().slice(-25).reverse());

  protected readonly nodeColor = NODE;
  protected readonly dbColor = DB;
}
