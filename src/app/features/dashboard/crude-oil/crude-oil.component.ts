import { DecimalPipe } from '@angular/common';
import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { AngelLiveApiService } from '../../../core/angel/angel-live-api.service';
import { AngelLiveArmComponent } from '../../../core/angel/angel-live-arm.component';
import { LivePaperService } from '../../../core/paper-desk/live-paper.service';
import { PaperLiveUnder } from '../../../core/paper-desk/paper-live-order.util';
import {
  ARISE_METHOD,
  ARISE_UNDERS,
  LIVE_TAKE_LABEL,
  LIVE_TAKE_LINE,
  LIVE_TAKE_METHOD,
  LIVE_TAKE_UNDERS,
  LivePaperBookState,
  OptionPickView,
  PAPER_TEST_HONEST,
  allClosedFills,
  deskOf,
  nightLogJson,
  optionPickLabel,
  underOf,
} from '../../../core/paper-desk/live-paper.engine';

@Component({
  selector: 'app-crude-oil',
  standalone: true,
  imports: [DecimalPipe, AngelLiveArmComponent],
  templateUrl: './crude-oil.component.html',
  styleUrl: './crude-oil.component.css',
})
export class CrudeOilComponent implements OnDestroy {
  protected readonly paper = inject(LivePaperService);
  protected readonly angel = inject(AngelLiveApiService);
  private readonly clockNow = signal(Date.now());
  private readonly clockTimer = setInterval(() => this.clockNow.set(Date.now()), 5_000);

  protected readonly honest = PAPER_TEST_HONEST;
  protected readonly now = computed(() => this.nowCard(this.paper.session(), this.paper.busy(), this.clockNow()));
  protected readonly liveBookRows = LIVE_TAKE_UNDERS.map((under) => ({
    under,
    label: LIVE_TAKE_LABEL[under],
    method: LIVE_TAKE_METHOD[under],
  }));
  protected readonly paperBookRows = ARISE_UNDERS.map((under) => ({
    under,
    label: LIVE_TAKE_LABEL[under],
    method: ARISE_METHOD[under],
  }));
  protected readonly liveBooks = computed(() => {
    const books = this.paper.session().books;
    return this.paperBookRows
      .map((row) => {
        const book = books.find((b) => (b.under || underOf(b.id)) === row.under && (b.desk || deskOf(b.id)) === 'momentum');
        return book ? { ...row, book } : null;
      })
      .filter((row): row is { under: (typeof ARISE_UNDERS)[number]; label: string; method: string; book: LivePaperBookState } => !!row);
  });
  protected readonly liveFills = computed(() =>
    allClosedFills(this.paper.session().books).filter((f) =>
      ARISE_UNDERS.includes((f.under || underOf(f.book)) as (typeof ARISE_UNDERS)[number]),
    ),
  );
  protected isLiveTake(under: string): boolean {
    return LIVE_TAKE_UNDERS.includes(under as (typeof LIVE_TAKE_UNDERS)[number]);
  }
  protected readonly copiedLeader = signal('');
  protected readonly liveAngelOn = computed(
    () => this.paper.liveToggle() && !!this.paper.liveBooks().crude && this.angel.confirm(),
  );
  protected readonly startOff = computed(
    () =>
      this.paper.busy() ||
      this.angel.busy() ||
      (this.paper.liveToggle() ? this.angel.enabled() : this.paper.session().running),
  );
  protected readonly stopOff = computed(
    () => (this.paper.liveToggle() ? !this.angel.enabled() : !this.paper.session().running),
  );

  ngOnDestroy(): void {
    clearInterval(this.clockTimer);
  }

  protected startDesk(): void {
    if (this.startOff()) return;
    if (this.paper.liveToggle()) {
      if (!this.angel.confirm() || !this.paper.liveBooks().crude) {
        this.angel.lastError.set(
          'Tick Crude Mini and the confirm box to place real Angel One MIS on 1 lot. No Kite.',
        );
        return;
      }
      void this.angel.start();
      return;
    }
    void this.paper.start();
  }

  protected stopDesk(): void {
    if (this.stopOff()) return;
    if (this.paper.liveToggle() || this.angel.enabled()) {
      void this.angel.stop();
    }
    if (this.paper.session().running) this.paper.stop();
  }

  protected refreshDesk(): void {
    void this.paper.refresh();
    void this.angel.refresh();
  }

  protected onConfirm(ev: Event): void {
    this.angel.confirm.set(!!(ev.target as HTMLInputElement | null)?.checked);
  }

  protected onLiveBook(under: PaperLiveUnder, ev: Event): void {
    if (!LIVE_TAKE_UNDERS.includes(under as (typeof LIVE_TAKE_UNDERS)[number])) return;
    this.paper.setLiveBook(under, !!(ev.target as HTMLInputElement | null)?.checked);
  }

