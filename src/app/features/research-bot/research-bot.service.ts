import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ResearchAskView, ResearchView } from './research-bot.models';

@Injectable({ providedIn: 'root' })
export class ResearchBotService {
  private readonly http = inject(HttpClient);
  private readonly base =
    (environment as { momentumApiBaseUrl?: string }).momentumApiBaseUrl || '/api/momentum';

  load(accountId?: string): Promise<ResearchView> {
    const params: Record<string, string> = {};
    if (accountId) params['accountId'] = accountId;
    return firstValueFrom(this.http.get<ResearchView>(`${this.base}/angel/research`, { params }));
  }

  ask(body: {
    question: string;
    accountId?: string;
    paper?: unknown;
    snapshot?: ResearchView | null;
  }): Promise<ResearchAskView> {
    return firstValueFrom(this.http.post<ResearchAskView>(`${this.base}/angel/research/ask`, body));
  }
}
