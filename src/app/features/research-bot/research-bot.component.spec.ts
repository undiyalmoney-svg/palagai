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
  lastMessage: 'Next hour looks choppy. Paper loss ₹-1,120. Not a guaranteed live profit.',
  paper: {
    cashRs: 9_683_545.9,
    startRs: 10_000_000,
    realizedRs: -616,
    chargesRs: 788,
    positions: [{ symbol: 'RELIANCE', kind: 'stock', qty: 6, avg: 1600, name: 'RELIANCE' }],
    fills: [],
  },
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
    straddles: [
      {
        under: 'RELIANCE',
        label: 'RELIANCE',
        strike: 1600,
        expiry: '2026-01-02',
        lotSize: 250,
        spot: 1600,
        kind: 'long',
        score: 78,
        costPct: 5.13,
        ratio: 0.95,
        movePct: 2.2,
        combined: 82,
        ce: { symbol: 'RELIANCE02JAN261600CE', ltp: 42 },
        pe: { symbol: 'RELIANCE02JAN261600PE', ltp: 40 },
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
    symbol: 'NIFTY01JAN2626200CE',
    right: 'CE',
    score: 82,
    why: ['Nifty last 26240 vs prev 26000 (0.92%).', 'Open PE is paying while open CE is red.', 'Research only. Live trade is not allowed.'],
    action: 'Paper-test ATM CE on Nifty 50. Do not send a live Angel order.',
    liveTrading: false,
    paperOnly: true,
    ltp: 118.5,
    lotSize: 65,
  },
  breadth: { up: 32, down: 18, pct: 64 },
};

function setup(status: { dropletPlacing?: boolean; liveTrading?: boolean; paperOnly?: boolean } = {}) {
  TestBed.configureTestingModule({
    imports: [ResearchBotComponent],
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  });
  const fixture = TestBed.createComponent(ResearchBotComponent);
  const http = TestBed.inject(HttpTestingController);
  fixture.detectChanges();
  http.expectOne((r) => r.url.includes('/angel/research/status') && r.method === 'GET').flush({
    paperOnly: true,
    liveTrading: false,
    dropletPlacing: false,
    ...status,
  });
  fixture.detectChanges();
  return { fixture, http, el: fixture.nativeElement as HTMLElement, cmp: fixture.componentInstance };
}

async function flushStart(
  http: HttpTestingController,
  fixture: { whenStable: () => Promise<unknown> },
  sample: object = SAMPLE,
) {
  http.expectOne((r) => r.url.includes('/angel/research/start') && r.method === 'POST').flush({
    status: 'ok',
    paperOnly: true,
    liveTrading: false,
    dropletPlacing: true,
  });
  await fixture.whenStable();
  http
    .expectOne(
      (r) =>
        r.url.includes('/angel/research') &&
        r.method === 'GET' &&
        !r.url.includes('/status') &&
        !r.url.includes('/start'),
    )
    .flush(sample);
}

function flushStop(http: HttpTestingController) {
  const req = http.expectOne((r) => r.url.includes('/angel/research/stop') && r.method === 'POST');
  req.flush({ paperOnly: true, liveTrading: false, dropletPlacing: false });
}

