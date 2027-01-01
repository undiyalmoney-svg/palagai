import { describe, expect, it, beforeEach } from 'vitest';
import { optionRoundTripCharges } from '../../core/paper-desk/option-charges.util';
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
    const charges = optionRoundTripCharges(100, 120, 65, 'NSE');
    const net = 1300 - charges;
    expect(sold).toMatch(/after charges/);
    expect(store.book().positions).toEqual([]);
    expect(store.book().realizedRs).toBeCloseTo(net, 6);
    expect(store.book().cashRs).toBeCloseTo(RESEARCH_PAPER_START_RS + net, 6);
    expect(net).toBeLessThan(1300);
  });

  it('paper-buys both ATM legs of a straddle', () => {
    const note = store.apply({
      action: 'straddle',
      symbol: 'RELIANCE02JAN261600CE',
      px: 82,
      qty: 250,
      lotSize: 250,
      kind: 'option',
      right: 'STRADDLE',
      legs: [
        {
          action: 'buy',
          symbol: 'RELIANCE02JAN261600CE',
          name: 'RELIANCE 1600 CE',
          kind: 'option',
          qty: 250,
          px: 42,
          right: 'CE',
        },
        {
          action: 'buy',
          symbol: 'RELIANCE02JAN261600PE',
          name: 'RELIANCE 1600 PE',
          kind: 'option',
          qty: 250,
          px: 40,
          right: 'PE',
        },
      ],
    });
    expect(note).toMatch(/Paper straddle/);
    expect(note).toMatch(/Live trade is not allowed/);
    expect(store.book().positions.map((p) => p.symbol).sort()).toEqual([
      'RELIANCE02JAN261600CE',
      'RELIANCE02JAN261600PE',
    ]);
    expect(store.book().cashRs).toBe(RESEARCH_PAPER_START_RS - 250 * 82);
  });

  it('resets the paper book', () => {
    store.apply({ action: 'buy', symbol: 'TCS', kind: 'stock', qty: 1, px: 3000 });
    expect(store.apply({ action: 'reset' })).toMatch(/reset/);
    expect(store.book().positions).toEqual([]);
    expect(store.book().cashRs).toBe(RESEARCH_PAPER_START_RS);
  });

  it('groups a straddle and reports margin and profit', () => {
    store.apply({
      action: 'straddle',
      symbol: 'RELIANCECE',
      px: 82,
      qty: 250,
      kind: 'option',
      right: 'STRADDLE',
      under: 'RELIANCE',
      strike: 1600,
      legs: [
        {
          action: 'buy',
          symbol: 'RELIANCECE',
          kind: 'option',
          qty: 250,
          px: 42,
          right: 'CE',
          under: 'RELIANCE',
          strike: 1600,
        },
        {
          action: 'buy',
          symbol: 'RELIANCEPE',
          kind: 'option',
          qty: 250,
          px: 40,
          right: 'PE',
          under: 'RELIANCE',
          strike: 1600,
        },
      ],
    });
    store.setQuote('RELIANCECE', 50);
    store.setQuote('RELIANCEPE', 38);
    expect(store.marginRs()).toBe(250 * 82);
    expect(store.tests()[0]?.kind).toBe('straddle');
    expect(store.tests()[0]?.group).toBe(true);
    const charges =
      optionRoundTripCharges(42, 50, 250, 'NSE') + optionRoundTripCharges(40, 38, 250, 'NSE');
    const gross = 250 * (50 - 42) + 250 * (38 - 40);
    expect(store.tests()[0]?.pnlRs).toBeCloseTo(gross - charges, 6);
    expect(store.profitRs()).toBeCloseTo(gross - charges, 6);
    expect(store.tests()[0]?.detail).toMatch(/charges/);
  });

  it('a tiny option pop is a paper loss after brokerage', () => {
    store.apply({
      action: 'buy',
      symbol: 'TINYCE',
      kind: 'option',
      qty: 250,
      px: 20,
      right: 'CE',
    });
    const sold = store.apply({ action: 'sell', query: 'TINYCE', px: 20.2 });
    expect(store.book().realizedRs).toBeLessThan(0);
    expect(sold).toMatch(/after charges/);
  });
});
