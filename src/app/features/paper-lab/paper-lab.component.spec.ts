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
        rows: monthly
          ? [
              {
                strike: 25300,
                ce: { symbol: 'NIFTY30DEC2525300CE', token: '5001', exchange: 'NFO', ltp: 80 },
                pe: { symbol: 'NIFTY30DEC2525300PE', token: '5002', exchange: 'NFO', ltp: 70 },
              },
              {
                strike: 25400,
                ce: { symbol: 'NIFTY30DEC2525400CE', token: '5003', exchange: 'NFO', ltp: 40 },
                pe: null,
              },
            ]
          : [
              {
                strike: 25200,
                ce: { symbol: 'NIFTY02DEC2525200CE', token: '5101', exchange: 'NFO', ltp: 90 },
                pe: { symbol: 'NIFTY02DEC2525200PE', token: '5102', exchange: 'NFO', ltp: 60 },
              },
              {
                strike: 25300,
                ce: { symbol: 'NIFTY02DEC2525300CE', token: '5103', exchange: 'NFO', ltp: 75 },
                pe: { symbol: 'NIFTY02DEC2525300PE', token: '5104', exchange: 'NFO', ltp: 55 },
              },
              {
                strike: 25400,
                ce: { symbol: 'NIFTY02DEC2525400CE', token: '5105', exchange: 'NFO', ltp: 35 },
                pe: null,
              },
            ],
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
    expect(el.textContent).toContain('No open positions.');
    expect(el.textContent).toMatch(/Angel One/);
    expect(el.textContent).not.toMatch(/Kite/);
    expect(el.textContent).not.toMatch(/Discover/);
    expect(el.textContent).not.toMatch(/Performance/);
    expect(el.querySelector('select[name="stock"]')).toBeNull();
    expect(el.querySelector('select[name="under"]')).toBeNull();
    expect(el.querySelector('[data-testid="paper-reset"]')).toBeTruthy();
    expect(el.textContent).toMatch(new RegExp(`₹${PAPER_START_RS.toLocaleString('en-IN')}`));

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
    expect(el.textContent).toMatch(/TCS/);

    Array.from(el.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Options')!
      .click();
    fixture.detectChanges();
    await Promise.resolve();
    flushAngel(http);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="paper-chain"]')?.textContent).toContain('25200');
    expect(el.querySelector('[data-testid="paper-chain"]')?.textContent).toContain('25300');
    expect(el.querySelector('[data-testid="paper-chain"]')?.textContent).toContain('25400');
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
