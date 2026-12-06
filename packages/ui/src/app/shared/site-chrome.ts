import { Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { GithubIcon } from './icon';
import { PulseLogo } from './logo';
import { Feedback } from './feedback';
import { MoreFromApps } from './more-from-apps';
import { SITE } from './site';

/** Top bar shared by the home page and the Learn page. */
@Component({
  selector: 'np-site-header',
  imports: [RouterLink, RouterLinkActive, PulseLogo, GithubIcon],
  template: `
    <header class="sticky top-0 z-30 border-b border-line/70 bg-white/85 backdrop-blur">
      <nav class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <a routerLink="/" aria-label="Spread Pulse home"><np-logo [size]="30" /></a>
        <div class="hidden items-center gap-6 text-sm font-semibold text-muted md:flex">
          <a routerLink="/" fragment="how" class="hover:text-brand">How to use</a>
          <a routerLink="/" fragment="features" class="hover:text-brand">Features</a>
          <a routerLink="/learn" routerLinkActive="text-brand" class="hover:text-brand">Learn Node.js</a>
          <a routerLink="/" fragment="faq" class="hover:text-brand">FAQ</a>
          @if (site.onNpm) { <a [href]="site.npm" target="_blank" rel="noopener" class="hover:text-brand">npm</a> }
          <a [href]="site.github" target="_blank" rel="noopener" class="hover:text-brand" aria-label="GitHub"><np-github [size]="18" /></a>
        </div>
        <div class="flex items-center gap-2">
          <a routerLink="/learn" class="btn btn-ghost min-h-10 px-3 text-sm md:hidden">Learn</a>
          <a routerLink="/dashboard" class="btn btn-primary min-h-10 px-4 text-sm">Live demo</a>
        </div>
      </nav>
    </header>
  `,
})
export class SiteHeader {
  protected readonly site = SITE;
}

/** Footer shared by the home page and the Learn page. */
@Component({
  selector: 'np-site-footer',
  imports: [RouterLink, PulseLogo, Feedback, MoreFromApps],
  template: `
    <np-feedback product="Spread Pulse" [page]="page()" />
    <np-more-apps current="pulse" />
    <div class="h-10"></div>
    <footer class="border-t border-line">
      <div class="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-8 text-center text-sm text-muted sm:flex-row sm:justify-between sm:text-left">
        <np-logo [size]="26" />
        <p>A <a [href]="site.spreadApps" class="font-semibold text-ink hover:text-brand">Spread Apps™</a> product · Made with <span class="text-rose-500">❤️</span> for India · © {{ year }}</p>
        <div class="flex flex-wrap justify-center gap-4">
          <a routerLink="/learn" class="font-semibold hover:text-brand">Learn Node.js</a>
          @if (site.onNpm) { <a [href]="site.npm" target="_blank" rel="noopener" class="font-semibold hover:text-brand">npm</a> }
          <a [href]="site.github" target="_blank" rel="noopener" class="font-semibold hover:text-brand">GitHub</a>
          <a [href]="site.engine" class="font-semibold hover:text-brand">Spread Engine</a>
          <a [href]="site.tools" class="font-semibold hover:text-brand">Free tools</a>
        </div>
      </div>
    </footer>
  `,
})
export class SiteFooter {
  /** Page id sent with feedback, e.g. "home" or "learn". */
  readonly page = input('home');
  protected readonly site = SITE;
  protected readonly year = new Date().getFullYear();
}
