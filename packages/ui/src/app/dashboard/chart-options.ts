import type { EChartsCoreOption } from 'echarts/core';
import { DB, NODE, PALETTE } from './charts';
import { ms, niceMax } from './format';

/** Shared look for every chart: recessive axes, text in text colours (never series colours). */
const INK = '#0b1120';
const MUTED = '#5b6676';
const LINE = '#e6ebf0';

export type Unit = 'ms' | 'MB' | '%' | 'count';

/** Everything we put in a tooltip comes from the user's API (route paths) — always escape it. */
export function esc(s: unknown): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function fmt(v: number, unit: Unit): string {
  if (!Number.isFinite(v)) return '–';
  if (unit === 'ms') return ms(v);
  if (unit === '%') return `${v.toFixed(v < 10 ? 1 : 0)}%`;
  if (unit === 'MB') return `${v.toFixed(v < 100 ? 1 : 0)} MB`;
  return String(Math.round(v));
}

const axisLabel = { color: MUTED, fontSize: 11 };
const tooltipBase = {
  backgroundColor: 'rgba(255,255,255,0.97)',
  borderColor: LINE,
  borderWidth: 1,
  textStyle: { color: INK, fontSize: 12 },
  extraCssText: 'border-radius:12px;box-shadow:0 8px 24px -8px rgba(11,17,32,.25);',
};
const legend = {
  top: 0,
  left: 0,
  icon: 'roundRect',
  itemWidth: 14,
  itemHeight: 6,
  textStyle: { color: MUTED, fontWeight: 600, fontSize: 12 },
};

export interface TimeSeries {
  name: string;
  color: string;
  data: Array<[number, number]>;
  area?: boolean;
  bar?: boolean;
}

/** Time chart (lines or bars) with crosshair tooltip, optional alert line and drag-to-zoom. */
export function timeChart(series: TimeSeries[], unit: Unit, o: { limit?: number; limitLabel?: string; zoom?: boolean; minMax?: number } = {}): EChartsCoreOption {
  const many = series.length > 1;
  return {
    grid: { left: 8, right: 16, top: many ? 34 : 14, bottom: o.zoom ? 52 : 8, containLabel: true },
    ...(many ? { legend } : {}),
    tooltip: {
      ...tooltipBase,
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: '#94a3b8' } },
      valueFormatter: (v: unknown) => fmt(Number(v), unit),
    },
    xAxis: {
      type: 'time',
      axisLabel: { ...axisLabel, hideOverlap: true, formatter: '{HH}:{mm}:{ss}' },
      axisLine: { lineStyle: { color: LINE } },
      axisTick: { show: false },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: (v: { max: number }) => niceMax(Math.max(v.max * 1.05, o.minMax ?? 1, o.limit ? o.limit * 1.2 : 0)),
      axisLabel: { ...axisLabel, formatter: (v: number) => fmt(v, unit) },
      splitLine: { lineStyle: { color: LINE } },
    },
    ...(o.zoom
      ? {
          dataZoom: [
            { type: 'inside', filterMode: 'none' },
            {
              type: 'slider', height: 18, bottom: 8, filterMode: 'none', borderColor: LINE,
              fillerColor: 'rgba(13,148,136,0.12)', handleStyle: { color: '#0d9488' }, moveHandleSize: 4,
              dataBackground: { lineStyle: { color: '#94a3b8' }, areaStyle: { color: '#e2e8f0' } },
              labelFormatter: '',
            },
          ],
        }
      : {}),
    series: series.map((s, i) => ({
      name: s.name,
      type: s.bar ? 'bar' : 'line',
      data: s.data,
      showSymbol: false,
      symbolSize: 8,
      smooth: 0.2,
      sampling: 'lttb',
      barMaxWidth: 10,
      itemStyle: { color: s.color, borderRadius: s.bar ? [4, 4, 0, 0] : 0 },
      lineStyle: { width: 2, color: s.color },
      ...(s.area ? { areaStyle: { color: s.color, opacity: 0.12 } } : {}),
      emphasis: { focus: 'series' },
      ...(i === 0 && o.limit !== undefined
        ? {
            markLine: {
              silent: true,
              symbol: 'none',
              lineStyle: { color: '#94a3b8', type: 'dashed', width: 1.5 },
              label: { formatter: o.limitLabel ?? 'limit', color: MUTED, position: 'insideEndTop' },
              data: [{ yAxis: o.limit }],
            },
          }
        : {}),
    })),
  };
}

export interface SplitRow {
  label: string;
  node: number;
  db: number;
  status: number;
}

