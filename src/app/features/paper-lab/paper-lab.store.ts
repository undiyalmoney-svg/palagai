import { Injectable, computed, signal } from '@angular/core';

export type PaperKind = 'stock' | 'option';
export type PaperRight = 'CE' | 'PE';

export interface PaperPosition {
  symbol: string;
  kind: PaperKind;
  qty: number;
  avg: number;
  lots?: number;
  lotSize?: number;
  right?: PaperRight;
  strike?: number;
  expiry?: string;
  under?: string;
  token?: string;
  exchange?: string;
}

export interface PaperBook {
  cashRs: number;
  positions: PaperPosition[];
}

export interface PaperQuote {
  symbol: string;
  ltp: number | null;
}

export interface PaperFill {
  symbol: string;
  kind: PaperKind;
  qty: number;
  px: number;
  lots?: number;
  lotSize?: number;
  right?: PaperRight;
  strike?: number;
  expiry?: string;
  under?: string;
  token?: string;
  exchange?: string;
}

const KEY = 'palagai_paper_lab_v2';
export const PAPER_START_RS = 100_000;

function emptyBook(cashRs = PAPER_START_RS): PaperBook {
  return { cashRs, positions: [] };
}

function asPos(raw: Partial<PaperPosition>): PaperPosition | null {
  const symbol = String(raw.symbol || '').toUpperCase().trim();
  const qty = Number(raw.qty);
  const avg = Number(raw.avg);
  if (!symbol || !(qty > 0) || !(avg > 0)) return null;
  return {
    symbol,
    kind: raw.kind === 'option' ? 'option' : 'stock',
    qty,
    avg,
    lots: Number(raw.lots) || undefined,
    lotSize: Number(raw.lotSize) || undefined,
    right: raw.right === 'PE' ? 'PE' : raw.right === 'CE' ? 'CE' : undefined,
    strike: Number(raw.strike) || undefined,
    expiry: raw.expiry || undefined,
    under: raw.under || undefined,
    token: raw.token || undefined,
    exchange: raw.exchange || undefined,
  };
}

function load(): PaperBook {
  if (typeof localStorage === 'undefined') return emptyBook();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyBook();
    const parsed = JSON.parse(raw) as PaperBook;
    if (!Number.isFinite(parsed.cashRs)) return emptyBook();
    return {
      cashRs: parsed.cashRs,
      positions: Array.isArray(parsed.positions)
        ? parsed.positions.map(asPos).filter((p): p is PaperPosition => !!p)
        : [],
    };
  } catch {
    return emptyBook();
  }
}

function unitsOf(fill: PaperFill): number {
  if (fill.kind === 'option') {
    const lot = fill.lotSize && fill.lotSize > 0 ? fill.lotSize : 1;
    const lots = fill.lots && fill.lots > 0 ? Math.floor(fill.lots) : Math.floor(fill.qty / lot) || 1;
    return lots * lot;
  }
  return Math.floor(fill.qty);
}

@Injectable({ providedIn: 'root' })
export class PaperLabStore {
  readonly book = signal<PaperBook>(emptyBook());
  readonly quotes = signal<Record<string, number>>({});
  readonly note = signal('');

  readonly investedRs = computed(() =>
    this.book().positions.reduce((sum, p) => sum + p.qty * p.avg, 0),
  );
  readonly mtmRs = computed(() =>
    this.book().positions.reduce((sum, p) => {
      const ltp = this.quotes()[p.symbol] ?? p.avg;
      return sum + p.qty * ltp;
    }, 0),
  );
  readonly unrealisedRs = computed(() => this.mtmRs() - this.investedRs());
  readonly totalRs = computed(() => this.book().cashRs + this.mtmRs());
  readonly availableRs = computed(() => this.book().cashRs);

  hydrate(): void {
    this.book.set(load());
  }

  setQuotes(rows: PaperQuote[]): void {
    const next: Record<string, number> = { ...this.quotes() };
    for (const row of rows) {
      if (row.ltp != null && row.ltp > 0) next[row.symbol] = row.ltp;
    }
    this.quotes.set(next);
  }

