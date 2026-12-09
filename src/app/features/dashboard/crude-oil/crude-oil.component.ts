import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { AngelLiveApiService } from '../../../core/angel/angel-live-api.service';
import { AngelLiveArmComponent } from '../../../core/angel/angel-live-arm.component';
import { LivePaperService } from '../../../core/paper-desk/live-paper.service';
import {
  ARISE_METHOD,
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

  constructor() {
    this.paper.setLiveBook('crude', true);
    this.paper.setLiveToggle(true);
  }

  protected readonly now = computed(() => this.nowCard(this.paper.session(), this.paper.busy()));
  protected readonly paperBookRows = LIVE_TAKE_UNDERS.map((under) => ({
    under,
    label: LIVE_TAKE_LABEL[under],
    method: LIVE_TAKE_METHOD[under] || ARISE_METHOD[under],
  }));
  protected readonly liveBooks = computed(() => {
    const books = this.paper.session().books;
    return this.paperBookRows
      .map((row) => {
        const book = books.find((b) => (b.under || underOf(b.id)) === row.under && (b.desk || deskOf(b.id)) === 'momentum');
        return book ? { ...row, book } : null;
      })
      .filter((row): row is { under: (typeof LIVE_TAKE_UNDERS)[number]; label: string; method: string; book: LivePaperBookState } => !!row);
  });
  protected readonly liveFills = computed(() =>
    allClosedFills(this.paper.session().books).filter((f) => (f.under || underOf(f.book)) === 'crude'),
  );
  protected readonly copiedLeader = signal('');

  protected refreshDesk(): void {
    void this.paper.refresh();
    void this.angel.refresh();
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
    return { tone: 'info', badge: 'Idle', title: 'Tick confirm, then Start live.' };
  }
}

function istClock(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const ist = new Date(d.getTime() + 330 * 60 * 1000);
  return `${String(ist.getUTCHours()).padStart(2, '0')}:${String(ist.getUTCMinutes()).padStart(2, '0')}`;
}
