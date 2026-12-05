import { Component, computed, inject } from '@angular/core';
import type { ClientKind } from '@agent/types';
import { donut, hbars } from './chart-options';
import { Chart } from './charts';
import { PulseStore } from './pulse-store';
import { AlertCard, Kpi, StatusPill } from './widgets';

const SECURITY_KINDS = new Set([
  'missing-security-headers', 'x-powered-by', 'cors-wildcard', 'cors-reflects-origin',
  'cors-preflight-failing', 'auth-no-rate-limit', 'auth-failure-burst', 'rate-limit-burst',
]);

const KIND_LABEL: Record<ClientKind, string> = {
  browser: 'Browsers (web apps)',
  'mobile-app': 'Mobile apps',
  'api-tool': 'API tools (Postman, curl)',
  server: 'Other servers',
  bot: 'Bots',
  unknown: 'Unknown',
};

const CHECK_HELP: Record<string, string> = {
  'security-headers': 'Headers that stop clickjacking, MIME sniffing and HTTPS downgrades. Helmet adds them in one line.',
  'x-powered-by': 'Telling everyone you run Express helps attackers pick exploits. Turn it off.',
  cors: 'Which websites may call your API from a browser. Never echo any origin while allowing cookies.',
  'rate-limit': 'Login, OTP and token routes need a limit, or a script can try thousands of passwords a minute.',
};

@Component({
  selector: 'np-tab-security',
  imports: [Kpi, StatusPill, Chart, AlertCard],
  template: `
    <section>
      <h2 class="text-lg font-bold">Security checklist</h2>
      <p class="text-sm text-muted">Checked from the response headers your API already sends. Spread Pulse never sends traffic or reads request bodies.</p>
      <div class="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        @for (c of checks(); track c.id) {
          <article class="card p-4">
            <div class="flex items-start justify-between gap-2">
              <h3 class="font-semibold leading-snug">{{ c.title }}</h3>
              <np-status [status]="c.status" />
            </div>
            <p class="mt-2 text-sm text-slate-700">{{ c.detail }}</p>
            <p class="mt-2 text-xs text-muted">{{ help(c.id) }}</p>
          </article>
        } @empty {
          <div class="card p-6 text-sm text-muted sm:col-span-2 xl:col-span-4">The checklist fills in after the first few requests.</div>
        }
      </div>
    </section>

    <div class="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <np-kpi label="Failed logins (1 min)" icon="key" [value]="failedLogins()" hint="401 / 403 responses" [tone]="failedLogins() !== '0' ? 'warn' : 'ok'" />
      <np-kpi label="Rate-limited (1 min)" icon="shield-check" [value]="rateLimited()" hint="429 responses" />
      <np-kpi label="Client types" icon="users" [value]="kindsCount()" hint="Seen in recent traffic" />
      <np-kpi label="Security alerts" icon="shield-alert" [value]="alertCount()" hint="In this session" [tone]="alertCount() !== '0' ? 'warn' : 'ok'" />
    </div>

    <div class="mt-4 grid gap-4 lg:grid-cols-3">
      <section class="card p-4 sm:p-5">
        <h2 class="font-bold">Who calls your API</h2>
        <p class="text-xs text-muted">Detected from the User-Agent and Origin headers.</p>
        <np-chart class="mt-3" [options]="kindChart()" [height]="300" label="Requests by client type" />
      </section>
      <section class="card p-4 sm:p-5">
        <h2 class="font-bold">Apps &amp; tools</h2>
        <p class="text-xs text-muted">Frontend guessed from the dev-server port, or set it with an <code>x-client-app</code> header.</p>
        <np-chart class="mt-3" [options]="appChart()" [height]="300" label="Requests by app or tool" />
      </section>
      <section class="card p-4 sm:p-5">
        <h2 class="font-bold">Response status codes</h2>
        <p class="text-xs text-muted">Last {{ store.requests().length }} requests.</p>
        <np-chart class="mt-3" [options]="statusChart()" [height]="300" label="Responses by status code" />
      </section>
    </div>

    <section class="card mt-4 p-4 sm:p-5">
      <h2 class="font-bold">Failed logins by IP</h2>
      <p class="text-xs text-muted">Many failures from one IP in a minute is password guessing.</p>
      @if (byIp().length) {
        <np-chart class="mt-3" [options]="ipChart()" [height]="ipHeight()" label="Failed logins by IP address" />
      } @else {
        <p class="mt-4 text-sm text-muted">No failed logins in the last minute. 👍</p>
      }
    </section>

    <section class="mt-4">
      <h2 class="text-lg font-bold">Security &amp; traffic alerts</h2>
      <div class="mt-3 space-y-3">
        @for (a of alerts(); track a.seq) {
          <np-alert [alert]="a" [now]="store.now()" />
        } @empty {
          <div class="card p-6 text-center text-sm text-muted">No security problems found.</div>
        }
      </div>
    </section>
  `,
})
export class TabSecurity {
  protected readonly store = inject(PulseStore);
  protected readonly checks = computed(() => this.store.stats().security.checks);
  protected readonly alerts = computed(() => this.store.alerts().filter((a) => SECURITY_KINDS.has(a.kind)));
  protected readonly alertCount = computed(() => String(this.alerts().length));
  protected readonly failedLogins = computed(() => String(this.store.stats().security.authFailures.reduce((s, f) => s + f.count, 0)));
  protected readonly rateLimited = computed(() => String(this.store.stats().security.rateLimited));

  private count(keys: string[]): Array<{ label: string; value: number }> {
    const m = new Map<string, number>();
    for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
    return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  }

  protected readonly byKind = computed(() => this.count(this.store.requests().map((r) => KIND_LABEL[r.client.kind])));
  protected readonly kindsCount = computed(() => String(this.byKind().length));
  protected readonly byApp = computed(() => this.count(this.store.requests().map((r) => r.client.framework ?? r.client.name)));
  protected readonly byIp = computed(() => this.store.stats().security.authFailures.map((f) => ({ label: f.ip, value: f.count })));
  protected readonly statuses = computed(() =>
    this.count(this.store.requests().map((r) => (r.status >= 500 ? '5xx server error' : r.status >= 400 ? '4xx client error' : r.status >= 300 ? '3xx redirect' : '2xx success'))),
  );

  protected readonly kindChart = computed(() => donut(this.byKind().map((d) => ({ name: d.label, value: d.value }))));
  protected readonly appChart = computed(() => hbars(this.byApp()));
  protected readonly ipHeight = computed(() => 40 + this.byIp().length * 34);
  protected readonly ipChart = computed(() => hbars(this.byIp(), 'count', '#b45309'));
  protected readonly statusChart = computed(() => donut(this.statuses().map((d) => ({ name: d.label, value: d.value }))));

  protected help(id: string): string {
    return CHECK_HELP[id] ?? '';
  }
}
