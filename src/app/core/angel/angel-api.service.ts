import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AngelAccountView {
  id: string;
  label: string;
  connected: boolean;
  hasApiKey: boolean;
  clientcode: string;
  loggedAt: string | null;
  secureExitOn: boolean;
  lossRs: number;
  gainRs: number;
  lastPnl: number | null;
  lastSecureExit: { at?: string; why?: string; pnl?: number; n?: number; note?: string; error?: string } | null;
}

export interface AngelView {
  accounts: AngelAccountView[];
  copyOn: boolean;
  copyFrom: string;
  copyTo: string;
  qtyMult: number;
  lots: number;
  stopRs: number;
  targetRs: number;
  lastError: string | null;
  lastMessage: string | null;
  lastTick: string | null;
  lastCopy: { key?: string; symbol?: string; how?: string; note?: string } | null;
  copiedCount: number;
}

const idle: AngelView = {
  accounts: [
    {
      id: 'a1',
      label: 'Account 1',
      connected: false,
      hasApiKey: false,
      clientcode: '',
      loggedAt: null,
      secureExitOn: false,
      lossRs: 0,
      gainRs: 0,
      lastPnl: null,
      lastSecureExit: null,
    },
    {
      id: 'a2',
      label: 'Account 2',
      connected: false,
      hasApiKey: false,
      clientcode: '',
      loggedAt: null,
      secureExitOn: false,
      lossRs: 0,
      gainRs: 0,
      lastPnl: null,
      lastSecureExit: null,
    },
  ],
  copyOn: false,
  copyFrom: 'a1',
  copyTo: 'a2',
  qtyMult: 1,
  lots: 1,
  stopRs: 1000,
  targetRs: 2150,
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

  private async apply<T extends { angel?: AngelView }>(req: Promise<T>): Promise<AngelView> {
    const res = await req;
    if (res?.angel) this.view.set(res.angel);
    return this.view();
  }

  async refresh(): Promise<AngelView> {
    try {
      return await this.apply(firstValueFrom(this.http.get<{ angel?: AngelView }>(`${this.base}/angel`)));
    } catch {
      return this.view();
    }
  }

  async login(
    accountId: string,
    body: {
      apiKey: string;
      clientcode: string;
      pin: string;
      totp?: string;
      totpSecret?: string;
      label?: string;
    },
  ): Promise<void> {
    this.busy.set(true);
    this.note.set('');
    try {
      await this.apply(
        firstValueFrom(
          this.http.post<{ angel?: AngelView }>(`${this.base}/angel/login`, { accountId, ...body }),
        ),
      );
      this.note.set('Angel session is live');
    } catch (err) {
      const e = err as { error?: { message?: string }; message?: string };
      this.note.set(e?.error?.message || e?.message || 'Angel login failed');
    } finally {
      this.busy.set(false);
    }
  }

  async startAppLogin(
    accountId: string,
    body: { apiKey: string; label?: string; redirectUrl: string },
  ): Promise<string> {
    this.busy.set(true);
    this.note.set('');
    try {
      const res = await firstValueFrom(
        this.http.post<{ angel?: AngelView; url?: string }>(`${this.base}/angel/login-url`, {
          accountId,
          ...body,
        }),
      );
      if (res?.angel) this.view.set(res.angel);
      if (!res?.url) throw new Error('Angel One login URL missing');
      return res.url;
    } catch (err) {
      const e = err as { error?: { message?: string }; message?: string };
      this.note.set(e?.error?.message || e?.message || 'Could not start Angel One login');
      throw err;
    } finally {
      this.busy.set(false);
    }
  }

  async completeAppLogin(
    accountId: string,
    body: {
      apiKey?: string;
      authToken: string;
      feedToken?: string;
      refreshToken?: string;
      label?: string;
    },
  ): Promise<void> {
    this.busy.set(true);
    this.note.set('');
    try {
      await this.apply(
        firstValueFrom(
          this.http.post<{ angel?: AngelView }>(`${this.base}/angel/session`, { accountId, ...body }),
        ),
      );
      this.note.set('Angel session is live');
    } catch (err) {
      const e = err as { error?: { message?: string }; message?: string };
      this.note.set(e?.error?.message || e?.message || 'Angel One login failed');
    } finally {
      this.busy.set(false);
    }
  }

  async setCopy(patch: {
    copyOn?: boolean;
    copyFrom?: string;
    copyTo?: string;
    qtyMult?: number;
    lots?: number;
    stopRs?: number;
    targetRs?: number;
  }): Promise<void> {
    this.busy.set(true);
    try {
      await this.apply(firstValueFrom(this.http.put<{ angel?: AngelView }>(`${this.base}/angel`, patch)));
    } catch (err) {
      const e = err as { error?: { message?: string }; message?: string };
      this.note.set(e?.error?.message || e?.message || 'Could not update copy');
    } finally {
      this.busy.set(false);
    }
  }

  async addAccount(label?: string): Promise<void> {
    this.busy.set(true);
    try {
      await this.apply(
        firstValueFrom(this.http.post<{ angel?: AngelView }>(`${this.base}/angel/account`, { label })),
      );
    } catch (err) {
      const e = err as { error?: { message?: string }; message?: string };
      this.note.set(e?.error?.message || e?.message || 'Could not add account');
    } finally {
      this.busy.set(false);
    }
  }

  async patchAccount(
    id: string,
    patch: { label?: string; secureExitOn?: boolean; lossRs?: number; gainRs?: number },
  ): Promise<void> {
    this.busy.set(true);
    try {
      await this.apply(
        firstValueFrom(this.http.put<{ angel?: AngelView }>(`${this.base}/angel/account/${id}`, patch)),
      );
    } catch (err) {
      const e = err as { error?: { message?: string }; message?: string };
      this.note.set(e?.error?.message || e?.message || 'Could not update account');
    } finally {
      this.busy.set(false);
    }
  }

  async removeAccount(id: string): Promise<void> {
    try {
      await this.apply(firstValueFrom(this.http.delete<{ angel?: AngelView }>(`${this.base}/angel/account/${id}`)));
    } catch (err) {
      const e = err as { error?: { message?: string }; message?: string };
      this.note.set(e?.error?.message || e?.message || 'Could not remove account');
    }
  }
}
