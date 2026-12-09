import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface EodNextPlan {
  dir: number;
  reason: string;
  instrument: string;
  qty: number;
  premium?: number | null;
  workingCapital?: number;
  signalDay?: string;
}

export interface EodBookPick {
  id: string;
  name: string;
  blurb: string;
  v10Net: number;
  v20Net: number;
  v10Trades: number;
  v20Trades: number;
  v10WinPct: number;
  v20WinPct: number;
  v10Working: number;
  v20Working: number;
}

export interface EodBook {
  id: string;
  name: string;
  kind?: string;
  product?: string;
  note?: string | null;
  source?: string;
  lastBar?: string | null;
  symbol?: string;
  profitableBoth: boolean;
  pick: EodBookPick | null;
  strategies?: Array<{
    id: string;
    name: string;
    profitableBoth: boolean;
    v10Net: number;
    v20Net: number;
    v10Trades: number;
    v20Trades: number;
  }>;
  next?: EodNextPlan;
  next10k?: EodNextPlan;
  next20k?: EodNextPlan;
  leaders?: Array<{ name: string; pick: { name: string; v10: number; v20: number } | null }>;
  warning?: string | null;
}

export interface EodFill {
  tradeDay: string;
  bookId?: string;
  bookName?: string;
  symbol?: string;
  strategyName?: string;
  instrument?: string;
  qty?: number;
  dir?: number;
  pnl: number;
  equityRs?: number;
  seed?: boolean;
}

export interface EodPending {
  signalDay: string;
  bookId: string;
  bookName: string;
  symbol?: string;
  strategyId?: string;
  strategyName?: string;
  dir: number;
  qty: number;
  instrument: string;
  notional?: number;
  workingCapital?: number;
}

export interface EodEarn {
  liveOrders: boolean;
  startedRs: number;
  equityRs: number;
  netRs: number;
  todayRs?: number;
  angelSeedRs?: number | null;
  seeded?: boolean;
  pending?: EodPending | null;
  fills?: EodFill[];
  lastMessage?: string;
  lastDay?: string | null;
}

export interface EodDeskReport {
  status?: string;
  ready?: boolean;
  liveOrders: boolean;
  message?: string;
  engineVersion?: string;
  capitals: number[];
  asOfIst?: string;
  afterCashClose?: boolean;
  sessionLabel?: string;
  earn?: EodEarn;
  angel?: {
    accounts: Array<{
      id: string;
      label: string;
      connected: boolean;
      availableRs: number | null;
      netRs: number | null;
    }>;
    usableCashRs: number | null;
    note: string;
  };
  desk?: {
    strategyId: string | null;
    strategyName: string | null;
    booksWon: number;
    booksTried: number;
    dualBooks?: number;
    line: string;
  };
  books: EodBook[];
  strategies?: Array<{ id: string; name: string; blurb: string }>;
}

@Injectable({ providedIn: 'root' })
export class EodDeskService {
  private readonly http = inject(HttpClient);
  private readonly base =
    (environment as { eodDeskApiBaseUrl?: string }).eodDeskApiBaseUrl || '/api/eod-desk';

  readonly report = signal<EodDeskReport | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');

  async load(): Promise<void> {
    this.error.set('');
    try {
      const body = await firstValueFrom(this.http.get<EodDeskReport>(this.base));
      this.report.set(body);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'Could not load EOD desk');
    }
  }

  async run(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      const body = await firstValueFrom(this.http.post<EodDeskReport>(`${this.base}/run`, {}));
      this.report.set(body);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'EOD run failed');
    } finally {
      this.busy.set(false);
    }
  }
}
