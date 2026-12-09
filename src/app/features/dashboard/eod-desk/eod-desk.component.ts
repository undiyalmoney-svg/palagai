import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject } from '@angular/core';
import { AngelConnectService } from '../../../core/angel/angel-connect.service';
import { BrokerProfileService } from '../../../core/broker-profile/broker-profile.service';
import { EodDeskService } from './eod-desk.service';

@Component({
  selector: 'app-eod-desk',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './eod-desk.component.html',
  styleUrl: './eod-desk.component.css',
})
export class EodDeskComponent implements OnInit {
  protected readonly desk = inject(EodDeskService);
  protected readonly angel = inject(AngelConnectService);
  protected readonly profiles = inject(BrokerProfileService);

  protected readonly selectedFundsRs = computed(() => {
    const book = this.angel.book(this.profiles.selectedId());
    return book?.funds?.availableRs ?? this.desk.report()?.angel?.usableCashRs ?? null;
  });

  ngOnInit(): void {
    void this.angel.refresh();
    void this.desk.load();
  }

  protected async find(): Promise<void> {
    await this.desk.run();
  }

  protected pnlClass(n: number | null | undefined): string {
    if (n == null) return '';
    if (n > 0) return 'up';
    if (n < 0) return 'down';
    return '';
  }
}
