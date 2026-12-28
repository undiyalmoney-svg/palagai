import { isPlatformBrowser } from '@angular/common';
import { Component, OnDestroy, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { HeatmapApiService } from '../heatmap/heatmap-api.service';
import { OptionChainSnapshot, PaperUnderlying } from '../heatmap/heatmap.models';
import { PAPER_START_RS, PaperKind, PaperLabStore, PaperRight } from './paper-lab.store';

@Component({
  selector: 'app-paper-lab',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './paper-lab.component.html',
  styleUrl: './paper-lab.component.css',
})
export class PaperLabComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly route = inject(ActivatedRoute);
  private readonly heatmap = inject(HeatmapApiService);
  protected readonly paper = inject(PaperLabStore);
  protected readonly startRs = PAPER_START_RS;

  protected readonly kind = signal<PaperKind>('stock');
  protected readonly stocks = signal<PaperUnderlying[]>([]);
  protected readonly indices = signal<PaperUnderlying[]>([]);
  protected readonly stockName = signal('RELIANCE');
  protected readonly stockQty = signal(1);
  protected readonly under = signal('NIFTY');
  protected readonly expiry = signal('');
  protected readonly chain = signal<OptionChainSnapshot | null>(null);
  protected readonly lots = signal(1);
  protected readonly chainBusy = signal(false);
  protected readonly chainErr = signal('');
  protected readonly resetAmt = signal(PAPER_START_RS);
  protected readonly sheetOpen = signal(false);
  protected readonly side = signal<'buy' | 'sell'>('buy');
  protected readonly ticketSymbol = signal('');
  protected readonly ticketQty = signal(1);
  protected readonly ticketPx = signal<number | null>(null);
  private poll: ReturnType<typeof setInterval> | null = null;

  protected readonly rupee = (n: number) =>
    n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  protected readonly unrealTone = computed(() => {
    const n = this.paper.unrealisedRs();
    if (n > 0) return 'up';
    if (n < 0) return 'down';
    return 'flat';
  });

  protected readonly stockPx = computed(() => this.paper.quotes()[this.stockName()] ?? null);
  protected readonly unders = computed(() => [...this.indices(), ...this.stocks()]);

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.paper.hydrate();
    this.resetAmt.set(this.paper.book().cashRs || PAPER_START_RS);
    void this.boot();
    this.poll = setInterval(() => void this.refreshQuotes(), 25_000);
  }

  ngOnDestroy(): void {
    if (this.poll) clearInterval(this.poll);
  }

  protected setKind(kind: PaperKind): void {
    this.kind.set(kind);
    if (kind === 'option' && !this.chain()) void this.loadChain();
  }

  protected pickStock(name: string): void {
    this.stockName.set(name);
  }

  protected pickUnder(symbol: string): void {
    this.under.set(symbol);
    this.expiry.set('');
    void this.loadChain();
  }

  protected pickExpiry(expiry: string): void {
    this.expiry.set(expiry);
    void this.loadChain();
  }

  protected buyStock(): void {
    const px = this.stockPx();
    if (px == null) return;
    this.paper.buy({ symbol: this.stockName(), kind: 'stock', qty: this.stockQty(), px });
  }

  protected tapLeg(rowStrike: number, right: PaperRight): void {
    const chain = this.chain();
    const row = chain?.rows.find((r) => r.strike === rowStrike);
    const leg = right === 'CE' ? row?.ce : row?.pe;
    if (!chain || !leg?.symbol || !(leg.ltp && leg.ltp > 0)) return;
    const ok = this.paper.buy({
      symbol: leg.symbol,
      kind: 'option',
      qty: this.lots(),
      px: leg.ltp,
      lots: this.lots(),
      lotSize: chain.lotSize,
      right,
      strike: rowStrike,
      expiry: chain.expiry,
      under: chain.symbol,
    });
    if (ok) this.paper.setQuotes([{ symbol: leg.symbol, ltp: leg.ltp }]);
  }

  protected openSell(symbol: string): void {
    const held = this.paper.book().positions.find((p) => p.symbol === symbol);
    if (!held) return;
    this.ticketSymbol.set(symbol);
    this.ticketQty.set(held.qty);
    this.ticketPx.set(this.paper.quotes()[symbol] ?? held.avg);
    this.side.set('sell');
    this.sheetOpen.set(true);
  }

  protected closeSheet(): void {
    this.sheetOpen.set(false);
  }

  protected submitSell(): void {
    const px = this.ticketPx();
    if (px == null) return;
    if (this.paper.sell(this.ticketSymbol(), this.ticketQty(), px)) this.sheetOpen.set(false);
  }

  protected resetBook(): void {
    this.paper.reset(this.resetAmt());
  }

  protected ltpOf(symbol: string): number | null {
    return this.paper.quotes()[symbol] ?? null;
  }

  protected pnlOf(symbol: string, qty: number, avg: number): number {
    const ltp = this.ltpOf(symbol) ?? avg;
    return (ltp - avg) * qty;
  }

  protected labelOf(symbol: string): string {
    const p = this.paper.book().positions.find((row) => row.symbol === symbol);
    if (p?.kind === 'option' && p.under && p.strike && p.right) {
      return `${p.under} ${p.strike} ${p.right}`;
    }
    return symbol;
  }

  private async boot(): Promise<void> {
    await this.refreshQuotes();
    const q = this.route.snapshot.queryParamMap;
    const buy = String(q.get('buy') || '').toUpperCase();
    const kind = q.get('kind') === 'option' ? 'option' : 'stock';
    const under = String(q.get('under') || buy || 'NIFTY').toUpperCase();
    this.kind.set(kind);
    if (buy && kind === 'stock') this.stockName.set(buy);
    if (kind === 'option') {
      this.under.set(under);
      await this.loadChain();
    }
  }

  private async refreshQuotes(): Promise<void> {
    try {
      const [n50, bank, sensex, unders] = await Promise.all([
        this.heatmap.snapshot('NIFTY50'),
        this.heatmap.snapshot('BANKNIFTY'),
        this.heatmap.snapshot('SENSEX'),
        this.heatmap.underlyings(),
      ]);
      this.indices.set(unders.indices || []);
      this.stocks.set(unders.stocks || []);
      const companies = [...n50.companies, ...bank.companies, ...sensex.companies];
      this.paper.setQuotes(companies.map((c) => ({ symbol: c.symbol, ltp: c.ltp })));
      if (this.kind() === 'option') void this.loadChain();
    } catch {
      /* keep last quotes */
    }
  }

  private async loadChain(): Promise<void> {
    this.chainBusy.set(true);
    this.chainErr.set('');
    try {
      const snap = await this.heatmap.optionChain(this.under(), this.expiry() || undefined);
      this.chain.set(snap);
      this.expiry.set(snap.expiry);
      this.paper.setQuotes(
        snap.rows.flatMap((row) => {
          const out: { symbol: string; ltp: number | null }[] = [];
          if (row.ce) out.push({ symbol: row.ce.symbol, ltp: row.ce.ltp });
          if (row.pe) out.push({ symbol: row.pe.symbol, ltp: row.pe.ltp });
          return out;
        }),
      );
    } catch (err) {
      const msg = err && typeof err === 'object' && 'message' in err ? String((err as Error).message) : 'Option chain is unavailable.';
      this.chainErr.set(msg);
    } finally {
      this.chainBusy.set(false);
    }
  }
}
