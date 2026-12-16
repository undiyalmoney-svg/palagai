import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { Component, OnDestroy, OnInit, PLATFORM_ID, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AngelConnectService } from '../../../core/angel/angel-connect.service';
import { BrokerProfileService } from '../../../core/broker-profile/broker-profile.service';
import { GapApiService, GapRow } from './gap-api.service';

@Component({
  selector: 'app-gap-board',
  standalone: true,
  imports: [DecimalPipe, RouterLink],
  templateUrl: './gap-board.component.html',
  styleUrl: './gap-board.component.css',
})
export class GapBoardComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  protected readonly gaps = inject(GapApiService);
  protected readonly angel = inject(AngelConnectService);
  protected readonly profiles = inject(BrokerProfileService);
  private poll: ReturnType<typeof setInterval> | null = null;

  protected readonly indices = computed(() => {
    const v = this.gaps.view();
    const listed = [...v.indices.up, ...v.indices.down, ...v.indices.rest];
    const order = ['nifty', 'banknifty', 'sensex'];
    return order
      .map((id) => listed.find((r) => r.id === id))
      .filter((r): r is GapRow => !!r);
  });

  ngOnInit(): void {
    void this.angel.refresh();
    void this.reload();
    if (isPlatformBrowser(this.platformId)) {
      this.poll = setInterval(() => void this.reload(), 20_000);
    }
  }

  ngOnDestroy(): void {
    if (this.poll) clearInterval(this.poll);
  }

  protected reload(): Promise<void> {
    return this.gaps.refresh(this.profiles.selectedId());
  }

  protected tone(row: GapRow | null | undefined): string {
    if (!row) return '';
    if (row.side === 'up') return 'up';
    if (row.side === 'down') return 'down';
    return '';
  }

  protected sideLabel(row: GapRow): string {
    if (row.side === 'up') return 'Gap up';
    if (row.side === 'down') return 'Gap down';
    if (row.side === 'flat') return 'No gap';
    return 'Waiting for open';
  }

  protected signedPct(row: GapRow): string {
    if (row.gapPct == null) return '—';
    const n = row.gapPct;
    const sign = n > 0 ? '+' : '';
    return `${sign}${n.toFixed(2)}%`;
  }
}
