import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { GapPicks, GapRow, emptyPicks } from './gap-picks';

export type { GapPicks, GapRow, GapSide, GapState } from './gap-picks';

export interface GapSides {
  up: GapRow[];
  down: GapRow[];
  rest: GapRow[];
}

export interface GapView {
  connected: boolean;
  needTotp: boolean;
  message: string | null;
  asOf: string | null;
  accountId?: string;
  indices: GapSides;
  stocks: GapSides;
  picks?: GapPicks;
  summary?: {
    stocks: number;
    quoted: number;
    waiting: number;
    gappedUp: number;
    gappedDown: number;
    holdingUp: number;
    holdingDown: number;
    missingTokens: number;
    kind: string;
  };
}

const emptySides = (): GapSides => ({ up: [], down: [], rest: [] });

const idle: GapView = {
  connected: false,
  needTotp: true,
  message: '',
  asOf: null,
  indices: emptySides(),
  stocks: emptySides(),
  picks: emptyPicks(),
};

@Injectable({ providedIn: 'root' })
export class GapApiService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly base =
    (environment as { momentumApiBaseUrl?: string }).momentumApiBaseUrl || '/api/momentum';

  readonly view = signal<GapView>(idle);
  readonly busy = signal(false);
  readonly note = signal('');

  async refresh(accountId?: string): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    this.busy.set(true);
    try {
      const q = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
      const res = await firstValueFrom(this.http.get<GapView>(`${this.base}/angel/gaps${q}`));
      const next: GapView = {
        connected: !!res?.connected,
        needTotp: !!res?.needTotp,
        message: res?.message || null,
        asOf: res?.asOf || null,
        accountId: res?.accountId,
        indices: res?.indices || emptySides(),
        stocks: res?.stocks || emptySides(),
        picks:
          res?.picks && Array.isArray(res.picks.up) && Array.isArray(res.picks.down)
            ? res.picks
            : undefined,
        summary: res?.summary,
      };
      this.view.set(next);
      this.note.set(next.message || '');
    } catch (err) {
      const body =
        err && typeof err === 'object' && 'error' in err
          ? ((err as { error?: { message?: string; needTotp?: boolean; status?: number } }).error || {})
          : {};
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number((err as { status?: number }).status || 0)
          : 0;
      const msg = String(body.message || (err instanceof Error ? err.message : '') || 'Could not load gaps.');
      const needTotp = !!body.needTotp || status === 401 || /totp|session expired/i.test(msg);
      if (needTotp) {
        this.view.set({ ...idle, needTotp: true, connected: false, message: msg });
      }
      this.note.set(msg);
    } finally {
      this.busy.set(false);
    }
  }
}
