import { Component, inject } from '@angular/core';
import { AngelLiveApiService } from './angel-live-api.service';

@Component({
  selector: 'app-angel-live-arm',
  standalone: true,
  templateUrl: './angel-live-arm.component.html',
  styleUrl: './angel-live-arm.component.css',
})
export class AngelLiveArmComponent {
  protected readonly live = inject(AngelLiveApiService);

  protected onConfirm(ev: Event): void {
    this.live.confirm.set(!!(ev.target as HTMLInputElement | null)?.checked);
  }

  protected start(): void {
    if (!this.live.confirm()) {
      this.live.lastError.set('Tick the box to place real Angel One MIS on 1 lot Crude Mini. No Kite.');
      return;
    }
    void this.live.start();
  }

  protected stop(): void {
    void this.live.stop();
  }
}
