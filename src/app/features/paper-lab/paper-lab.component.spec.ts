import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, beforeEach } from 'vitest';
import { PAPER_START_RS } from './paper-lab.store';
import { PaperLabComponent } from './paper-lab.component';

function flushAngel(http: HttpTestingController): void {
  for (const req of http.match((r) => r.url.includes('/angel/paper'))) {
    if (req.request.url.includes('/search')) {
      const stock = req.request.params.get('kind') !== 'option';
      req.flush({
        status: 'ok',
        connected: true,
        needTotp: false,
        message: null,
        hits: stock
          ? [
              { kind: 'stock', symbol: 'TCS', name: 'TCS', exchange: 'NSE', token: '11536', ltp: 3200 },
              { kind: 'stock', symbol: 'RELIANCE', name: 'Reliance', exchange: 'NSE', token: '2885', ltp: 1400 },
            ]
          : [
              { kind: 'under', symbol: 'NIFTY', name: 'NIFTY', exchange: 'NFO', token: '', ltp: null, under: 'NIFTY' },
              {
                kind: 'option',
                symbol: 'NIFTY30DEC2525300CE',
                name: 'NIFTY 25300 CE',
                exchange: 'NFO',
                token: '5001',
                ltp: 80,
                right: 'CE',
                strike: 25300,
                expiry: '2025-12-30',
                lotSize: 65,
                under: 'NIFTY',
              },
            ],
      });
    } else if (req.request.url.includes('/chain')) {
      const expiry = req.request.params.get('expiry') || '2025-12-02';
      const monthly = expiry === '2025-12-30';
      req.flush({
        status: 'ok',
        connected: true,
        needTotp: false,
        message: null,
        symbol: 'NIFTY',
        expiry,
        expiries: ['2025-12-02', '2025-12-09', '2025-12-30', '2026-01-27'],
        periods: [
          { id: 'thisWeek', label: 'This week', expiries: ['2025-12-02'] },
          { id: 'nextWeek', label: 'Next week', expiries: ['2025-12-09'] },
          { id: 'thisMonth', label: 'This month', expiries: ['2025-12-30'] },
          { id: 'nextMonth', label: 'Next month', expiries: ['2026-01-27'] },
        ],
        spot: 25310,
        lotSize: 65,
        atm: 25300,
        rows: Array.from({ length: 13 }, (_, i) => {
          const strike = 24700 + i * 100;
          return {
            strike,
            ce: {
              symbol: `NIFTY${monthly ? '30DEC25' : '02DEC25'}${strike}CE`,
              token: String(5000 + i),
              exchange: 'NFO',
              ltp: Math.max(1, 80 - Math.abs(strike - 25300) / 20),
            },
            pe: {
              symbol: `NIFTY${monthly ? '30DEC25' : '02DEC25'}${strike}PE`,
              token: String(6000 + i),
              exchange: 'NFO',
              ltp: Math.max(1, 70 - Math.abs(strike - 25300) / 25),
            },
          };
        }),
      });
    } else {
      req.flush({ quotes: [] });
    }
  }
}

