import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BrokerProfileService } from '../broker-profile/broker-profile.service';

export interface AngelLiveTicket {
  instrument?: string;
  lots?: number;
  qty?: number;
  buy?: number;
  sell?: number | null;
  open?: boolean;
  orders?: number;
  gross?: number;
  charges?: number;
  net?: number | null;
  brokerage?: number;
  gst?: number;
  ctt?: number;
  mcx?: number;
  sebi?: number;
  stamp?: number;
}

export interface AngelLiveFill {
  instrument?: string;
  side?: string;
  qty?: number;
  entry?: number;
  stop?: number;
  target?: number;
  futEntry?: number | null;
  orderId?: string;
  broker?: string;
}

export interface AngelLiveMoney {
  enabled?: boolean;
  liveOrders?: boolean;
  broker?: string;
  accountId?: string;
  date?: string;
  weekNetPts?: number;
  dayNetPts?: number;
  dayRs?: number;
  dayNetRs?: number;
  weekRs?: number;
  tradesToday?: number;
  pending?: { signalT?: string; dir?: number | string; rule?: string | null } | null;
  fills?: AngelLiveFill[];
  fut?: { tradingSymbol?: string } | null;
  option?: { tradingSymbol?: string } | null;
  lastTick?: string | null;
  lastError?: string | null;
  lastMessage?: string | null;
  sessionOk?: boolean;
  cashRs?: number | null;
  lots?: number | null;
  buy?: string | null;
  cashOk?: boolean | null;
  debate?: {
    phase?: string;
    path?: { dir?: number; mode?: string | null; net?: number; why?: string };
    scout?: { dir?: number; rule?: string | null; why?: string; flatten?: boolean };
    skeptic?: { veto?: boolean; why?: string[] };
    pay?: { ok?: boolean; why?: string };
    judge?: { enter?: boolean; flatten?: boolean; why?: string };
  } | null;
  tickets?: AngelLiveTicket[];
  lastExit?: {
    reason?: string | null;
    pts?: number | null;
    rule?: string | null;
    instrument?: string | null;
    signalT?: string | null;
    entry?: number | null;
    exit?: number | null;
    qty?: number | null;
  } | null;
  exitPlan?: {
    slPts?: number;
    scratchPts?: number;
    targetPts?: number;
    flatten?: string;
  } | null;
  learn?: {
    skipPdhl?: boolean;
    skipOrFade?: boolean;
    skipTrap?: boolean;
    skipAfter?: string | null;
    sitToday?: boolean;
    skipLong?: boolean;
    skipShort?: boolean;
    lastChange?: string | null;
    bestRule?: string | null;
    improve?: string | null;
  } | null;
}

export interface AngelLiveView {
  status?: string;
  liveOrders?: boolean;
  broker?: string;
  message?: string;
  money?: AngelLiveMoney;
}

@Injectable({ providedIn: 'root' })
export class AngelLiveApiService {
  private readonly http = inject(HttpClient);
  private readonly broker = inject(BrokerProfileService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly base =
    (environment as { angelLiveApiBaseUrl?: string }).angelLiveApiBaseUrl || '/api/angel-live';
  private poll: ReturnType<typeof setInterval> | null = null;

  readonly money = signal<AngelLiveMoney | null>(null);
  readonly busy = signal(false);
  readonly lastError = signal('');
  readonly confirm = signal(false);
  readonly lotsInput = signal('');
  readonly enabled = computed(() => this.money()?.enabled === true || this.money()?.liveOrders === true);

  resolvedLots(): number {
    const n = Number(String(this.lotsInput() || '').trim());
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(20, Math.floor(n));
  }

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;
    void this.refresh();
    this.poll = setInterval(() => void this.refresh(), 8_000);
  }

  async refresh(): Promise<void> {
    try {
      const res = await firstValueFrom(this.http.get<AngelLiveView>(`${this.base}/status`));
      this.money.set(res?.money || null);
      this.lastError.set(res?.money?.lastError || '');
      const serverLots = Number(res?.money?.lots);
      if (!String(this.lotsInput() || '').trim() && Number.isFinite(serverLots) && serverLots > 1) {
        this.lotsInput.set(String(serverLots));
      }
    } catch (err) {
      this.lastError.set(err instanceof Error ? err.message : 'Angel One live status failed.');
    }
  }

  async start(): Promise<void> {
    this.busy.set(true);
    this.lastError.set('');
    try {
      const res = await firstValueFrom(
        this.http.post<AngelLiveView>(`${this.base}/start`, {
          confirm: this.confirm() === true,
          accountId: this.broker.selectedId(),
          lots: this.resolvedLots(),
        }),
      );
      this.money.set(res?.money || null);
      if (res?.status === 'error' || res?.liveOrders === false || res?.money?.lastError) {
        this.lastError.set(res?.message || res?.money?.lastError || 'Angel One did not arm.');
      }
    } catch (err) {
      const body = (err as { error?: { message?: string; money?: AngelLiveMoney } } | null)?.error;
      if (body?.money) this.money.set(body.money);
      this.lastError.set(body?.message || (err instanceof Error ? err.message : 'Angel One start failed.'));
    } finally {
      this.busy.set(false);
    }
  }

  async stop(): Promise<void> {
    this.busy.set(true);
    try {
      const res = await firstValueFrom(this.http.post<AngelLiveView>(`${this.base}/stop`, {}));
      this.money.set(res?.money || null);
      this.confirm.set(false);
      this.lastError.set(res?.money?.lastError || '');
      if (!String(this.lotsInput() || '').trim()) this.lotsInput.set('');
    } catch (err) {
      const body = (err as { error?: { message?: string; money?: AngelLiveMoney } } | null)?.error;
      if (body?.money) this.money.set(body.money);
      this.lastError.set(body?.message || body?.money?.lastError || (err instanceof Error ? err.message : 'Angel One stop failed.'));
    } finally {
      this.busy.set(false);
    }
  }

  async saveLots(): Promise<void> {
    const lots = this.resolvedLots();
    try {
      const res = await firstValueFrom(this.http.post<AngelLiveView>(`${this.base}/lots`, { lots }));
      this.money.set(res?.money || null);
    } catch (err) {
      this.lastError.set(err instanceof Error ? err.message : 'Could not save lots.');
    }
  }
}
