import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CodeBlock } from '../shared/code-block';
import { GithubIcon, Icon } from '../shared/icon';
import { PulseLogo, PulseMark } from '../shared/logo';
import { SITE } from '../shared/site';
import { CODE, EXAMPLE_ALERT, FAQ, FEATURES, PRIVACY, STEPS, STEPS_CLI } from './content';

/** pulse.spreadapps.in — short, simple: what it is, 3 steps, what it finds, install, privacy, FAQ. */
@Component({
  selector: 'np-home',
  imports: [RouterLink, Icon, GithubIcon, PulseLogo, PulseMark, CodeBlock],
  template: `
    <header class="sticky top-0 z-30 border-b border-line/70 bg-white/85 backdrop-blur">
      <nav class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <a href="#top" aria-label="Spread Pulse home"><np-logo [size]="30" /></a>
        <div class="hidden items-center gap-6 text-sm font-semibold text-muted md:flex">
          <a href="#how" class="hover:text-brand">How to use</a>
          <a href="#features" class="hover:text-brand">Features</a>
          <a href="#install" class="hover:text-brand">Install</a>
          <a href="#faq" class="hover:text-brand">FAQ</a>
          @if (site.onNpm) { <a [href]="site.npm" target="_blank" rel="noopener" class="hover:text-brand">npm</a> }
          <a [href]="site.github" target="_blank" rel="noopener" class="hover:text-brand" aria-label="GitHub"><np-github [size]="18" /></a>
        </div>
        <a routerLink="/dashboard" class="btn btn-primary min-h-10 px-4 text-sm">Live demo</a>
      </nav>
    </header>

    <main id="top">
      <!-- Hero -->
      <section class="relative overflow-hidden">
        <div class="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_75%_10%,#ccfbf1_0%,transparent_70%),radial-gradient(40%_40%_at_0%_80%,#f0fdfa_0%,transparent_70%)]"></div>
        <div class="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-10 pb-14 md:grid-cols-[1.05fr_1fr] md:pt-16 md:pb-20">
          <div>
            <p class="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-xs font-bold text-brand">
              <span class="relative flex size-2"><span class="absolute inline-flex size-full animate-ping rounded-full bg-brand-2 opacity-70"></span><span class="relative inline-flex size-2 rounded-full bg-brand"></span></span>
              @if (site.onNpm) { v{{ site.version }} on npm · } Free &amp; open source · Made with <span class="text-rose-500">❤️</span> for India
            </p>
            <h1 class="mt-5 text-4xl leading-[1.08] font-extrabold sm:text-5xl md:text-[3.3rem]">
              Find out why your <span class="bg-gradient-to-r from-brand to-brand-3 bg-clip-text text-transparent">Node.js API is slow.</span>
            </h1>
            <p class="mt-5 max-w-xl text-base text-muted sm:text-lg">
              Add one line of code. Spread Pulse shows <b class="text-ink">what is slow</b>, <b class="text-ink">why</b>,
              and <b class="text-ink">the code to fix it</b> — in simple English.
            </p>
            <div class="mt-7 flex flex-wrap gap-3">
              <a routerLink="/dashboard" class="btn btn-primary"><svg lucideIcon="play" [size]="16" /> Try the live demo</a>
              <a href="#how" class="btn btn-ghost">How to use <svg lucideIcon="chevron-right" [size]="18" /></a>
            </div>
            <np-code class="mt-5 max-w-md" file="terminal" [code]="heroCommand" />
            @if (!site.onNpm) {
              <p class="mt-2 flex items-center gap-1.5 text-xs font-semibold text-warn"><svg lucideIcon="info" [size]="14" /> Publishing to npm in the next few days — try the live demo now.</p>
            }
            <p class="mt-3 text-xs text-muted">Free · No cloud · No sign-up · Node.js 18+</p>
          </div>

          <!-- What you see -->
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
                  <p class="text-xs font-semibold text-muted">GET /api/orders · 640 ms</p>
                  <div class="mt-2 flex h-4 gap-0.5 overflow-hidden rounded-full">
                    <span class="h-full w-[6%] bg-node"></span><span class="h-full flex-1 bg-db"></span>
                  </div>
                  <div class="mt-1.5 flex justify-between text-xs">
                    <span class="inline-flex items-center gap-1.5"><i class="size-2 rounded-full bg-node"></i>Your code 38 ms</span>
                    <span class="inline-flex items-center gap-1.5"><i class="size-2 rounded-full bg-db"></i>Database 602 ms</span>
                  </div>
                </div>
                <div class="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                  <p class="flex items-center gap-1.5 text-sm font-bold text-warn"><svg lucideIcon="warn" [size]="15" /> The database is slow</p>
                  <p class="mt-1 text-xs leading-relaxed text-slate-700">Run the 2 queries together with <code class="rounded bg-white px-1">Promise.all</code> and add an index.</p>
                </div>
                <div class="grid grid-cols-3 gap-2 text-center">
                  <div class="rounded-xl bg-slate-50 p-2"><p class="text-[11px] text-muted">Event loop</p><p class="font-extrabold text-good">OK</p></div>
                  <div class="rounded-xl bg-slate-50 p-2"><p class="text-[11px] text-muted">Memory</p><p class="font-extrabold">62 MB</p></div>
                  <div class="rounded-xl bg-slate-50 p-2"><p class="text-[11px] text-muted">Security</p><p class="font-extrabold text-bad">2 to fix</p></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- How to use -->
      <section id="how" class="border-y border-line bg-brand-50/40">
        <div class="mx-auto max-w-6xl px-4 py-14">
          <p class="eyebrow">How to use</p>
          <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">3 steps. 2 minutes.</h2>
          <ol class="mt-8 grid gap-4 md:grid-cols-3">
            @for (s of steps; track s.title; let i = $index) {
              <li class="card flex flex-col p-5">
                <span class="flex items-center gap-3">
                  <span class="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-brand to-brand-2 font-extrabold text-white">{{ i + 1 }}</span>
                  <span><b class="block">{{ s.title }}</b><span class="text-sm text-muted">{{ s.text }}</span></span>
                </span>
                <np-code class="mt-4" [file]="s.file" [code]="s.code" />
              </li>
            }
          </ol>
        </div>
      </section>

      <!-- Features -->
      <section id="features" class="mx-auto max-w-6xl px-4 pt-16">
        <p class="eyebrow">What it tells you</p>
        <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">Answers, not just graphs</h2>
        <div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          @for (f of features; track f.title) {
            <article class="card flex gap-4 p-5 transition hover:-translate-y-0.5 hover:border-brand-3 hover:shadow-lg">
              <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand"><svg [lucideIcon]="f.icon" [size]="22" /></span>
              <span><h3 class="font-bold">{{ f.title }}</h3><p class="mt-1 text-sm text-muted">{{ f.text }}</p></span>
            </article>
          }
        </div>
      </section>

      <!-- Problem + fix -->
      <section class="mx-auto max-w-6xl px-4 pt-16">
        <div class="grid items-center gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p class="eyebrow">Every problem comes with a fix</p>
            <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">It tells you why — and what to change</h2>
            <p class="mt-3 text-muted">No guessing. Each alert explains the problem in one or two lines and gives you code you can copy.</p>
            <a routerLink="/dashboard" class="btn btn-ghost mt-6"><svg lucideIcon="flask" [size]="16" class="text-brand" /> Break things in the demo</a>
          </div>
          <article class="card overflow-hidden shadow-xl">
            <div class="flex items-start gap-3 border-b border-line p-4">
              <span class="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-warn"><svg lucideIcon="warn" [size]="12" />Warning</span>
              <p class="font-semibold leading-snug">{{ example.title }}</p>
            </div>
            <div class="space-y-3 p-4">
              <p class="text-sm text-slate-700"><b>Why:</b> {{ example.cause }}</p>
              <np-code file="fix" [code]="example.fix" />
            </div>
          </article>
        </div>
      </section>

      <!-- Install -->
      <section id="install" class="mx-auto max-w-6xl px-4 pt-16">
        <p class="eyebrow">Install</p>
        <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">Copy, paste, done</h2>
        <p class="mt-2 text-muted">Prefer to add it by hand? Pick your setup. Database timing is optional.</p>
        @if (!site.onNpm) {
          <p class="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-warn"><svg lucideIcon="info" [size]="14" /> These work as soon as <b>spreadpulse</b> is on npm (next few days).</p>
        }
        <div class="mt-6 grid gap-4 lg:grid-cols-[12rem_1fr]">
          <div class="flex gap-2 overflow-x-auto lg:flex-col" role="tablist" aria-label="Setup examples">
            @for (c of code; track c.id) {
              <button type="button" role="tab" class="shrink-0 rounded-xl border px-3 py-2 text-left text-sm font-semibold transition"
                      [class]="tab() === c.id ? 'border-brand-3 bg-brand-50 text-brand' : 'border-line text-muted hover:text-ink'"
                      [attr.aria-selected]="tab() === c.id" (click)="tab.set(c.id)">{{ c.label }}</button>
            }
          </div>
          <np-code [file]="active().file" [code]="active().code" />
        </div>
      </section>

      <!-- Privacy -->
      <section class="mx-auto max-w-6xl px-4 pt-16">
        <div class="rounded-[2rem] bg-[#0b1220] p-6 text-white sm:p-10">
          <p class="eyebrow !text-brand-3">Safe &amp; private</p>
          <h2 class="mt-2 text-3xl font-extrabold sm:text-4xl">Your data stays on your server</h2>
          <div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            @for (p of privacy; track p.title) {
              <div class="rounded-2xl border border-white/10 bg-white/5 p-5">
                <svg [lucideIcon]="p.icon" [size]="22" class="text-brand-3" />
                <h3 class="mt-3 font-bold">{{ p.title }}</h3>
                <p class="mt-1 text-sm text-slate-300">{{ p.text }}</p>
              </div>
            }
          </div>
        </div>
      </section>

      <!-- FAQ -->
      <section id="faq" class="mx-auto max-w-3xl px-4 pt-16">
        <h2 class="text-center text-3xl font-extrabold sm:text-4xl">Questions</h2>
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
      <section class="mx-auto max-w-6xl px-4 py-16">
        <div class="rounded-[2rem] bg-gradient-to-br from-brand to-brand-2 p-8 text-center text-white sm:p-12">
          <np-mark class="mx-auto" [size]="56" [light]="true" />
          <h2 class="mt-4 text-3xl font-extrabold sm:text-4xl">Stop guessing. Start fixing.</h2>
          <p class="mx-auto mt-2 max-w-md text-brand-50">See it work in 30 seconds — no install needed.</p>
          <div class="mt-6 flex flex-wrap justify-center gap-3">
            <a routerLink="/dashboard" class="btn bg-white text-brand hover:bg-brand-50"><svg lucideIcon="play" [size]="16" /> Open the live demo</a>
            <a [href]="site.github" target="_blank" rel="noopener" class="btn border border-white/40 text-white hover:bg-white/10"><np-github [size]="16" /> GitHub</a>
          </div>
        </div>
      </section>
    </main>

    <footer class="border-t border-line">
      <div class="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-8 text-center text-sm text-muted sm:flex-row sm:justify-between sm:text-left">
        <np-logo [size]="26" />
        <p>A <a [href]="site.spreadApps" class="font-semibold text-ink hover:text-brand">Spread Apps™</a> product · Made with <span class="text-rose-500">❤️</span> for India · © {{ year }}</p>
        <div class="flex gap-4">
          @if (site.onNpm) { <a [href]="site.npm" target="_blank" rel="noopener" class="font-semibold hover:text-brand">npm</a> }
          <a [href]="site.github" target="_blank" rel="noopener" class="font-semibold hover:text-brand">GitHub</a>
          <a [href]="site.engine" class="font-semibold hover:text-brand">Spread Engine</a>
          <a [href]="site.tools" class="font-semibold hover:text-brand">Free tools</a>
        </div>
      </div>
    </footer>
  `,
})
export class Home {
  protected readonly site = SITE;
  protected readonly year = new Date().getFullYear();
  protected readonly steps = SITE.cliReady ? STEPS_CLI : STEPS;
  protected readonly heroCommand = SITE.cliReady ? 'npx ' + SITE.pkg + ' init' : 'npm install ' + SITE.pkg;
  protected readonly features = FEATURES;
  protected readonly example = EXAMPLE_ALERT;
  protected readonly code = CODE;
  protected readonly privacy = PRIVACY;
  protected readonly faq = FAQ;

  protected readonly tab = signal(CODE[0]!.id);
  protected readonly active = computed(() => CODE.find((c) => c.id === this.tab()) ?? CODE[0]!);
}
