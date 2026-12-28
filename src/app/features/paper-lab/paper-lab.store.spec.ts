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

  it('buys from cash and sells back', () => {
    expect(store.buy('RELIANCE', 2, 1400)).toBe(true);
    expect(store.book().cashRs).toBe(PAPER_START_RS - 2800);
    expect(store.book().positions[0]).toEqual({ symbol: 'RELIANCE', qty: 2, avg: 1400 });
    store.setQuotes([{ symbol: 'RELIANCE', ltp: 1500 }]);
    expect(store.unrealisedRs()).toBe(200);
    expect(store.sell('RELIANCE', 2, 1500)).toBe(true);
    expect(store.book().positions).toEqual([]);
    expect(store.book().cashRs).toBe(PAPER_START_RS + 200);
  });

  it('refuses a buy that does not fit cash', () => {
    expect(store.buy('MARUTI', 100, 13000)).toBe(false);
    expect(store.book().positions).toEqual([]);
  });
});
