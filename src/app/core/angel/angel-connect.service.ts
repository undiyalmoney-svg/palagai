import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AngelTestRow {
  name: string;
  ok: boolean | null;
  detail: string;
}

export interface AngelAccountView {
  id: string;
  label: string;
  connected: boolean;
  clientcode: string;
  loggedAt: string | null;
  lastError: string | null;
}

export interface AngelConnectView {
  accounts: AngelAccountView[];
  lastMessage: string | null;
}

const idle: AngelConnectView = {
  accounts: [
    { id: 'mine', label: 'My Angel One', connected: false, clientcode: '', loggedAt: null, lastError: null },
    { id: 'wife', label: "Wife's Angel One", connected: false, clientcode: '', loggedAt: null, lastError: null },
  ],
  lastMessage: null,
};

@Injectable({ providedIn: 'root' })
export class AngelConnectService {
  private readonly http = inject(HttpClient);
  private readonly base =
    (environment as { momentumApiBaseUrl?: string }).momentumApiBaseUrl || '/api/momentum';

  readonly view = signal<AngelConnectView>(idle);
  readonly busy = signal(false);
  readonly note = signal('');
  readonly tests = signal<AngelTestRow[]>([]);

  async refresh(): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.get<{ angel?: AngelConnectView }>(`${this.base}/angel`),
      );
      if (res?.angel) this.view.set(res.angel);
    } catch {
      /* droplet may not have Angel routes yet */
    }
  }

  async login(
    accountId: string,
    body: { label?: string; apiKey: string; clientcode: string; pin: string; totp: string },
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
      this.note.set('Angel session is live on the droplet.');
    } catch (err) {
      this.note.set(this.err(err));
    } finally {
      this.busy.set(false);
    }
  }

  async test(
    accountId: string,
    body: { apiKey: string; clientcode: string; pin: string; totp: string },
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
      this.note.set('Connection test finished. No orders were sent.');
    } catch (err) {
      this.tests.set([
        { name: 'API authentication', ok: false, detail: this.err(err) },
        { name: 'Client/profile', ok: null, detail: 'Skipped' },
        { name: 'Session', ok: null, detail: 'Skipped' },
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
