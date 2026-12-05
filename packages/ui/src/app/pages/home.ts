import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CodeBlock } from '../shared/code-block';
import { GithubIcon, Icon } from '../shared/icon';
import { PulseLogo, PulseMark } from '../shared/logo';
import { SITE } from '../shared/site';
import { CODE, COMPAT, EXAMPLE_ALERT, FAQ, FEATURES, OPTIONS, PRIVACY, REMOTE, SERVER_TIMING, STEPS } from './content';

/** pulse.spreadapps.in — what Node Pulse does, in plain English, with install steps and a live sandbox link. */
@Component({
  selector: 'np-home',
  imports: [RouterLink, Icon, GithubIcon, PulseLogo, PulseMark, CodeBlock],
  template: `
    <header class="sticky top-0 z-30 border-b border-line/70 bg-white/85 backdrop-blur">
      <nav class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <a href="#top" aria-label="Node Pulse home"><np-logo [size]="30" /></a>
        <div class="hidden items-center gap-6 text-sm font-semibold text-muted md:flex">
          <a href="#how" class="hover:text-brand">How it works</a>
          <a href="#features" class="hover:text-brand">What it finds</a>
          <a href="#install" class="hover:text-brand">Install</a>
          <a href="#privacy" class="hover:text-brand">Privacy</a>
          <a href="#faq" class="hover:text-brand">FAQ</a>
          <a [href]="site.github" target="_blank" rel="noopener" class="hover:text-brand" aria-label="GitHub"><np-github [size]="18" /></a>
        </div>
        <a routerLink="/dashboard" class="btn btn-primary min-h-10 px-4 text-sm">Try live demo</a>
      </nav>
    </header>

    <main id="top">
      <!-- Hero -->
      <section class="relative overflow-hidden">
        <div class="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_75%_10%,#ccfbf1_0%,transparent_70%),radial-gradient(40%_40%_at_0%_80%,#f0fdfa_0%,transparent_70%)]"></div>
        <div class="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-10 pb-16 md:grid-cols-[1.05fr_1fr] md:pt-16 md:pb-24">
          <div>
            <p class="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-xs font-bold text-brand">
              <span class="relative flex size-2"><span class="absolute inline-flex size-full animate-ping rounded-full bg-brand-2 opacity-70"></span><span class="relative inline-flex size-2 rounded-full bg-brand"></span></span>
              v{{ site.version }} · Free &amp; open source · Made with <span class="text-rose-500">❤️</span> for India
            </p>
            <h1 class="mt-5 text-4xl leading-[1.08] font-extrabold sm:text-5xl md:text-[3.3rem]">
              See why your Node.js API is slow — <span class="bg-gradient-to-r from-brand to-brand-3 bg-clip-text text-transparent">in plain English.</span>
            </h1>
            <p class="mt-5 max-w-xl text-base text-muted sm:text-lg">
              Add <b class="text-ink">one line</b> to your Express app. Node Pulse shows whether the time goes to your code or your database,
              catches frozen servers, memory leaks and security mistakes — and gives you <b class="text-ink">the code to fix each one</b>.
            </p>
            <div class="mt-7 flex flex-wrap gap-3">
              <a routerLink="/dashboard" class="btn btn-primary"><svg lucideIcon="play" [size]="16" /> Try the live demo</a>
              <a href="#install" class="btn btn-ghost">Install guide <svg lucideIcon="chevron-right" [size]="18" /></a>
            </div>
            <div class="mt-5 max-w-md">
              <np-code file="terminal" [code]="'npm install ' + site.pkg" />
              @if (!site.onNpm) {
                <p class="mt-2 flex items-center gap-1.5 text-xs font-semibold text-warn"><svg lucideIcon="info" [size]="14" /> Publishing to npm very soon. Try the live demo meanwhile.</p>
              }
            </div>
            <p class="mt-4 text-xs text-muted">No cloud · No account · Zero dependencies · Node.js 18+</p>
          </div>

          <!-- What you see: a request split + an alert -->
          <div class="relative">
            <div class="absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-br from-brand-100 to-white blur-2xl"></div>
            <div class="card overflow-hidden shadow-2xl">
              <div class="flex items-center justify-between border-b border-line px-4 py-2.5">
                <span class="flex items-center gap-2 text-xs font-semibold text-muted"><np-mark [size]="18" /> localhost:4321/dashboard</span>
                <span class="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-good">
                  <span class="size-1.5 rounded-full bg-emerald-500"></span>Live
                </span>
              </div>
              <div class="space-y-4 p-4 sm:p-5">
                <div>
                  <p class="text-xs font-semibold text-muted">GET /api/orders · 640 ms to first byte</p>
                  <div class="mt-2 flex h-4 gap-0.5 overflow-hidden rounded-full">
                    <span class="h-full w-[6%] bg-node"></span><span class="h-full flex-1 bg-db"></span>
                  </div>
                  <div class="mt-1.5 flex justify-between text-xs">
                    <span class="inline-flex items-center gap-1.5"><i class="size-2 rounded-full bg-node"></i>Node.js 38 ms</span>
                    <span class="inline-flex items-center gap-1.5"><i class="size-2 rounded-full bg-db"></i>Database 602 ms</span>
                  </div>
                </div>
                <div class="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                  <p class="flex items-center gap-1.5 text-sm font-bold text-warn"><svg lucideIcon="warn" [size]="15" /> The database is the bottleneck</p>
                  <p class="mt-1 text-xs leading-relaxed text-slate-700">2 queries run one after another. Run them together with <code class="rounded bg-white px-1">Promise.all</code> and add an index on <code class="rounded bg-white px-1">orders.user_id</code>.</p>
                </div>
                <div class="grid grid-cols-3 gap-2 text-center">
                  <div class="rounded-xl bg-slate-50 p-2"><p class="text-[11px] text-muted">Event loop</p><p class="font-extrabold text-good">0.8 ms</p></div>
                  <div class="rounded-xl bg-slate-50 p-2"><p class="text-[11px] text-muted">Heap</p><p class="font-extrabold">62 MB</p></div>
                  <div class="rounded-xl bg-slate-50 p-2"><p class="text-[11px] text-muted">Security</p><p class="font-extrabold text-bad">2 to fix</p></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Stack strip -->
      <section class="border-y border-line bg-brand-50/40">
        <div class="mx-auto max-w-6xl px-4 py-8">
          <p class="text-center text-sm font-semibold text-muted">Works with the backend you already have</p>
          <div class="mt-4 flex flex-wrap justify-center gap-2">
            @for (s of strip; track s) { <span class="chip">{{ s }}</span> }
          </div>
        </div>
      </section>

      <!-- How it works -->
      <section id="how" class="mx-auto max-w-6xl px-4 pt-16">
        <p class="eyebrow">How it works</p>
        <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">Three steps. About two minutes.</h2>
        <p class="mt-2 max-w-2xl text-muted">Node Pulse lives inside your app as a small middleware. It watches every request and the Node.js engine itself,
          keeps the last 1,000 events in memory and shows them on a dashboard that your app serves on port 4321.</p>
        <ol class="mt-8 grid gap-4 md:grid-cols-3">
          @for (s of steps; track s.title; let i = $index) {
            <li class="card flex flex-col p-5">
              <span class="flex items-center gap-3">
                <span class="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-brand to-brand-2 text-white"><svg [lucideIcon]="s.icon" [size]="20" /></span>
                <span class="text-xs font-bold text-muted">STEP {{ i + 1 }}</span>
              </span>
              <h3 class="mt-4 text-lg font-bold">{{ s.title }}</h3>
              <p class="mt-1 flex-1 text-sm text-muted">{{ s.text }}</p>
              <np-code class="mt-4" [file]="s.file" [code]="s.code" />
            </li>
          }
        </ol>
      </section>

      <!-- Features -->
      <section id="features" class="mx-auto max-w-6xl px-4 pt-20">
        <p class="eyebrow">What it finds</p>
        <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">The questions every backend developer asks</h2>
        <div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          @for (f of features; track f.title) {
            <article class="card p-5 transition hover:-translate-y-1 hover:border-brand-3 hover:shadow-lg">
              <span class="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand"><svg [lucideIcon]="f.icon" [size]="22" /></span>
              <p class="mt-4 text-xs font-bold text-brand">{{ f.tag }}</p>
              <h3 class="mt-1 text-lg font-bold">{{ f.title }}</h3>
              <p class="mt-1 text-sm text-muted">{{ f.text }}</p>
            </article>
          }
        </div>
      </section>

      <!-- Every alert has a fix -->
      <section class="mx-auto max-w-6xl px-4 pt-20">
        <div class="grid items-start gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p class="eyebrow">Not just graphs</p>
            <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">Every alert tells you why — and how to fix it</h2>
            <p class="mt-3 text-muted">Most monitoring tools show a red line and leave you guessing. Node Pulse writes down what it measured,
              explains the usual cause in simple words, and gives you Node.js code you can paste.</p>
            <ul class="mt-5 space-y-2 text-sm">
              @for (p of alertPoints; track p) {
                <li class="flex gap-2"><svg lucideIcon="circle-check" [size]="18" class="mt-0.5 text-brand" />{{ p }}</li>
              }
            </ul>
            <a routerLink="/dashboard" class="btn btn-ghost mt-6"><svg lucideIcon="flask" [size]="16" class="text-brand" /> Cause a problem in the sandbox</a>
          </div>
          <article class="card overflow-hidden shadow-xl">
            <div class="flex items-start gap-3 border-b border-line p-4">
              <span class="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-warn"><svg lucideIcon="warn" [size]="12" />Warning</span>
              <p class="font-semibold leading-snug">{{ example.title }}</p>
            </div>
            <div class="space-y-3 p-4">
              <p class="eyebrow">Why this happens</p>
              <p class="text-sm leading-relaxed text-slate-700">{{ example.cause }}</p>
              <p class="eyebrow">How to fix it</p>
              <np-code file="fix" [code]="example.fix" />
            </div>
          </article>
        </div>
      </section>

      <!-- Install / code -->
      <section id="install" class="mx-auto max-w-6xl px-4 pt-20">
        <p class="eyebrow">Install</p>
        <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">Copy, paste, done</h2>
        <p class="mt-2 max-w-2xl text-muted">Pick your setup. The middleware goes first, before your routes. Database timing is optional — add one line if you want it.</p>
        @if (!site.onNpm) {
          <p class="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-warn"><svg lucideIcon="info" [size]="14" /> The package is being published to npm. These snippets will work as soon as it is live.</p>
        }
        <div class="mt-6 grid gap-4 lg:grid-cols-[14rem_1fr]">
          <div class="flex gap-2 overflow-x-auto lg:flex-col" role="tablist" aria-label="Setup examples">
            @for (c of code; track c.id) {
              <button type="button" role="tab" class="shrink-0 rounded-xl border px-3 py-2 text-left text-sm font-semibold transition"
                      [class]="tab() === c.id ? 'border-brand-3 bg-brand-50 text-brand' : 'border-line text-muted hover:text-ink'"
                      [attr.aria-selected]="tab() === c.id" (click)="tab.set(c.id)">{{ c.label }}</button>
            }
          </div>
          <np-code [file]="active().file" [code]="active().code" />
        </div>

        <div class="card mt-6 p-5">
          <h3 class="flex items-center gap-2 font-bold"><svg lucideIcon="terminal" [size]="18" class="text-brand" /> See it in Chrome too</h3>
          <p class="mt-1 text-sm text-muted">Every response gets a <code class="rounded bg-slate-100 px-1">Server-Timing</code> header. Open DevTools → Network → click a request → <b>Timing</b>:</p>
          <np-code class="mt-3" file="response headers" [code]="serverTiming" />
        </div>
      </section>

      <!-- Compatibility -->
      <section class="mx-auto max-w-6xl px-4 pt-20">
        <p class="eyebrow">Compatibility</p>
        <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">Your stack is probably already supported</h2>
        <div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          @for (c of compat; track c.title) {
            <div class="card p-5">
              <h3 class="font-bold">{{ c.title }}</h3>
              <div class="mt-3 flex flex-wrap gap-1.5">
                @for (i of c.items; track i) { <span class="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand">{{ i }}</span> }
              </div>
              <p class="mt-3 text-xs text-muted">{{ c.note }}</p>
            </div>
          }
        </div>
      </section>

      <!-- Privacy -->
      <section id="privacy" class="mx-auto max-w-6xl px-4 pt-20">
        <div class="rounded-[2rem] bg-[#0b1220] p-6 text-white sm:p-10">
          <p class="eyebrow !text-brand-3">Privacy &amp; safety</p>
          <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">Your data never leaves your server</h2>
          <p class="mt-2 max-w-2xl text-slate-300">Built for teams that cannot send data to a cloud service: banks, hospitals, government and air-gapped servers like Bharat Cloud.</p>
          <div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            @for (p of privacy; track p.title) {
              <div class="rounded-2xl border border-white/10 bg-white/5 p-5">
                <svg [lucideIcon]="p.icon" [size]="22" class="text-brand-3" />
                <h3 class="mt-3 font-bold">{{ p.title }}</h3>
                <p class="mt-1 text-sm text-slate-300">{{ p.text }}</p>
              </div>
            }
          </div>
          <np-code class="mt-8" file="remote access (optional)" [code]="remote" />
        </div>
      </section>

      <!-- Options -->
      <section class="mx-auto max-w-6xl px-4 pt-20">
        <p class="eyebrow">Options</p>
        <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">Good defaults. Change only what you need.</h2>
        <div class="card mt-6 overflow-x-auto">
          <table class="w-full min-w-[640px] text-sm">
            <thead class="border-b border-line text-left text-xs text-muted"><tr><th class="px-4 py-3 font-semibold">Option</th><th class="px-4 py-3 font-semibold">Default</th><th class="px-4 py-3 font-semibold">What it does</th></tr></thead>
            <tbody>
              @for (o of options; track o[0]) {
                <tr class="border-b border-line/60 last:border-0">
                  <td class="px-4 py-2.5 font-mono text-xs font-semibold text-brand">{{ o[0] }}</td>
                  <td class="px-4 py-2.5 font-mono text-xs">{{ o[1] }}</td>
                  <td class="px-4 py-2.5 text-muted">{{ o[2] }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <!-- FAQ -->
      <section id="faq" class="mx-auto max-w-3xl px-4 pt-20">
        <p class="eyebrow text-center">FAQ</p>
        <h2 class="mt-2 text-center text-3xl font-extrabold sm:text-4xl">Questions</h2>
        <div class="mt-8 space-y-3">
          @for (f of faq; track f.q) {
            <details class="card group p-5">
              <summary class="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold">{{ f.q }}
                <svg lucideIcon="chevron-down" [size]="18" class="text-muted transition group-open:rotate-180" /></summary>
              <p class="mt-3 text-sm leading-relaxed text-muted">{{ f.a }}</p>
            </details>
          }
        </div>
      </section>

      <!-- CTA -->
      <section class="mx-auto max-w-6xl px-4 py-20">
        <div class="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand to-brand-2 p-8 text-center text-white sm:p-12">
          <np-mark class="mx-auto" [size]="56" [light]="true" />
          <h2 class="mt-4 text-3xl font-extrabold sm:text-4xl">Stop guessing why it is slow.</h2>
          <p class="mx-auto mt-2 max-w-xl text-brand-50">Watch a pretend shop API break in the sandbox, read the explanation, copy the fix.</p>
          <div class="mt-6 flex flex-wrap justify-center gap-3">
            <a routerLink="/dashboard" class="btn bg-white text-brand hover:bg-brand-50"><svg lucideIcon="play" [size]="16" /> Open the live demo</a>
            <a [href]="site.github" target="_blank" rel="noopener" class="btn border border-white/40 text-white hover:bg-white/10"><np-github [size]="16" /> Star on GitHub</a>
          </div>
        </div>
      </section>
    </main>

    <footer class="border-t border-line">
      <div class="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-8 text-center text-sm text-muted sm:flex-row sm:justify-between sm:text-left">
        <np-logo [size]="26" />
        <p>A <a [href]="site.spreadApps" class="font-semibold text-ink hover:text-brand">Spread Apps™</a> product · Made with <span class="text-rose-500">❤️</span> for India · © {{ year }}</p>
        <div class="flex gap-4">
          <a [href]="site.engine" class="font-semibold hover:text-brand">Spread Engine</a>
          <a [href]="site.tools" class="font-semibold hover:text-brand">Free tools</a>
          <a [href]="site.github" target="_blank" rel="noopener" class="font-semibold hover:text-brand">GitHub</a>
        </div>
      </div>
    </footer>
  `,
})
export class Home {
  protected readonly site = SITE;
  protected readonly year = new Date().getFullYear();
  protected readonly steps = STEPS;
  protected readonly features = FEATURES;
  protected readonly example = EXAMPLE_ALERT;
  protected readonly code = CODE;
  protected readonly compat = COMPAT;
  protected readonly privacy = PRIVACY;
  protected readonly options = OPTIONS;
  protected readonly faq = FAQ;
  protected readonly strip = ['Express', 'NestJS', 'node:http', 'PostgreSQL', 'Prisma', 'MongoDB', 'Angular', 'React', 'Flutter', 'Android', 'Postman', 'Docker', 'PM2'];
  protected readonly alertPoints = [
    'Event loop blocked → names the route and shows a worker_threads fix',
    'Memory leak → bounded cache and heap snapshot code',
    'Slow database → Promise.all, indexes, N+1 fix',
    'Security → Helmet, CORS allow-list, rate limit code',
  ];

  protected readonly serverTiming = SERVER_TIMING;
  protected readonly remote = REMOTE;

  protected readonly tab = signal(CODE[0]!.id);
  protected readonly active = computed(() => CODE.find((c) => c.id === this.tab()) ?? CODE[0]!);
}
