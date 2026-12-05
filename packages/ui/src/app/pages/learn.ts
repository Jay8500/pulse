import { Component, afterNextRender } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CodeBlock } from '../shared/code-block';
import { EventLoopViz } from '../shared/event-loop-viz';
import { Icon } from '../shared/icon';
import { SiteFooter, SiteHeader } from '../shared/site-chrome';
import { CHAPTERS, LESSON_COUNT, TERM_COUNT } from './learn-content';

/** pulse.spreadapps.in/learn — Node.js from zero, in simple English. */
@Component({
  selector: 'np-learn',
  imports: [RouterLink, Icon, CodeBlock, SiteHeader, SiteFooter, EventLoopViz],
  template: `
    <np-site-header />

    <main>
      <section class="relative overflow-hidden border-b border-line">
        <div class="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_60%_at_80%_0%,#ccfbf1_0%,transparent_70%)]"></div>
        <div class="mx-auto max-w-6xl px-4 py-12 md:py-16">
          <p class="eyebrow">Learn Node.js</p>
          <h1 class="mt-2 max-w-3xl text-4xl leading-tight font-extrabold sm:text-5xl">Node.js from zero — <span class="text-brand">in simple English.</span></h1>
          <p class="mt-4 max-w-2xl text-muted sm:text-lg">{{ lessonCount }} short answers to the questions every developer asks — what a CPU core is, what V8 does, what npm install really does,
            what the event loop is and why APIs get slow — plus a {{ termCount }}-word glossary. About 25 minutes from start to end.</p>
          <div class="mt-6 flex flex-wrap gap-2">
            @for (c of chapters; track c.id; let i = $index) {
              <a [routerLink]="[]" [fragment]="c.id" class="chip hover:border-brand-3 hover:text-brand"><span class="text-brand">{{ i + 1 }}.</span> {{ c.title }}</a>
            }
          </div>
        </div>
      </section>

      <div class="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[15rem_1fr]">
        <!-- Table of contents -->
        <aside class="hidden lg:block">
          <nav class="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto pr-2 text-sm" aria-label="Lessons">
            @for (c of chapters; track c.id; let i = $index) {
              <a [routerLink]="[]" [fragment]="c.id" class="mt-4 block font-bold first:mt-0 hover:text-brand">{{ i + 1 }}. {{ c.title }}</a>
              @for (l of c.lessons; track l.id) {
                <a [routerLink]="[]" [fragment]="l.id" class="block truncate border-l border-line py-1 pl-3 text-muted hover:border-brand hover:text-brand" [title]="l.q">{{ l.q }}</a>
              }
            }
          </nav>
        </aside>

        <!-- Lessons -->
        <div class="min-w-0 space-y-14">
          @for (c of chapters; track c.id; let ci = $index) {
            <section [id]="c.id">
              <div class="flex items-center gap-3">
                <span class="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-brand to-brand-2 text-white"><svg [lucideIcon]="c.icon" [size]="22" /></span>
                <div>
                  <p class="text-xs font-bold text-brand">CHAPTER {{ ci + 1 }}</p>
                  <h2 class="text-2xl font-extrabold sm:text-3xl">{{ c.title }}</h2>
                </div>
              </div>
              <p class="mt-2 text-muted">{{ c.intro }}</p>

              @if (c.terms) {
                <dl class="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  @for (t of c.terms; track t.term) {
                    <div class="card p-4">
                      <dt class="flex flex-wrap items-baseline justify-between gap-2">
                        <span class="font-mono text-sm font-bold text-ink">{{ t.term }}</span>
                        <span class="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand">{{ t.word }}</span>
                      </dt>
                      <dd class="mt-1.5 text-sm text-muted">{{ t.meaning }}</dd>
                    </div>
                  }
                </dl>
              }
              <div class="mt-6 space-y-4">
                @for (l of c.lessons; track l.id) {
                  <article [id]="l.id" class="card scroll-mt-24 p-5 sm:p-6">
                    <h3 class="text-lg font-bold">{{ l.q }}</h3>
                    <p class="mt-2 leading-relaxed text-slate-700">{{ l.a }}</p>

                    @if (l.analogy) {
                      <p class="mt-3 rounded-xl bg-brand-50 px-4 py-3 text-sm text-ink"><b>Think of it like this:</b> {{ l.analogy }}</p>
                    }
                    @if (l.points) {
                      <ul class="mt-3 space-y-1.5 text-sm text-slate-700">
                        @for (p of l.points; track p) { <li class="flex gap-2"><svg lucideIcon="check" [size]="16" class="mt-0.5 text-brand" />{{ p }}</li> }
                      </ul>
                    }
                    @if (l.steps) {
                      <ol class="mt-3 space-y-2 text-sm">
                        @for (s of l.steps; track s; let si = $index) {
                          <li class="flex gap-3"><span class="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand">{{ si + 1 }}</span><span class="text-slate-700">{{ s }}</span></li>
                        }
                      </ol>
                    }
                    @if (l.viz) {
                      <div class="mt-4 rounded-2xl border border-line bg-white p-4"><np-event-loop mode="demo" /></div>
                    }
                    @if (l.diagram) {
                      <pre class="mt-4 overflow-x-auto rounded-xl border border-line bg-slate-50 p-4 font-mono text-[12.5px] leading-relaxed text-ink">{{ l.diagram }}</pre>
                    }
                    @if (l.code) {
                      <np-code class="mt-4" [file]="l.code.file" [code]="l.code.code" />
                    }
                    @if (l.fix) {
                      <p class="mt-3 flex gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm"><svg lucideIcon="circle-check" [size]="18" class="mt-0.5 shrink-0 text-good" /><span><b>Fix:</b> {{ l.fix }}</span></p>
                    }
                    @if (l.why || l.see) {
                      <div class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                        @if (l.why) { <p class="flex gap-2 text-sm text-muted"><svg lucideIcon="sparkles" [size]="16" class="mt-0.5 shrink-0 text-brand" />{{ l.why }}</p> }
                        @if (l.see) {
                          <a routerLink="/dashboard" [queryParams]="{ tab: l.see.tab === 'overview' ? null : l.see.tab }" class="btn btn-ghost btn-sm"><svg lucideIcon="play" [size]="14" class="text-brand" /> {{ l.see.text }}</a>
                        }
                      </div>
                    }
                  </article>
                }
              </div>
            </section>
          }

          <section class="rounded-[2rem] bg-gradient-to-br from-brand to-brand-2 p-8 text-center text-white">
            <h2 class="text-2xl font-extrabold sm:text-3xl">Now see it on your own API</h2>
            <p class="mx-auto mt-2 max-w-md text-brand-50">Spread Pulse shows the event loop, memory and database time of your server — live.</p>
            <div class="mt-5 flex flex-wrap justify-center gap-3">
              <a routerLink="/dashboard" class="btn bg-white text-brand hover:bg-brand-50"><svg lucideIcon="play" [size]="16" /> Open the live demo</a>
              <a routerLink="/" fragment="how" class="btn border border-white/40 text-white hover:bg-white/10">Set it up in 2 minutes</a>
            </div>
          </section>
        </div>
      </div>
    </main>

    <np-site-footer />
  `,
})
export class Learn {
  protected readonly chapters = CHAPTERS;
  protected readonly lessonCount = LESSON_COUNT;
  protected readonly termCount = TERM_COUNT;

  constructor() {
    // Opening /learn#event-loop directly: the lessons render after the router tries to scroll, so scroll once they exist.
    afterNextRender(() => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
    });
  }
}
