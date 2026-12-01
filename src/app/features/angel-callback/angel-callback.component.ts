import { Component, PLATFORM_ID, afterNextRender, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import {
  captureAngelCallbackFromLocation,
  peekAngelCallback,
  stashAngelCallback,
} from '../../core/angel/angel-callback.util';

/**
 * Public Angel One publisher-login landing (no auth guard).
 * Angel returns ?auth_token=&feed_token=&state= — stash then finish on Get Token.
 */
@Component({
  selector: 'app-angel-callback',
  standalone: true,
  template: `
    <section class="wrap">
      <p class="msg">{{ message }}</p>
    </section>
  `,
  styles: `
    .wrap {
      min-height: 40vh;
      display: grid;
      place-items: center;
      padding: 2rem;
      font-family: Inter, system-ui, sans-serif;
      color: #0f172a;
    }
    .msg {
      margin: 0;
      font-size: 0.95rem;
      font-weight: 600;
      color: #334155;
    }
  `,
})
export class AngelCallbackComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  protected message = 'Connecting Angel One…';

  constructor() {
    afterNextRender(() => {
      this.finishAngelRedirect();
    });
  }

  private finishAngelRedirect(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    captureAngelCallbackFromLocation();
    const existing = peekAngelCallback();
    const authToken = this.route.snapshot.queryParamMap.get('auth_token')?.trim() || existing?.authToken;
    if (authToken) {
      stashAngelCallback({
        authToken,
        feedToken: this.route.snapshot.queryParamMap.get('feed_token')?.trim() || existing?.feedToken || '',
        refreshToken: this.route.snapshot.queryParamMap.get('refresh_token')?.trim() || existing?.refreshToken || '',
        state: this.route.snapshot.queryParamMap.get('state')?.trim() || existing?.state || '',
      });
    }

    this.auth.ensureHydratedFromStorage();

    if (!peekAngelCallback()) {
      this.message = 'No Angel login found. Opening Get Token…';
      void this.router.navigateByUrl('/dashboard/get-token');
      return;
    }

    this.message = 'Angel login saved. Opening Get Token…';
    void this.router.navigateByUrl('/dashboard/get-token');
  }
}