  protected pick(row: OptionPickView): string {
    return optionPickLabel(row);
  }

  protected copyNightLog(): void {
    void this.writeClipboard(nightLogJson(this.paper.session()), 'log');
  }

  protected clock(iso?: string): string {
    return istClock(iso || '');
  }

  private async writeClipboard(text: string, key: string): Promise<void> {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.copiedLeader.set(key);
      window.setTimeout(() => {
        if (this.copiedLeader() === key) this.copiedLeader.set('');
      }, 1600);
    } catch {
      this.copiedLeader.set('');
    }
  }

  private nowCard(
    s: ReturnType<LivePaperService['session']>,
    busy: boolean,
    nowMs: number,
  ): { tone: string; badge: string; title: string; lines: string[] } {
    const ageSec = s.asOf ? Math.max(0, Math.round((nowMs - Date.parse(s.asOf)) / 1000)) : null;
    const checked =
      s.asOf && ageSec != null && Number.isFinite(ageSec)
        ? `Last check ${istClock(s.asOf)} IST${ageSec >= 90 ? ` — ${Math.round(ageSec / 60)} min ago.` : '.'}`
        : '';
    const bank = this.liveBooks().find((d) => d.under === 'bank');
    const nifty = this.liveBooks().find((d) => d.under === 'nifty');
    const sensex = this.liveBooks().find((d) => d.under === 'sensex');
    const crude = this.liveBooks().find((d) => d.under === 'crude');
    const stocksRs = this.liveBooks()
      .filter((d) => !['bank', 'nifty', 'sensex', 'crude'].includes(d.under))
      .reduce((n, d) => n + (d.book.closedRs || 0), 0);
    const today = `Today ${s.day}: Bank ₹${Math.round(bank?.book.closedRs || 0).toLocaleString('en-IN')} · Nifty ₹${Math.round(nifty?.book.closedRs || 0).toLocaleString('en-IN')} · Sensex ₹${Math.round(sensex?.book.closedRs || 0).toLocaleString('en-IN')} · Crude ₹${Math.round(crude?.book.closedRs || 0).toLocaleString('en-IN')} · Stocks ₹${Math.round(stocksRs).toLocaleString('en-IN')}.`;
    const droplet = this.paper.dropletNote();
    const angelLine = this.angel.money()?.lastMessage || '';
    const foot = `Paper always records. Arise Live Angel One is ${LIVE_TAKE_LINE}. Hunt stays on Paper test. No Kite. Not a guaranteed profit.`;
    const liveOn = this.angel.enabled() || this.liveAngelOn();

    if (this.angel.enabled()) {
      return {
        tone: 'down',
        badge: 'Live Angel One on',
        title:
          this.angel.money()?.lastError ||
          this.angel.money()?.lastMessage ||
          'Crude Mini live on Angel One. 1 lot CE/PE until 23:10 IST. No Kite.',
        lines: [today, angelLine, foot].filter(Boolean),
      };
    }
    if (!this.paper.liveToggle() && s.kiteError) {
      return { tone: 'down', badge: 'needs Token', title: s.kiteError, lines: [today, foot].filter(Boolean) };
    }
    if (!s.running && !this.angel.enabled()) {
      return {
        tone: 'info',
        badge: 'not watching',
        title: 'Not watching. Hit Start. Paper always. Live Angel One is extra on Crude Mini.',
        lines: [
          LIVE_TAKE_LINE + '.',
          'Index tickets from 09:45 IST after the 09:15–09:30 opening range. Crude Mini 1 lot CE/PE from 10:30 IST until 23:10. Cash stocks from 09:45 IST, qty so a 1% day is ₹370, skip range and quiet.',
          today,
          foot,
        ].filter(Boolean),
      };
    }
    if (busy && !s.asOf && !this.angel.enabled()) {
      return { tone: 'info', badge: 'checking Angel One', title: 'Checking Angel One…', lines: [foot] };
    }
    return {
      tone: liveOn ? 'down' : 'info',
      badge: liveOn ? 'Live Angel One on' : 'watching',
      title: liveOn
        ? 'Crude Mini live on Angel One. 1 lot CE/PE until 23:10 IST. PDHL / OR fade / trap. No Kite.'
        : 'Watching Bank Nifty, Nifty 50, Sensex and Crude Mini on paper. Index from 09:45 IST. Crude Mini 1 lot CE/PE until 23:10 IST. Cash skips quiet. Switch to Live Angel One to send orders on Crude Mini.',
      lines: [checked, today, droplet, angelLine, foot].filter(Boolean),
    };
  }
}

function istClock(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const ist = new Date(d.getTime() + 330 * 60 * 1000);
  return `${String(ist.getUTCHours()).padStart(2, '0')}:${String(ist.getUTCMinutes()).padStart(2, '0')}`;
}
