import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, viewChild } from '@angular/core';
import { BarChart, GaugeChart, HeatmapChart, LineChart, PieChart } from 'echarts/charts';
import {
  AriaComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components';
import { init, use, type ECharts, type EChartsCoreOption } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';

/**
 * Apache ECharts (Apache-2.0, free for any use) — only the pieces we use are bundled, and only into the
 * lazy /dashboard chunk. Canvas rendering, no CDN, no eval: works offline and under the agent's CSP.
 */
use([
  LineChart, BarChart, PieChart, GaugeChart, HeatmapChart,
  GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, MarkLineComponent, VisualMapComponent, AriaComponent,
  CanvasRenderer,
]);

/** Categorical order from the validated dataviz palette — assigned in this order, never cycled. */
export const PALETTE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const NODE = PALETTE[0]!;
export const DB = PALETTE[1]!;

const BASE: EChartsCoreOption = {
  color: PALETTE,
  textStyle: { fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif" },
  aria: { enabled: true },
  animationDuration: 500,
  animationDurationUpdate: 300,
};

/**
 * `<np-chart [options]="..." [height]="260" />`
 * New options are merged in (so zoom position and hover survive live updates every 500 ms).
 */
@Component({
  selector: 'np-chart',
  host: { class: 'block w-full min-w-0' },
  template: `<div #el class="w-full" [style.height.px]="height()" role="img" [attr.aria-label]="label()"></div>`,
})
export class Chart {
  readonly options = input.required<EChartsCoreOption>();
  readonly height = input(260);
  readonly label = input('Chart');

  private readonly el = viewChild.required<ElementRef<HTMLDivElement>>('el');
  private chart: ECharts | undefined;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const node = this.el().nativeElement;
      const chart = init(node, undefined, { renderer: 'canvas' });
      this.chart = chart;
      chart.setOption({ ...BASE, ...this.options() });
      const ro = new ResizeObserver(() => chart.resize());
      ro.observe(node);
      destroyRef.onDestroy(() => {
        ro.disconnect();
        chart.dispose();
      });
    });
    effect(() => {
      const next = this.options();
      this.chart?.setOption(next);
    });
  }
}
