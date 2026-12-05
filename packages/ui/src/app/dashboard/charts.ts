import { Component, ElementRef, afterNextRender, computed, inject, input, signal, DestroyRef } from '@angular/core';
import { clock, ms, niceMax } from './format';

/** Tracks the host element's width so charts draw in real pixels (crisp 2px lines, unscaled text). */
function useWidth(fallback = 320) {
  const el = inject(ElementRef) as ElementRef<HTMLElement>;
  const destroyRef = inject(DestroyRef);
  const width = signal(fallback);
  afterNextRender(() => {
    const ro = new ResizeObserver(([entry]) => width.set(Math.max(200, Math.floor(entry!.contentRect.width))));
    ro.observe(el.nativeElement);
    destroyRef.onDestroy(() => ro.disconnect());
    width.set(Math.max(200, el.nativeElement.clientWidth));
  });
  return width;
}

export interface Series {
  name: string;
  /** CSS colour (use the series tokens). */
  color: string;
  values: number[];
}

const PAD = { top: 10, right: 12, bottom: 22, left: 46 };

/**
 * Line chart over time with a crosshair + tooltip on hover.
 * One y-axis only; two series must share a unit (e.g. heap vs RSS, both MB).
 */
@Component({
  selector: 'np-line-chart',
  host: { class: 'block relative w-full min-w-0 overflow-hidden select-none' },
  template: `
    @if (series().length > 1) {
      <div class="mb-2 flex flex-wrap gap-4 text-xs font-semibold text-muted">
        @for (s of series(); track s.name) {
          <span class="inline-flex items-center gap-1.5"><i class="inline-block h-0.5 w-4 rounded" [style.background]="s.color"></i>{{ s.name }}</span>
        }
        @if (threshold() !== undefined) {
          <span class="inline-flex items-center gap-1.5"><i class="inline-block w-4 border-t-2 border-dashed border-slate-400"></i>{{ thresholdLabel() }}</span>
        }
      </div>
    }
    <svg [attr.width]="width()" [attr.height]="height()" class="block overflow-visible" role="img" [attr.aria-label]="label()"
         (pointermove)="hover($event)" (pointerleave)="hoverIndex.set(-1)">
      @for (t of ticks(); track t.v) {
        <line [attr.x1]="pad.left" [attr.x2]="width() - pad.right" [attr.y1]="t.y" [attr.y2]="t.y" stroke="#e6ebf0" stroke-width="1" />
        <text [attr.x]="pad.left - 8" [attr.y]="t.y + 4" text-anchor="end" class="fill-slate-500 text-[10px] tnum">{{ t.text }}</text>
      }
      @if (thresholdY() !== null) {
        <line [attr.x1]="pad.left" [attr.x2]="width() - pad.right" [attr.y1]="thresholdY()" [attr.y2]="thresholdY()" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="5 4" />
        @if (series().length === 1) {
          <text [attr.x]="width() - pad.right" [attr.y]="thresholdY()! - 5" text-anchor="end" class="fill-slate-500 text-[10px]">{{ thresholdLabel() }}</text>
        }
      }
      @for (p of paths(); track p.name) {
        <path [attr.d]="p.area" [attr.fill]="p.color" fill-opacity="0.08" />
        <path [attr.d]="p.line" [attr.stroke]="p.color" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round" />
      }
      @if (times().length) {
        <text [attr.x]="pad.left" [attr.y]="height() - 4" class="fill-slate-500 text-[10px] tnum">{{ firstLabel() }}</text>
        <text [attr.x]="width() - pad.right" [attr.y]="height() - 4" text-anchor="end" class="fill-slate-500 text-[10px]">now</text>
      }
      @if (hoverIndex() >= 0) {
        <line [attr.x1]="hoverX()" [attr.x2]="hoverX()" [attr.y1]="pad.top" [attr.y2]="height() - pad.bottom" stroke="#0b1120" stroke-opacity="0.25" stroke-width="1" />
        @for (d of hoverDots(); track d.name) {
          <circle [attr.cx]="hoverX()" [attr.cy]="d.y" r="4.5" [attr.fill]="d.color" stroke="#fff" stroke-width="2" />
        }
      }
      <!-- empty hit area so hover works between points -->
      <rect [attr.x]="pad.left" [attr.y]="pad.top" [attr.width]="plotW()" [attr.height]="plotH()" fill="transparent" />
    </svg>
    @if (hoverIndex() >= 0) {
      <div class="pointer-events-none absolute z-10 min-w-36 rounded-xl border border-line bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur"
           [style.left.px]="tooltipLeft()" [style.top.px]="series().length > 1 ? 30 : 4">
        <p class="font-semibold text-muted tnum">{{ hoverTime() }}</p>
        @for (d of hoverDots(); track d.name) {
          <p class="mt-1 flex items-center justify-between gap-3">
            <span class="inline-flex items-center gap-1.5"><i class="inline-block size-2 rounded-full" [style.background]="d.color"></i>{{ d.name }}</span>
            <b class="tnum text-ink">{{ d.text }}</b>
          </p>
        }
      </div>
    }
  `,
})
export class LineChart {
  readonly series = input.required<Series[]>();
  readonly times = input.required<number[]>();
  readonly unit = input<'ms' | 'MB' | '%'>('ms');
  readonly height = input(190);
  readonly threshold = input<number | undefined>(undefined);
  readonly thresholdLabel = input('limit');
  readonly minMax = input(1);
  readonly label = input('chart');

