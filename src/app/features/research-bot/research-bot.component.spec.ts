import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, beforeEach } from 'vitest';
import { ResearchBotComponent } from './research-bot.component';

const SAMPLE = {
  status: 'ok',
  paperOnly: true,
  liveTrading: false,
  connected: true,
  needTotp: false,
  message: null,
  disclaimer: 'Research only. Live trade is not allowed.',
  fills: [
    {
      symbol: 'TATACONSUM29JAN271100PE',
      name: 'TATACONSUM JAN27 1100 PE',
      side: 'BUY',
      qty: 550,
      px: 40.5,
      right: 'PE',
      time: '09:20:00',
      orderId: '1',
      exchange: 'NFO',
      product: 'CARRYFORWARD',
    },
  ],
  closed: [],
  open: [
    {
      symbol: 'TATACONSUM29JAN271100PE',
      name: 'TATACONSUM JAN27 1100 PE',
      qty: 550,
      avg: 40.5,
      ltp: 40.6,
      pnl: 55,
      pnlPct: 0.25,
      right: 'PE',
      exchange: 'NFO',
      product: 'CARRYFORWARD',
    },
    {
      symbol: 'TATACONSUM29JAN271100CE',
      name: 'TATACONSUM JAN27 1100 CE',
      qty: 550,
      avg: 19.3,
      ltp: 18.8,
      pnl: -275,
      pnlPct: -2.59,
      right: 'CE',
      exchange: 'NFO',
      product: 'CARRYFORWARD',
    },
  ],
  notes: [
    'Research only — live trade is not allowed. No live or real-time order will be sent from this bot.',
    'Open PE is paying while open CE is red. Do not add to the losing CE — this desk is research only.',
  ],
  summary: {
    fillCount: 1,
    closedCount: 0,
    openCount: 2,
    wins: 0,
    losses: 0,
    winPct: 0,
    realizedRs: 0,
    unrealisedRs: -220,
    netRs: -220,
  },
  market: {
    indices: [{ symbol: 'NIFTY', label: 'Nifty 50', last: 26240, changePct: 0.92, state: 'extending', gapPct: 0.69 }],
    nse: [{ symbol: 'RELIANCE', label: 'RELIANCE', last: 1600, changePct: 1.2, sleeve: 'NSE' }],
    nseUp: [{ symbol: 'RELIANCE', label: 'RELIANCE', last: 1600, changePct: 1.2, sleeve: 'NSE' }],
    bse: [{ symbol: 'RELIANCE', label: 'RELIANCE', last: 1600, changePct: 1.1, sleeve: 'BSE' }],
    bseUp: [{ symbol: 'RELIANCE', label: 'RELIANCE', last: 1600, changePct: 1.1, sleeve: 'BSE' }],
    commodities: [{ symbol: 'CRUDEOILM', label: 'Crude Mini', last: 5400, changePct: -0.8, state: 'extending' }],
    options: [
      {
        under: 'NIFTY',
        strike: 26200,
        expiry: '2026-01-01',
        ce: { symbol: 'NIFTY01JAN2626200CE', ltp: 120 },
        pe: { symbol: 'NIFTY01JAN2626200PE', ltp: 90 },
      },
    ],
  },
  strategies: [
    {
      id: 'nifty-atm-CE',
      title: 'Nifty 50 ATM CE continuation',
      sleeve: 'Options',
      instrument: 'NIFTY 26200 CE',
      right: 'CE',
      score: 82,
      why: ['Research only. Live trade is not allowed.'],
      action: 'Paper-test ATM CE on Nifty 50. Do not send a live Angel order.',
      liveTrading: false,
      paperOnly: true,
    },
  ],
  best: {
    id: 'nifty-atm-CE',
    title: 'Nifty 50 ATM CE continuation',
    sleeve: 'Options',
    instrument: 'NIFTY 26200 CE',
    right: 'CE',
    score: 82,
    why: ['Nifty last 26240 vs prev 26000 (0.92%).', 'Research only. Live trade is not allowed.'],
    action: 'Paper-test ATM CE on Nifty 50. Do not send a live Angel order.',
    liveTrading: false,
    paperOnly: true,
  },
  breadth: { up: 32, down: 18, pct: 64 },
};