describe('ResearchBotComponent', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('stays stopped and does not touch Angel until Start', () => {
    const { http, el } = setup();
    http.verify();
    expect(el.querySelector('[data-testid="research-status"]')?.textContent).toMatch(/Stopped/);
    expect(el.querySelector('[data-testid="research-live-ban"]')?.textContent).toMatch(/fake money/i);
    expect(el.querySelector('[data-testid="research-live-ban"]')?.textContent).toMatch(/not Angel live/i);
    expect(el.querySelector('[data-testid="research-paper-stats"]')?.textContent).toMatch(/Paper P/);
    expect(el.querySelector('[data-testid="research-findings"]')).toBeNull();
    expect(el.querySelector('[data-testid="research-tab-research"]')).toBeNull();
    expect(el.querySelector('[data-testid="research-digest-looking"]')?.textContent).toMatch(/Press Start/);
    expect(el.querySelector('[data-testid="research-strategy-list"]')).toBeNull();
    expect(el.querySelector('[data-testid="research-market"]')).toBeNull();
    expect(el.querySelector('[data-testid="research-open"]')).toBeNull();
    expect(el.textContent).not.toMatch(/Buy now|Sell now|Place order/i);
  });

  it('shows a history check once a sleeve is identified', async () => {
    const { fixture, http, el } = setup();
    el.querySelector<HTMLButtonElement>('[data-testid="research-start"]')!.click();
    fixture.detectChanges();
    await flushStart(http, fixture, {
      ...SAMPLE,
      lastMessage: 'Confirmed on paper: NSE stock longs. History check: last sessions of 5m candles agree.',
      strategy: {
        id: 'confirmed-stock',
        rule: 'Confirmed on paper: NSE stock longs (EICHERMOT EQ) paid ₹167.55 after brokerage (9 of 39 tests). Keep testing this sleeve. Not a guaranteed live profit.',
        confirmed: { kind: 'stock', label: 'NSE stock longs', netRs: 167.55, wins: 9, trades: 39, bestName: 'EICHERMOT EQ' },
        histCheck: {
          kind: 'stock',
          agree: true,
          netRs: 420,
          trades: 12,
          wins: 8,
          text: 'History check: last sessions of 5m candles agree — NSE stock longs paid ₹420 after brokerage (8 of 12 hour windows). Not a guaranteed live profit.',
        },
      },
    });
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="research-live-ban"]')?.textContent).toMatch(/History check/);
    expect(el.querySelector('[data-testid="research-hist-check"]')?.textContent).toMatch(/5m candles agree/);
    el.querySelector<HTMLButtonElement>('[data-testid="research-stop"]')!.click();
    fixture.detectChanges();
    flushStop(http);
    await fixture.whenStable();
  });

  it('shows the ₹10,000 stock book day by day', async () => {
    const { fixture, http, el } = setup();
    el.querySelector<HTMLButtonElement>('[data-testid="research-start"]')!.click();
    fixture.detectChanges();
    await flushStart(http, fixture, {
      ...SAMPLE,
      lastMessage: '₹10,000 book: after buyers entered on a strong impulse, buy, exit at the opposite open.',
      tenK: {
        capitalRs: 10_000,
        endRs: 10_420,
        netRs: 420,
        trades: 8,
        wins: 5,
        names: ['RELIANCE', 'TCS'],
        text: '₹10,000 book: after buyers entered on a strong impulse, buy, exit at the opposite open. RELIANCE, TCS. 4 of 5 days green · net ₹420 · end ₹10420. One stock at a time. Not a guaranteed live profit.',
        dayRows: [
          { date: '2026-12-29', netRs: 120, green: true, names: ['RELIANCE'] },
          { date: '2026-12-30', netRs: -40, green: false, names: ['TCS'] },
          { date: '2026-12-31', netRs: 340, green: true, names: ['RELIANCE', 'TCS'] },
        ],
      },
      strategy: {
        id: 'tenk',
        rule: '₹10,000 book.',
        tenK: {
          capitalRs: 10_000,
          endRs: 10_420,
          netRs: 420,
          text: '₹10,000 book: after buyers entered on a strong impulse, buy, exit at the opposite open. RELIANCE, TCS. 4 of 5 days green · net ₹420 · end ₹10420. One stock at a time. Not a guaranteed live profit.',
          dayRows: [
            { date: '2026-12-29', netRs: 120, green: true, names: ['RELIANCE'] },
            { date: '2026-12-30', netRs: -40, green: false, names: ['TCS'] },
            { date: '2026-12-31', netRs: 340, green: true, names: ['RELIANCE', 'TCS'] },
          ],
        },
      },
    });
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="research-live-ban"]')?.textContent).toMatch(/₹10k book|10k book/);
    expect(el.querySelector('[data-testid="research-tenk"]')?.textContent).toMatch(/10,000 book/);
    expect(el.querySelector('[data-testid="research-tenk-days"]')?.textContent).toMatch(/2026-12-29/);
    expect(el.querySelector('[data-testid="research-tenk-days"]')?.textContent).toMatch(/RELIANCE/);
    el.querySelector<HTMLButtonElement>('[data-testid="research-stop"]')!.click();
    fixture.detectChanges();
    flushStop(http);
    await fixture.whenStable();
  });

  it('shows a loss calc from a missed mark, not a new prediction', async () => {
    const { fixture, http, el } = setup();
    el.querySelector<HTMLButtonElement>('[data-testid="research-start"]')!.click();
    fixture.detectChanges();
    await flushStart(http, fixture, {
      ...SAMPLE,
      lastMessage: 'Loss calc: 15 minutes was marked as 20 minutes.',
      lossCalc: {
        text: 'Loss calc: the red days are a mark, not a new entry. 15 minutes was scored as 20 minutes (one extra 5m bar). Not a prediction. Not a guaranteed live profit.',
        missed: { id: 'hold20', label: '15 minutes was marked as 20 minutes', recovered: 3, netRs: 400 },
      },
      strategy: {
        id: 'confirmed-sell',
        rule: 'Loss calc.',
        lossCalc: {
          text: 'Loss calc: the red days are a mark, not a new entry. 15 minutes was scored as 20 minutes (one extra 5m bar). Not a prediction. Not a guaranteed live profit.',
          missed: { id: 'hold20', netRs: 400 },
        },
      },
    });
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="research-live-ban"]')?.textContent).toMatch(/Loss calc/);
    expect(el.querySelector('[data-testid="research-loss-calc"]')?.textContent).toMatch(/mark/);
    el.querySelector<HTMLButtonElement>('[data-testid="research-stop"]')!.click();
    fixture.detectChanges();
    flushStop(http);
    await fixture.whenStable();
  });

  it('shows a loss-day lesson from the red days of the locked pair', async () => {
    const { fixture, http, el } = setup();
    el.querySelector<HTMLButtonElement>('[data-testid="research-start"]')!.click();
    fixture.detectChanges();
    await flushStart(http, fixture, {
      ...SAMPLE,
      lastMessage: 'Loss-day lesson: 4 red days are the sample.',
      lossLearner: {
        redDays: 4,
        redDates: ['2026-12-14', '2026-12-22', '2026-12-24', '2026-12-29'],
        text: 'Loss-day lesson: 4 red days of after sellers entered, sell, 13:00–15:30 IST are the sample. On those days, after buyers entered, buy paid ₹400 after brokerage. Not a guaranteed live profit.',
        lesson: { id: 'buy-buyer-entry-exit-3bar', label: 'after buyers entered, buy', netRs: 400, trades: 20, wins: 12 },
        learned: { netRs: 900, days: 14, greenDays: 11, greenPct: 78.57, avgDayRs: 64 },
      },
      strategy: {
        id: 'confirmed-sell',
        rule: 'Loss-day lesson.',
        lossLearner: {
          redDays: 4,
          text: 'Loss-day lesson: 4 red days of after sellers entered, sell, 13:00–15:30 IST are the sample. On those days, after buyers entered, buy paid ₹400 after brokerage. Not a guaranteed live profit.',
          lesson: { netRs: 400 },
          learned: { netRs: 900 },
        },
      },
    });
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="research-live-ban"]')?.textContent).toMatch(/Loss-day lesson/);
    expect(el.querySelector('[data-testid="research-loss-learner"]')?.textContent).toMatch(/red days/);
    el.querySelector<HTMLButtonElement>('[data-testid="research-stop"]')!.click();
    fixture.detectChanges();
    flushStop(http);
    await fixture.whenStable();
  });

  it('shows a daily profit maker from one entry and exit', async () => {
    const { fixture, http, el } = setup();
    el.querySelector<HTMLButtonElement>('[data-testid="research-start"]')!.click();
    fixture.detectChanges();
    await flushStart(http, fixture, {
      ...SAMPLE,
      lastMessage: 'Daily profit maker: after sellers entered, sell, 9:15–10:30 IST.',
      dailyMaker: {
        id: 'sell-seller-entry-exit-opposite+open',
        label: 'after sellers entered, sell, exit on the opposite print or trap, 9:15–10:30 IST',
        days: 5,
        greenDays: 5,
        greenPct: 100,
        netRs: 900,
        trades: 20,
        wins: 14,
        winPct: 70,
        avgDayRs: 180,
        text: 'Daily profit maker: after sellers entered, sell, exit on the opposite print or trap, 9:15–10:30 IST. Green 5 of 5 days (100%). Paid ₹900 after brokerage (14 of 20, 70%). Avg ₹180/day on this 5m sample. Not a guaranteed live profit.',
      },
      strategy: {
        id: 'confirmed-sell',
        rule: 'Daily profit maker.',
        dailyMaker: {
          id: 'sell-seller-entry-exit-opposite+open',
          netRs: 900,
          greenDays: 5,
          days: 5,
          text: 'Daily profit maker: after sellers entered, sell, exit on the opposite print or trap, 9:15–10:30 IST. Green 5 of 5 days (100%). Paid ₹900 after brokerage (14 of 20, 70%). Avg ₹180/day on this 5m sample. Not a guaranteed live profit.',
        },
      },
    });
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="research-live-ban"]')?.textContent).toMatch(/Daily maker/);
    expect(el.querySelector('[data-testid="research-daily-maker"]')?.textContent).toMatch(/Daily profit maker/);
    el.querySelector<HTMLButtonElement>('[data-testid="research-stop"]')!.click();
    fixture.detectChanges();
    flushStop(http);
    await fixture.whenStable();
  });

  it('shows an entry finding from buyer/seller traps', async () => {
    const { fixture, http, el } = setup();
    el.querySelector<HTMLButtonElement>('[data-testid="research-start"]')!.click();
    fixture.detectChanges();
    await flushStart(http, fixture, {
      ...SAMPLE,
      lastMessage: 'Entry finding: after buyers got trapped, sell and exit on the opposite print.',
      tapeFinding: {
        id: 'sell-trap-buyers-exit-opposite',
        side: 'sell',
        setup: 'trap-buyers',
        exit: 'opposite',
        trades: 40,
        wins: 28,
        netRs: 820,
        winPct: 70,
        text: 'Entry finding: after buyers got trapped (stops taken), sell and exit on the opposite print or trap. Paid ₹820 after brokerage (28 of 40, 70%). Probability on this 5m sample only. Not a guaranteed live profit.',
      },
      strategy: {
        id: 'confirmed-stock',
        rule: 'Confirmed on paper: NSE stock longs.',
        tapeFinding: {
          id: 'sell-trap-buyers-exit-opposite',
          side: 'sell',
          setup: 'trap-buyers',
          netRs: 820,
          trades: 40,
          wins: 28,
          winPct: 70,
          text: 'Entry finding: after buyers got trapped (stops taken), sell and exit on the opposite print or trap. Paid ₹820 after brokerage (28 of 40, 70%). Probability on this 5m sample only. Not a guaranteed live profit.',
        },
      },
    });
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="research-live-ban"]')?.textContent).toMatch(/Entry finding/);
    expect(el.querySelector('[data-testid="research-tape-finding"]')?.textContent).toMatch(/buyers got trapped/);
    el.querySelector<HTMLButtonElement>('[data-testid="research-stop"]')!.click();
    fixture.detectChanges();
    flushStop(http);
    await fixture.whenStable();
  });

  it('kicker names 5m candle research when hist is active', async () => {
    const { fixture, http, el } = setup();
    el.querySelector<HTMLButtonElement>('[data-testid="research-start"]')!.click();
    fixture.detectChanges();
    await flushStart(http, fixture, {
      ...SAMPLE,
      histActive: true,
      lastMessage: 'From last sessions of 5-minute candles (2 names, 8 hour windows). Not a guaranteed live profit.',
    });
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="research-live-ban"]')?.textContent).toMatch(/5m candle research/);
    expect(el.querySelector('[data-testid="research-live-ban"]')?.textContent).toMatch(/not Angel live/i);
    expect(el.querySelector('[data-testid="research-last"]')?.textContent).toMatch(/5-minute candles/);
    el.querySelector<HTMLButtonElement>('[data-testid="research-stop"]')!.click();
    fixture.detectChanges();
    flushStop(http);
    await fixture.whenStable();
  });

  it('Start researches live tape, tells the finding, and Stop halts', async () => {
    const { fixture, http, el } = setup();
    el.querySelector<HTMLButtonElement>('[data-testid="research-start"]')!.click();
    fixture.detectChanges();
    await flushStart(http, fixture);
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="research-status"]')?.textContent).toMatch(/Running/);
    expect(el.querySelector('[data-testid="research-status"]')?.textContent).toMatch(/#1/);
    expect(el.querySelector('[data-testid="research-last"]')?.textContent).toMatch(/Paper loss/);
    expect(el.querySelector('[data-testid="research-last"]')?.getAttribute('data-tone')).toBeNull();
    expect(el.querySelector('[data-testid="research-paper-stats"]')?.getAttribute('data-tone')).toBe('down');
    expect(el.querySelector('[data-testid="research-paper-stats"]')?.textContent).toMatch(/fake money/i);
    expect(el.querySelector('[data-testid="research-paper-stats"]')?.textContent).toMatch(/Paper P/);
    expect(el.querySelector('[data-testid="research-paper-stats"]')?.textContent).toMatch(/brokerage/i);
    expect(el.querySelector('[data-testid="research-paper-tests"]')?.textContent).toMatch(/RELIANCE/);
    expect(el.querySelector('[data-testid="research-paper-tests"]')?.textContent).toMatch(/Call\+Put|Stock|Option/i);
    expect(el.querySelector('[data-testid="research-findings"]')).toBeNull();
    expect(el.querySelector('[data-testid="research-market"]')).toBeNull();
    expect(el.querySelector('[data-testid="research-open"]')).toBeNull();
    expect(el.querySelector('[data-testid="research-tab-positions"]')).toBeNull();
    el.querySelector<HTMLButtonElement>('[data-testid="research-stop"]')!.click();
    fixture.detectChanges();
    flushStop(http);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="research-status"]')?.textContent).toMatch(/Stopped/);
    http.verify();
  });

  it('destroying the tab does not stop the droplet worker', () => {
    const { fixture, http } = setup();
    fixture.destroy();
    http.verify();
  });

  it('refuses a live trade question without calling ask', () => {
    const { fixture, http, el, cmp } = setup();
    void cmp['ask']('place a live nifty order');
    fixture.detectChanges();
    http.verify();
    expect(el.querySelector('[data-testid="research-chat"]')?.textContent).toMatch(/Live trade is not allowed/);
  });

  it('papers from chat when paper trade is fully granted', async () => {
    const { fixture, http, el, cmp } = setup();
    el.querySelector<HTMLButtonElement>('[data-testid="research-start"]')!.click();
    fixture.detectChanges();
    await flushStart(http, fixture);
    fixture.detectChanges();
    const pending = cmp['ask']('paper buy 1 lot nifty ce');
    fixture.detectChanges();
    const ask = http.expectOne((r) => r.url.includes('/angel/research/ask'));
    ask.flush({
      liveTrading: false,
      paperOnly: true,
      refusedLive: false,
      answer: 'Paper option buy',
      paperIntent: {
        action: 'buy',
        symbol: 'NIFTY01JAN2626200CE',
        name: 'NIFTY 26200 CE',
        kind: 'option',
        qty: 65,
        px: 118.5,
      },
    });
    await pending;
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="research-chat"]')?.textContent).toMatch(/Paper option buy/i);
    expect(el.querySelector('[data-testid="research-chat"]')?.textContent).toMatch(/Paper bought/i);
    expect(el.querySelector('[data-testid="research-paper-book"]')?.textContent).toMatch(/NIFTY 26200 CE|NIFTY01JAN2626200CE|26200/);
    expect(el.querySelector('[data-testid="research-paper-stats"]')?.textContent).toMatch(/Paper P/);
    expect(el.textContent).not.toMatch(/Buy now|Place order/i);
    cmp['stop']();
    flushStop(http);
  });

  it('paper trade is fully granted until the checkbox is unchecked', () => {
    const { el } = setup();
    const grant = el.querySelector<HTMLButtonElement>('[data-testid="research-grant-all"]');
    const check = el.querySelector<HTMLInputElement>('[data-testid="research-grant-check"]')!;
    expect(check.checked).toBe(true);
    expect(grant).toBeNull();
    expect(el.querySelector('[data-testid="research-status"]')?.textContent).toMatch(/paper on/);
    expect(el.querySelector('[data-testid="research-paper-stats"]')?.textContent).toMatch(/fake money/i);
    expect(el.querySelector('[data-testid="research-live-ban"]')?.textContent).toMatch(/not Angel live/i);
  });

  it('Start papers tape picks without clicking Grant', async () => {
    const { fixture, http, el, cmp } = setup();
    el.querySelector<HTMLButtonElement>('[data-testid="research-start"]')!.click();
    fixture.detectChanges();
    await flushStart(http, fixture);
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="research-paper-book"]')?.textContent).toMatch(/straddle|NIFTY|RELIANCE/i);
    expect(el.querySelector('[data-testid="research-paper-stats"]')?.textContent).toMatch(/Paper P/);
    expect(el.querySelector('[data-testid="research-paper-stats"]')?.textContent).toMatch(/Paper P/);
    expect(el.querySelector('[data-testid="research-status"]')?.textContent).toMatch(/paper on/);
    expect(el.textContent).not.toMatch(/Buy now|Place order/i);
    cmp['stop']();
    flushStop(http);
  });

  it('shows 1h rank after charges when the droplet lab is present', async () => {
    const { fixture, http, el } = setup();
    el.querySelector<HTMLButtonElement>('[data-testid="research-start"]')!.click();
    fixture.detectChanges();
    await flushStart(http, fixture, {
      ...SAMPLE,
      dropletPlacing: true,
      lab: {
        ranked: [
          {
            id: 'reliance-straddle',
            kind: 'straddle',
            title: 'RELIANCE straddle',
            under: 'RELIANCE',
            long: true,
            chargesEat: false,
            expectedNetRs: 2100,
            chargesRs: 190,
            hourMovePct: 1.4,
            hourSide: 'up',
            amountRs: 20500,
            paperWins: 2,
            paperTrades: 3,
            lotSize: 250,
            ce: { symbol: 'RELIANCE02JAN261600CE', ltp: 42 },
            pe: { symbol: 'RELIANCE02JAN261600PE', ltp: 40 },
          },
        ],
        marketMove: { text: 'Next hour looks up (1.4% recent range, Nifty 0.92%).', side: 'up' },
        closedTrades: 3,
        profitableTrades: 2,
        disclaimer: 'Paper rank after charges. Not a guaranteed live profit.',
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="research-last"]')?.textContent).toMatch(/Paper loss|Next hour/i);
    expect(el.querySelector('[data-testid="research-paper-tests"]')?.textContent).toMatch(/RELIANCE/);
    expect(el.querySelector('[data-testid="research-paper-stats"]')?.textContent).toMatch(/Paper P/);
    expect(el.textContent).not.toMatch(/guaranteed live profit will/i);
  });

  it('shows a confirmed sleeve and still papers a directional name in chop', async () => {
    const { fixture, http, el, cmp } = setup();
    el.querySelector<HTMLButtonElement>('[data-testid="research-start"]')!.click();
    fixture.detectChanges();
    await flushStart(http, fixture, {
      ...SAMPLE,
      paper: {
        cashRs: 10_000_000,
        startRs: 10_000_000,
        realizedRs: 420,
        chargesRs: 12,
        positions: [],
        fills: [],
      },
      strategy: {
        id: 'confirmed-stock',
        rule: 'Confirmed on paper: NSE stock longs (RELIANCE) paid ₹420 after brokerage (1 of 1 tests). Keep testing this sleeve.',
        confirmed: { kind: 'stock', label: 'NSE stock longs', netRs: 420, wins: 1, trades: 1, bestName: 'RELIANCE' },
        ruledOut: [{ kind: 'straddle', label: 'ATM straddles', netRs: -1120, trades: 2 }],
      },
      lab: {
        ranked: [],
        pass: [],
        marketMove: { side: 'chop', text: 'Next hour looks choppy.' },
      },
      plans: [],
      tested: [],
    });
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="research-profitable"]')?.textContent).toMatch(/Profitable strategy/i);
    expect(el.querySelector('[data-testid="research-confirmed"]')?.textContent).toMatch(/RELIANCE/);
    expect(el.querySelector('[data-testid="research-lost"]')?.textContent).toMatch(/Lost strategy/i);
    expect(el.querySelector('[data-testid="research-ruled-out"]')?.textContent).toMatch(/ATM straddles/i);
    expect(el.querySelector('[data-testid="research-tested"]')?.textContent).toMatch(/Tested/i);
    expect(el.querySelector('[data-testid="research-plans"]')?.textContent).toMatch(/Upcoming strategy plans/i);
    expect(el.querySelector('[data-testid="research-plans"]')?.textContent).toMatch(/No unused tape names/i);
    expect(el.querySelector('[data-testid="research-plans"]')?.textContent).not.toMatch(/Press Start/i);
    expect(el.querySelector('[data-testid="research-ruled-out"]')?.textContent).not.toMatch(/NESTLEIND/i);
    expect(el.querySelector('[data-testid="research-last"]')?.getAttribute('data-tone')).toBeNull();
    expect(el.querySelector('[data-testid="research-paper-tests"]')?.textContent).toMatch(/RELIANCE|NIFTY/i);
    expect(el.textContent).not.toMatch(/Buy now|Place order/i);
    cmp['stop']();
    flushStop(http);
  });
});
