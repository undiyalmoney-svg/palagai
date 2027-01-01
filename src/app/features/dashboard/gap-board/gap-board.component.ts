import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { Component, OnDestroy, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AngelConnectService } from '../../../core/angel/angel-connect.service';
import { BrokerProfileService } from '../../../core/broker-profile/broker-profile.service';
import { GapApiService, GapRow } from './gap-api.service';
import {
  MIN_GAP_PCT,
  decorateRow,
  diagnoseTape,
  emptyTableCopy,
  pickStocks,
  tapeHeadline,
} from './gap-picks';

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

  /** When false, the tables are the filtered picks. When true, every gap. */
  protected readonly showAll = signal(false);

  protected readonly indices = computed(() => {
    const v = this.gaps.view();
    const listed = [...v.indices.up, ...v.indices.down, ...v.indices.rest].map(decorateRow);
    const order = ['nifty', 'banknifty', 'sensex'];
    return order
      .map((id) => listed.find((r) => r.id === id))
      .filter((r): r is GapRow => !!r);
  });

  protected readonly allStocks = computed(() => {
    const v = this.gaps.view();
    return [...v.stocks.up, ...v.stocks.down, ...v.stocks.rest].map(decorateRow);
  });

  protected readonly picks = computed(() => {
    const v = this.gaps.view();
    if (v.picks && Array.isArray(v.picks.up) && Array.isArray(v.picks.down)) {
      return {
        up: v.picks.up.map(decorateRow),
        down: v.picks.down.map(decorateRow),
        minGapPct: v.picks.minGapPct ?? MIN_GAP_PCT,
      };
    }
    return pickStocks(this.allStocks());
  });

  protected readonly upRows = computed(() =>
    this.showAll() ? this.allStocks().filter((r) => r.side === 'up') : this.picks().up,
  );

  protected readonly downRows = computed(() =>
    this.showAll() ? this.allStocks().filter((r) => r.side === 'down') : this.picks().down,
  );

  /** The one CE / PE name to take — first pick, ranked by vs-open. */
  protected readonly cePick = computed(() => this.picks().up[0] || null);
  protected readonly pePick = computed(() => this.picks().down[0] || null);
  protected readonly moreCe = computed(() => this.picks().up.slice(1));
  protected readonly morePe = computed(() => this.picks().down.slice(1));

  protected readonly tape = computed(() => {
    const v = this.gaps.view();
    return diagnoseTape({
      connected: v.connected,
      needTotp: v.needTotp,
      stocks: this.allStocks(),
      picks: this.picks(),
    });
  });

  protected readonly tapeLine = computed(() => tapeHeadline(this.tape()));

  protected emptyUp(): string {
    return emptyTableCopy(this.tape(), 'up', this.showAll());
  }

  protected emptyDown(): string {
    return emptyTableCopy(this.tape(), 'down', this.showAll());
  }

  protected skipCeCopy(): string {
    const t = this.tape();
    if (t.kind === 'disconnected') return 'Connect Angel One first. Skip CE.';
    if (t.kind === 'waiting') return 'Waiting for today’s open. Skip CE until quotes print an open.';
    if (t.kind === 'quiet') return 'No overnight gap up. Skip CE.';
    if (t.kind === 'faded') return `${t.gappedUp} gapped up, none holding the open. Skip CE.`;
    return 'No gap-up name holding the open at ≥ 0.5%. Skip CE.';
  }

  protected skipPeCopy(): string {
    const t = this.tape();
    if (t.kind === 'disconnected') return 'Connect Angel One first. Skip PE.';
    if (t.kind === 'waiting') return 'Waiting for today’s open. Skip PE until quotes print an open.';
    if (t.kind === 'quiet') return 'No overnight gap down. Skip PE.';
    if (t.kind === 'faded') return `${t.gappedDown} gapped down, none holding the open. Skip PE.`;
    return 'No gap-down name holding the open at ≥ 0.5%. Skip PE.';
  }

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

  protected toggleAll(): void {
    this.showAll.update((v) => !v);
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

  protected stateLabel(row: GapRow): string {
    if (row.state === 'extending') return 'Extending';
    if (row.state === 'fading') return 'Fading';
    if (row.state === 'filled') return 'Filled';
    if (row.state === 'flat') return 'Flat';
    return '';
  }

  protected signedPct(row: GapRow): string {
    if (row.gapPct == null) return '—';
    const n = row.gapPct;
    const sign = n > 0 ? '+' : '';
    return `${sign}${n.toFixed(2)}%`;
  }

  protected vsOpen(row: GapRow): string {
    if (row.vsOpenPct == null) return '—';
    const n = row.vsOpenPct;
    const sign = n > 0 ? '+' : '';
    return `${sign}${n.toFixed(2)}%`;
  }
}
