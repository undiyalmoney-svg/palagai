import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';

export type GapSide = 'up' | 'down' | 'flat' | 'wait';

export interface GapRow {
  id: string;
  symbol: string;
  label: string;
  kind: 'index' | 'stock';
  exchange: string;
  open: number | null;
  prevClose: number | null;
  last: number | null;
  gapPts: number | null;
  gapPct: number | null;
  side: GapSide;
  filled: boolean;
}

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
}

const emptySides = (): GapSides => ({ up: [], down: [], rest: [] });

const idle: GapView = {
  connected: false,
  needTotp: true,
  message: '',
  asOf: null,
  indices: emptySides(),
  stocks: emptySides(),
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
      };
      this.view.set(next);
      this.note.set(next.message || '');
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'error' in err
          ? String((err as { error?: { message?: string } }).error?.message || '')
          : '';
      this.note.set(msg || (err instanceof Error ? err.message : 'Could not load gaps.'));
    } finally {
      this.busy.set(false);
    }
  }
}
