import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { BrokerProfileService } from '../broker-profile/broker-profile.service';
import { DeskConfig, EXIT_RULES, defaultDeskConfig } from './nifty-desk.models';

const KEY = 'palagai_nifty_desk_v1';

@Injectable({ providedIn: 'root' })
export class NiftyDeskService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly profiles = inject(BrokerProfileService);

  readonly config = signal<DeskConfig>(defaultDeskConfig());
  readonly note = signal('Config only — the NIFTY 50 engine is not placing orders yet.');
  readonly exitRules = EXIT_RULES;
  readonly selectedExit = computed(
    () => this.exitRules.find((r) => r.id === this.config().exitId) ?? this.exitRules[0]!,
  );
  readonly capitalLabel = computed(() => {
    const c = this.config();
    if (c.capitalMode === 'broker') return 'Broker funds (read-only fetch)';
    return `₹${c.customCapitalRs.toLocaleString('en-IN')}`;
  });

  constructor() {
    this.reload();
  }

  reload(): void {
    this.config.set(this.read());
  }

  patch(partial: Partial<DeskConfig>): void {
    const next = { ...this.config(), ...partial };
    next.lots = Math.max(1, Math.floor(Number(next.lots) || 1));
    next.customCapitalRs = Math.max(0, Math.floor(Number(next.customCapitalRs) || 0));
    next.maxRiskRs = Math.max(0, Math.floor(Number(next.maxRiskRs) || 0));
    this.config.set(next);
    this.persist(next);
  }

  private storageKey(): string {
    return `${KEY}:${this.profiles.selectedId()}`;
  }

  private read(): DeskConfig {
    if (!isPlatformBrowser(this.platformId)) return defaultDeskConfig();
    try {
      const raw = localStorage.getItem(this.storageKey());
      if (!raw) return defaultDeskConfig();
      return { ...defaultDeskConfig(), ...JSON.parse(raw) };
    } catch {
      return defaultDeskConfig();
    }
  }

  private persist(config: DeskConfig): void {
    if (!isPlatformBrowser(this.platformId)) return;
    localStorage.setItem(this.storageKey(), JSON.stringify(config));
  }
}
