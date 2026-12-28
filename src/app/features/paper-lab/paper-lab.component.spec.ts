import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, beforeEach } from 'vitest';
import { PAPER_START_RS } from './paper-lab.store';
import { PaperLabComponent } from './paper-lab.component';

function heat(symbol: string, ltp: number) {
  return {
    status: 'ok',
    public: true,
    index: { id: 'NIFTY50', name: 'NIFTY 50', ltp: 1, change: 0, changePct: 0 },
    session: { ok: true },
    buckets: [],
    trends: [],
    advances: 0,
    declines: 0,
    unchanged: 0,
    trendCounts: {},
    companies: [{ symbol, ltp }],
    lastUpdatedAt: '2026-12-28T05:00:00.000Z',
  };
}

function flushBoot(http: HttpTestingController): void {
  for (const req of http.match((r) => r.url.startsWith('/api/heatmap'))) {
    if (req.request.url.includes('option-chain/underlyings')) {
      req.flush({
        status: 'ok',
        indices: [{ symbol: 'NIFTY', name: 'NIFTY' }],
        stocks: [{ symbol: 'RELIANCE', name: 'Reliance' }],
      });
    } else if (req.request.url.includes('option-chain')) {
      req.flush({
        status: 'ok',
        symbol: 'NIFTY',
        expiry: '2026-12-29',
        expiries: ['2026-12-29'],
        spot: 25300,
        lotSize: 65,
        atm: 25300,
        rows: [
          {
            strike: 25300,
            ce: { symbol: 'NIFTY26DEC25300CE', ltp: 80 },
            pe: { symbol: 'NIFTY26DEC25300PE', ltp: 70 },
          },
        ],
        warning: 'Paper premium from the underlying last, not a live option last.',
      });
    } else {
      req.flush(heat('RELIANCE', 1400));
    }
  }
}

describe('PaperLabComponent', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('shows stocks, reset, and an option chain without Discover or Performance', async () => {
    TestBed.configureTestingModule({
      imports: [PaperLabComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(PaperLabComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    await Promise.resolve();
    flushBoot(http);
    await fixture.whenStable();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('No open positions.');
    expect(el.textContent).not.toMatch(/Discover/);
    expect(el.textContent).not.toMatch(/Performance/);
    expect(el.querySelector('[data-testid="paper-reset"]')).toBeTruthy();
    expect(el.textContent).toMatch(new RegExp(`₹${PAPER_START_RS.toLocaleString('en-IN')}`));
    el.querySelector<HTMLButtonElement>('[data-testid="paper-stock-buy"]')!.click();
    fixture.detectChanges();
    expect(el.textContent).toMatch(/RELIANCE/);
    const opt = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Options');
    opt!.click();
    fixture.detectChanges();
    await Promise.resolve();
    flushBoot(http);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="paper-chain"]')?.textContent).toContain('25300');
    expect(el.querySelector('[data-testid="paper-add"]')).toBeNull();
  });
});
