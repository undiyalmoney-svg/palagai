import { describe, expect, it } from 'vitest';
import { absorbBuilt, findingFromView, paperFromBest } from './research-build';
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
});
