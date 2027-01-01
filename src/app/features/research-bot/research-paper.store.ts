import { Injectable, computed, signal } from '@angular/core';
import { optionRoundTripCharges } from '../../core/paper-desk/option-charges.util';
import { ResearchPaperBookView, ResearchPaperIntent } from './research-bot.models';

export interface ResearchPaperPosition {
  symbol: string;
  kind: 'stock' | 'option';
  qty: number;
  avg: number;
  name?: string;
  lots?: number;
  lotSize?: number;
  right?: 'CE' | 'PE';
  strike?: number;
  expiry?: string;
  under?: string;
  token?: string;
  exchange?: string;
  strategyId?: string;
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
  chargesRs: number;
}

export interface PaperTestRow {
  id: string;
  kind: 'straddle' | 'strangle' | 'option' | 'stock';
  group: boolean;
  title: string;
  marginRs: number;
  pnlRs: number;
  chargesRs: number;
  detail: string;
}

const KEY = 'palagai_research_paper_v1';
export const RESEARCH_PAPER_START_RS = 10_000_000;

function emptyBook(cashRs = RESEARCH_PAPER_START_RS): ResearchPaperBook {
  return { cashRs, startRs: cashRs, positions: [], fills: [], realizedRs: 0, chargesRs: 0 };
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
      chargesRs: Number(parsed.chargesRs) || 0,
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
  readonly marginRs = computed(() => this.investedRs());
  readonly mtmRs = computed(() =>
    this.book().positions.reduce((sum, p) => {
      const ltp = this.quotes()[p.symbol] ?? p.avg;
      return sum + p.qty * ltp;
    }, 0),
  );
  readonly unrealisedRs = computed(() => this.mtmRs() - this.investedRs());
  readonly profitRs = computed(
    () => this.tests().reduce((sum, row) => sum + row.pnlRs, 0) + this.book().realizedRs,
  );
  readonly totalRs = computed(() => this.book().cashRs + this.mtmRs());
  readonly tests = computed(() => groupPaperRows(this.book().positions, this.quotes()));

  hydrate(): void {
    this.book.set(load());
  }

  hydrateServer(paper: ResearchPaperBookView | null | undefined): void {
    if (!paper || !Number.isFinite(Number(paper.cashRs))) return;
    this.book.set({
      cashRs: Number(paper.cashRs),
      startRs: Number(paper.startRs) || RESEARCH_PAPER_START_RS,
      positions: Array.isArray(paper.positions) ? (paper.positions as ResearchPaperPosition[]) : [],
      fills: Array.isArray(paper.fills) ? (paper.fills as ResearchPaperFill[]) : [],
      realizedRs: Number(paper.realizedRs) || 0,
      chargesRs: Number(paper.chargesRs) || 0,
    });
  }

  snapshot() {
    return {
      cashRs: this.book().cashRs,
      startRs: this.book().startRs,
      positions: this.book().positions,
      fills: this.book().fills,
      realizedRs: this.book().realizedRs,
      unrealisedRs: this.unrealisedRs(),
      marginRs: this.marginRs(),
      profitRs: this.profitRs(),
      tests: this.tests(),
      totalRs: this.totalRs(),
    };
  }

  hasIntent(intent: ResearchPaperIntent | null): boolean {
    if (!intent) return false;
    const symbols =
      intent.action === 'straddle'
        ? (intent.legs || []).map((leg) => String(leg.symbol || '').toUpperCase())
        : [String(intent.symbol || '').toUpperCase()];
    return symbols.filter(Boolean).every((symbol) => this.book().positions.some((p) => p.symbol === symbol));
  }

  setQuote(symbol: string, ltp: number | null | undefined): void {
    if (!symbol || ltp == null || !(ltp > 0)) return;
    this.quotes.set({ ...this.quotes(), [symbol]: ltp });
  }

  mergeQuotes(map: Record<string, number>): void {
    const keys = Object.keys(map || {});
    if (!keys.length) return;
    this.quotes.set({ ...this.quotes(), ...map });
  }

  apply(intent: ResearchPaperIntent | null): string {
    if (!intent || intent.action === 'results') {
      return this.resultsText();
    }
    if (intent.action === 'reset') {
      this.commit(emptyBook());
      return 'Paper book reset. Ranking is uncapped. Live trade is not allowed.';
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
    const positions = [...cur.positions];
    const hit = positions.findIndex((p) => p.symbol === symbol);
    const extra: Omit<ResearchPaperPosition, 'symbol' | 'qty' | 'avg'> = {
      kind: intent.kind === 'option' ? 'option' : 'stock',
      name: intent.name,
      lots: intent.lots,
      lotSize: intent.lotSize,
      right: intent.right === 'CE' || intent.right === 'PE' ? intent.right : undefined,
      strike: intent.strike,
      expiry: intent.expiry,
      under: intent.under,
      token: intent.token,
      exchange: intent.exchange,
      strategyId: intent.strategyId,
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
    const charges = row.kind === 'option' ? optionRoundTripCharges(row.avg, px, row.qty, 'NSE') : 0;
    const realized = (px - row.avg) * row.qty - charges;
    const positions = cur.positions.filter((p) => p.symbol !== row.symbol);
    const fill = this.fill(
      'SELL',
      row.symbol,
      row.qty,
      px,
      row.kind,
      realized,
      `Paper sold ${row.qty} ${row.symbol} @ ${px} · realized ₹${this.rupee(realized)}${charges ? ` after charges ₹${this.rupee(charges)}` : ''}`,
    );
    this.commit({
      ...cur,
      cashRs: cur.cashRs + row.qty * px - charges,
      positions,
      realizedRs: cur.realizedRs + realized,
      chargesRs: (cur.chargesRs || 0) + charges,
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
    const trimmed: ResearchPaperBook = {
      ...next,
      fills: next.fills.slice(-40),
    };
    this.book.set(trimmed);
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(KEY, JSON.stringify(trimmed));
    } catch {
      try {
        localStorage.setItem(KEY, JSON.stringify({ ...trimmed, fills: trimmed.fills.slice(-8) }));
      } catch {
        /* quota — paper book stays in memory this session */
      }
    }
  }

  private rupee(n: number): string {
    return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}

export function groupPaperRows(
  positions: ResearchPaperPosition[],
  quotes: Record<string, number>,
): PaperTestRow[] {
  const used = new Set<string>();
  const rows: PaperTestRow[] = [];
  const opts = positions.filter((p) => p.kind === 'option');
  for (const ce of opts.filter((p) => p.right === 'CE')) {
    const pe = opts.find(
      (p) =>
        p.right === 'PE' &&
        p.under === ce.under &&
        (p.strategyId && ce.strategyId ? p.strategyId === ce.strategyId : p.strike === ce.strike || !used.has(p.symbol)) &&
        !used.has(p.symbol),
    );
    if (!pe) continue;
    used.add(ce.symbol);
    used.add(pe.symbol);
    const ltpCe = quotes[ce.symbol] ?? ce.avg;
    const ltpPe = quotes[pe.symbol] ?? pe.avg;
    const charges =
      optionRoundTripCharges(ce.avg, ltpCe, ce.qty, 'NSE') + optionRoundTripCharges(pe.avg, ltpPe, pe.qty, 'NSE');
    const gross = ce.qty * (ltpCe - ce.avg) + pe.qty * (ltpPe - pe.avg);
    const kind = ce.strike === pe.strike ? 'straddle' : 'strangle';
    rows.push({
      id: `${ce.under || ce.symbol}-${ce.strike}-${kind}`,
      kind,
      group: true,
      title: `${ce.under || (kind === 'strangle' ? 'Strangle' : 'Straddle')} ${ce.strike ?? ''}`.trim(),
      marginRs: ce.qty * ce.avg + pe.qty * pe.avg,
      pnlRs: gross - charges,
      chargesRs: charges,
      detail: `${kind === 'strangle' ? 'OTM call+put' : 'Call+put'} · call ${ce.qty} @ ₹${ce.avg} + put ${pe.qty} @ ₹${pe.avg} · charges ₹${Math.round(charges)}`,
    });
  }
  for (const p of positions) {
    if (used.has(p.symbol)) continue;
    const ltp = quotes[p.symbol] ?? p.avg;
    const charges = p.kind === 'option' ? optionRoundTripCharges(p.avg, ltp, p.qty, 'NSE') : 0;
    const labeled = [p.under, p.strike, p.right].filter((bit) => bit != null && bit !== '').join(' ');
    const title =
      p.kind === 'option'
        ? (p.under ? labeled : p.name || p.symbol)
        : p.name || p.symbol;
    rows.push({
      id: p.symbol,
      kind: p.kind === 'option' ? 'option' : 'stock',
      group: false,
      title,
      marginRs: p.qty * p.avg,
      pnlRs: p.qty * (ltp - p.avg) - charges,
      chargesRs: charges,
      detail:
        p.kind === 'option'
          ? `Option · ${p.qty} qty @ ₹${p.avg} · charges ₹${Math.round(charges)}`
          : `Stock · ${p.qty} share @ ₹${p.avg}`,
    });
  }
  return rows;
}
