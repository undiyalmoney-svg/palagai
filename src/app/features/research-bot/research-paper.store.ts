import { Injectable, computed, signal } from '@angular/core';
import { ResearchPaperIntent } from './research-bot.models';

export interface ResearchPaperPosition {
  symbol: string;
  kind: 'stock' | 'option';
  qty: number;
  avg: number;
  lots?: number;
  lotSize?: number;
  right?: 'CE' | 'PE';
  strike?: number;
  expiry?: string;
  under?: string;
  token?: string;
  exchange?: string;
}

export interface ResearchPaperFill {
  id: string;
  time: string;
  side: 'BUY' | 'SELL';
  symbol: string;
  qty: number;
  px: number;
  kind: 'stock' | 'option';
  realizedRs: number;
  note: string;
}

export interface ResearchPaperBook {
  cashRs: number;
  startRs: number;
  positions: ResearchPaperPosition[];
  fills: ResearchPaperFill[];
  realizedRs: number;
}

const KEY = 'palagai_research_paper_v1';
export const RESEARCH_PAPER_START_RS = 100_000;

function emptyBook(cashRs = RESEARCH_PAPER_START_RS): ResearchPaperBook {
  return { cashRs, startRs: cashRs, positions: [], fills: [], realizedRs: 0 };
}

function load(): ResearchPaperBook {
  if (typeof localStorage === 'undefined') return emptyBook();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyBook();
    const parsed = JSON.parse(raw) as ResearchPaperBook;
    if (!Number.isFinite(parsed.cashRs)) return emptyBook();
    return {
      cashRs: parsed.cashRs,
      startRs: Number(parsed.startRs) || RESEARCH_PAPER_START_RS,
      positions: Array.isArray(parsed.positions) ? parsed.positions : [],
      fills: Array.isArray(parsed.fills) ? parsed.fills : [],
      realizedRs: Number(parsed.realizedRs) || 0,
    };
  } catch {
    return emptyBook();
  }
}

@Injectable({ providedIn: 'root' })
export class ResearchPaperStore {
  readonly book = signal<ResearchPaperBook>(emptyBook());
  readonly quotes = signal<Record<string, number>>({});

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

  hydrate(): void {
    this.book.set(load());
  }

  snapshot() {
    return {
      cashRs: this.book().cashRs,
      startRs: this.book().startRs,
      positions: this.book().positions,
      fills: this.book().fills,
      realizedRs: this.book().realizedRs,
      unrealisedRs: this.unrealisedRs(),
      totalRs: this.totalRs(),
    };
  }

  setQuote(symbol: string, ltp: number | null | undefined): void {
    if (!symbol || ltp == null || !(ltp > 0)) return;
    this.quotes.set({ ...this.quotes(), [symbol]: ltp });
  }

  apply(intent: ResearchPaperIntent | null): string {
    if (!intent || intent.action === 'results') {
      return this.resultsText();
    }
    if (intent.action === 'reset') {
      this.commit(emptyBook());
      return 'Paper book reset to ₹1,00,000. Live trade is not allowed.';
    }
    if (intent.action === 'sell') {
      return this.sellQuery(String(intent.query || intent.symbol || ''), intent.px);
    }
    if (intent.action === 'straddle') {
      const legs = (intent.legs || []).filter((leg) => leg.action === 'buy');
      if (legs.length < 2) {
        return 'Need ATM CE and PE last prices for a paper straddle. Live trade is not allowed.';
      }
      const notes = legs.map((leg) => this.buy(leg));
      return `Paper straddle: ${notes.join(' ')}`;
    }
    if (intent.action === 'buy' || intent.action === 'buy-best') {
      return this.buy(intent);
    }
    return this.resultsText();
  }

  resultsText(): string {
    const b = this.book();
    const pos = b.positions;
    const bits = [
      `Paper results: cash ₹${this.rupee(b.cashRs)}, unrealised ₹${this.rupee(this.unrealisedRs())}, realized ₹${this.rupee(b.realizedRs)}, total ₹${this.rupee(this.totalRs())}.`,
    ];
    if (!pos.length) bits.push('No open paper positions.');
    for (const row of pos) {
      const ltp = this.quotes()[row.symbol] ?? row.avg;
      bits.push(`${row.symbol}: ${row.qty} @ ${this.rupee(row.avg)} · LTP ${this.rupee(ltp)}.`);
    }
    bits.push('Live trade is not allowed.');
    return bits.join(' ');
  }