  protected readonly pad = PAD;
  protected readonly width = useWidth();
  protected readonly hoverIndex = signal(-1);

  protected readonly plotW = computed(() => this.width() - PAD.left - PAD.right);
  protected readonly plotH = computed(() => this.height() - PAD.top - PAD.bottom);
  private readonly n = computed(() => Math.max(...this.series().map((s) => s.values.length), 0));

  private readonly yMax = computed(() => {
    let max = this.minMax();
    for (const s of this.series()) for (const v of s.values) if (v > max) max = v;
    const t = this.threshold();
    if (t !== undefined && t * 1.15 > max) max = t * 1.15;
    return niceMax(max);
  });

  private x(i: number): number {
    const n = this.n();
    return PAD.left + (n <= 1 ? 0 : (i / (n - 1)) * this.plotW());
  }
  private y(v: number): number {
    return PAD.top + this.plotH() - (Math.max(0, v) / this.yMax()) * this.plotH();
  }

  protected readonly ticks = computed(() => {
    const max = this.yMax();
    return [0, max / 2, max].map((v) => ({ v, y: this.y(v), text: this.fmt(v) }));
  });

  protected readonly thresholdY = computed(() => {
    const t = this.threshold();
    return t === undefined ? null : this.y(t);
  });

  protected readonly paths = computed(() =>
    this.series().map((s) => {
      if (!s.values.length) return { name: s.name, color: s.color, line: '', area: '' };
      let line = '';
      s.values.forEach((v, i) => (line += `${i ? 'L' : 'M'}${this.x(i).toFixed(1)},${this.y(v).toFixed(1)}`));
      const base = this.y(0).toFixed(1);
      const area = `${line}L${this.x(s.values.length - 1).toFixed(1)},${base}L${this.x(0).toFixed(1)},${base}Z`;
      return { name: s.name, color: s.color, line, area };
    }),
  );

  protected readonly firstLabel = computed(() => {
    const t = this.times();
    if (!t.length) return '';
    const sec = Math.round((t[t.length - 1]! - t[0]!) / 1000);
    return sec >= 60 ? `${Math.round(sec / 60)} min ago` : `${sec}s ago`;
  });

  protected readonly hoverX = computed(() => this.x(this.hoverIndex()));
  protected readonly hoverDots = computed(() => {
    const i = this.hoverIndex();
    return this.series().map((s) => {
      const v = s.values[i] ?? 0;
      return { name: s.name, color: s.color, y: this.y(v), text: this.fmt(v, true) };
    });
  });
  protected readonly hoverTime = computed(() => {
    const t = this.times()[this.hoverIndex()];
    return t ? clock(t) : '';
  });
  protected readonly tooltipLeft = computed(() => {
    const x = this.hoverX();
    return x > this.width() - 170 ? x - 160 : x + 12;
  });

  protected hover(ev: PointerEvent): void {
    const n = this.n();
    if (n < 1) return;
    const rect = (ev.currentTarget as SVGElement).getBoundingClientRect();
    const rel = (ev.clientX - rect.left - PAD.left) / this.plotW();
    this.hoverIndex.set(Math.max(0, Math.min(n - 1, Math.round(rel * (n - 1)))));
  }

  private fmt(v: number, precise = false): string {
    const u = this.unit();
    if (u === 'ms') return ms(v);
    if (u === '%') return `${precise ? v.toFixed(1) : Math.round(v)}%`;
    return `${precise ? v.toFixed(1) : Math.round(v)} MB`;
  }
}

export interface SplitItem {
  label: string;
  node: number;
  db: number;
  status: number;
}

