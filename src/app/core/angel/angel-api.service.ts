import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export type AngelRole = 'mine' | 'wife';

export interface AngelAccountView {
  connected: boolean;
  clientcode: string;
  loggedAt: string | null;
}

export interface AngelView {
  mine: AngelAccountView;
  wife: AngelAccountView;
  copyOn: boolean;
  qtyMult: number;
  stopRs: number;
  targetRs: number;
  lastError: string | null;
  lastMessage: string | null;
  lastTick: string | null;
  lastCopy: { key?: string; symbol?: string; how?: string; note?: string } | null;
  copiedCount: number;
}

const idle: AngelView = {
  mine: { connected: false, clientcode: '', loggedAt: null },
  wife: { connected: false, clientcode: '', loggedAt: null },
  copyOn: false,
  qtyMult: 1,
  stopRs: 750,
  targetRs: 750,
  lastError: null,
  lastMessage: null,
  lastTick: null,
  lastCopy: null,
  copiedCount: 0,
};

@Injectable({ providedIn: 'root' })
export class AngelApiService {
  private readonly http = inject(HttpClient);
  private readonly base =
    (environment as { momentumApiBaseUrl?: string }).momentumApiBaseUrl || '/api/momentum';

  readonly view = signal<AngelView>(idle);
  readonly note = signal('');
  readonly busy = signal(false);

  async refresh(): Promise<AngelView> {
    try {
      const res = await firstValueFrom(this.http.get<{ angel?: AngelView }>(`${this.base}/angel`));
      const next = res?.angel || idle;
      this.view.set(next);
      return next;
    } catch {
      return this.view();
    }
  }

  async login(role: AngelRole, body: { apiKey: string; clientcode: string; pin: string; totpSecret: string }): Promise<void> {
    this.busy.set(true);
    this.note.set('');
    try {
      const res = await firstValueFrom(
        this.http.post<{ angel?: AngelView; message?: string }>(`${this.base}/angel/login`, { role, ...body }),
      );
      if (res?.angel) this.view.set(res.angel);
      this.note.set(role === 'mine' ? 'Your Angel session is live' : "Wife's Angel session is live");
    } catch (err) {
      const e = err as { error?: { message?: string }; message?: string };
      this.note.set(e?.error?.message || e?.message || 'Angel login failed');
    } finally {
      this.busy.set(false);
    }
  }

  async setCopy(patch: { copyOn?: boolean; qtyMult?: number; stopRs?: number; targetRs?: number }): Promise<void> {
    this.busy.set(true);
    try {
      const res = await firstValueFrom(this.http.put<{ angel?: AngelView }>(`${this.base}/angel`, patch));
      if (res?.angel) this.view.set(res.angel);
    } catch (err) {
      const e = err as { error?: { message?: string }; message?: string };
      this.note.set(e?.error?.message || e?.message || 'Could not update copy');
    } finally {
      this.busy.set(false);
    }
  }

  async logout(role: AngelRole): Promise<void> {
    try {
      const res = await firstValueFrom(this.http.delete<{ angel?: AngelView }>(`${this.base}/angel/${role}`));
      if (res?.angel) this.view.set(res.angel);
    } catch {
      /* ignore */
    }
  }
}