  private buy(intent: ResearchPaperIntent): string {
    const symbol = String(intent.symbol || '')
      .toUpperCase()
      .trim();
    const qty = Math.floor(Number(intent.qty) || 0);
    const px = Number(intent.px);
    if (!symbol || qty < 1 || !(px > 0)) {
      return 'Need a paper name, quantity and last price. Live trade is not allowed.';
    }
    const cost = qty * px;
    const cur = this.book();
    if (cur.cashRs < cost) {
      return `Not enough paper cash (need ₹${this.rupee(cost)}, have ₹${this.rupee(cur.cashRs)}). Live trade is not allowed.`;
    }
    const positions = [...cur.positions];
    const hit = positions.findIndex((p) => p.symbol === symbol);
    const extra: Omit<ResearchPaperPosition, 'symbol' | 'qty' | 'avg'> = {
      kind: intent.kind === 'option' ? 'option' : 'stock',
      lots: intent.lots,
      lotSize: intent.lotSize,
      right: intent.right === 'CE' || intent.right === 'PE' ? intent.right : undefined,
      strike: intent.strike,
      expiry: intent.expiry,
      under: intent.under,
      token: intent.token,
      exchange: intent.exchange,
    };
    if (hit >= 0) {
      const p = positions[hit]!;
      positions[hit] = { ...p, ...extra, qty: p.qty + qty, avg: (p.avg * p.qty + cost) / (p.qty + qty) };
    } else {
      positions.push({ symbol, qty, avg: px, ...extra });
    }
    const fill = this.fill('BUY', symbol, qty, px, extra.kind, 0, `Paper bought ${qty} ${intent.name || symbol} @ ${px}`);
    this.commit({
      ...cur,
      cashRs: cur.cashRs - cost,
      positions,
      fills: [...cur.fills, fill],
    });
    this.setQuote(symbol, px);
    return `${fill.note}. Paper cash ₹${this.rupee(this.book().cashRs)}. Live trade is not allowed.`;
  }

  private sellQuery(query: string, pxHint?: number | null): string {
    const q = String(query || '')
      .toUpperCase()
      .replace(/\s+/g, '');
    const cur = this.book();
    const row =
      cur.positions.find((p) => p.symbol === q) ||
      cur.positions.find((p) => p.symbol.includes(q) || q.includes(p.symbol));
    if (!row) return `No paper position matches ${query || 'that name'}. Live trade is not allowed.`;
    const px = Number(pxHint) > 0 ? Number(pxHint) : this.quotes()[row.symbol] || row.avg;
    const realized = (px - row.avg) * row.qty;
    const positions = cur.positions.filter((p) => p.symbol !== row.symbol);
    const fill = this.fill(
      'SELL',
      row.symbol,
      row.qty,
      px,
      row.kind,
      realized,
      `Paper sold ${row.qty} ${row.symbol} @ ${px} · realized ₹${this.rupee(realized)}`,
    );
    this.commit({
      ...cur,
      cashRs: cur.cashRs + row.qty * px,
      positions,
      realizedRs: cur.realizedRs + realized,
      fills: [...cur.fills, fill],
    });
    return `${fill.note}. Paper cash ₹${this.rupee(this.book().cashRs)}. Live trade is not allowed.`;
  }

  private fill(
    side: 'BUY' | 'SELL',
    symbol: string,
    qty: number,
    px: number,
    kind: 'stock' | 'option',
    realizedRs: number,
    note: string,
  ): ResearchPaperFill {
    return {
      id: `${Date.now()}-${side}-${symbol}`,
      time: new Date().toISOString(),
      side,
      symbol,
      qty,
      px,
      kind,
      realizedRs,
      note,
    };
  }

  private commit(next: ResearchPaperBook): void {
    this.book.set(next);
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(KEY, JSON.stringify(next));
  }

  private rupee(n: number): string {
    return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}
