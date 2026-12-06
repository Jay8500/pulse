import { Component, computed, input } from '@angular/core';

/**
 * "More from Spread Apps" — cross-links between Spread Apps products, with their logos.
 * The same file lives in every product site (tools, engine, pulse, pay, studio): keep the PRODUCTS list in sync.
 * Not listed on purpose: hospital/lab apps (hidden while employed) and Circles (paused — add it back when live).
 */
export const PRODUCTS = [
  { key: 'tools', name: 'Spread Apps Tools', line: '95+ free tools for India — photo resize, PDF, calculators', url: 'https://tools.spreadapps.in/', logo: 'brand/tools-logo.svg' },
  { key: 'engine', name: 'Spread Engine', line: 'A ready Angular app in one command', url: 'https://engine.spreadapps.in/', logo: 'brand/engine-logo.svg' },
  { key: 'pulse', name: 'Spread Pulse', line: 'Find out why your Node.js API is slow', url: 'https://pulse.spreadapps.in/', logo: 'brand/pulse-logo.svg' },
  { key: 'pay', name: 'Pay Guard', line: 'See why payment webhooks fail — in plain English', url: 'https://pay.spreadapps.in/', logo: 'brand/pay-logo.svg' },
  { key: 'studio', name: 'Spread Studio', line: 'Make Shorts, record your screen, pretty screenshots', url: 'https://studio.spreadapps.in/', logo: 'brand/studio-logo.svg' },
] as const;

@Component({
  selector: 'np-more-apps',
  template: `
    <section class="mx-auto max-w-6xl px-4 pt-14 pb-2" aria-labelledby="more-apps-h">
      <div class="flex flex-wrap items-end justify-between gap-2">
        <p id="more-apps-h" class="text-xs font-bold tracking-[0.12em] text-muted uppercase">More from Spread Apps</p>
        <a [href]="'https://spreadapps.in/?ref=' + current()" class="text-xs font-semibold text-brand hover:underline">See all at spreadapps.in →</a>
      </div>
      <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        @for (p of others(); track p.key) {
          <a [href]="p.url + '?ref=' + current()" target="_blank" rel="noopener"
             class="group flex items-center gap-3 rounded-2xl border border-line bg-white p-3 transition hover:-translate-y-0.5 hover:border-brand hover:shadow-md">
            <img [src]="p.logo" alt="" width="40" height="40" class="size-10 shrink-0 rounded-xl" loading="lazy" />
            <span class="min-w-0 text-sm">
              <b class="block text-ink group-hover:text-brand">{{ p.name }} <span class="font-normal text-muted">↗</span></b>
              <span class="block text-xs text-muted">{{ p.line }}</span>
            </span>
          </a>
        }
      </div>
    </section>
  `,
})
export class MoreFromApps {
  /** This site's own key — it is left out of the list, and used as ?ref= for the others. */
  readonly current = input.required<'tools' | 'engine' | 'pulse' | 'pay' | 'studio'>();
  protected readonly others = computed(() => PRODUCTS.filter((p) => p.key !== this.current()));
}
