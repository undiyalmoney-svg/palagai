import { describe, expect, it } from 'vitest';
import {
  absorbBuilt,
  digestFromView,
  findingFromView,
  paperFromBest,
  paperTestsFromView,
  shouldPaperFromTape,
  lostRows,
  planRows,
  profitableRows,
  strategyCardsFromView,
  testedRows,
} from './research-build';
import { ResearchView } from './research-bot.models';

const view = {
  best: {
    id: 'nifty-atm-CE',
    title: 'Nifty 50 ATM CE continuation',
    sleeve: 'Options',
    instrument: 'NIFTY 26200 CE',
    symbol: 'NIFTY01JAN2626200CE',
    right: 'CE',
    score: 82,
    why: ['Live trade is not allowed.'],
    action: 'Paper-test only after approval.',
    liveTrading: false,
    paperOnly: true,
    ltp: 118.5,
    lotSize: 65,
  },
  notes: ['Research only'],
  summary: { netRs: -220, fillCount: 1, closedCount: 0, openCount: 2, wins: 0, losses: 0, winPct: 0, realizedRs: 0, unrealisedRs: -220 },
  market: { indices: [{ symbol: 'NIFTY', label: 'Nifty 50', last: 26240, changePct: 0.92 }], nse: [], bse: [], commodities: [], options: [] },
} as unknown as ResearchView;

