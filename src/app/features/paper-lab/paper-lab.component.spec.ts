import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, beforeEach } from 'vitest';
import { PAPER_START_RS } from './paper-lab.store';
import { PaperLabComponent } from './paper-lab.component';

describe('PaperLabComponent', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('shows an empty Groww-style book and a paper buy sheet', async () => {
    TestBed.configureTestingModule({
      imports: [PaperLabComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(PaperLabComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const req = http.expectOne((r) => r.url.startsWith('/api/heatmap'));
    req.flush({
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
      companies: [{ symbol: 'RELIANCE', ltp: 1400 }],
      lastUpdatedAt: '2026-12-28T05:00:00.000Z',
    });
    await fixture.whenStable();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Paper Lab');
    expect(el.textContent).toContain('No open positions.');
    expect(el.textContent).toMatch(new RegExp(`₹${PAPER_START_RS.toLocaleString('en-IN')}`));
    expect(el.querySelector('[data-testid="paper-add"]')).toBeTruthy();
    el.querySelector<HTMLButtonElement>('[data-testid="paper-add"]')!.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="paper-sheet"]')?.textContent).toMatch(/Paper buy/i);
    http.verify();
  });
});
