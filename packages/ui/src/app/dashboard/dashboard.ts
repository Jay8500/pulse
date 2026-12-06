import { Component, OnDestroy, OnInit, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Icon } from '../shared/icon';
import { PulseLogo } from '../shared/logo';
import { MoreFromApps } from '../shared/more-from-apps';
import { duration } from './format';
import { PulseStore } from './pulse-store';
import type { Scenario } from './sandbox';
import { TabLoop } from './tab-loop';
import { TabOverview } from './tab-overview';
import { TabRoutes } from './tab-routes';
import { TabSecurity } from './tab-security';

type TabId = 'overview' | 'loop' | 'routes' | 'security';

const TABS: Array<{ id: TabId; label: string; short: string; icon: string }> = [
  { id: 'overview', label: 'Overview & TTFB split', short: 'Overview', icon: 'activity' },
  { id: 'loop', label: 'Event loop & memory', short: 'Loop & memory', icon: 'gauge' },
  { id: 'routes', label: 'Slow routes & queries', short: 'Routes & DB', icon: 'database' },
  { id: 'security', label: 'Security & traffic', short: 'Security', icon: 'shield-check' },
];

const SCENARIOS: Array<{ id: Scenario; label: string; icon: string; tab: TabId }> = [
  { id: 'block', label: 'Block the event loop', icon: 'zap', tab: 'loop' },
  { id: 'leak', label: 'Start a memory leak', icon: 'memory', tab: 'loop' },
  { id: 'slow-query', label: 'Run a slow query', icon: 'database', tab: 'routes' },
  { id: 'attack', label: 'Password-guessing attack', icon: 'key', tab: 'security' },
  { id: 'cors', label: 'Bad CORS setup', icon: 'globe', tab: 'security' },
];

@Component({
  selector: 'np-dashboard',
  imports: [RouterLink, Icon, PulseLogo, TabOverview, TabLoop, TabRoutes, TabSecurity, MoreFromApps],
  template: `
    <header class="sticky top-0 z-30 border-b border-line/70 bg-white/90 backdrop-blur">
      <div class="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4">
        <div class="flex items-center gap-3">
          <a routerLink="/" aria-label="Spread Pulse home"><np-logo [size]="28" /></a>
          <a routerLink="/" class="btn btn-ghost btn-sm" aria-label="Back to the Spread Pulse home page"><svg lucideIcon="chevron-right" [size]="15" class="rotate-180" /> Home</a>
        </div>
        <div class="flex items-center gap-2">
          <span class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold" [class]="modeView().cls">
            @if (store.mode() === 'live') {
              <span class="relative flex size-2"><span class="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-70"></span><span class="relative inline-flex size-2 rounded-full bg-emerald-500"></span></span>
            } @else {
              <svg [lucideIcon]="modeView().icon" [size]="13" />
            }
            {{ modeView().text }}
          </span>
          @if (store.mode() === 'live' || store.mode() === 'sandbox') {
            <button type="button" class="btn btn-ghost btn-sm" (click)="store.togglePause()" [attr.aria-pressed]="store.paused()">
              <svg [lucideIcon]="store.paused() ? 'play' : 'timer'" [size]="15" /> {{ store.paused() ? 'Resume' : 'Pause' }}
            </button>
          }
        </div>
      </div>
    </header>

    @if (store.mode() === 'locked') {
      <main class="mx-auto max-w-xl px-4 py-16 text-center">
        <span class="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand"><svg lucideIcon="lock" [size]="28" /></span>
        <h1 class="mt-4 text-2xl font-extrabold">This dashboard is protected</h1>
        <p class="mt-2 text-muted">The app was started with a <code>secret</code>. Open the dashboard once with your secret in the address:</p>
        <p class="mt-4 rounded-xl bg-slate-100 px-4 py-3 font-mono text-sm break-all">{{ origin }}/dashboard?token=YOUR_SECRET</p>
        <p class="mt-3 text-sm text-muted">The token is swapped for a secure cookie and removed from the address bar.</p>
      </main>
    } @else {
      <main class="mx-auto max-w-7xl px-4 pt-5 pb-16">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 class="text-2xl font-extrabold">{{ heading() }}</h1>
            @if (store.info(); as i) {
              <p class="mt-0.5 text-sm text-muted">Node {{ i.node }} · {{ i.platform }} · pid {{ i.pid }} · up {{ uptime() }} · agent v{{ i.version }}</p>
            }
          </div>
          @if (store.isSandbox()) {
            <a routerLink="/" fragment="install" class="btn btn-primary btn-sm"><svg lucideIcon="package" [size]="15" /> Use it on my app</a>
          }
        </div>

        @if (store.isSandbox()) {
          <section class="mt-4 rounded-2xl border border-brand-100 bg-brand-50/60 p-4">
            <p class="flex items-start gap-2 text-sm text-ink"><svg lucideIcon="flask" [size]="18" class="mt-0.5 text-brand" />
              <span><b>Demo:</b> a pretend shop API running in your browser. Press a button to cause a problem — then open the alert to see why it happened and how to fix it.</span></p>
            <div class="mt-3 flex flex-wrap gap-2">
              @for (s of scenarios; track s.id) {
                <button type="button" class="btn btn-ghost btn-sm" (click)="run(s.id, s.tab)"><svg [lucideIcon]="s.icon" [size]="15" class="text-brand" /> {{ s.label }}</button>
              }
              <button type="button" class="btn btn-ghost btn-sm text-muted" (click)="store.resetSandbox()"><svg lucideIcon="reset" [size]="15" /> Reset</button>
            </div>
          </section>
        }

        <nav class="mt-5 flex gap-1 overflow-x-auto border-b border-line" role="tablist" aria-label="Dashboard sections">
          @for (t of tabs; track t.id) {
            <button type="button" role="tab" class="-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold transition"
                    [class]="active() === t.id ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink'"
                    [attr.aria-selected]="active() === t.id" (click)="go(t.id)">
              <svg [lucideIcon]="t.icon" [size]="16" />
              <span class="hidden sm:inline">{{ t.label }}</span><span class="sm:hidden">{{ t.short }}</span>
              @if (t.id === 'overview' && alertCount() > 0) {
                <span class="rounded-full bg-amber-100 px-1.5 text-[11px] text-warn">{{ alertCount() }}</span>
              }
            </button>
          }
        </nav>

        <div class="mt-5" role="tabpanel">
          @switch (active()) {
            @case ('overview') { <np-tab-overview /> }
            @case ('loop') { <np-tab-loop /> }
            @case ('routes') { <np-tab-routes /> }
            @case ('security') { <np-tab-security /> }
          }
        </div>
      </main>
      <np-more-apps current="pulse" />
      <div class="h-12"></div>
    }
  `,
})
export class Dashboard implements OnInit, OnDestroy {
  protected readonly store = inject(PulseStore);
  private readonly router = inject(Router);
  /** ?tab=loop (bound by withComponentInputBinding) */
  readonly tab = input<string>();
  /** ?sandbox=1 forces sandbox even on localhost */
  readonly sandbox = input<string>();