/** Stacked bars: Node.js time (bottom) + DB time (top) for recent requests. 2px gap between segments. */
@Component({
  selector: 'np-split-bars',
  host: { class: 'block relative w-full min-w-0 overflow-hidden select-none' },
  template: `
    <div class="mb-2 flex flex-wrap gap-4 text-xs font-semibold text-muted">
      <span class="inline-flex items-center gap-1.5"><i class="inline-block size-2.5 rounded-sm bg-node"></i>Node.js time</span>
      <span class="inline-flex items-center gap-1.5"><i class="inline-block size-2.5 rounded-sm bg-db"></i>Database time</span>
    </div>
    <svg [attr.width]="width()" [attr.height]="height()" class="block" role="img" aria-label="Time to first byte of recent requests, split into Node.js and database time"
         (pointerleave)="hover.set(-1)">
      @for (t of ticks(); track t.v) {
        <line [attr.x1]="46" [attr.x2]="width()" [attr.y1]="t.y" [attr.y2]="t.y" stroke="#e6ebf0" />
        <text [attr.x]="38" [attr.y]="t.y + 4" text-anchor="end" class="fill-slate-500 text-[10px] tnum">{{ t.text }}</text>
      }
      @for (b of bars(); track $index) {
        <g (pointerenter)="hover.set($index)">
          <rect [attr.x]="b.x - 1" [attr.y]="10" [attr.width]="b.w + 2" [attr.height]="height() - 20" fill="transparent" />
          <rect [attr.x]="b.x" [attr.y]="b.nodeY" [attr.width]="b.w" [attr.height]="b.nodeH" rx="1.5" class="fill-node" [attr.fill-opacity]="hover() === -1 || hover() === $index ? 1 : 0.45" />
          @if (b.dbH > 0) {
            <rect [attr.x]="b.x" [attr.y]="b.dbY" [attr.width]="b.w" [attr.height]="b.dbH" rx="1.5" class="fill-db" [attr.fill-opacity]="hover() === -1 || hover() === $index ? 1 : 0.45" />
          }
        </g>
      }
    </svg>
    @if (hover() >= 0 && items()[hover()]; as it) {
      <div class="pointer-events-none absolute top-8 z-10 min-w-44 rounded-xl border border-line bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur"
           [style.left.px]="tipLeft()">
        <p class="truncate font-semibold text-ink">{{ it.label }}</p>
        <p class="mt-1 flex justify-between gap-3"><span class="inline-flex items-center gap-1.5"><i class="size-2 rounded-full bg-node"></i>Node.js</span><b class="tnum">{{ fmt(it.node) }}</b></p>
        <p class="flex justify-between gap-3"><span class="inline-flex items-center gap-1.5"><i class="size-2 rounded-full bg-db"></i>Database</span><b class="tnum">{{ fmt(it.db) }}</b></p>
        <p class="mt-1 flex justify-between gap-3 border-t border-line pt-1 text-muted"><span>Status {{ it.status }}</span><b class="tnum text-ink">{{ fmt(it.node + it.db) }}</b></p>
      </div>
    }
  `,
})
export class SplitBars {
  readonly items = input.required<SplitItem[]>();
  readonly height = input(200);
  protected readonly width = useWidth();
  protected readonly hover = signal(-1);
  protected readonly fmt = ms;

  private readonly max = computed(() => niceMax(Math.max(5, ...this.items().map((i) => i.node + i.db))));
  private y(v: number): number {
    const h = this.height() - 30;
    return 10 + h - (v / this.max()) * h;
  }

  protected readonly ticks = computed(() => {
    const m = this.max();
    return [0, m / 2, m].map((v) => ({ v, y: this.y(v), text: ms(v) }));
  });

  protected readonly bars = computed(() => {
    const items = this.items();
    const left = 46;
    const slot = (this.width() - left) / Math.max(items.length, 1);
    const w = Math.max(2, Math.min(18, slot - 2));
    const base = this.y(0);
    return items.map((it, i) => {
      const nodeY = this.y(it.node);
      const nodeH = Math.max(1, base - nodeY);
      const top = this.y(it.node + it.db);
      const dbH = it.db > 0 ? Math.max(0, nodeY - top - 2) : 0; // 2px surface gap between segments
      return { x: left + i * slot + (slot - w) / 2, w, nodeY, nodeH, dbY: top, dbH };
    });
  });

  protected readonly tipLeft = computed(() => {
    const b = this.bars()[this.hover()];
    if (!b) return 0;
    return b.x > this.width() - 200 ? b.x - 186 : b.x + b.w + 8;
  });
}

/** Simple horizontal bar list (one measure, one colour) — e.g. requests per client. */
@Component({
  selector: 'np-bar-list',
  host: { class: 'block' },
  template: `
    <ul class="space-y-2">
      @for (r of rows(); track r.label) {
        <li class="grid grid-cols-[minmax(0,9rem)_1fr_3.5rem] items-center gap-3 text-sm">
          <span class="truncate" [title]="r.label">{{ r.label }}</span>
          <span class="h-2.5 overflow-hidden rounded-full bg-slate-100"><span class="block h-full rounded-full bg-brand" [style.width.%]="r.pct"></span></span>
          <b class="text-right tnum">{{ r.value }}</b>
        </li>
      } @empty {
        <li class="text-sm text-muted">No data yet.</li>
      }
    </ul>
  `,
})
export class BarList {
  readonly data = input.required<Array<{ label: string; value: number }>>();
  protected readonly rows = computed(() => {
    const max = Math.max(1, ...this.data().map((d) => d.value));
    return this.data().map((d) => ({ ...d, pct: (d.value / max) * 100 }));
  });
}
