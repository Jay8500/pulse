import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';

/**
 * Animated picture of the Node.js event loop.
 *  - mode "live": driven by real numbers from the agent (delay, busy %). Spins when healthy, slows when busy,
 *    stops and turns red when the loop is blocked.
 *  - mode "demo": explains the loop step by step, with a button that simulates blocking code.
 * Status is always shown as words too — never colour alone.
 */
interface Phase {
  name: string;
  short: string;
  text: string;
}

const PHASES: Phase[] = [
  { name: 'Timers', short: 'setTimeout', text: 'Runs timer callbacks that are due — setTimeout and setInterval.' },
  { name: 'I/O answers', short: 'DB · network · files', text: 'Runs your code for finished work: a database answer, an API response, a file that was read.' },
  { name: 'setImmediate', short: 'check', text: 'Runs setImmediate callbacks.' },
  { name: 'Close', short: 'cleanup', text: 'Cleans up closed connections. Then the loop starts again.' },
];

const CX = 150;
const CY = 150;
const R = 104;

function point(angleDeg: number, r = R): { x: number; y: number } {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) };
}

function arc(fromDeg: number, toDeg: number): string {
  const s = point(fromDeg);
  const e = point(toDeg);
  return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} A ${R} ${R} 0 0 1 ${e.x.toFixed(1)} ${e.y.toFixed(1)}`;
}

@Component({
  selector: 'np-event-loop',
  host: { class: 'block' },
  template: `
    <div class="grid items-center gap-5 md:grid-cols-[300px_1fr]">
      <svg viewBox="0 0 300 300" class="mx-auto w-full max-w-[300px]" role="img" [attr.aria-label]="'Event loop: ' + status().word">
        <!-- the ring: 4 phases -->
        @for (p of phases; track p.name; let i = $index) {
          <path [attr.d]="arcs[i]" fill="none" stroke-linecap="round" stroke-width="16"
                [attr.stroke]="blocked() ? '#fecaca' : current() === i ? '#14b8a6' : '#ccfbf1'" />
          <text [attr.x]="labels[i].x" [attr.y]="labels[i].y" text-anchor="middle" class="text-[11px] font-bold"
                [attr.fill]="current() === i && !blocked() ? '#0d9488' : '#5b6676'">{{ p.name }}</text>
          <text [attr.x]="labels[i].x" [attr.y]="labels[i].y + 13" text-anchor="middle" class="fill-slate-400 text-[9.5px]">{{ p.short }}</text>
        }

        <!-- centre: the single JavaScript thread -->
        <circle [attr.cx]="cx" [attr.cy]="cy" r="58" [attr.fill]="blocked() ? '#fee2e2' : '#f0fdfa'" [attr.stroke]="blocked() ? '#dc2626' : '#99f6e4'" stroke-width="2" />
        <text [attr.x]="cx" [attr.y]="cy - 8" text-anchor="middle" class="text-[11px] font-bold" [attr.fill]="blocked() ? '#dc2626' : '#0b1120'">Your JavaScript</text>
        <text [attr.x]="cx" [attr.y]="cy + 7" text-anchor="middle" class="fill-slate-500 text-[9.5px]">one thread</text>
        <text [attr.x]="cx" [attr.y]="cy + 24" text-anchor="middle" class="text-[11px] font-extrabold" [attr.fill]="status().color">{{ status().word }}</text>

        <!-- the moving dot -->
        <circle [attr.cx]="dot().x" [attr.cy]="dot().y" r="10" [attr.fill]="blocked() ? '#dc2626' : '#0d9488'" stroke="#fff" stroke-width="3" />
        @if (blocked()) {
          <circle [attr.cx]="dot().x" [attr.cy]="dot().y" r="10" fill="none" stroke="#dc2626" stroke-width="2" class="ping" />
        }
      </svg>

      <div>
        <p class="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold" [style.color]="status().color" [style.border-color]="status().color">
          <span class="size-2 rounded-full" [style.background]="status().color"></span>{{ status().word }}
        </p>
        <p class="mt-3 text-sm leading-relaxed text-slate-700">{{ caption() }}</p>

        @if (mode() === 'demo') {
          <div class="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" class="btn btn-sm" [class]="blocked() ? 'btn-ghost' : 'btn-primary'" (click)="simulateBlock()" [disabled]="blocked()">
              {{ blocked() ? 'Blocked…' : 'Run blocking code (2 s)' }}
            </button>
            @if (waiting() > 0) {
              <span class="text-sm font-semibold text-bad">{{ waiting() }} request{{ waiting() === 1 ? '' : 's' }} waiting</span>
            }
          </div>
        } @else {
          <dl class="mt-4 grid grid-cols-3 gap-2 text-center">
            <div class="rounded-xl bg-slate-50 p-2"><dt class="text-[11px] text-muted">Delay (p99)</dt><dd class="font-extrabold tnum">{{ lagText() }}</dd></div>
            <div class="rounded-xl bg-slate-50 p-2"><dt class="text-[11px] text-muted">Busy</dt><dd class="font-extrabold tnum">{{ busyText() }}</dd></div>
            <div class="rounded-xl bg-slate-50 p-2"><dt class="text-[11px] text-muted">In progress</dt><dd class="font-extrabold tnum">{{ active() }}</dd></div>
          </dl>
        }

        <p class="mt-4 text-xs leading-relaxed text-muted">
          Slow work (database, network, files) is handed to the operating system and libuv's 4 helper threads. The loop never waits for it —
          when the answer is ready, its callback runs in <b>I/O answers</b>. Promise and <code>await</code> code runs right after each step.
        </p>
      </div>
    </div>
  `,
  styles: `
    .ping { transform-box: fill-box; transform-origin: center; animation: ping 1s ease-out infinite; }
    @keyframes ping { from { transform: scale(1); opacity: 0.9; } to { transform: scale(2.4); opacity: 0; } }
  `,
})
export class EventLoopViz {
  /** 'live' = real data from the dashboard, 'demo' = explainer with a block button. */
  readonly mode = input<'live' | 'demo'>('demo');
  /** Live: event loop delay p99 in ms. */
  readonly lagMs = input(0);
  /** Live: share of time the loop was busy, 0..1. */
  readonly busy = input(0);
  /** Live: requests in progress. */
  readonly active = input(0);

  protected readonly phases = PHASES;
  protected readonly cx = CX;
  protected readonly cy = CY;
  protected readonly arcs = PHASES.map((_, i) => arc(i * 90 + 6, i * 90 + 84));
  protected readonly labels = PHASES.map((_, i) => {
    const p = point(i * 90 + 45, R + 31);
    return { x: p.x, y: p.y - 4 };
  });

  private readonly angle = signal(0);
  private readonly demoBlocked = signal(false);
  protected readonly waiting = signal(0);

  protected readonly blocked = computed(() => (this.mode() === 'demo' ? this.demoBlocked() : this.lagMs() >= 150));
  private readonly slowed = computed(() => this.mode() === 'live' && !this.blocked() && this.lagMs() >= 50);
  protected readonly current = computed(() => Math.floor((((this.angle() % 360) + 360) % 360) / 90));
  protected readonly dot = computed(() => point(this.angle()));

  protected readonly status = computed(() => {
    if (this.blocked()) return { word: 'Blocked', color: '#dc2626' };
    if (this.slowed()) return { word: 'Slowed down', color: '#b45309' };
    return { word: 'Healthy', color: '#0a8a3a' };
  });

  protected readonly caption = computed(() => {
    if (this.mode() === 'live') {
      const lag = Math.round(this.lagMs());
      if (this.blocked()) return `Blocked — your code ran for about ${lag} ms without a break. The loop could not move, so every request waited.`;
      if (this.slowed()) return `Slowed — some code ran long, and requests waited up to ${lag} ms. Check the Slow routes tab for the culprit.`;
      return 'Healthy — the loop is free, so each request is served as soon as it arrives.';
    }
    if (this.blocked()) return 'Blocked! A long task (a big loop, readFileSync, huge JSON) holds the only thread. The loop cannot move, so new requests pile up and wait.';
    return `${PHASES[this.current()]!.name}: ${PHASES[this.current()]!.text}`;
  });

  protected readonly lagText = computed(() => `${this.lagMs() < 10 ? this.lagMs().toFixed(1) : Math.round(this.lagMs())} ms`);
  protected readonly busyText = computed(() => `${Math.round(this.busy() * 100)}%`);

  constructor() {
    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = setInterval(() => {
      if (this.blocked()) {
        if (this.mode() === 'demo') this.waiting.update((w) => w + 1);
        return;
      }
      // Demo: one lap every ~6 s so each caption can be read. Live: faster when healthy, slower when busy.
      const lapMs = this.mode() === 'demo' ? 6000 : 2400 + this.busy() * 6000;
      this.angle.update((a) => (a + (360 * 100) / lapMs) % 360);
    }, reduced ? 1000 : 100);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected simulateBlock(): void {
    this.angle.set(0);
    this.waiting.set(0);
    this.demoBlocked.set(true);
    setTimeout(() => {
      this.demoBlocked.set(false);
      this.waiting.set(0);
    }, 2000);
  }
}
