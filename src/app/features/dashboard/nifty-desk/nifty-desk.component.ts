import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AngelConnectService } from '../../../core/angel/angel-connect.service';
import { BrokerProfileService } from '../../../core/broker-profile/broker-profile.service';
import { istClock } from '../../../core/live-desk/live-start-guard.util';
import { NiftyDeskService } from '../../../core/nifty-desk/nifty-desk.service';
import {
  LivePaperBookState,
  deskOf,
  optionPickLabel,
  underOf,
} from '../../../core/paper-desk/live-paper.engine';
import { huntTickets } from '../../../core/paper-desk/paper-hunt.engine';
import { LivePaperService } from '../../../core/paper-desk/live-paper.service';
import { KiteFundsService } from '../../../core/services/kite-funds.service';
import { UiDialogService } from '../../../shared/ui/dialog/ui-dialog.service';

export interface DeskTicket {
  trend: string;
  instrument: string;
  side: string;
  entryLabel: string;
  entryPx: number | null;
  entryAt: string;
  exitLabel: string;
  exitPx: number | null;
  exitAt: string;
  sl: number | null;
  tp: number | null;
  mark: number | null;
  pnl: number | null;
  open: boolean;
  live: boolean;
  status: string;
}

@Component({
  selector: 'app-nifty-desk',
  standalone: true,
  imports: [DecimalPipe, FormsModule],
  templateUrl: './nifty-desk.component.html',
  styleUrl: './nifty-desk.component.css',
})
export class NiftyDeskComponent implements OnInit {
  protected readonly desk = inject(NiftyDeskService);
  protected readonly profiles = inject(BrokerProfileService);
  protected readonly kiteFunds = inject(KiteFundsService);
  protected readonly angel = inject(AngelConnectService);
  protected readonly paper = inject(LivePaperService);
  private readonly dialog = inject(UiDialogService);

  protected readonly selectedBook = computed(() => this.angel.book(this.profiles.selectedId()));
  protected readonly selectedFundsRs = computed(() => this.selectedBook()?.funds?.availableRs ?? null);
  protected readonly ticket = computed(() => this.buildTicket());

  protected readonly kpis = computed(() => [
    { label: 'Current P&L', value: '—', hint: 'No session yet', tone: 'muted' as const },
    { label: 'Win rate', value: '—', hint: '0 / 0', tone: 'muted' as const },
    { label: 'Total profit', value: '—', hint: 'Paper + live split later', tone: 'muted' as const },
    { label: 'Max drawdown', value: '—', hint: 'Planned risk ₹' + this.desk.config().maxRiskRs, tone: 'muted' as const },
  ]);

  ngOnInit(): void {
    void this.angel.refresh();
    void this.paper.refresh();
  }

  protected onProfile(id: string): void {
    this.profiles.select(id);
    this.desk.reload();
    void this.angel.refresh();
  }

  protected setMode(mode: 'paper' | 'live'): void {
    if (mode === 'live' && this.desk.config().mode !== 'live') {
      void this.confirmLive();
      return;
    }
    this.desk.patch({ mode, running: mode === 'paper' ? this.desk.config().running : false });
  }

  protected async confirmLive(): Promise<void> {
    const ok = await this.dialog.confirm({
      title: 'Enable live trading?',
      message:
        'Live is not armed in this build. Confirming only stores Live as the selected mode. No Angel or Kite order is sent until the live adapter is wired and you confirm again.',
      confirmLabel: 'Select Live mode',
      cancelLabel: 'Stay on Paper',
      tone: 'danger',
    });
    if (ok) this.desk.patch({ mode: 'live', running: false });
  }

  protected async start(): Promise<void> {
    if (this.desk.config().mode === 'live') {
      const ok = await this.dialog.confirm({
        title: 'Start live?',
        message: 'The NIFTY 50 live adapter is not connected yet. Start will not place a real order.',
        confirmLabel: 'Start anyway (config only)',
        cancelLabel: 'Cancel',
        tone: 'danger',
      });
      if (!ok) return;
    }
    this.desk.patch({ running: true });
    this.desk.note.set(
      this.desk.config().mode === 'paper'
        ? 'Paper watch is on. Virtual fills and the 20-combination engine are the next step — nothing is simulated yet.'
        : 'Live mode selected. No real order was sent.',
    );
  }

  protected stop(): void {
    this.desk.patch({ running: false });
    this.desk.note.set('Stopped new trades. Open positions would stay (none yet).');
  }

