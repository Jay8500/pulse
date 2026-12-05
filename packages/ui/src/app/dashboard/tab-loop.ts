import { Component, computed, inject } from '@angular/core';
import { EventLoopViz } from '../shared/event-loop-viz';
import { gauge, timeChart } from './chart-options';
import { Chart, DB, NODE, PALETTE } from './charts';
import { mb, ms, pct } from './format';
import { PulseStore } from './pulse-store';
import { AlertCard, Kpi } from './widgets';

const LOOP_KINDS = new Set(['event-loop-lag', 'memory-growth']);

@Component({
  selector: 'np-tab-loop',
  imports: [Kpi, Chart, AlertCard, EventLoopViz],
  template: `
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <np-kpi label="Event loop delay (p99)" icon="gauge" [value]="ms(last()?.loop?.lagP99Ms)" hint="0 ms = nothing is blocking" [tone]="lagTone()" />
      <np-kpi label="Event loop busy" icon="cpu" [value]="pct((last()?.loop?.utilization ?? 0) * 100)" hint="Time spent running your JS" />
      <np-kpi label="Heap used" icon="memory" [value]="mb(last()?.memory?.heapUsedMb)" [hint]="growthHint()" [tone]="growthTone()" />
      <np-kpi label="CPU" icon="activity" [value]="pct(last()?.cpuPercent)" hint="Of one core" />
    </div>

    <section class="card mt-4 p-4 sm:p-5">
      <h2 class="text-lg font-bold">Your event loop right now</h2>
      <p class="text-sm text-muted">The dot is your server's one JavaScript thread going round the loop. If it stops and turns red, your code is blocking everyone.</p>
      <np-event-loop class="mt-3" mode="live" [lagMs]="last()?.loop?.lagP99Ms ?? 0" [busy]="last()?.loop?.utilization ?? 0" [active]="last()?.activeRequests ?? 0" />
    </section>

    <section class="card mt-4 p-4 sm:p-5">
      <div class="grid items-center gap-4 lg:grid-cols-[1fr_15rem]">
        <div>
          <h2 class="text-lg font-bold">Event loop delay</h2>
          <p class="text-sm text-muted">Node.js runs your code on one thread. A long sync task (big loop, <code>fs.readFileSync</code>, heavy JSON)
            makes every other request wait. Spikes above the dashed line are problems. Drag to zoom.</p>
        </div>
        <div><np-chart [options]="lagGauge()" [height]="150" label="Event loop delay now" /></div>
      </div>
      <np-chart class="mt-2" [options]="lag()" [height]="260" label="Event loop delay over time" />
    </section>

    <div class="mt-4 grid gap-4 lg:grid-cols-2">
      <section class="card min-w-0 p-4 sm:p-5">
        <h2 class="text-lg font-bold">Memory</h2>
        <p class="text-sm text-muted">Healthy memory goes up and down like a saw. A line that only goes up is a leak.</p>
        <np-chart class="mt-3" [options]="memory()" [height]="240" label="Heap used and total memory over time" />
      </section>
      <section class="card min-w-0 p-4 sm:p-5">
        <h2 class="text-lg font-bold">CPU &amp; event loop busy</h2>
        <p class="text-sm text-muted">Both near 100% at the same moment = your code is doing heavy work on the main thread.</p>
        <np-chart class="mt-3" [options]="cpu()" [height]="240" label="CPU and event loop utilisation over time" />
      </section>
    </div>

    <section class="card mt-4 p-4 sm:p-5">
      <h2 class="text-lg font-bold">Garbage collection pauses</h2>
      <p class="text-sm text-muted">Time Node.js paused to clean up memory, per second. Tall bars often = too many short-lived objects.</p>
      <np-chart class="mt-3" [options]="gc()" [height]="180" label="Garbage collection pause time per second" />
    </section>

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
  /** Matches the agent default eventLoopLagMs. */
  protected readonly limit = 50;

  protected readonly last = this.store.lastSample;
  private readonly window = computed(() => this.store.samples().slice(-600));

  protected readonly lagGauge = computed(() => gauge(this.last()?.loop.lagP99Ms ?? 0, 200, 'ms', 50, 150));
  protected readonly lag = computed(() =>
    timeChart([{ name: 'Delay p99', color: NODE, data: this.window().map((s) => [s.ts, s.loop.lagP99Ms]), area: true }], 'ms', {
      limit: this.limit, limitLabel: 'Alert limit', zoom: true, minMax: 10,
    }),
  );
  protected readonly memory = computed(() =>
    timeChart(
      [
        { name: 'Heap used', color: NODE, data: this.window().map((s) => [s.ts, s.memory.heapUsedMb]), area: true },
        { name: 'Total (RSS)', color: DB, data: this.window().map((s) => [s.ts, s.memory.rssMb]) },
      ],
      'MB',
      { zoom: true, minMax: 50 },
    ),
  );
  protected readonly cpu = computed(() =>
    timeChart(
      [
        { name: 'CPU', color: NODE, data: this.window().map((s) => [s.ts, s.cpuPercent]) },
        { name: 'Event loop busy', color: PALETTE[2]!, data: this.window().map((s) => [s.ts, s.loop.utilization * 100]) },
      ],
      '%',
      { zoom: true, minMax: 20 },
    ),
  );
  protected readonly gc = computed(() =>
    timeChart([{ name: 'GC pause', color: PALETTE[6]!, data: this.window().slice(-180).map((s) => [s.ts, s.memory.gcPauseMs]), bar: true }], 'ms', {
      minMax: 5,
    }),
  );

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
