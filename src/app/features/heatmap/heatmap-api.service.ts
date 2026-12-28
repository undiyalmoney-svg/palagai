import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { HeatmapSnapshot, OptionChainSnapshot, PaperUnderlyings } from './heatmap.models';

@Injectable({ providedIn: 'root' })
export class HeatmapApiService {
  private readonly http = inject(HttpClient);
  private readonly base =
    (environment as { heatmapApiBaseUrl?: string }).heatmapApiBaseUrl || '/api/heatmap';

  snapshot(index = 'NIFTY50'): Promise<HeatmapSnapshot> {
    return firstValueFrom(this.http.get<HeatmapSnapshot>(this.base, { params: { index } }));
  }

  underlyings(): Promise<PaperUnderlyings> {
    return firstValueFrom(this.http.get<PaperUnderlyings>(`${this.base}/option-chain/underlyings`));
  }

  optionChain(symbol: string, expiry?: string): Promise<OptionChainSnapshot> {
    const params: Record<string, string> = { symbol };
    if (expiry) params['expiry'] = expiry;
    return firstValueFrom(this.http.get<OptionChainSnapshot>(`${this.base}/option-chain`, { params }));
  }
}