describe('ResearchBotComponent', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('shows Angel research, market tape, and never offers a live order', async () => {
    TestBed.configureTestingModule({
      imports: [ResearchBotComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(ResearchBotComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const req = http.expectOne((r) => r.url.includes('/angel/research') && r.method === 'GET');
    req.flush(SAMPLE);
    await fixture.whenStable();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="research-live-ban"]')?.textContent).toMatch(/Live trade is not allowed/);
    expect(el.textContent).not.toMatch(/Buy now|Sell now|Place order/i);
    expect(el.querySelector('[data-testid="research-open"]')?.textContent).toMatch(/TATACONSUM JAN27 1100 PE/);
    expect(el.querySelector('[data-testid="research-notes"]')?.textContent).toMatch(/PE is paying/);
    expect(el.querySelector('[data-testid="research-summary"]')?.textContent).toMatch(/-220/);
    expect(el.querySelector('[data-testid="research-best"]')?.textContent).toMatch(/Nifty 50 ATM CE/);
    expect(el.querySelector('[data-testid="research-market"]')?.textContent).toMatch(/Crude Mini/);
    expect(el.querySelector('[data-testid="research-chat"]')?.textContent).toMatch(/Ask the bot/);
    el.querySelector<HTMLButtonElement>('[data-testid="research-run"]')!.click();
    fixture.detectChanges();
    const again = http.expectOne((r) => r.url.includes('/angel/research') && r.method === 'GET');
    expect(again.request.method).toBe('GET');
    again.flush(SAMPLE);
  });

  it('refuses a live trade question without calling ask', async () => {
    TestBed.configureTestingModule({
      imports: [ResearchBotComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(ResearchBotComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne((r) => r.url.includes('/angel/research') && r.method === 'GET').flush(SAMPLE);
    await fixture.whenStable();
    fixture.detectChanges();
    const cmp = fixture.componentInstance;
    await cmp['ask']('place a live nifty order');
    fixture.detectChanges();
    http.verify();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="research-chat"]')?.textContent).toMatch(/Live trade is not allowed/);
  });

  it('paper-buys from the bot and shows the result', async () => {
    TestBed.configureTestingModule({
      imports: [ResearchBotComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(ResearchBotComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne((r) => r.url.includes('/angel/research') && r.method === 'GET').flush(SAMPLE);
    await fixture.whenStable();
    fixture.detectChanges();
    const cmp = fixture.componentInstance;
    const pending = cmp['ask']('paper buy 1 lot nifty ce');
    fixture.detectChanges();
    const ask = http.expectOne((r) => r.url.includes('/angel/research/ask'));
    expect(ask.request.method).toBe('POST');
    expect(ask.request.body.question).toMatch(/paper buy/i);
    ask.flush({
      liveTrading: false,
      paperOnly: true,
      refusedLive: false,
      answer: 'Paper option buy 65 NIFTY 26200 CE @ 118.50. Live trade is not allowed.',
      paperIntent: {
        action: 'buy',
        symbol: 'NIFTY01JAN2626200CE',
        name: 'NIFTY 26200 CE',
        kind: 'option',
        qty: 65,
        lots: 1,
        lotSize: 65,
        px: 118.5,
        right: 'CE',
      },
    });
    await pending;
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="research-chat"]')?.textContent).toMatch(/Paper bought 65/);
    expect(el.querySelector('[data-testid="research-paper-book"]')?.textContent).toMatch(/NIFTY01JAN2626200CE/);
    expect(el.textContent).not.toMatch(/Buy now|Place order/i);
  });
});
