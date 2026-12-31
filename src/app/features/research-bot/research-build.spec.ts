import { describe, expect, it } from 'vitest';
import {
  absorbBuilt,
  digestFromView,
  findingFromView,
  paperFromBest,
  paperTestsFromView,
  strategyCardsFromView,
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
    expect(finding.summary).toMatch(/Waiting for your approval/);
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
    expect(built[0].note).toMatch(/will not act alone/);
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
    expect(live.looking).toMatch(/Watching straddles, options and stocks/);
    expect(live.found.join(' ')).toMatch(/Best idea/);
    expect(live.found.join(' ')).toMatch(/Buy both sides on RELIANCE/);
    expect(live.straddleHeadline).toBe('Buy both sides on RELIANCE');
    expect(live.straddleBody).toMatch(/Buy the 1600 call/);
    expect(live.straddleBody).toMatch(/1600 put/);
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
});