/** Stacked Node.js (bottom) + database (top) bars, one per recent request. */
export function splitChart(rows: SplitRow[]): EChartsCoreOption {
  return {
    grid: { left: 8, right: 12, top: 34, bottom: 8, containLabel: true },
    legend,
    tooltip: {
      ...tooltipBase,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: Array<{ dataIndex: number }>) => {
        const r = rows[params[0]?.dataIndex ?? 0];
        if (!r) return '';
        return `<b>${esc(r.label)}</b><br/>` +
          `<span style="color:${NODE}">●</span> Node.js <b>${ms(r.node)}</b><br/>` +
          `<span style="color:${DB}">●</span> Database <b>${ms(r.db)}</b><br/>` +
          `<span style="color:${MUTED}">Status ${r.status} · total ${ms(r.node + r.db)}</span>`;
      },
    },
    xAxis: { type: 'category', data: rows.map((_, i) => i), axisLabel: { show: false }, axisTick: { show: false }, axisLine: { lineStyle: { color: LINE } } },
    yAxis: { type: 'value', axisLabel: { ...axisLabel, formatter: (v: number) => ms(v) }, splitLine: { lineStyle: { color: LINE } } },
    series: [
      { name: 'Node.js time', type: 'bar', stack: 't', data: rows.map((r) => r.node), itemStyle: { color: NODE }, barMaxWidth: 16, emphasis: { focus: 'series' } },
      { name: 'Database time', type: 'bar', stack: 't', data: rows.map((r) => r.db), itemStyle: { color: DB, borderRadius: [4, 4, 0, 0] }, barMaxWidth: 16, emphasis: { focus: 'series' } },
    ],
  };
}

/** Half-ring gauge with a status word underneath (colour is never the only signal). */
export function gauge(value: number, max: number, unit: Unit, warnAt: number, badAt: number): EChartsCoreOption {
  const color = value >= badAt ? '#dc2626' : value >= warnAt ? '#d97706' : '#0a8a3a';
  const word = value >= badAt ? 'Too high' : value >= warnAt ? 'Watch' : 'Healthy';
  return {
    series: [
      {
        type: 'gauge',
        min: 0,
        max,
        startAngle: 200,
        endAngle: -20,
        radius: '100%',
        center: ['50%', '62%'],
        progress: { show: true, width: 14, roundCap: true, itemStyle: { color } },
        axisLine: { roundCap: true, lineStyle: { width: 14, color: [[1, '#eef2f6']] } },
        pointer: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        anchor: { show: false },
        title: { show: true, offsetCenter: [0, '32%'], fontSize: 12, fontWeight: 700, color },
        detail: { valueAnimation: true, offsetCenter: [0, '-6%'], fontSize: 22, fontWeight: 800, color: INK, formatter: (v: number) => fmt(v, unit) },
        data: [{ value: Math.min(value, max), name: word }],
      },
    ],
  };
}

/** Horizontal stacked bars per route: average Node.js vs DB time. */
export function routeBars(rows: Array<{ label: string; node: number; db: number; p95: number; count: number }>): EChartsCoreOption {
  const labels = rows.map((r) => (r.label.length > 34 ? r.label.slice(0, 33) + '…' : r.label));
  return {
    grid: { left: 8, right: 16, top: 34, bottom: 8, containLabel: true },
    legend,
    tooltip: {
      ...tooltipBase,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: Array<{ dataIndex: number }>) => {
        const r = rows[params[0]?.dataIndex ?? 0];
        if (!r) return '';
        return `<b>${esc(r.label)}</b><br/>` +
          `<span style="color:${NODE}">●</span> Node.js avg <b>${ms(r.node)}</b><br/>` +
          `<span style="color:${DB}">●</span> Database avg <b>${ms(r.db)}</b><br/>` +
          `<span style="color:${MUTED}">p95 ${ms(r.p95)} · ${r.count} calls</span>`;
      },
    },
    xAxis: { type: 'value', axisLabel: { ...axisLabel, formatter: (v: number) => ms(v) }, splitLine: { lineStyle: { color: LINE } } },
    yAxis: { type: 'category', inverse: true, data: labels, axisLabel: { ...axisLabel, color: INK }, axisTick: { show: false }, axisLine: { lineStyle: { color: LINE } } },
    series: [
      { name: 'Node.js time', type: 'bar', stack: 't', data: rows.map((r) => r.node), itemStyle: { color: NODE }, barMaxWidth: 18 },
      { name: 'Database time', type: 'bar', stack: 't', data: rows.map((r) => r.db), itemStyle: { color: DB, borderRadius: [0, 4, 4, 0] }, barMaxWidth: 18 },
    ],
  };
}

