import { ChangeDetectionStrategy, Component, computed, input, isDevMode } from '@angular/core';
import { ICONS } from './icons';

/** Lucide icon as inline SVG: `<svg lucideIcon="gauge" [size]="18" />`. Only icons in icons.ts are bundled. */
@Component({
  selector: 'svg[lucideIcon]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
    '[attr.width]': 'size()',
    '[attr.height]': 'size()',
    class: 'shrink-0',
  },
  template: `
    @for (n of nodes(); track $index) {
      @let a = n[1];
      @switch (n[0]) {
        @case ('path') { <svg:path [attr.d]="a['d']" /> }
        @case ('circle') { <svg:circle [attr.cx]="a['cx']" [attr.cy]="a['cy']" [attr.r]="a['r']" /> }
        @case ('rect') { <svg:rect [attr.x]="a['x']" [attr.y]="a['y']" [attr.width]="a['width']" [attr.height]="a['height']" [attr.rx]="a['rx']" [attr.ry]="a['ry']" /> }
        @case ('line') { <svg:line [attr.x1]="a['x1']" [attr.y1]="a['y1']" [attr.x2]="a['x2']" [attr.y2]="a['y2']" /> }
        @case ('polyline') { <svg:polyline [attr.points]="a['points']" /> }
        @case ('polygon') { <svg:polygon [attr.points]="a['points']" /> }
        @case ('ellipse') { <svg:ellipse [attr.cx]="a['cx']" [attr.cy]="a['cy']" [attr.rx]="a['rx']" [attr.ry]="a['ry']" /> }
      }
    }
  `,
})
export class Icon {
  readonly lucideIcon = input.required<string>();
  readonly size = input(24);
  protected readonly nodes = computed(() => {
    const n = ICONS[this.lucideIcon()];
    if (!n && isDevMode()) console.warn(`Icon "${this.lucideIcon()}" is not registered in icons.ts`);
    return (n ?? []) as unknown as [string, Record<string, string>][];
  });
}

/** GitHub mark (brand icons are not in lucide 1.x). */
@Component({
  selector: 'np-github',
  host: { class: 'inline-block shrink-0' },
  template: `<svg viewBox="0 0 16 16" [attr.width]="size()" [attr.height]="size()" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>`,
})
export class GithubIcon {
  readonly size = input(18);
}
