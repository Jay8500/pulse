import { Component, computed, inject, signal } from '@angular/core';
import { latencyHeatmap, routeBars } from './chart-options';
import { Chart } from './charts';
import { ms } from './format';
import { PulseStore } from './pulse-store';
import { AlertCard } from './widgets';

const KINDS = new Set(['slow-ttfb-db', 'slow-ttfb-node', 'slow-query']);
type SortKey = 'p95' | 'count' | 'errors';

@Component({
  selector: 'np-tab-routes',
  imports: [AlertCard, Chart],
  template: `
    <div class="grid gap-4 xl:grid-cols-2">
      <section class="card min-w-0 p-4 sm:p-5">
        <h2 class="text-lg font-bold">Slowest endpoints</h2>
        <p class="text-sm text-muted">Average time per call, split into your code and the database. Hover for p95.</p>
        <np-chart class="mt-3" [options]="routeChart()" [height]="chartHeight()" label="Slowest endpoints, Node.js versus database time" />
      </section>
      <section class="card min-w-0 p-4 sm:p-5">
        <h2 class="text-lg font-bold">Response time map</h2>
        <p class="text-sm text-muted">Busiest endpoints over the last 2 minutes. Darker = slower.</p>
        <np-chart class="mt-3" [options]="heatmap()" [height]="chartHeight()" label="Average response time per endpoint over time" />
      </section>
    </div>

    <section class="card mt-4 p-4 sm:p-5">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="text-lg font-bold">Slowest endpoints</h2>
          <p class="text-sm text-muted">Grouped by route pattern (<code>/users/:id</code>, not every id). The bar shows Node.js vs database time on average.</p>
        </div>
        <div class="flex gap-1 rounded-full border border-line p-1 text-xs font-semibold" role="group" aria-label="Sort routes">
          @for (s of sorts; track s.key) {
            <button type="button" class="rounded-full px-3 py-1" [class]="sort() === s.key ? 'bg-brand text-white' : 'text-muted hover:text-ink'" (click)="sort.set(s.key)">{{ s.label }}</button>
          }
        </div>
      </div>
      <div class="mt-2 flex flex-wrap gap-4 text-xs font-semibold text-muted">
        <span class="inline-flex items-center gap-1.5"><i class="inline-block size-2.5 rounded-sm bg-node"></i>Node.js time</span>
        <span class="inline-flex items-center gap-1.5"><i class="inline-block size-2.5 rounded-sm bg-db"></i>Database time</span>
      </div>
      <div class="mt-3 overflow-x-auto">
        <table class="w-full min-w-[720px] text-sm whitespace-nowrap">
          <thead class="border-b border-line text-left text-xs text-muted">
            <tr><th class="py-2 pr-3 font-semibold">Endpoint</th><th class="px-3 py-2 text-right font-semibold">Calls</th><th class="px-3 py-2 text-right font-semibold">Average</th>
              <th class="px-3 py-2 text-right font-semibold">p95</th><th class="px-3 py-2 text-right font-semibold">Slowest</th><th class="w-48 px-3 py-2 font-semibold">Node vs DB</th>
              <th class="px-3 py-2 text-right font-semibold">4xx</th><th class="px-3 py-2 text-right font-semibold">5xx</th></tr>
          </thead>
          <tbody>
            @for (r of routes(); track r.method + r.route) {
              <tr class="border-b border-line/60 last:border-0">
                <td class="max-w-72 truncate py-2 pr-3" [title]="r.route"><b class="text-xs">{{ r.method }}</b> {{ r.route }}</td>
                <td class="px-3 py-2 text-right tnum">{{ r.count }}</td>
                <td class="px-3 py-2 text-right tnum">{{ ms(r.avgTtfbMs) }}</td>
                <td class="px-3 py-2 text-right font-semibold tnum" [class.text-bad]="r.p95TtfbMs >= 1000" [class.text-warn]="r.p95TtfbMs >= 300 && r.p95TtfbMs < 1000">{{ ms(r.p95TtfbMs) }}</td>
                <td class="px-3 py-2 text-right tnum text-muted">{{ ms(r.maxTtfbMs) }}</td>
                <td class="px-3 py-2">
                  <span class="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-slate-100" [title]="'Node ' + ms(r.avgNodeMs) + ' · DB ' + ms(r.avgDbMs)">
                    <span class="h-full rounded-l-full bg-node" [style.width.%]="share(r.avgNodeMs, r.avgDbMs)"></span>
                    <span class="h-full rounded-r-full bg-db" [style.width.%]="100 - share(r.avgNodeMs, r.avgDbMs)"></span>
                  </span>
                </td>
                <td class="px-3 py-2 text-right tnum" [class.text-warn]="r.status4xx > 0">{{ r.status4xx }}</td>
                <td class="px-3 py-2 text-right tnum" [class.text-bad]="r.status5xx > 0">{{ r.status5xx }}</td>
              </tr>
            } @empty {
              <tr><td colspan="8" class="py-6 text-center text-muted">No requests yet.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </section>

    <section class="card mt-4 p-4 sm:p-5">
      <h2 class="text-lg font-bold">Database queries</h2>
      <p class="text-sm text-muted">Only queries you wrap with <code>trackPg()</code> or <code>trackQuery()</code>. Values like emails and ids are replaced with <code>?</code> before they are stored.</p>
      <div class="mt-3 overflow-x-auto">
        <table class="w-full min-w-[720px] text-sm whitespace-nowrap">
          <thead class="border-b border-line text-left text-xs text-muted">
            <tr><th class="py-2 pr-3 font-semibold">Query</th><th class="px-3 py-2 text-right font-semibold">Runs</th><th class="px-3 py-2 text-right font-semibold">Average</th>
              <th class="px-3 py-2 text-right font-semibold">Slowest</th><th class="px-3 py-2 text-right font-semibold">Slow</th><th class="px-3 py-2 text-right font-semibold">Errors</th></tr>
          </thead>
          <tbody>
            @for (q of queries(); track q.sql ?? q.label) {
              <tr class="border-b border-line/60 align-top last:border-0">
                <td class="py-2 pr-3"><b class="text-xs">{{ q.label }}</b>@if (q.sql) {<code class="mt-0.5 block max-w-xl truncate font-mono text-xs text-muted" [title]="q.sql">{{ q.sql }}</code>}</td>
                <td class="px-3 py-2 text-right tnum">{{ q.count }}</td>
                <td class="px-3 py-2 text-right tnum">{{ ms(q.avgMs) }}</td>
                <td class="px-3 py-2 text-right font-semibold tnum" [class.text-warn]="q.maxMs >= 100">{{ ms(q.maxMs) }}</td>
                <td class="px-3 py-2 text-right tnum" [class.text-warn]="q.slowCount > 0">{{ q.slowCount }}</td>
                <td class="px-3 py-2 text-right tnum" [class.text-bad]="q.errorCount > 0">{{ q.errorCount }}</td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="py-6 text-center text-muted">No tracked queries yet. Add <code>trackPg(pool)</code> after creating your pg Pool.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </section>

    <section class="mt-4">
      <h2 class="text-lg font-bold">Slow request &amp; query alerts</h2>
      <div class="mt-3 space-y-3">
        @for (a of alerts(); track a.seq) {
          <np-alert [alert]="a" [now]="store.now()" />
        } @empty {
          <div class="card p-6 text-center text-sm text-muted">Nothing slow so far.</div>
        }
      </div>
    </section>
  `,
})
export class TabRoutes {
  protected readonly store = inject(PulseStore);
  protected readonly ms = ms;
  protected readonly sort = signal<SortKey>('p95');
  protected readonly sorts: Array<{ key: SortKey; label: string }> = [
    { key: 'p95', label: 'Slowest' },
    { key: 'count', label: 'Busiest' },
    { key: 'errors', label: 'Most errors' },
  ];

