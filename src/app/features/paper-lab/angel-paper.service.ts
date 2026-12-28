import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaperKind, PaperRight } from './paper-lab.store';

export interface PaperSearchHit {
  kind: 'stock' | 'under' | 'option';
  symbol: string;
  name: string;
  exchange: string;
  token: string;
  ltp: number | null;
  lotSize?: number;
  right?: PaperRight;
  strike?: number;
  expiry?: string;
  under?: string;
}

export interface PaperSearchView {
  status?: string;
  connected: boolean;
  needTotp: boolean;
  message: string | null;
  hits: PaperSearchHit[];
}

export interface PaperChainLeg {
  symbol: string;
  token: string;
  exchange: string;
  ltp: number | null;
}

export interface PaperChainRow {
  strike: number;
  ce: PaperChainLeg | null;
  pe: PaperChainLeg | null;
}

export interface PaperExpiryPeriod {
  id: 'thisWeek' | 'nextWeek' | 'thisMonth' | 'nextMonth';
  label: string;
  expiries: string[];
}

export interface PaperChainView {
  status?: string;
  connected: boolean;
  needTotp: boolean;
  message: string | null;
  symbol: string;
  expiry: string;
  expiries: string[];
  periods?: PaperExpiryPeriod[];
  spot: number | null;
  lotSize: number;
  atm: number | null;
  rows: PaperChainRow[];
  warning?: string | null;
}

export interface PaperQuoteLeg {
  symbol: string;
  exchange: string;
  token: string;
}

@Injectable({ providedIn: 'root' })
export class AngelPaperService {
  private readonly http = inject(HttpClient);
  private readonly base =
    (environment as { momentumApiBaseUrl?: string }).momentumApiBaseUrl || '/api/momentum';

  search(kind: PaperKind, q: string, accountId?: string): Promise<PaperSearchView> {
    const params: Record<string, string> = { kind, q };
    if (accountId) params['accountId'] = accountId;
    return firstValueFrom(this.http.get<PaperSearchView>(`${this.base}/angel/paper/search`, { params }));
  }

  chain(symbol: string, expiry?: string, accountId?: string): Promise<PaperChainView> {
    const params: Record<string, string> = { symbol };
    if (expiry) params['expiry'] = expiry;
    if (accountId) params['accountId'] = accountId;
    return firstValueFrom(this.http.get<PaperChainView>(`${this.base}/angel/paper/chain`, { params }));
  }

  quotes(legs: PaperQuoteLeg[], accountId?: string): Promise<{ quotes: { symbol: string; ltp: number | null }[] }> {
    return firstValueFrom(
      this.http.post<{ quotes: { symbol: string; ltp: number | null }[] }>(`${this.base}/angel/paper/quotes`, {
        accountId,
        legs,
      }),
    );
  }
}
