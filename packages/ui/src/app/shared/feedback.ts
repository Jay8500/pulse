import { Component, input, signal } from '@angular/core';

/**
 * "Write to us" box. Sends to the shared Spread Apps feedback endpoint (tools.spreadapps.in/api/feedback),
 * which emails the owner from @mail.spreadapps.in. No personal email address is shown on this site.
 * Same component in Pay Guard — keep them in sync.
 */
const ENDPOINT = 'https://tools.spreadapps.in/api/feedback';

@Component({
  selector: 'np-feedback',
  template: `
    <section class="mx-auto max-w-2xl px-4 pt-16" aria-labelledby="fb-h">
      <div class="card p-6 sm:p-8">
        <h2 id="fb-h" class="text-2xl font-extrabold">Questions or ideas? Write to us</h2>
        <p class="mt-1 text-sm text-muted">A bug, a feature you need, or just hello — it comes straight to the person who builds {{ product() }}.</p>

        @if (sent()) {
          <p class="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800" role="status">🙏 Thanks! We read every message.{{ email().trim() ? ' We will reply by email.' : '' }}</p>
          <button type="button" class="btn btn-ghost btn-sm mt-3" (click)="reset()">Write another</button>
        } @else {
          <form class="mt-5 space-y-3" (submit)="send($event)">
            <label class="block text-sm font-semibold" for="fb-text">Your message</label>
            <textarea id="fb-text" class="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand min-h-28" maxlength="400" placeholder="e.g. Please add a MongoDB timing card" [value]="text()" (input)="text.set(val($event))"></textarea>
            <!-- Hidden from people; bots fill it -->
            <input class="absolute -left-[9999px] size-px opacity-0" tabindex="-1" autocomplete="off" aria-hidden="true" [value]="honey()" (input)="honey.set(val($event))" />
            <label class="block text-sm font-semibold" for="fb-email">Your email <span class="font-normal text-muted">(optional — only if you want a reply)</span></label>
            <input id="fb-email" class="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand" type="email" inputmode="email" autocomplete="email" maxlength="120" placeholder="you@example.com" [value]="email()" (input)="email.set(val($event))" />
            @if (email().trim()) {
              <label class="flex items-start gap-2 text-xs text-muted">
                <input type="checkbox" class="mt-0.5 size-4 accent-teal-600" [checked]="agree()" (change)="agree.set(!agree())" />
                <span>Spread Apps may email me about this message. Used only to reply (<a href="https://spreadapps.in/privacy" target="_blank" rel="noopener" class="text-brand underline">privacy</a>).</span>
              </label>
            }
            @if (error()) { <p class="text-sm font-medium text-rose-600" role="alert">{{ error() }}</p> }
            <button type="submit" class="btn btn-primary w-full sm:w-auto" [disabled]="!canSend()">{{ sending() ? 'Sending…' : 'Send message' }}</button>
          </form>
        }
      </div>
    </section>
  `,
})
export class Feedback {
  /** Shown in the text and in the email subject, e.g. "Pay Guard". */
  readonly product = input.required<string>();
  /** Short page id for the email, e.g. "docs". */
  readonly page = input('home');

  protected readonly text = signal('');
  protected readonly email = signal('');
  protected readonly agree = signal(false);
  protected readonly honey = signal('');
  protected readonly sending = signal(false);
  protected readonly sent = signal(false);
  protected readonly error = signal('');

  protected canSend(): boolean {
    if (this.sending() || this.text().trim().length < 3) return false;
    const e = this.email().trim();
    return !e || (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && this.agree());
  }

  protected async send(ev: Event): Promise<void> {
    ev.preventDefault();
    if (!this.canSend()) return;
    this.sending.set(true);
    this.error.set('');
    try {
      const r = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ page: this.page(), name: `${this.product()} · ${this.page()}`, text: this.text().trim(), email: this.agree() ? this.email().trim() : '', consent: this.agree(), website: this.honey() }),
      });
      if (!r.ok) {
        const body = (await r.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Could not send right now. Please try again in a minute.');
      }
      this.sent.set(true);
    } catch (e) {
      this.error.set(e instanceof Error && e.message !== 'Failed to fetch' ? e.message : 'Could not send right now. Please try again in a minute.');
    } finally {
      this.sending.set(false);
    }
  }

  protected reset(): void {
    this.text.set('');
    this.email.set('');
    this.agree.set(false);
    this.sent.set(false);
  }

  protected val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
}