/** Heatmap: route × time bucket → average TTFB. One hue, light → dark (sequential). */
export function latencyHeatmap(routes: string[], buckets: number[], cells: Array<[number, number, number]>, max: number): EChartsCoreOption {
  const short = routes.map((r) => (r.length > 30 ? r.slice(0, 29) + '…' : r));
  const times = buckets.map((t) => new Date(t).toLocaleTimeString('en-GB', { hour12: false }));
  return {
    grid: { left: 8, right: 16, top: 8, bottom: 56, containLabel: true },
    tooltip: {
      ...tooltipBase,
      formatter: (p: { data: [number, number, number] }) =>
        `<b>${esc(routes[p.data[1]])}</b><br/>${esc(times[p.data[0]])} · avg <b>${ms(p.data[2])}</b>`,
    },
    xAxis: { type: 'category', data: times, axisLabel: { ...axisLabel, hideOverlap: true }, axisTick: { show: false }, splitArea: { show: false } },
    yAxis: { type: 'category', data: short, axisLabel: { ...axisLabel, color: INK }, axisTick: { show: false } },
    visualMap: {
      min: 0,
      max: Math.max(max, 10),
      calculable: false,
      orient: 'horizontal',
      left: 'center',
      bottom: 4,
      itemHeight: 140,
      itemWidth: 10,
      text: ['slow', 'fast'],
      textStyle: { color: MUTED, fontSize: 11 },
      inRange: { color: ['#e8f1fc', '#9cc3f0', '#257de0', '#0f4a91'] },
    },
    series: [
      {
        type: 'heatmap',
        data: cells,
        itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 4 },
        emphasis: { itemStyle: { borderColor: INK, borderWidth: 1 } },
      },
    ],
  };
}

/** Donut with legend + direct labels (identity never by colour alone). Max 7 slices + "Other". */
export function donut(data: Array<{ name: string; value: number }>, center = 'requests'): EChartsCoreOption {
  const sorted = [...data].sort((a, b) => b.value - a.value);
  const top = sorted.slice(0, 7);
  const rest = sorted.slice(7).reduce((s, d) => s + d.value, 0);
  const rows = rest ? [...top, { name: 'Other', value: rest }] : top;
  const total = rows.reduce((s, d) => s + d.value, 0);
  return {
    color: PALETTE,
    tooltip: {
      ...tooltipBase,
      trigger: 'item',
      formatter: (p: { name: string; value: number; percent: number }) => `<b>${esc(p.name)}</b><br/>${p.value} ${center} · ${p.percent}%`,
    },
    legend: { ...legend, top: 'auto', bottom: 0, left: 'center', type: 'plain', itemGap: 10 },
    series: [
      {
        type: 'pie',
        radius: ['46%', '70%'],
        center: ['50%', '40%'],
        padAngle: 2,
        itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
        label: { show: true, position: 'center', formatter: () => `{v|${total}}\n{k|${center}}`, rich: { v: { fontSize: 22, fontWeight: 800, color: INK }, k: { fontSize: 11, color: MUTED } } },
        emphasis: { scale: true, scaleSize: 4, label: { show: true } },
        labelLine: { show: false },
        data: rows,
      },
    ],
  };
}

/** Simple horizontal bars, one measure, one colour. */
export function hbars(data: Array<{ label: string; value: number }>, unit: Unit = 'count', color = '#0d9488'): EChartsCoreOption {
  return {
    grid: { left: 8, right: 36, top: 4, bottom: 4, containLabel: true },
    tooltip: { ...tooltipBase, trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: unknown) => fmt(Number(v), unit) },
    xAxis: { type: 'value', show: false },
    yAxis: { type: 'category', inverse: true, data: data.map((d) => d.label), axisLabel: { ...axisLabel, color: INK }, axisTick: { show: false }, axisLine: { show: false } },
    series: [
      {
        type: 'bar',
        data: data.map((d) => d.value),
        barMaxWidth: 14,
        itemStyle: { color, borderRadius: [0, 6, 6, 0] },
        label: { show: true, position: 'right', color: INK, fontWeight: 700, formatter: (p: { value: number }) => fmt(p.value, unit) },
        showBackground: true,
        backgroundStyle: { color: '#f1f5f9', borderRadius: [0, 6, 6, 0] },
      },
    ],
  };
}
