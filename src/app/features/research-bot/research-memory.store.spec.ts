import { describe, expect, it, beforeEach } from 'vitest';
import { findingFromView } from './research-build';
import { ResearchMemoryStore } from './research-memory.store';
import { ResearchView } from './research-bot.models';

describe('ResearchMemoryStore', () => {
  beforeEach(() => localStorage.clear());

  it('stores findings and built notes without acting', () => {
    const store = new ResearchMemoryStore();
    store.hydrate();
    const finding = findingFromView(
      {
        best: {
          id: 'x',
          title: 'Gold Mini PE hold',
          sleeve: 'Commodity',
          instrument: 'GOLDM PE',
          score: 70,
          why: ['Live trade is not allowed.'],
          action: 'Wait',
          liveTrading: false,
          paperOnly: true,
          right: 'PE',
        },
        notes: [],
        summary: { netRs: 0, fillCount: 0, closedCount: 0, openCount: 0, wins: 0, losses: 0, winPct: 0, realizedRs: 0, unrealisedRs: 0 },
      } as unknown as ResearchView,
      1,
    );
    store.prepend(finding);
    expect(store.findings()[0].approved).toBe(false);
    expect(store.built()[0].count).toBe(1);
    store.mark(finding.id, { approved: true });
    expect(store.findings()[0].approved).toBe(true);
    expect(store.paperGranted()).toBe(false);
    store.setPaperGranted(true);
    expect(store.paperGranted()).toBe(true);
    const again = new ResearchMemoryStore();
    again.hydrate();
    expect(again.paperGranted()).toBe(true);
    again.setPaperGranted(false);
    expect(again.paperGranted()).toBe(false);
  });
});
