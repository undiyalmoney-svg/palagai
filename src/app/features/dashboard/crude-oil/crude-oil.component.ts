import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { AngelLiveApiService } from '../../../core/angel/angel-live-api.service';
import { AngelLiveArmComponent } from '../../../core/angel/angel-live-arm.component';
import { LivePaperService } from '../../../core/paper-desk/live-paper.service';
import { PaperLiveUnder } from '../../../core/paper-desk/paper-live-order.util';
import {
  ARISE_METHOD,
  ARISE_UNDERS,
  LIVE_TAKE_LABEL,
  LIVE_TAKE_METHOD,
  LIVE_TAKE_UNDERS,
  LivePaperBookState,
  OptionPickView,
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
export class CrudeOilComponent {
  protected readonly paper = inject(LivePaperService);
  protected readonly angel = inject(AngelLiveApiService);

  protected readonly now = computed(() => this.nowCard(this.paper.session(), this.paper.busy()));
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

  protected startDesk(): void {
    if (this.startOff()) return;
    if (this.paper.liveToggle()) {
      if (!this.angel.confirm() || !this.paper.liveBooks().crude) {
        this.angel.lastError.set('Tick Crude Mini and confirm first.');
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
  ): { tone: string; badge: string; title: string } {
    if (this.angel.enabled()) {
      return {
        tone: 'down',
        badge: 'Live',
        title: this.angel.money()?.lastMessage || 'Watching Crude Mini.',
      };
    }
    if (busy && !s.asOf) {
      return { tone: 'info', badge: 'checking', title: 'Checking…' };
    }
    if (s.running) {
      return { tone: 'info', badge: 'Paper', title: 'Paper books watching.' };
    }
    return { tone: 'info', badge: 'Idle', title: 'Hit Start for paper, or Start live for Crude Mini.' };
  }
}

function istClock(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const ist = new Date(d.getTime() + 330 * 60 * 1000);
  return `${String(ist.getUTCHours()).padStart(2, '0')}:${String(ist.getUTCMinutes()).padStart(2, '0')}`;
}
