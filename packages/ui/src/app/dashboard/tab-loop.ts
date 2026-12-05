import { Component, computed, inject } from '@angular/core';
import { LineChart, type Series } from './charts';
import { mb, ms, pct } from './format';
import { PulseStore } from './pulse-store';
import { AlertCard, Kpi } from './widgets';

const LOOP_KINDS = new Set(['event-loop-lag', 'memory-growth']);

@Component({
  selector: 'np-tab-loop',
  imports: [Kpi, LineChart, AlertCard],
  template: `
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <np-kpi label="Event loop delay (p99)" icon="gauge" [value]="ms(last()?.loop?.lagP99Ms)" hint="0 ms = nothing is blocking" [tone]="lagTone()" />
      <np-kpi label="Event loop busy" icon="cpu" [value]="pct((last()?.loop?.utilization ?? 0) * 100)" hint="Time spent running your JS" />
      <np-kpi label="Heap used" icon="memory" [value]="mb(last()?.memory?.heapUsedMb)" [hint]="growthHint()" [tone]="growthTone()" />
      <np-kpi label="CPU" icon="activity" [value]="pct(last()?.cpuPercent)" hint="Of one core" />
    </div>

    <section class="card mt-4 p-4 sm:p-5">
      <h2 class="text-lg font-bold">Event loop delay</h2>
      <p class="text-sm text-muted">Node.js runs your JavaScript on one thread. When code runs for a long time without pausing (a big loop,
        <code>fs.readFileSync</code>, heavy JSON), every other request waits. This line shows how late the loop was. Below the dashed line is healthy.</p>
      <np-line-chart class="mt-3" [series]="lag()" [times]="times()" unit="ms" [threshold]="limit" thresholdLabel="Alert limit" [minMax]="10" label="Event loop delay p99 over time" />
    </section>

    <div class="mt-4 grid gap-4 lg:grid-cols-2">
      <section class="card min-w-0 p-4 sm:p-5">
        <h2 class="text-lg font-bold">Memory</h2>
        <p class="text-sm text-muted">A healthy heap looks like a saw: it grows, garbage collection frees it, it drops. A line that only goes up is a leak.</p>
        <np-line-chart class="mt-3" [series]="memory()" [times]="times()" unit="MB" [minMax]="50" label="Heap used and total process memory over time" />
      </section>
      <section class="card min-w-0 p-4 sm:p-5">
        <h2 class="text-lg font-bold">CPU</h2>
        <p class="text-sm text-muted">CPU used by this process. 100% means one core is fully busy — usually the same moments the event loop is blocked.</p>
        <np-line-chart class="mt-3" [series]="cpu()" [times]="times()" unit="%" [minMax]="20" label="CPU percent over time" />
      </section>
    </div>

    <section class="mt-4">
      <h2 class="text-lg font-bold">Event loop &amp; memory alerts</h2>
      <div class="mt-3 space-y-3">
        @for (a of alerts(); track a.seq) {
          <np-alert [alert]="a" [now]="store.now()" />
        } @empty {
          <div class="card p-6 text-center text-sm text-muted">No blocking or memory leaks detected.</div>
        }
      </div>
    </section>
  `,
})
export class TabLoop {
  protected readonly store = inject(PulseStore);
  protected readonly ms = ms;
  protected readonly mb = mb;
  protected readonly pct = pct;

  protected readonly last = this.store.lastSample;
  private readonly window = computed(() => this.store.samples().slice(-300));
  protected readonly times = computed(() => this.window().map((s) => s.ts));
  /** Matches the agent default eventLoopLagMs. */
  protected readonly limit = 50;

  protected readonly lag = computed<Series[]>(() => [
    { name: 'Delay p99', color: 'var(--color-node)', values: this.window().map((s) => s.loop.lagP99Ms) },
  ]);
  protected readonly memory = computed<Series[]>(() => [
    { name: 'Heap used', color: 'var(--color-node)', values: this.window().map((s) => s.memory.heapUsedMb) },
    { name: 'Total (RSS)', color: 'var(--color-db)', values: this.window().map((s) => s.memory.rssMb) },
  ]);
  protected readonly cpu = computed<Series[]>(() => [
    { name: 'CPU', color: 'var(--color-node)', values: this.window().map((s) => s.cpuPercent) },
  ]);

  protected readonly lagTone = computed(() => {
    const v = this.last()?.loop.lagP99Ms ?? 0;
    return v >= 200 ? 'bad' : v >= 50 ? 'warn' : 'ok';
  });
  protected readonly growthTone = computed(() => {
    const m = this.last()?.memory;
    return m && m.heapGrowthR2 >= 0.8 && m.heapGrowthMbPerMin >= 2 ? 'warn' : 'ok';
  });
  protected readonly growthHint = computed(() => {
    const m = this.last()?.memory;
    if (!m) return '';
    return m.heapGrowthR2 >= 0.8 && m.heapGrowthMbPerMin >= 2 ? `Growing ${m.heapGrowthMbPerMin} MB/min — possible leak` : 'Stable';
  });
  protected readonly alerts = computed(() => this.store.alerts().filter((a) => LOOP_KINDS.has(a.kind)).slice(0, 8));
}
