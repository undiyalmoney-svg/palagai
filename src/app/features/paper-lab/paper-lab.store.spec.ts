import { describe, expect, it, beforeEach } from 'vitest';
import { PAPER_START_RS, PaperLabStore } from './paper-lab.store';

describe('PaperLabStore', () => {
  let store: PaperLabStore;

  beforeEach(() => {
    localStorage.clear();
    store = new PaperLabStore();
    store.hydrate();
  });

  it('starts with paper cash and no positions', () => {
    expect(store.book().cashRs).toBe(PAPER_START_RS);
    expect(store.book().positions).toEqual([]);
    expect(store.totalRs()).toBe(PAPER_START_RS);
    expect(store.unrealisedRs()).toBe(0);
  });

  it('buys stock from cash and sells back', () => {
    expect(store.buy({ symbol: 'RELIANCE', kind: 'stock', qty: 2, px: 1400 })).toBe(true);
    expect(store.book().cashRs).toBe(PAPER_START_RS - 2800);
    expect(store.book().positions[0]).toMatchObject({ symbol: 'RELIANCE', qty: 2, avg: 1400, kind: 'stock' });
    store.setQuotes([{ symbol: 'RELIANCE', ltp: 1500 }]);
    expect(store.unrealisedRs()).toBe(200);
    expect(store.sell('RELIANCE', 2, 1500)).toBe(true);
    expect(store.book().positions).toEqual([]);
    expect(store.book().cashRs).toBe(PAPER_START_RS + 200);
  });

  it('buys a CE lot using lot size', () => {
    expect(
      store.buy({
        symbol: 'NIFTY26DEC25300CE',
        kind: 'option',
        qty: 1,
        px: 80,
        lots: 1,
        lotSize: 65,
        right: 'CE',
        strike: 25300,
        expiry: '2026-12-29',
        under: 'NIFTY',
      }),
    ).toBe(true);
    expect(store.book().positions[0]?.qty).toBe(65);
    expect(store.book().cashRs).toBe(PAPER_START_RS - 65 * 80);
  });

  it('closes one position and can exit a selected subset', () => {
    expect(store.buy({ symbol: 'TCS', kind: 'stock', qty: 1, px: 3200 })).toBe(true);
    expect(store.buy({ symbol: 'RELIANCE', kind: 'stock', qty: 1, px: 1400 })).toBe(true);
    expect(store.buy({ symbol: 'INFY', kind: 'stock', qty: 1, px: 1500 })).toBe(true);
    store.setQuotes([{ symbol: 'TCS', ltp: 3300 }]);
    expect(store.closeOne('TCS')).toBe(true);
    expect(store.book().positions.map((p) => p.symbol)).toEqual(['RELIANCE', 'INFY']);
    expect(store.exitMany(['RELIANCE'])).toBe(1);
    expect(store.book().positions.map((p) => p.symbol)).toEqual(['INFY']);
    expect(store.exitAll()).toBe(1);
    expect(store.book().positions).toEqual([]);
  });

  it('resets cash and closes positions', () => {
    store.buy({ symbol: 'INFY', kind: 'stock', qty: 10, px: 1000 });
    store.reset(50_000);
    expect(store.book()).toEqual({ cashRs: 50_000, positions: [] });
  });

  it('refuses a buy that does not fit cash', () => {
    expect(store.buy({ symbol: 'MARUTI', kind: 'stock', qty: 100, px: 13000 })).toBe(false);
    expect(store.book().positions).toEqual([]);
  });
});
