import { describe, expect, it, beforeEach } from 'vitest';
import { RESEARCH_PAPER_START_RS, ResearchPaperStore } from './research-paper.store';

describe('ResearchPaperStore', () => {
  let store: ResearchPaperStore;

  beforeEach(() => {
    localStorage.clear();
    store = new ResearchPaperStore();
    store.hydrate();
  });

  it('paper-buys and reports realized after a close', () => {
    const note = store.apply({
      action: 'buy',
      symbol: 'NIFTY01JAN2626200CE',
      name: 'NIFTY 26200 CE',
      kind: 'option',
      qty: 65,
      lots: 1,
      lotSize: 65,
      px: 100,
      right: 'CE',
    });
    expect(note).toMatch(/Paper bought 65/);
    expect(note).toMatch(/Live trade is not allowed/);
    expect(store.book().cashRs).toBe(RESEARCH_PAPER_START_RS - 6500);
    store.setQuote('NIFTY01JAN2626200CE', 120);
    const sold = store.apply({ action: 'sell', query: 'NIFTY01JAN2626200CE', px: 120 });
    expect(sold).toMatch(/realized ₹1,300/);
    expect(store.book().positions).toEqual([]);
    expect(store.book().realizedRs).toBe(1300);
    expect(store.book().cashRs).toBe(RESEARCH_PAPER_START_RS + 1300);
  });

  it('resets the paper book', () => {
    store.apply({ action: 'buy', symbol: 'TCS', kind: 'stock', qty: 1, px: 3000 });
    expect(store.apply({ action: 'reset' })).toMatch(/reset/);
    expect(store.book().positions).toEqual([]);
    expect(store.book().cashRs).toBe(RESEARCH_PAPER_START_RS);
  });
});
