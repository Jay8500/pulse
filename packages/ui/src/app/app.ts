import { ViewportScroller } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'np-root',
  imports: [RouterOutlet],
  template: `<router-outlet />`,
})
export class App {
  constructor() {
    // Jumping to #section should land below the 64 px sticky header, not under it.
    inject(ViewportScroller).setOffset([0, 88]);
  }
}