  protected readonly routes = computed(() => {
    const k = this.sort();
    return [...this.store.stats().routes]
      .sort((a, b) => (k === 'p95' ? b.p95TtfbMs - a.p95TtfbMs : k === 'count' ? b.count - a.count : b.status5xx + b.status4xx - (a.status5xx + a.status4xx)))
      .slice(0, 50);
  });
  protected readonly queries = computed(() => [...this.store.stats().queries].sort((a, b) => b.maxMs - a.maxMs).slice(0, 50));
  protected readonly alerts = computed(() => this.store.alerts().filter((a) => KINDS.has(a.kind)).slice(0, 8));

  private readonly topRoutes = computed(() => [...this.store.stats().routes].sort((a, b) => b.p95TtfbMs - a.p95TtfbMs).slice(0, 10));
  protected readonly chartHeight = computed(() => Math.max(220, 60 + this.topRoutes().length * 30));
  protected readonly routeChart = computed(() =>
    routeBars(this.topRoutes().map((r) => ({ label: `${r.method} ${r.route}`, node: r.avgNodeMs, db: r.avgDbMs, p95: r.p95TtfbMs, count: r.count }))),
  );

  /** Busiest 8 routes × 12 ten-second buckets → average response time. Built from the live request log. */
  protected readonly heatmap = computed(() => {
    const BUCKET = 10_000;
    const now = this.store.now();
    const start = Math.floor((now - 120_000) / BUCKET) * BUCKET;
    const recent = this.store.requests().filter((r) => r.ts >= start);
    const counts = new Map<string, number>();
    for (const r of recent) counts.set(`${r.method} ${r.route}`, (counts.get(`${r.method} ${r.route}`) ?? 0) + 1);
    const routes = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k]) => k);
    const buckets: number[] = [];
    for (let t = start; t <= now; t += BUCKET) buckets.push(t);
    const sums = new Map<string, { s: number; n: number }>();
    for (const r of recent) {
      const y = routes.indexOf(`${r.method} ${r.route}`);
      if (y < 0) continue;
      const x = Math.floor((r.ts - start) / BUCKET);
      const k = `${x}:${y}`;
      const c = sums.get(k) ?? { s: 0, n: 0 };
      c.s += r.ttfbMs;
      c.n++;
      sums.set(k, c);
    }
    const cells: Array<[number, number, number]> = [];
    let max = 0;
    for (const [k, c] of sums) {
      const [x, y] = k.split(':').map(Number) as [number, number];
      const avg = Math.round((c.s / c.n) * 10) / 10;
      max = Math.max(max, avg);
      cells.push([x, y, avg]);
    }
    return latencyHeatmap(routes, buckets, cells, max);
  });

  protected share(node: number, db: number): number {
    const t = node + db;
    return t ? Math.round((node / t) * 100) : 100;
  }
}