  reset(cashRs = PAPER_START_RS): void {
    const cash = Number(cashRs);
    const next = Number.isFinite(cash) && cash > 0 ? cash : PAPER_START_RS;
    this.commit(emptyBook(next));
    this.note.set(`Paper book reset to ₹${next.toLocaleString('en-IN')}.`);
  }

  buy(fill: PaperFill): boolean {
    const name = String(fill.symbol || '').toUpperCase().trim();
    const qty = unitsOf(fill);
    const px = fill.px;
    if (!name || qty < 1 || !(px > 0)) {
      this.note.set('Need a name, quantity and last price.');
      return false;
    }
    const cost = qty * px;
    const cur = this.book();
    if (cur.cashRs < cost) {
      this.note.set('Not enough paper cash.');
      return false;
    }
    const positions = [...cur.positions];
    const hit = positions.findIndex((p) => p.symbol === name);
    const extra: Omit<PaperPosition, 'symbol' | 'qty' | 'avg'> = {
      kind: fill.kind,
      lots: fill.kind === 'option' ? qty / (fill.lotSize || qty) : undefined,
      lotSize: fill.lotSize,
      right: fill.right,
      strike: fill.strike,
      expiry: fill.expiry,
      under: fill.under,
      token: fill.token,
      exchange: fill.exchange,
    };
    if (hit >= 0) {
      const p = positions[hit]!;
      const avg = (p.avg * p.qty + cost) / (p.qty + qty);
      positions[hit] = { ...p, ...extra, qty: p.qty + qty, avg };
    } else {
      positions.push({ symbol: name, qty, avg: px, ...extra });
    }
    this.commit({ cashRs: cur.cashRs - cost, positions });
    this.note.set(`Paper bought ${qty} ${name} @ ${px.toFixed(2)}`);
    return true;
  }

  sell(symbol: string, qty: number, px: number): boolean {
    const name = String(symbol || '').toUpperCase().trim();
    const q = Math.floor(qty);
    if (!name || q < 1 || !(px > 0)) {
      this.note.set('Need a name, quantity and last price.');
      return false;
    }
    const cur = this.book();
    const hit = cur.positions.findIndex((p) => p.symbol === name);
    if (hit < 0 || cur.positions[hit]!.qty < q) {
      this.note.set('No paper long that large.');
      return false;
    }
    const p = cur.positions[hit]!;
    const positions = [...cur.positions];
    if (p.qty === q) positions.splice(hit, 1);
    else positions[hit] = { ...p, qty: p.qty - q };
    this.commit({ cashRs: cur.cashRs + q * px, positions });
    this.note.set(`Paper sold ${q} ${name} @ ${px.toFixed(2)}`);
    return true;
  }

  closeOne(symbol: string): boolean {
    const held = this.book().positions.find((p) => p.symbol === String(symbol || '').toUpperCase().trim());
    if (!held) {
      this.note.set('No paper long to close.');
      return false;
    }
    const px = this.quotes()[held.symbol] ?? held.avg;
    return this.sell(held.symbol, held.qty, px);
  }

  exitMany(symbols: string[]): number {
    const want = new Set(
      symbols.map((s) => String(s || '').toUpperCase().trim()).filter(Boolean),
    );
    if (!want.size) {
      this.note.set('Select a position to exit.');
      return 0;
    }
    const cur = this.book();
    const quotes = this.quotes();
    let cash = cur.cashRs;
    const keep: PaperPosition[] = [];
    let n = 0;
    for (const p of cur.positions) {
      if (!want.has(p.symbol)) {
        keep.push(p);
        continue;
      }
      cash += p.qty * (quotes[p.symbol] ?? p.avg);
      n += 1;
    }
    if (!n) {
      this.note.set('Select a position to exit.');
      return 0;
    }
    this.commit({ cashRs: cash, positions: keep });
    this.note.set(`Exited ${n} paper position${n === 1 ? '' : 's'}.`);
    return n;
  }

  exitAll(): number {
    return this.exitMany(this.book().positions.map((p) => p.symbol));
  }

  private commit(next: PaperBook): void {
    this.book.set(next);
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(KEY, JSON.stringify(next));
  }
}