  protected readonly tabs = TABS;
  protected readonly scenarios = SCENARIOS;
  protected readonly origin = typeof location === 'undefined' ? '' : location.origin;

  protected readonly active = computed<TabId>(() => (TABS.some((t) => t.id === this.tab()) ? (this.tab() as TabId) : 'overview'));
  protected readonly alertCount = computed(() => this.store.alerts().length);
  protected readonly uptime = computed(() => duration(this.store.info()?.uptimeS ?? 0));
  protected readonly heading = computed(() => (this.store.isSandbox() ? 'Live sandbox' : 'Your API right now'));

  protected readonly modeView = computed(() => {
    switch (this.store.mode()) {
      case 'live': return { text: this.store.paused() ? 'Paused' : 'Live', icon: 'wifi', cls: 'border-emerald-200 bg-emerald-50 text-good' };
      case 'sandbox': return { text: this.store.paused() ? 'Paused' : 'Sandbox', icon: 'flask', cls: 'border-brand-100 bg-brand-50 text-brand' };
      case 'reconnecting': return { text: 'Reconnecting…', icon: 'wifi-off', cls: 'border-amber-200 bg-amber-50 text-warn' };
      case 'locked': return { text: 'Locked', icon: 'lock', cls: 'border-line bg-slate-50 text-muted' };
      default: return { text: 'Connecting…', icon: 'radio', cls: 'border-line bg-slate-50 text-muted' };
    }
  });

  ngOnInit(): void {
    this.store.start(this.sandbox() === '1');
  }

  ngOnDestroy(): void {
    this.store.stop();
  }

  protected go(tab: TabId): void {
    void this.router.navigate([], { queryParams: { tab: tab === 'overview' ? null : tab }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected run(s: Scenario, tab: TabId): void {
    this.store.trigger(s);
    this.go(tab);
  }
}
