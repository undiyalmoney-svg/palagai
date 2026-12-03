import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export interface BrokerProfile {
  id: string;
  label: string;
  broker: 'angel' | 'kite';
}

const KEY = 'palagai_broker_profile';

const PROFILES: BrokerProfile[] = [
  { id: 'mine', label: 'My Angel One', broker: 'angel' },
  { id: 'wife', label: "Wife's Angel One", broker: 'angel' },
];

@Injectable({ providedIn: 'root' })
export class BrokerProfileService {
  private readonly platformId = inject(PLATFORM_ID);
  readonly profiles = PROFILES;
  readonly selectedId = signal('mine');
  readonly selected = computed(
    () => this.profiles.find((p) => p.id === this.selectedId()) ?? this.profiles[0]!,
  );

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;
    const saved = localStorage.getItem(KEY)?.trim();
    if (saved && this.profiles.some((p) => p.id === saved)) this.selectedId.set(saved);
  }

  select(id: string): void {
    if (!this.profiles.some((p) => p.id === id)) return;
    this.selectedId.set(id);
    if (isPlatformBrowser(this.platformId)) localStorage.setItem(KEY, id);
  }
}