describe('PaperLabComponent', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('searches Angel One stocks and options from the search box, with no Kite dropdown', async () => {
    TestBed.configureTestingModule({
      imports: [PaperLabComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(PaperLabComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    await Promise.resolve();
    flushAngel(http);
    await fixture.whenStable();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="paper-desk"]')?.textContent).toMatch(/Place order/);
    expect(el.querySelector('[data-testid="paper-desk"]')?.textContent).toMatch(/Positions/);
    expect(el.querySelector('[data-testid="paper-empty"]')?.textContent).toMatch(/No open positions/);
    expect(el.querySelector('[data-testid="paper-search-open"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="paper-fab"]')).toBeTruthy();
    expect(el.textContent).toMatch(/Total Portfolio/);
    expect(el.textContent).toMatch(/Angel One/);
    expect(el.textContent).not.toMatch(/Kite/);
    expect(el.textContent).not.toMatch(/Discover/);
    expect(el.textContent).not.toMatch(/Performance/);
    expect(el.querySelector('select[name="stock"]')).toBeNull();
    expect(el.querySelector('select[name="under"]')).toBeNull();
    expect(el.querySelector('[data-testid="paper-reset"]')).toBeTruthy();
    expect(el.textContent).toMatch(new RegExp(`₹${PAPER_START_RS.toLocaleString('en-IN')}`));

    (
      Array.from(el.querySelectorAll('[data-testid="paper-desk"] button')).find((b) =>
        b.textContent?.includes('Place order'),
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    const stockSearch = el.querySelector<HTMLInputElement>('[data-testid="paper-stock-search"]')!;
    stockSearch.dispatchEvent(new Event('focus'));
    stockSearch.value = 'TCS';
    stockSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 300));
    flushAngel(http);
    await fixture.whenStable();
    fixture.detectChanges();
    const tcs = Array.from(el.querySelectorAll('[data-testid="paper-stock-hits"] button')).find((b) =>
      b.textContent?.includes('TCS'),
    ) as HTMLButtonElement;
    expect(tcs).toBeTruthy();
    tcs.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('[data-testid="paper-stock-buy"]')!.click();
    fixture.detectChanges();
    (
      Array.from(el.querySelectorAll('[data-testid="paper-desk"] button')).find((b) =>
        b.textContent?.includes('Positions'),
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="paper-positions"]')?.textContent).toMatch(/TCS/);
    expect(el.querySelector('[data-testid="paper-positions"]')?.textContent).toMatch(/Qty \(B\)\. Active/);
    expect(el.querySelector('[data-testid="paper-exit-all"]')?.textContent).toMatch(/Exit All/);
    el.querySelector<HTMLButtonElement>('[data-testid="paper-exit-all"]')!.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="paper-exit-sheet"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="paper-select-all"]')).toBeNull();
    expect(el.querySelectorAll('[data-testid="paper-exit-sheet"] input[type="checkbox"]').length).toBe(1);
    expect(el.querySelector('[data-testid="paper-exit-confirm"]')?.textContent).toMatch(/Exit/);
    el.querySelector<HTMLButtonElement>('[data-testid="paper-exit-confirm"]')!.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="paper-empty"]')?.textContent).toMatch(/No open positions/);
    (
      Array.from(el.querySelectorAll('[data-testid="paper-desk"] button')).find((b) =>
        b.textContent?.includes('Place order'),
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    Array.from(el.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Options')!
      .click();
    fixture.detectChanges();
    await Promise.resolve();
    flushAngel(http);
    await fixture.whenStable();
    fixture.detectChanges();
    const chainText = el.querySelector('[data-testid="paper-chain"]')?.textContent || '';
    expect(chainText).toContain('24800');
    expect(chainText).toContain('25300');
    expect(chainText).toContain('25800');
    expect(chainText).not.toContain('24700');
    expect(chainText).not.toContain('25900');
    expect(el.querySelector('.pl-chain tr.atm')?.textContent).toContain('25300');
    expect(el.textContent).toMatch(/ATM ± 5/);
    expect(el.querySelector('select[name="under"]')).toBeNull();
    const periods = el.querySelector('[data-testid="paper-periods"]')!;
    expect(periods.textContent).toMatch(/This week/);
    expect(periods.textContent).toMatch(/Next week/);
    expect(periods.textContent).toMatch(/This month/);
    expect(periods.textContent).toMatch(/Next month/);
    expect(el.querySelector('[data-testid="paper-expiries"]')?.textContent).toMatch(/2 Dec/);

    Array.from(periods.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'This month')!
      .click();
    fixture.detectChanges();
    await Promise.resolve();
    flushAngel(http);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="paper-expiries"]')?.textContent).toMatch(/30 Dec/);
    expect(el.querySelector('[data-testid="paper-chain"]')?.textContent).toContain('25300');

    const underSearch = el.querySelector<HTMLInputElement>('[data-testid="paper-under-search"]')!;
    underSearch.dispatchEvent(new Event('focus'));
    underSearch.value = 'NIFTY25300CE';
    underSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 300));
    flushAngel(http);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="paper-under-hits"]')?.textContent).toMatch(/25300 CE/);
  });
});