describe('research-build', () => {
  it('turns a live tape snapshot into a finding that still needs approval', () => {
    const finding = findingFromView(view, 3, '2026-12-30T07:00:00.000Z');
    expect(finding.n).toBe(3);
    expect(finding.approved).toBe(false);
    expect(finding.summary).toMatch(/Research #3/);
    expect(finding.summary).toMatch(/I looked at live Nifty/);
    expect(finding.summary).toMatch(/What I found/);
    expect(finding.summary).toMatch(/Paper is on/);
    expect(finding.summary).toMatch(/Live trade is not allowed/);
    expect(finding.paper?.symbol).toBe('NIFTY01JAN2626200CE');
    expect(finding.paper?.px).toBe(118.5);
  });

  it('builds a repeating-setup note from live findings', () => {
    const a = findingFromView(view, 1);
    const b = findingFromView(view, 2);
    const c = findingFromView(view, 3);
    const built = absorbBuilt(absorbBuilt(absorbBuilt([], a), b), c);
    expect(built[0].count).toBe(3);
    expect(built[0].note).toMatch(/keeps repeating/);
    expect(built[0].note).toMatch(/Paper is already testing this/);
  });

  it('does not paper-fill a stand-down', () => {
    expect(paperFromBest({ ...(view.best as object), id: 'stand-down', ltp: 1, symbol: 'X' } as ResearchView['best'])).toBeNull();
  });

  it('papers a long straddle as both CE and PE, not a short sell', () => {
    const long = paperFromBest({
      id: 'reliance-straddle',
      title: 'RELIANCE ATM long straddle',
      sleeve: 'Straddle',
      instrument: 'RELIANCE 1600 CE+PE',
      right: 'STRADDLE',
      score: 78,
      why: [],
      action: 'Paper-test',
      liveTrading: false,
      paperOnly: true,
      under: 'RELIANCE',
      strike: 1600,
      lotSize: 250,
      exchange: 'NFO',
      ce: { symbol: 'RELIANCE02JAN261600CE', ltp: 42, token: '21' },
      pe: { symbol: 'RELIANCE02JAN261600PE', ltp: 40, token: '22' },
    });
    expect(long?.action).toBe('straddle');
    expect(long?.legs?.map((l) => l.symbol)).toEqual([
      'RELIANCE02JAN261600CE',
      'RELIANCE02JAN261600PE',
    ]);
    expect(
      paperFromBest({
        id: 'reliance-short',
        title: 'RELIANCE ATM short straddle',
        sleeve: 'Straddle',
        instrument: 'RELIANCE 1600 CE+PE',
        right: 'STRADDLE',
        score: 50,
        why: [],
        action: 'Study',
        liveTrading: false,
        paperOnly: true,
        under: 'RELIANCE',
        strike: 1600,
        lotSize: 250,
        ce: { symbol: 'RELIANCE02JAN261600CE', ltp: 28 },
        pe: { symbol: 'RELIANCE02JAN261600PE', ltp: 30 },
      }),
    ).toBeNull();
  });

  it('explains in plain words what the bot is watching and the straddle pick', () => {
    const idle = digestFromView(null);
    expect(idle.looking).toMatch(/Press Start/);
    expect(idle.looking).toMatch(/straddles/);
    expect(idle.looking).toMatch(/Chrome/);
    const live = digestFromView({
      ...view,
      market: {
        indices: [{ symbol: 'NIFTY', label: 'Nifty 50', last: 26240, changePct: 0.92 }],
        nse: [],
        bse: [],
        commodities: [],
        options: [],
        straddles: [
          {
            under: 'RELIANCE',
            label: 'RELIANCE',
            strike: 1600,
            kind: 'long',
            movePct: 2.2,
            ce: { symbol: 'RELIANCECE', ltp: 42 },
            pe: { symbol: 'RELIANCEPE', ltp: 40 },
          },
        ],
      },
      breadth: { up: 32, down: 18, pct: 64 },
    } as unknown as ResearchView);
    expect(live.looking).toMatch(/Watching live Angel tape/);
    expect(live.looking).toMatch(/brokerage/);
    expect(live.found.join(' ')).toMatch(/Best idea/);
    expect(live.found.join(' ')).toMatch(/Buy both sides on RELIANCE/);
    expect(live.straddleHeadline).toBe('Buy both sides on RELIANCE');
    expect(live.straddleBody).toMatch(/Buy the 1600 call/);
    expect(live.straddleBody).toMatch(/1600 put/);
  });

  it('skips both-sides in chop and still papers a directional stock', () => {
    expect(
      shouldPaperFromTape({
        ...view,
        strategy: { id: 'hunt-directional-chop', rule: 'hunt' },
        lab: { ranked: [], pass: [], marketMove: { side: 'chop' } },
      } as unknown as ResearchView),
    ).toBe(true);
    const tests = paperTestsFromView({
      ...view,
      strategy: { id: 'hunt-directional-chop' },
      lab: { ranked: [], pass: [], marketMove: { side: 'chop' } },
      market: {
        indices: [],
        nse: [{ symbol: 'RELIANCE', label: 'RELIANCE', last: 1600, changePct: 1.2 }],
        nseUp: [{ symbol: 'RELIANCE', label: 'RELIANCE', last: 1600, changePct: 1.2 }],
        bse: [],
        commodities: [],
        options: [],
        straddles: [
          {
            under: 'RELIANCE',
            label: 'RELIANCE',
            strike: 1600,
            kind: 'long',
            ce: { symbol: 'RCE', ltp: 42 },
            pe: { symbol: 'RPE', ltp: 40 },
            lotSize: 250,
          },
        ],
      },
    } as unknown as ResearchView);
    expect(tests.some((t) => t.kind === 'stock' && t.symbol === 'RELIANCE')).toBe(true);
    expect(tests.some((t) => t.right === 'STRADDLE' || t.legs?.length === 2)).toBe(false);
  });

  it('builds paper tests for a long straddle, an option, and a stock', () => {
    const tests = paperTestsFromView({
      ...view,
      market: {
        indices: [],
        nse: [{ symbol: 'RELIANCE', label: 'RELIANCE', last: 1600, changePct: 1.2 }],
        nseUp: [{ symbol: 'RELIANCE', label: 'RELIANCE', last: 1600, changePct: 1.2 }],
        bse: [],
        commodities: [],
        options: [],
        straddles: [
          {
            under: 'RELIANCE',
            label: 'RELIANCE',
            strike: 1600,
            kind: 'long',
            lotSize: 250,
            ce: { symbol: 'RELIANCECE', ltp: 42 },
            pe: { symbol: 'RELIANCEPE', ltp: 40 },
          },
        ],
      },
    } as unknown as ResearchView);
    expect(tests.some((t) => t.action === 'straddle')).toBe(true);
    expect(tests.some((t) => t.kind === 'option' && t.symbol === 'NIFTY01JAN2626200CE')).toBe(true);
    expect(tests.some((t) => t.kind === 'stock' && t.symbol === 'RELIANCE')).toBe(true);
  });

  it('lists straddle, option and stock with amount used', () => {
    const cards = strategyCardsFromView({
      ...view,
      market: {
        indices: [],
        nse: [{ symbol: 'RELIANCE', label: 'RELIANCE', last: 1600, changePct: 1.2 }],
        nseUp: [{ symbol: 'RELIANCE', label: 'RELIANCE', last: 1600, changePct: 1.2 }],
        bse: [],
        commodities: [],
        options: [],
        straddles: [
          {
            under: 'RELIANCE',
            label: 'RELIANCE',
            strike: 1600,
            kind: 'long',
            lotSize: 250,
            ce: { symbol: 'RELIANCECE', ltp: 42 },
            pe: { symbol: 'RELIANCEPE', ltp: 40 },
          },
        ],
      },
    } as unknown as ResearchView);
    const straddle = cards.find((c) => c.kind === 'straddle');
    const option = cards.find((c) => c.kind === 'option');
    const stock = cards.find((c) => c.kind === 'stock');
    expect(straddle?.group).toBe(true);
    expect(straddle?.amountRs).toBe(250 * 82);
    expect(option?.group).toBe(false);
    expect(option?.amountRs).toBe(65 * 118.5);
    expect(stock?.group).toBe(false);
    expect(stock?.amountRs).toBe(1600);
  });

  it('ranks lab ideas after charges and skips ones brokerage would eat', () => {
    const cards = strategyCardsFromView({
      ...view,
      lab: {
        ranked: [
          {
            id: 'reliance-straddle',
            kind: 'impulse-straddle',
            title: '5m impulse + RELIANCE straddle',
            under: 'RELIANCE',
            long: true,
            chargesEat: false,
            expectedNetRs: 4200,
            chargesRs: 180,
            hourMovePct: 1.8,
            hourSide: 'up',
            amountRs: 20500,
            paperWins: 3,
            paperTrades: 5,
            lotSize: 250,
            ce: { symbol: 'RCE', ltp: 42 },
            pe: { symbol: 'RPE', ltp: 40 },
          },
          {
            id: 'tcs-strangle',
            kind: 'strangle',
            title: 'TCS strangle',
            under: 'TCS',
            long: true,
            chargesEat: true,
            expectedNetRs: -90,
            chargesRs: 160,
            amountRs: 8000,
            ce: { symbol: 'TCE', ltp: 12 },
            pe: { symbol: 'TPE', ltp: 11 },
          },
        ],
        marketMove: { text: 'Next hour looks up (1.8% recent range, Nifty 0.92%).', side: 'up' },
        closedTrades: 5,
        profitableTrades: 3,
        disclaimer: 'Paper rank after charges. Not a guaranteed live profit.',
      },
    } as unknown as ResearchView);
    expect(cards[0]?.kind).toBe('straddle');
    expect(cards[0]?.detail).toMatch(/5m mix/);
    expect(cards[0]?.detail).toMatch(/charges/);
    expect(cards[0]?.detail).toMatch(/3\/5 profitable/);
    expect(cards[0]?.intent?.action).toBe('straddle');
    expect(cards[1]?.kind).toBe('strangle');
    expect(cards[1]?.chargesEat).toBe(true);
    expect(cards[1]?.intent).toBeNull();
    expect(cards[1]?.detail).toMatch(/charges eat this/i);
  });

  it('splits profitable, lost, tested and upcoming plans', () => {
    const snap = {
      ...view,
      strategy: {
        confirmed: { kind: 'strangle', label: 'OTM strangles', netRs: 773.43, wins: 5, trades: 9, bestName: 'AXISBANK' },
        ruledOut: [{ kind: 'straddle', label: 'ATM straddles', netRs: -8997.5, trades: 2, bestName: 'NESTLEIND 1300 CE' }],
      },
      tested: [
        { id: 'AXISBANK-strangle', title: 'AXISBANK', kind: 'strangle', trades: 9, wins: 5, netRs: 773.43 },
        { id: 'RELIANCE-straddle', title: 'RELIANCE', kind: 'straddle', trades: 2, wins: 0, netRs: -1120 },
      ],
      plans: [{ id: 'TCS-stock', title: 'TCS', kind: 'stock', expectedNetRs: 210, hourSide: 'up' }],
    } as unknown as ResearchView;
    expect(profitableRows(snap)[0]?.title).toMatch(/AXISBANK/);
    expect(lostRows(snap)[0]?.title).toMatch(/ATM straddles/);
    expect(lostRows(snap)[0]?.title).not.toMatch(/NESTLEIND|AXISBANK/);
    expect(testedRows(snap).map((r) => r.title)).toEqual(['AXISBANK', 'RELIANCE']);
    expect(planRows(snap)[0]?.title).toBe('TCS');
    expect(planRows({ ...snap, plans: [] })).toEqual([]);
  });
});
