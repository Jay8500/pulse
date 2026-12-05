import {
  monitorEventLoopDelay,
  performance,
  PerformanceObserver,
  type EventLoopUtilization,
  type IntervalHistogram,
} from 'node:perf_hooks';
import { RingBuffer } from './ring-buffer.js';
import { now, nsToMs, round1, toMb } from './time.js';
import type { LoopStats, MemoryStats } from './types.js';

/**
 * Event loop health.
 *
 * `monitorEventLoopDelay` runs a timer inside libuv every `RESOLUTION_MS` and records (in a native
 * HDR histogram, outside the JS heap) how long each interval really took. If JS blocks the loop for
 * 300 ms, that interval reads ~310 ms.
 *
 * Two real-world details handled here:
 * - The OS timer tick is not exactly the resolution (Linux ≈ 10 ms, Windows ≈ 15.6 ms). We subtract the
 *   SMALLEST interval ever seen (the true idle tick on this machine), so 0 means "no lag" on every OS.
 * - `histogram.reset()` also forgets the previous tick time, so the first interval after a reset is not
 *   recorded. A block that starts right after a window rolls over would be invisible. To cover that gap the
 *   collector also passes `driftMs` — how late its own sampling timer fired — and we take the larger value.
 *
 * `eventLoopUtilization` tells how much of the time the loop was busy running callbacks vs idle in
 * the OS poll. High lag + high utilization = CPU-bound JS. Low utilization = the app is just waiting on I/O.
 */
const RESOLUTION_MS = 10;

export class LoopSampler {
  private readonly histogram: IntervalHistogram = monitorEventLoopDelay({ resolution: RESOLUTION_MS });
  private lastElu: EventLoopUtilization = performance.eventLoopUtilization();
  /** Smallest idle tick seen (ms). Starts at the resolution, can only go down. */
  private tickMs = RESOLUTION_MS;

  enable(): void {
    this.histogram.enable();
    this.lastElu = performance.eventLoopUtilization();
  }

  disable(): void {
    this.histogram.disable();
  }

  /** Idle timer tick of this machine, used as the zero-lag baseline. */
  get baselineMs(): number {
    return this.tickMs;
  }

  /**
   * Stats since the previous read, then resets the window.
   * @param driftMs how late the caller's own timer fired (already baseline-corrected), 0 if unknown.
   */
  read(driftMs = 0): LoopStats {
    const h = this.histogram;
    if (h.count > 0) this.tickMs = Math.max(1, Math.min(this.tickMs, h.min / 1e6));
    const lag = (ns: number): number => (h.count === 0 ? 0 : Math.max(0, ns / 1e6 - this.tickMs));
    const current = performance.eventLoopUtilization();
    const delta = performance.eventLoopUtilization(current, this.lastElu);
    this.lastElu = current;
    const drift = Math.max(0, driftMs);
    const stats: LoopStats = {
      lagP50Ms: round1(lag(h.percentile(50))),
      lagP99Ms: round1(Math.max(lag(h.percentile(99)), drift)),
      lagMaxMs: round1(Math.max(lag(h.max), drift)),
      lagMeanMs: round1(lag(h.mean)),
      utilization: Math.round(delta.utilization * 1000) / 1000,
    };
    h.reset();
    return stats;
  }
}

/**
 * Memory + GC.
 *
 * `process.memoryUsage()` gives rss (all memory the OS gave the process), heapUsed/heapTotal (V8's JS
 * heap), external (C++ objects tied to JS, e.g. Buffers) and arrayBuffers.
 * A `PerformanceObserver` on `gc` entries counts each garbage collection and its pause time.
 *
 * Leak detection: fit a straight line (least squares) through heapUsed over a 5-minute window.
 * A healthy heap is a saw-tooth (grow → GC → drop) so the line is flat or its R² is low.
 * A leak is a steady climb: positive slope AND R² close to 1.
 */
const LEAK_WINDOW_MS = 5 * 60_000;

export class MemorySampler {
  private readonly heap: RingBuffer<[number, number]>; // [ms since start, heapUsed MB]
  private readonly t0 = now();
  private observer: PerformanceObserver | undefined;
  private gcCount = 0;
  private gcPauseMs = 0;

  constructor(sampleIntervalMs: number) {
    this.heap = new RingBuffer(Math.max(10, Math.round(LEAK_WINDOW_MS / sampleIntervalMs)));
  }

  enable(): void {
    try {
      this.observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          this.gcCount++;
          this.gcPauseMs += entry.duration;
        }
      });
      this.observer.observe({ entryTypes: ['gc'] });
    } catch {
      this.observer = undefined; // gc entries unsupported on this runtime — skip silently
    }
  }

  disable(): void {
    this.observer?.disconnect();
    this.observer = undefined;
  }

  /** True once the window has a full 5 minutes of samples (avoids false alarms during warm-up). */
  get windowFull(): boolean {
    return this.heap.size === this.heap.capacity;
  }

  read(): MemoryStats {
    const m = process.memoryUsage();
    const heapUsedMb = toMb(m.heapUsed);
    this.heap.push([nsToMs(now() - this.t0), heapUsedMb]);
    const { slopePerMin, r2 } = linearRegression(this.heap.toArray());
    const stats: MemoryStats = {
      rssMb: toMb(m.rss),
      heapUsedMb,
      heapTotalMb: toMb(m.heapTotal),
      externalMb: toMb(m.external),
      arrayBuffersMb: toMb(m.arrayBuffers),
      gcCount: this.gcCount,
      gcPauseMs: round1(this.gcPauseMs),
      heapGrowthMbPerMin: round1(slopePerMin),
      heapGrowthR2: Math.round(r2 * 100) / 100,
    };
    this.gcCount = 0;
    this.gcPauseMs = 0;
    return stats;
  }
}

/** Least-squares slope (MB/min) and R² for points [ms, MB]. */
export function linearRegression(points: Array<[number, number]>): { slopePerMin: number; r2: number } {
  const n = points.length;
  if (n < 3) return { slopePerMin: 0, r2: 0 };
  let sx = 0, sy = 0;
  for (const [x, y] of points) { sx += x; sy += y; }
  const mx = sx / n, my = sy / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (const [x, y] of points) {
    const dx = x - mx, dy = y - my;
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy;
  }
  if (sxx === 0) return { slopePerMin: 0, r2: 0 };
  const slope = sxy / sxx; // MB per ms
  const r2 = syy === 0 ? 0 : (sxy * sxy) / (sxx * syy);
  return { slopePerMin: slope * 60_000, r2 };
}

/** Process CPU % (of one core) since the previous call, from `process.cpuUsage()` deltas. */
export class CpuSampler {
  private last = process.cpuUsage();
  private lastAt = now();

  read(): number {
    const usage = process.cpuUsage(this.last); // µs since `last`
    const at = now();
    const elapsedMs = nsToMs(at - this.lastAt);
    this.last = process.cpuUsage();
    this.lastAt = at;
    if (elapsedMs <= 0) return 0;
    return round1(((usage.user + usage.system) / 1000 / elapsedMs) * 100);
  }
}
