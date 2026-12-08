import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AngelTestRow {
  name: string;
  ok: boolean | null;
  detail: string;
}

export interface AngelFunds {
  availableRs: number | null;
  netRs: number | null;
}

export interface AngelAccountView {
  id: string;
  label: string;
  connected: boolean;
  saved?: boolean;
  hasKey?: boolean;
  hasPin?: boolean;
  clientcode: string;
  loggedAt: string | null;
  lastError: string | null;
  funds?: AngelFunds | null;
}

export interface AngelConnectView {
  accounts: AngelAccountView[];
  lastMessage: string | null;
}

export interface AngelLocalKeys {
  label: string;
  apiKey: string;
  clientcode: string;
}

const LOCAL_KEY = 'palagai_angel_local_v1';

const idle: AngelConnectView = {
  accounts: [
    { id: 'mine', label: 'My Angel One', connected: false, clientcode: '', loggedAt: null, lastError: null, funds: null },
    { id: 'wife', label: "Wife's Angel One", connected: false, clientcode: '', loggedAt: null, lastError: null, funds: null },
  ],
  lastMessage: null,
};

@Injectable({ providedIn: 'root' })
export class AngelConnectService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly base =
    (environment as { momentumApiBaseUrl?: string }).momentumApiBaseUrl || '/api/momentum';

  readonly view = signal<AngelConnectView>(idle);
  readonly busy = signal(false);
  readonly note = signal('');
  readonly tests = signal<AngelTestRow[]>([]);

  book(id: string): AngelAccountView | undefined {
    return this.view().accounts.find((a) => a.id === id);
  }

  loadLocal(id: string): AngelLocalKeys {
    const empty = { label: '', apiKey: '', clientcode: '' };
    if (!isPlatformBrowser(this.platformId)) return empty;
    try {
      const raw = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}') as Record<string, AngelLocalKeys>;
      return raw[id] || empty;
    } catch {
      return empty;
    }
  }

  saveLocal(id: string, keys: AngelLocalKeys): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const next = { mine: this.loadLocal('mine'), wife: this.loadLocal('wife'), [id]: keys };
    localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
  }

  async refresh(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    this.busy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<{ angel?: AngelConnectView }>(`${this.base}/angel`),
      );
      if (res?.angel) this.view.set(res.angel);
      const expired = (res?.angel?.accounts || []).find((a) => a.lastError)?.lastError;
      if (expired) this.note.set(expired);
      else if (!this.note() && res?.angel?.lastMessage) this.note.set(res.angel.lastMessage);
    } catch (err) {
      this.note.set(this.err(err));
    } finally {
      this.busy.set(false);
    }
  }

  async login(
    accountId: string,
    body: { label?: string; apiKey?: string; clientcode?: string; pin?: string; totp: string },
  ): Promise<void> {
    this.busy.set(true);
    this.note.set('');
    try {
      const res = await firstValueFrom(
        this.http.post<{ angel?: AngelConnectView }>(`${this.base}/angel/login`, {
          accountId,
          ...body,
        }),
      );
      if (res?.angel) this.view.set(res.angel);
      this.note.set('Keys saved. Only TOTP is needed next time. Funds below.');
    } catch (err) {
      this.note.set(this.err(err));
    } finally {
      this.busy.set(false);
    }
  }

  async test(
    accountId: string,
    body: { apiKey?: string; clientcode?: string; pin?: string; totp: string; label?: string },
  ): Promise<void> {
    this.busy.set(true);
    this.note.set('');
    try {
      const res = await firstValueFrom(
        this.http.post<{ angel?: AngelConnectView; tests?: AngelTestRow[] }>(
          `${this.base}/angel/test`,
          { accountId, ...body },
        ),
      );
      if (res?.angel) this.view.set(res.angel);
      this.tests.set(res?.tests || []);
      const fundsOk = (res?.tests || []).some((row) => row.name === 'Funds' && row.ok === true);
      this.note.set(
        fundsOk
          ? 'Connection ok. Keys saved. Funds loaded. Next time only TOTP.'
          : 'Connection test finished. No orders were sent.',
      );
    } catch (err) {
      this.tests.set([
        { name: 'API authentication', ok: false, detail: this.err(err) },
        { name: 'Client/profile', ok: null, detail: 'Skipped' },
        { name: 'Session', ok: null, detail: 'Skipped' },
        { name: 'Funds', ok: null, detail: 'Skipped' },
        { name: 'Market data', ok: null, detail: 'Skipped' },
        { name: 'WebSocket', ok: null, detail: 'Skipped' },
        { name: 'Orders', ok: true, detail: 'Not tested — test never places orders' },
      ]);
      this.note.set(this.err(err));
    } finally {
      this.busy.set(false);
    }
  }

  private err(err: unknown): string {
    const e = err as { error?: { message?: string }; message?: string };
    return e?.error?.message || e?.message || 'Angel request failed';
  }
}
