import { describe, expect, it, beforeEach } from 'vitest';
import { findingFromView } from './research-build';
import { FINDINGS_KEEP, RESEARCH_MEMORY_KEY, ResearchMemoryStore } from './research-memory.store';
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

  it('persists a slim blob, not 80 full findings', () => {
    const store = new ResearchMemoryStore();
    store.hydrate();
    const view = {
      best: {
        id: 'x',
        title: 'Gold Mini PE hold',
        sleeve: 'Commodity',
        instrument: 'GOLDM PE',
        score: 70,
        why: ['Live trade is not allowed.', 'a'.repeat(400)],
        action: 'Wait',
        liveTrading: false,
        paperOnly: true,
        right: 'PE',
      },
      notes: [],
      summary: { netRs: 0, fillCount: 0, closedCount: 0, openCount: 0, wins: 0, losses: 0, winPct: 0, realizedRs: 0, unrealisedRs: 0 },
    } as unknown as ResearchView;
    for (let n = 1; n <= 20; n += 1) {
      store.prepend(findingFromView(view, n));
    }
    expect(store.findings().length).toBe(FINDINGS_KEEP);
    const raw = localStorage.getItem(RESEARCH_MEMORY_KEY) || '';
    expect(raw.length).toBeLessThan(12_000);
    const parsed = JSON.parse(raw) as { findings: Array<{ why: string[] }> };
    expect(parsed.findings.length).toBeLessThanOrEqual(FINDINGS_KEEP);
    expect(parsed.findings[0]?.why).toEqual([]);
  });

  it('does not throw when localStorage quota is exceeded', () => {
    const store = new ResearchMemoryStore();
    store.hydrate();
    const finding = findingFromView(
      {
        best: {
          id: 'x',
          title: 'Nifty CE',
          sleeve: 'Options',
          instrument: 'NIFTY CE',
          score: 70,
          why: ['Live trade is not allowed.'],
          action: 'Wait',
          liveTrading: false,
          paperOnly: true,
          right: 'CE',
        },
        notes: [],
        summary: { netRs: 0, fillCount: 0, closedCount: 0, openCount: 0, wins: 0, losses: 0, winPct: 0, realizedRs: 0, unrealisedRs: 0 },
      } as unknown as ResearchView,
      1,
    );
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException('Setting the value exceeded the quota.', 'QuotaExceededError');
    };
    try {
      expect(() => store.prepend(finding)).not.toThrow();
      expect(store.findings()[0].title).toBe('Nifty CE');
    } finally {
      Storage.prototype.setItem = orig;
    }
  });
});
