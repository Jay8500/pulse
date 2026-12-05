import { Component, input } from '@angular/core';

/** Spread Pulse mark: a heartbeat line running into the Spread Apps node with its heart (same family as Spread Engine). */
@Component({
  selector: 'np-mark',
  host: { class: 'inline-block shrink-0' },
  template: `
    <svg viewBox="0 0 64 64" [attr.width]="size()" [attr.height]="size()" aria-hidden="true">
      <rect width="64" height="64" rx="16" [attr.fill]="light() ? '#fff' : '#0D9488'" />
      <path class="ecg" d="M8 36 H18 L23 27 L29 47 L35 15 L40 36 H42" [attr.stroke]="light() ? '#14B8A6' : '#5EEAD4'"
            stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none" />
      <circle cx="9" cy="36" r="3.5" [attr.fill]="light() ? '#99D8D0' : '#CCFBF1'" />
      <circle cx="50" cy="36" r="9" [attr.fill]="light() ? '#0D9488' : '#fff'" />
      <path class="beat" transform="translate(4 18)" d="M46 22.4c-4-2.9-4.4-6.6-2.1-7.3 1-.3 1.7.3 2.1 1 .4-.7 1.1-1.3 2.1-1 2.3.7 1.9 4.4-2.1 7.3z"
            [attr.fill]="light() ? '#fff' : '#F43F5E'" />
    </svg>
  `,
  styles: `
    .ecg { stroke-dasharray: 90; stroke-dashoffset: 0; animation: trace 2.4s ease-in-out infinite; }
    .beat { transform-box: fill-box; transform-origin: center; animation: beat 2.4s ease-in-out infinite; }
    @keyframes trace { 0% { stroke-dashoffset: 90; } 45%, 100% { stroke-dashoffset: 0; } }
    @keyframes beat { 0%, 45%, 100% { transform: translate(4px, 18px) scale(1); } 55% { transform: translate(4px, 18px) scale(1.25); } 65% { transform: translate(4px, 18px) scale(0.95); } }
  `,
})
export class PulseMark {
  readonly size = input(32);
  readonly light = input(false);
}

/** Full logo: mark + "spread pulse" wordmark (+ optional "by Spread Apps™"), like the Spread Engine logo. */
@Component({
  selector: 'np-logo',
  imports: [PulseMark],
  host: { class: 'inline-flex items-center gap-2' },
  template: `
    <np-mark [size]="size()" [light]="light()" />
    <span class="leading-none">
      <span class="block font-[family-name:var(--font-display)] font-extrabold tracking-tight" [style.font-size.px]="size() * 0.6" [class.text-white]="light()">
        spread<span [class]="light() ? 'text-brand-100' : 'text-brand'">pulse</span>
      </span>
      @if (byline()) {
        <span class="mt-0.5 block text-[10px] font-semibold tracking-wide" [class]="light() ? 'text-brand-100' : 'text-muted'">by Spread Apps™</span>
      }
    </span>
  `,
})
export class PulseLogo {
  readonly size = input(32);
  readonly light = input(false);
  readonly byline = input(true);
}
