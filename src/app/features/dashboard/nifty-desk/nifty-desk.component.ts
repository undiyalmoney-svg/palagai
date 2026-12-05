import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AngelConnectService } from '../../../core/angel/angel-connect.service';
import { BrokerProfileService } from '../../../core/broker-profile/broker-profile.service';
import { KiteFundsService } from '../../../core/services/kite-funds.service';
import { NiftyDeskService } from '../../../core/nifty-desk/nifty-desk.service';
import { UiDialogService } from '../../../shared/ui/dialog/ui-dialog.service';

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
  private readonly dialog = inject(UiDialogService);

  protected readonly selectedBook = computed(() => this.angel.book(this.profiles.selectedId()));
  protected readonly selectedFundsRs = computed(() => this.selectedBook()?.funds?.availableRs ?? null);

  protected readonly kpis = computed(() => [
    { label: 'Current P&L', value: '—', hint: 'No session yet', tone: 'muted' as const },
    { label: 'Win rate', value: '—', hint: '0 / 0', tone: 'muted' as const },
    { label: 'Total profit', value: '—', hint: 'Paper + live split later', tone: 'muted' as const },
    { label: 'Max drawdown', value: '—', hint: 'Planned risk ₹' + this.desk.config().maxRiskRs, tone: 'muted' as const },
  ]);

  ngOnInit(): void {
    void this.angel.refresh();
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
}
