import { Component, afterNextRender } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CodeBlock } from '../shared/code-block';
import { EventLoopViz } from '../shared/event-loop-viz';
import { Icon } from '../shared/icon';
import { SiteFooter, SiteHeader } from '../shared/site-chrome';
import { CHAPTERS, LESSON_COUNT, PATHS, TERM_COUNT } from './learn-content';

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
          <p class="mt-4 max-w-2xl text-muted sm:text-lg">For everyone — developers, testers, managers and students. {{ lessonCount }} short answers with things to try yourself,
            interview questions, a quiz and a {{ termCount }}-word glossary. No experience needed.</p>

          <p class="mt-8 text-sm font-bold">Start here — pick your path:</p>
          <div class="mt-3 grid gap-3 md:grid-cols-3">
            @for (p of paths; track p.title) {
              <div class="card flex flex-col p-5">
                <div class="flex items-center justify-between gap-2">
                  <span class="flex items-center gap-2 font-bold"><svg [lucideIcon]="p.icon" [size]="18" class="text-brand" />{{ p.title }}</span>
                  <span class="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand">{{ p.time }}</span>
                </div>
                <p class="mt-1 text-sm text-muted">{{ p.text }}</p>
                <div class="mt-3 flex flex-wrap gap-1.5">
                  @for (id of p.chapters; track id) {
                    <a [routerLink]="[]" [fragment]="id" class="rounded-full border border-line px-2 py-0.5 text-xs font-semibold hover:border-brand-3 hover:text-brand">{{ chapterNumber(id) }}. {{ chapterTitle(id) }}</a>
                  }
                </div>
              </div>
            }
          </div>

          <p class="mt-8 text-sm font-bold">All chapters:</p>
          <div class="mt-3 flex flex-wrap gap-2">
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

              @if (c.quiz) {
                <ol class="mt-6 space-y-3">
                  @for (item of c.quiz; track item.q; let qi = $index) {
                    <li>
                      <details class="card group p-5">
                        <summary class="flex cursor-pointer list-none items-start gap-3 font-semibold">
                          <span class="grid size-7 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand">{{ qi + 1 }}</span>
                          <span class="flex-1">{{ item.q }}</span>
                          <span class="shrink-0 text-xs font-bold text-brand group-open:hidden">Show answer</span>
                        </summary>
                        <p class="mt-3 ml-10 flex gap-2 text-sm text-slate-700"><svg lucideIcon="circle-check" [size]="18" class="shrink-0 text-good" />{{ item.a }}</p>
                      </details>
                    </li>
                  }
                </ol>
              }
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
                    @if (l.map) {
                      <dl class="mt-4 overflow-hidden rounded-xl border border-line text-sm">
                        @for (row of l.map; track row[0]; let last = $last) {
                          <div class="grid grid-cols-[minmax(7rem,38%)_1fr] gap-3 px-4 py-2.5" [class.border-b]="!last" [class.border-line]="!last">
                            <dt class="font-bold text-ink">{{ row[0] }}</dt>
                            <dd class="text-slate-700">{{ row[1] }}</dd>
                          </div>
                        }
                      </dl>
                    }
                    @if (l.whys) {
                      <div class="mt-4 rounded-xl border border-line p-4">
                        <p class="text-xs font-bold tracking-wide text-brand">ASK "WHY?" 5 TIMES</p>
                        <ol class="mt-2 space-y-2 text-sm">
                          @for (w of l.whys; track w; let wi = $index) {
                            <li class="flex gap-3">
                              <span class="grid size-6 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-white">{{ wi + 1 }}</span>
                              <span class="text-slate-700"><b class="text-ink">{{ whyQ(w) }}</b> {{ whyA(w) }}</span>
                            </li>
                          }
                        </ol>
                      </div>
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
                    @if (l.tryIt; as t) {
                      <div class="mt-4 rounded-2xl border border-brand-100 bg-brand-50/50 p-4">
                        <p class="flex items-center gap-2 text-sm font-bold text-brand"><svg lucideIcon="terminal" [size]="16" /> Try it yourself</p>
                        <np-code class="mt-2" [file]="t.file ?? 'terminal'" [code]="t.code" />
                        <p class="mt-3 text-xs font-bold text-muted">YOU WILL SEE</p>
                        <pre class="mt-1 overflow-x-auto rounded-xl border border-line bg-white p-3 font-mono text-[12.5px] leading-relaxed text-ink">{{ t.output }}</pre>
                        @if (t.note) { <p class="mt-2 text-sm text-slate-700">{{ t.note }}</p> }
                      </div>
                    }
                    @if (l.say) {
                      <div class="mt-4 rounded-2xl border-l-4 border-brand bg-slate-50 px-4 py-3">
                        <p class="text-xs font-bold tracking-wide text-brand">IN THE INTERVIEW, SAY:</p>
                        <p class="mt-1 text-[15px] leading-relaxed text-ink">“{{ l.say }}”</p>
                      </div>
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

    <np-site-footer page="learn" />
  `,
})
export class Learn {
  protected readonly chapters = CHAPTERS;
  protected readonly lessonCount = LESSON_COUNT;
  protected readonly termCount = TERM_COUNT;
  protected readonly paths = PATHS;

  /** "Why X? → because Y" → bold question, plain answer. */
  protected whyQ(w: string): string {
    return w.split('→')[0]!.trim();
  }

  protected whyA(w: string): string {
    const i = w.indexOf('→');
    return i === -1 ? '' : '→ ' + w.slice(i + 1).trim();
  }

  protected chapterTitle(id: string): string {
    return CHAPTERS.find((c) => c.id === id)?.title ?? id;
  }

  protected chapterNumber(id: string): number {
    return CHAPTERS.findIndex((c) => c.id === id) + 1;
  }

  constructor() {
    // Opening /learn#event-loop directly: the lessons render after the router tries to scroll, so scroll once they exist.
    afterNextRender(() => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
    });
  }
}
