import { isPlatformBrowser } from '@angular/common';
import { Component, OnDestroy, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PgIconComponent } from '../../shared/ui/icon/pg-icon.component';
import { HeatmapApiService } from '../heatmap/heatmap-api.service';
import { PaperLabStore } from './paper-lab.store';

@Component({
  selector: 'app-paper-lab',
  standalone: true,
  imports: [FormsModule, RouterLink, PgIconComponent],
  templateUrl: './paper-lab.component.html',
  styleUrl: './paper-lab.component.css',
})
export class PaperLabComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly route = inject(ActivatedRoute);
  private readonly heatmap = inject(HeatmapApiService);
  protected readonly paper = inject(PaperLabStore);

  protected readonly sheetOpen = signal(false);
  protected readonly side = signal<'buy' | 'sell'>('buy');
  protected readonly symbol = signal('');
  protected readonly qty = signal(1);
  protected readonly px = signal<number | null>(null);
  protected readonly names = signal<string[]>([]);
  private poll: ReturnType<typeof setInterval> | null = null;

  protected readonly rupee = (n: number) =>
    n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  protected readonly unrealTone = computed(() => {
    const n = this.paper.unrealisedRs();
    if (n > 0) return 'up';
    if (n < 0) return 'down';
    return 'flat';
  });

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.paper.hydrate();
    const buy = String(this.route.snapshot.queryParamMap.get('buy') || '').toUpperCase();
    void this.refreshQuotes().then(() => {
      if (buy) this.openSheet(buy, 'buy');
    });
    this.poll = setInterval(() => void this.refreshQuotes(), 25_000);
  }

  ngOnDestroy(): void {
    if (this.poll) clearInterval(this.poll);
  }

  protected openSheet(symbol: string, side: 'buy' | 'sell' = 'buy'): void {
    const name = symbol.toUpperCase();
    this.symbol.set(name);
    this.side.set(side);
    const held = this.paper.book().positions.find((p) => p.symbol === name);
    this.qty.set(side === 'sell' ? held?.qty || 1 : 1);
    this.px.set(this.paper.quotes()[name] ?? held?.avg ?? null);
    this.sheetOpen.set(true);
  }

  protected pickSymbol(name: string): void {
    this.symbol.set(name);
    const q = this.paper.quotes()[name];
    if (typeof q === 'number') this.px.set(q);
  }

  protected closeSheet(): void {
    this.sheetOpen.set(false);
  }

  protected submit(): void {
    const px = this.px();
    if (px == null) return;
    const ok =
      this.side() === 'buy'
        ? this.paper.buy(this.symbol(), this.qty(), px)
        : this.paper.sell(this.symbol(), this.qty(), px);
    if (ok) this.sheetOpen.set(false);
  }

  protected ltpOf(symbol: string): number | null {
    return this.paper.quotes()[symbol] ?? null;
  }

  protected pnlOf(symbol: string, qty: number, avg: number): number {
    const ltp = this.ltpOf(symbol) ?? avg;
    return (ltp - avg) * qty;
  }

  private async refreshQuotes(): Promise<void> {
    try {
      const snap = await this.heatmap.snapshot('NIFTY50');
      this.names.set(snap.companies.map((c) => c.symbol));
      this.paper.setQuotes(snap.companies.map((c) => ({ symbol: c.symbol, ltp: c.ltp })));
      const cur = this.symbol();
      if (cur && this.px() == null) {
        const row = snap.companies.find((c) => c.symbol === cur);
        if (row?.ltp) this.px.set(row.ltp);
      }
    } catch {
      /* keep last quotes */
    }
  }
}
