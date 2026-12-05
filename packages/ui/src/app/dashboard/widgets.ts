import { Component, computed, input, signal } from '@angular/core';
import type { AlertEvent, CheckStatus, Severity } from '@agent/types';
import { CodeBlock } from '../shared/code-block';
import { Icon } from '../shared/icon';
import { ago } from './format';

/** Headline number with a label and a one-line hint. */
@Component({
  selector: 'np-kpi',
  imports: [Icon],
  host: { class: 'card block p-4' },
  template: `
    <p class="flex items-center gap-1.5 text-xs font-semibold text-muted"><svg [lucideIcon]="icon()" [size]="14" class="text-brand" />{{ label() }}</p>
    <p class="mt-1 text-2xl font-extrabold tracking-tight tnum" [class.text-bad]="tone() === 'bad'" [class.text-warn]="tone() === 'warn'">{{ value() }}</p>
    <p class="mt-0.5 text-xs text-muted">{{ hint() }}</p>
  `,
})
export class Kpi {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly hint = input('');
  readonly icon = input('activity');
  readonly tone = input<'ok' | 'warn' | 'bad'>('ok');
}

const STATUS: Record<CheckStatus, { icon: string; text: string; cls: string }> = {
  pass: { icon: 'circle-check', text: 'Pass', cls: 'bg-emerald-50 text-good border-emerald-200' },
  warn: { icon: 'warn', text: 'Check', cls: 'bg-amber-50 text-warn border-amber-200' },
  fail: { icon: 'circle-x', text: 'Fix this', cls: 'bg-red-50 text-bad border-red-200' },
  unknown: { icon: 'help', text: 'Not seen yet', cls: 'bg-slate-50 text-muted border-line' },
};

/** Status pill — always icon + word, never colour alone. */
@Component({
  selector: 'np-status',
  imports: [Icon],
  host: { class: 'inline-flex' },
  template: `
    <span class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold" [class]="s().cls">
      <svg [lucideIcon]="s().icon" [size]="12" />{{ s().text }}
    </span>
  `,
})
export class StatusPill {
  readonly status = input.required<CheckStatus>();
  protected readonly s = computed(() => STATUS[this.status()]);
}

const SEVERITY: Record<Severity, { icon: string; text: string; cls: string; bar: string }> = {
  critical: { icon: 'siren', text: 'Critical', cls: 'bg-red-50 text-bad border-red-200', bar: 'bg-bad' },
  warn: { icon: 'warn', text: 'Warning', cls: 'bg-amber-50 text-warn border-amber-200', bar: 'bg-amber-500' },
  info: { icon: 'info', text: 'Info', cls: 'bg-sky-50 text-sky-700 border-sky-200', bar: 'bg-sky-500' },
};

/** One alert: what happened, why (plain English) and the copy-paste fix. */
@Component({
  selector: 'np-alert',
  imports: [Icon, CodeBlock],
  host: { class: 'block' },
  template: `
    <article class="card relative overflow-hidden">
      <span class="absolute inset-y-0 left-0 w-1" [class]="sev().bar"></span>
      <button type="button" class="flex w-full items-start gap-3 p-4 pl-5 text-left" (click)="open.set(!open())" [attr.aria-expanded]="open()">
        <span class="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold" [class]="sev().cls">
          <svg [lucideIcon]="sev().icon" [size]="12" />{{ sev().text }}
        </span>
        <span class="min-w-0 flex-1">
          <span class="block font-semibold leading-snug">{{ alert().title }}</span>
          <span class="mt-0.5 block text-xs text-muted">{{ when() }}@if (alert().route) { · {{ alert().route }} }</span>
        </span>
        <svg lucideIcon="chevron-down" [size]="18" class="mt-1 text-muted transition" [class.rotate-180]="open()" />
      </button>
      @if (open()) {
        <div class="space-y-3 px-5 pb-5">
          <div>
            <p class="eyebrow">Why this happens</p>
            <p class="mt-1 text-sm leading-relaxed text-slate-700">{{ alert().cause }}</p>
          </div>
          <div>
            <p class="eyebrow">How to fix it</p>
            <np-code class="mt-2" file="fix" [code]="alert().fix" [scroll]="true" />
          </div>
          @if (alert().requestId) {
            <p class="text-xs text-muted">Request id <code class="rounded bg-slate-100 px-1 font-mono">{{ alert().requestId }}</code> — search your logs for it.</p>
          }
        </div>
      }
    </article>
  `,
})
export class AlertCard {
  readonly alert = input.required<AlertEvent>();
  readonly now = input(Date.now());
  readonly startOpen = input(false);
  protected readonly open = signal(false);
  protected readonly sev = computed(() => SEVERITY[this.alert().severity]);
  protected readonly when = computed(() => ago(this.alert().ts, this.now()));

  ngOnInit(): void {
    this.open.set(this.startOpen());
  }
}
