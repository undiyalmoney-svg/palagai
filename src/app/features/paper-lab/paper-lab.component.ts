import { isPlatformBrowser } from '@angular/common';
import { Component, OnDestroy, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BrokerProfileService } from '../../core/broker-profile/broker-profile.service';
import { AngelPaperService, PaperChainView, PaperSearchHit } from './angel-paper.service';
import { PAPER_START_RS, PaperKind, PaperLabStore, PaperRight } from './paper-lab.store';

@Component({
  selector: 'app-paper-lab',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './paper-lab.component.html',
  styleUrl: './paper-lab.component.css',
})
export class PaperLabComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(AngelPaperService);
  private readonly profiles = inject(BrokerProfileService);
  protected readonly paper = inject(PaperLabStore);

  protected readonly desk = signal<'order' | 'positions'>('positions');
  protected readonly kind = signal<PaperKind>('stock');
  protected readonly searchOpen = signal(false);
  protected readonly exitOpen = signal(false);
  protected readonly omniQuery = signal('');
  protected readonly omniHits = signal<PaperSearchHit[]>([]);
  protected readonly omniBusy = signal(false);
  protected readonly picked = signal<Record<string, boolean>>({});
  protected readonly stockQuery = signal('');
  protected readonly stockMenu = signal(false);
  protected readonly stockHits = signal<PaperSearchHit[]>([]);
  protected readonly pickedStock = signal<PaperSearchHit | null>(null);
  protected readonly stockQty = signal(1);
  protected readonly underQuery = signal('');
  protected readonly underMenu = signal(false);
  protected readonly underHits = signal<PaperSearchHit[]>([]);
  protected readonly under = signal('NIFTY');
  protected readonly expiry = signal('');
  protected readonly period = signal('');
  protected readonly chain = signal<PaperChainView | null>(null);
  protected readonly lots = signal(1);
  protected readonly chainBusy = signal(false);
  protected readonly chainErr = signal('');
  protected readonly needTotp = signal(false);
  protected readonly connectNote = signal('');
  protected readonly resetAmt = signal(PAPER_START_RS);
  protected readonly sheetOpen = signal(false);
  protected readonly side = signal<'buy' | 'sell'>('buy');
  protected readonly ticketSymbol = signal('');
  protected readonly ticketQty = signal(1);
  protected readonly ticketPx = signal<number | null>(null);
  private poll: ReturnType<typeof setInterval> | null = null;
  private blurTimer: ReturnType<typeof setTimeout> | null = null;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly rupee = (n: number) =>
    n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  protected readonly unrealTone = computed(() => {
    const n = this.paper.unrealisedRs();
    if (n > 0) return 'up';
    if (n < 0) return 'down';
    return 'flat';
  });

  protected readonly stockPx = computed(() => {
    const picked = this.pickedStock();
    if (!picked) return null;
    return this.paper.quotes()[picked.symbol] ?? picked.ltp ?? null;
  });

  protected readonly periodExpiries = computed(() => {
    const snap = this.chain();
    if (!snap) return [];
    const bag = snap.periods?.find((p) => p.id === this.period());
    return bag?.expiries?.length ? bag.expiries : snap.expiries || [];
  });

  /** ATM plus five strikes above and five below, with CE and PE. */
  protected readonly pickedCount = computed(
    () => this.paper.book().positions.filter((p) => this.picked()[p.symbol]).length,
  );

  protected readonly allPicked = computed(() => {
    const rows = this.paper.book().positions;
    return !!rows.length && rows.every((p) => this.picked()[p.symbol]);
  });

  protected readonly chainRows = computed(() => {
    const snap = this.chain();
    const rows = [...(snap?.rows || [])].sort((a, b) => a.strike - b.strike);
    if (!rows.length) return [];
    const atm = snap?.atm;
    let at = atm != null ? rows.findIndex((r) => r.strike === atm) : -1;
    if (at < 0) {
      const px = Number(snap?.spot);
      if (px > 0) {
        at = rows.reduce(
          (best, row, i) => (Math.abs(row.strike - px) < Math.abs(rows[best].strike - px) ? i : best),
          0,
        );
      } else {
        at = Math.floor(rows.length / 2);
      }
    }
    return rows.slice(Math.max(0, at - 5), at + 6);
  });

  protected expiryLabel(iso: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return iso;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${Number(m[3])} ${months[Number(m[2]) - 1]}`;
  }

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.paper.hydrate();
    this.resetAmt.set(this.paper.book().cashRs || PAPER_START_RS);
    void this.boot();
    this.poll = setInterval(() => void this.refreshQuotes(), 25_000);
  }

  ngOnDestroy(): void {
    if (this.poll) clearInterval(this.poll);
    if (this.blurTimer) clearTimeout(this.blurTimer);
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  protected setKind(kind: PaperKind): void {
    this.kind.set(kind);
    if (kind === 'option' && !this.chain()) void this.loadChain();
  }

  protected typeStock(query: string): void {
    this.stockQuery.set(query);
    this.stockMenu.set(true);
    this.scheduleSearch('stock', query);
  }

  protected typeUnder(query: string): void {
    this.underQuery.set(query);
    this.underMenu.set(true);
    this.scheduleSearch('option', query);
  }

  protected openStockMenu(event?: Event): void {
    this.clearBlur();
    this.stockMenu.set(true);
    if (event?.target instanceof HTMLInputElement) event.target.select();
    if (this.stockQuery().trim().length >= 2) this.scheduleSearch('stock', this.stockQuery());
  }

  protected openUnderMenu(event?: Event): void {
    this.clearBlur();
    this.underMenu.set(true);
    if (event?.target instanceof HTMLInputElement) event.target.select();
    if (this.underQuery().trim().length >= 2) this.scheduleSearch('option', this.underQuery());
  }

  protected closeStockMenu(): void {
    this.deferClose(() => {
      this.stockMenu.set(false);
      this.stockQuery.set(this.pickedStock()?.symbol || this.stockQuery());
    });
  }

  protected closeUnderMenu(): void {
    this.deferClose(() => {
      this.underMenu.set(false);
      this.underQuery.set(this.under());
    });
  }

  protected enterStock(event: Event): void {
    const first = this.stockHits()[0];
    if (!first) return;
    event.preventDefault();
    this.pickStock(first);
  }

  protected enterUnder(event: Event): void {
    const first = this.underHits()[0];
    if (!first) return;
    event.preventDefault();
    this.pickUnderHit(first);
  }

  protected pickStock(hit: PaperSearchHit, event?: Event): void {
    event?.preventDefault();
    this.pickedStock.set(hit);
    this.stockQuery.set(hit.symbol);
    this.stockMenu.set(false);
    if (hit.ltp) this.paper.setQuotes([{ symbol: hit.symbol, ltp: hit.ltp }]);
  }

  protected pickUnderHit(hit: PaperSearchHit, event?: Event): void {
    event?.preventDefault();
    this.underMenu.set(false);
    if (hit.kind === 'option' && hit.right && hit.ltp) {
      this.buyOption(hit);
      this.underQuery.set(hit.under || hit.symbol);
      return;
    }
    this.under.set(hit.under || hit.symbol);
    this.underQuery.set(hit.under || hit.symbol);
    this.expiry.set('');
    this.period.set('');
    void this.loadChain();
  }

  protected pickPeriod(id: string): void {
    const bag = this.chain()?.periods?.find((p) => p.id === id);
    const next = bag?.expiries[0];
    if (!next) return;
    this.period.set(id);
    this.expiry.set(next);
    void this.loadChain();
  }

  protected pickExpiry(expiry: string): void {
    this.expiry.set(expiry);
    void this.loadChain();
  }

  protected buyStock(): void {
    const hit = this.pickedStock();
    const px = this.stockPx();
    if (!hit || px == null) return;
    this.paper.buy({
      symbol: hit.symbol,
      kind: 'stock',
      qty: this.stockQty(),
      px,
      token: hit.token,
      exchange: hit.exchange,
    });
  }

  protected tapLeg(rowStrike: number, right: PaperRight): void {
    const chain = this.chain();
    const row = chain?.rows.find((r) => r.strike === rowStrike);
    const leg = right === 'CE' ? row?.ce : row?.pe;
    if (!chain || !leg?.symbol || !(leg.ltp && leg.ltp > 0)) return;
    this.buyOption({
      kind: 'option',
      symbol: leg.symbol,
      name: `${chain.symbol} ${rowStrike} ${right}`,
      exchange: leg.exchange,
      token: leg.token,
      ltp: leg.ltp,
      lotSize: chain.lotSize,
      right,
      strike: rowStrike,
      expiry: chain.expiry,
      under: chain.symbol,
    });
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

  protected closeOne(symbol: string): void {
    this.paper.closeOne(symbol);
  }

  protected openSearch(): void {
    this.searchOpen.set(true);
    this.omniQuery.set('');
    this.omniHits.set([]);
  }

  protected closeSearch(): void {
    this.searchOpen.set(false);
  }

  protected typeOmni(query: string): void {
    this.omniQuery.set(query);
    this.scheduleOmni(query);
  }

  protected addHit(hit: PaperSearchHit, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (hit.kind === 'under') {
      this.searchOpen.set(false);
      this.desk.set('order');
      this.kind.set('option');
      this.pickUnderHit(hit);
      return;
    }
    if (hit.kind === 'option') {
      this.buyOption(hit);
    } else {
      if (!hit.ltp || hit.ltp <= 0) return;
      this.paper.buy({
        symbol: hit.symbol,
        kind: 'stock',
        qty: 1,
        px: hit.ltp,
        token: hit.token,
        exchange: hit.exchange,
      });
      this.paper.setQuotes([{ symbol: hit.symbol, ltp: hit.ltp }]);
    }
    this.searchOpen.set(false);
    this.desk.set('positions');
  }

  protected openExit(): void {
    const next: Record<string, boolean> = {};
    for (const p of this.paper.book().positions) next[p.symbol] = true;
    this.picked.set(next);
    this.exitOpen.set(true);
  }

  protected closeExit(): void {
    this.exitOpen.set(false);
  }

  protected togglePick(symbol: string, on?: boolean): void {
    const cur = { ...this.picked() };
    cur[symbol] = on ?? !cur[symbol];
    this.picked.set(cur);
  }

  protected selectAll(): void {
    const next: Record<string, boolean> = {};
    for (const p of this.paper.book().positions) next[p.symbol] = true;
    this.picked.set(next);
  }

  protected confirmExit(): void {
    const symbols = this.paper.book().positions.filter((p) => this.picked()[p.symbol]).map((p) => p.symbol);
    if (!symbols.length) return;
    this.paper.exitMany(symbols);
    this.exitOpen.set(false);
  }

  protected posTitle(row: { symbol: string; kind?: PaperKind; under?: string; expiry?: string; strike?: number; right?: PaperRight }): string {
    if (row.kind === 'option' && (row.under || row.strike)) {
      return [row.under, this.expiryShort(row.expiry), row.strike, row.right].filter(Boolean).join(' ');
    }
    return this.labelOf(row.symbol);
  }

  protected posQtyLine(row: { qty: number; lots?: number; kind?: PaperKind }): string {
    return `${row.qty} Qty (B). Active`;
  }

  protected hitTitle(hit: PaperSearchHit): string {
    if (hit.kind === 'option') {
      return [hit.under || hit.symbol, this.expiryShort(hit.expiry), hit.strike, hit.right].filter(Boolean).join(' ');
    }
    return hit.symbol;
  }

  protected hitVenue(hit: PaperSearchHit): string {
    if (hit.kind === 'stock') return `${hit.exchange || 'NSE'} • Equity`;
    if (hit.kind === 'under') return `${hit.exchange || 'NFO'} • Option chain`;
    return `${hit.exchange || 'NFO'} • FNO`;
  }

  protected expiryShort(iso?: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return '';
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    return `${months[Number(m[2]) - 1]}${m[1].slice(2)}`;
  }

  protected pnlPct(symbol: string, qty: number, avg: number): number {
    const cost = qty * avg;
    if (!(cost > 0)) return 0;
    return (this.pnlOf(symbol, qty, avg) / cost) * 100;
  }

  protected fmtPct(n: number): string {
    const body = Math.abs(n).toFixed(2);
    return n < 0 ? `-${body}` : body;
  }

  protected fmtPnl(n: number): string {
    return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
    if (p?.kind === 'option') return this.posTitle(p);
    return symbol;
  }

  private buyOption(hit: PaperSearchHit): void {
    if (!hit.ltp || hit.ltp <= 0) return;
    const ok = this.paper.buy({
      symbol: hit.symbol,
      kind: 'option',
      qty: this.lots(),
      px: hit.ltp,
      lots: this.lots(),
      lotSize: hit.lotSize,
      right: hit.right,
      strike: hit.strike,
      expiry: hit.expiry,
      under: hit.under,
      token: hit.token,
      exchange: hit.exchange,
    });
    if (ok) this.paper.setQuotes([{ symbol: hit.symbol, ltp: hit.ltp }]);
  }

  private accountId(): string {
    return this.profiles.selectedId();
  }

  private async boot(): Promise<void> {
    const q = this.route.snapshot.queryParamMap;
    const buy = String(q.get('buy') || '').toUpperCase();
    const kind = q.get('kind') === 'option' ? 'option' : 'stock';
    const under = String(q.get('under') || buy || 'NIFTY').toUpperCase();
    this.kind.set(kind);
    if (buy && kind === 'stock') {
      this.stockQuery.set(buy);
      await this.runSearch('stock', buy);
      const hit = this.stockHits().find((row) => row.symbol === buy) || this.stockHits()[0] || null;
      if (hit) this.pickStock(hit);
    }
    if (kind === 'option') {
      this.under.set(under);
      this.underQuery.set(under);
      await this.loadChain();
    }
  }

  private scheduleSearch(kind: PaperKind, query: string): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.runSearch(kind, query), 250);
  }

  private scheduleOmni(query: string): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.runOmni(query), 250);
  }

  private async runOmni(query: string): Promise<void> {
    const q = query.trim();
    if (q.length < 2) {
      this.omniHits.set([]);
      return;
    }
    this.omniBusy.set(true);
    try {
      const [stocks, opts] = await Promise.all([
        this.api.search('stock', q, this.accountId()),
        this.api.search('option', q, this.accountId()),
      ]);
      this.needTotp.set(!!(stocks.needTotp || opts.needTotp));
      this.connectNote.set(stocks.message || opts.message || this.connectNote());
      const seen = new Set<string>();
      const hits: PaperSearchHit[] = [];
      for (const hit of [...(stocks.hits || []).filter((h) => h.kind === 'stock'), ...(opts.hits || [])]) {
        const key = hit.token || hit.symbol;
        if (seen.has(key)) continue;
        seen.add(key);
        hits.push(hit);
      }
      this.omniHits.set(hits);
      this.paper.setQuotes(hits.filter((h) => h.ltp).map((h) => ({ symbol: h.symbol, ltp: h.ltp })));
    } catch (err) {
      this.connectNote.set(this.err(err));
    } finally {
      this.omniBusy.set(false);
    }
  }

  private async runSearch(kind: PaperKind, query: string): Promise<void> {
    const q = query.trim();
    if (q.length < 2) {
      if (kind === 'stock') this.stockHits.set([]);
      else this.underHits.set([]);
      return;
    }
    try {
      const view = await this.api.search(kind, q, this.accountId());
      this.needTotp.set(!!view.needTotp);
      if (view.message) this.connectNote.set(view.message);
      const hits = view.hits || [];
      if (kind === 'stock') this.stockHits.set(hits.filter((h) => h.kind === 'stock'));
      else this.underHits.set(hits);
      this.paper.setQuotes(hits.filter((h) => h.ltp).map((h) => ({ symbol: h.symbol, ltp: h.ltp })));
    } catch (err) {
      this.connectNote.set(this.err(err));
    }
  }

  private async loadChain(): Promise<void> {
    this.chainBusy.set(true);
    this.chainErr.set('');
    try {
      const snap = await this.api.chain(this.under(), this.expiry() || undefined, this.accountId());
      this.chain.set(snap);
      this.expiry.set(snap.expiry);
      const match = snap.periods?.find((p) => p.expiries.includes(snap.expiry));
      this.period.set(match?.id || snap.periods?.[0]?.id || '');
      this.needTotp.set(!!snap.needTotp);
      if (snap.message) this.connectNote.set(snap.message);
      this.paper.setQuotes(
        snap.rows.flatMap((row) => {
          const out: { symbol: string; ltp: number | null }[] = [];
          if (row.ce) out.push({ symbol: row.ce.symbol, ltp: row.ce.ltp });
          if (row.pe) out.push({ symbol: row.pe.symbol, ltp: row.pe.ltp });
          return out;
        }),
      );
    } catch (err) {
      this.chainErr.set(this.err(err) || 'Option chain is unavailable.');
    } finally {
      this.chainBusy.set(false);
    }
  }

  private async refreshQuotes(): Promise<void> {
    const legs = this.paper
      .book()
      .positions.filter((p) => p.token && p.exchange)
      .map((p) => ({ symbol: p.symbol, token: p.token!, exchange: p.exchange! }));
    const picked = this.pickedStock();
    if (picked?.token && picked.exchange) {
      legs.push({ symbol: picked.symbol, token: picked.token, exchange: picked.exchange });
    }
    if (legs.length) {
      try {
        const res = await this.api.quotes(legs, this.accountId());
        this.paper.setQuotes(res.quotes || []);
      } catch {
        /* keep last quotes */
      }
    }
    if (this.kind() === 'option') void this.loadChain();
  }

  private deferClose(fn: () => void): void {
    this.clearBlur();
    this.blurTimer = setTimeout(fn, 150);
  }

  private clearBlur(): void {
    if (this.blurTimer) {
      clearTimeout(this.blurTimer);
      this.blurTimer = null;
    }
  }

  private err(err: unknown): string {
    if (err && typeof err === 'object' && 'error' in err) {
      const body = (err as { error?: { message?: string } }).error;
      if (body?.message) return body.message;
    }
    return err && typeof err === 'object' && 'message' in err ? String((err as Error).message) : '';
  }
}