  protected async kill(): Promise<void> {
    const ok = await this.dialog.confirm({
      title: 'Emergency stop?',
      message: 'Stops new trades for this profile. Flatten is not wired yet — there is no open NIFTY position in this build.',
      confirmLabel: 'Kill switch',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!ok) return;
    this.desk.patch({ running: false, mode: 'paper' });
    this.desk.note.set('Kill switch: new trades off. Flatten not sent.');
  }

  private buildTicket(): DeskTicket {
    const cfg = this.desk.config();
    const plannedEntry = cfg.entry === 'A' ? 'A · 10:35 Top 10' : 'B · VWAP filter';
    const plannedExit = this.desk.selectedExit().label;
    const book = this.niftyBook();
    const bookOpen = book?.side === 'long' || book?.side === 'short';
    const huntOpen = bookOpen
      ? undefined
      : huntTickets(this.paper.session().hunt, 'nifty').find((row) => row.open);
    const lastFill = book?.fills?.length ? book.fills[book.fills.length - 1] : null;
    const live = this.paper.liveArmedFor('nifty');
    const open = bookOpen || !!huntOpen;
    const instrument =
      (book ? optionPickLabel(book) : '') ||
      book?.optionSymbol ||
      huntOpen?.entry ||
      (lastFill
        ? optionPickLabel({
            id: lastFill.book || book?.id || 'nifty',
            optionType: lastFill.optionType,
            strike: lastFill.strike,
            expiry: lastFill.expiry,
            optionSymbol: lastFill.optionSymbol,
          })
        : '') ||
      'Not selected yet';
    const side = open
      ? book?.optionType || (book?.side === 'short' ? 'BUY PE' : 'BUY CE')
      : lastFill?.optionType || '—';
    const entryPx = open ? (book?.entry ?? huntOpen?.entryPx ?? null) : (lastFill?.entry ?? null);
    const exitPx = open ? (book?.last ?? huntOpen?.exitPx ?? null) : (lastFill?.exit ?? null);
    const entryAt = open ? book?.entryAt || huntOpen?.entryAt || '' : lastFill?.entryAt || '';
    const exitAt = open ? '' : lastFill?.exitAt || '';
    const entryLabel =
      entryPx != null
        ? `₹${entryPx.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${entryAt ? ` · ${istClock(entryAt)} IST` : ''}`
        : plannedEntry;
    const exitLabel = open
      ? [
          plannedExit,
          (book?.sl ?? huntOpen?.sl) != null ? `SL ₹${(book?.sl ?? huntOpen?.sl)!.toLocaleString('en-IN')}` : '',
          book?.tp != null ? `TP ₹${book.tp.toLocaleString('en-IN')}` : huntOpen ? 'open' : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : lastFill
        ? `₹${lastFill.exit.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${lastFill.reason ? ` · ${lastFill.reason}` : ''}${exitAt ? ` · ${istClock(exitAt)} IST` : ''}`
        : plannedExit;
    return {
      trend: trendLabel(book?.structure || ''),
      instrument,
      side: typeof side === 'string' && side.length <= 3 ? (side === 'PE' ? 'BUY PE' : side === 'CE' ? 'BUY CE' : side) : side,
      entryLabel,
      entryPx,
      entryAt,
      exitLabel,
      exitPx,
      exitAt,
      sl: book?.sl ?? huntOpen?.sl ?? lastFill?.sl ?? null,
      tp: book?.tp ?? lastFill?.tp ?? null,
      mark: open ? (book?.last ?? huntOpen?.exitPx ?? null) : null,
      pnl: open ? (book?.liveRs ?? huntOpen?.rs ?? null) : (lastFill?.rs ?? null),
      open,
      live,
      status: open ? (live ? 'Live · open' : 'Paper · open') : lastFill ? (live ? 'Live · closed' : 'Paper · closed') : 'Waiting',
    };
  }

  private niftyBook(): LivePaperBookState | undefined {
    return (this.paper.session().books || []).find(
      (b) => (b.under || underOf(b.id)) === 'nifty' && (b.desk || deskOf(b.id)) === 'momentum',
    );
  }
}

function trendLabel(structure: string): string {
  switch ((structure || '').toLowerCase()) {
    case 'trend':
      return 'Trend';
    case 'range':
      return 'Range';
    case 'quiet':
      return 'Quiet';
    case 'stand':
      return 'Stand';
    default:
      return 'Waiting';
  }
}
