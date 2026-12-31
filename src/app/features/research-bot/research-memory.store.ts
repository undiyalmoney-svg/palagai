import { Injectable, signal } from '@angular/core';
import { ResearchBuiltNote, ResearchFinding } from './research-bot.models';
import { absorbBuilt } from './research-build';

const KEY = 'palagai_research_memory_v1';
const FINDINGS_KEEP = 12;
const BUILT_KEEP = 8;

interface Memory {
  findings: ResearchFinding[];
  built: ResearchBuiltNote[];
  paperGranted: boolean;
}

function empty(): Memory {
  return { findings: [], built: [], paperGranted: false };
}

function load(): Memory {
  if (typeof localStorage === 'undefined') return empty();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as Memory;
    return {
      findings: Array.isArray(parsed.findings) ? parsed.findings.slice(0, FINDINGS_KEEP) : [],
      built: Array.isArray(parsed.built) ? parsed.built.slice(0, BUILT_KEEP) : [],
      paperGranted: parsed.paperGranted === true,
    };
  } catch {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    return empty();
  }
}

function slimFinding(finding: ResearchFinding): ResearchFinding {
  const paper = finding.paper
    ? {
        ...finding.paper,
        legs: finding.paper.legs?.map((leg) => ({
          action: leg.action,
          symbol: leg.symbol,
          name: leg.name,
          kind: leg.kind,
          qty: leg.qty,
          px: leg.px,
          right: leg.right,
          strike: leg.strike,
          under: leg.under,
        })),
      }
    : null;
  return {
    id: finding.id,
    n: finding.n,
    at: finding.at,
    title: finding.title,
    score: finding.score,
    sleeve: finding.sleeve,
    instrument: finding.instrument,
    summary: finding.summary.slice(0, 280),
    why: [],
    strategyId: finding.strategyId,
    approved: finding.approved,
    dismissed: finding.dismissed,
    paper,
  };
}

@Injectable({ providedIn: 'root' })
export class ResearchMemoryStore {
  readonly findings = signal<ResearchFinding[]>([]);
  readonly built = signal<ResearchBuiltNote[]>([]);
  readonly paperGranted = signal(false);

  hydrate(): void {
    const mem = load();
    this.findings.set(mem.findings);
    this.built.set(mem.built);
    this.paperGranted.set(mem.paperGranted);
    this.persist();
  }

  prepend(finding: ResearchFinding): void {
    this.findings.update((list) => [finding, ...list].slice(0, FINDINGS_KEEP));
    this.built.update((list) => absorbBuilt(list, finding).slice(0, BUILT_KEEP));
    this.persist();
  }

  mark(id: string, patch: Partial<Pick<ResearchFinding, 'approved' | 'dismissed'>>): void {
    this.findings.update((list) => list.map((f) => (f.id === id ? { ...f, ...patch } : f)));
    this.persist();
  }

  setPaperGranted(on: boolean): void {
    this.paperGranted.set(!!on);
    this.persist();
  }

  pending(): ResearchFinding[] {
    return this.findings().filter((f) => !f.approved && !f.dismissed);
  }

  private persist(): void {
    if (typeof localStorage === 'undefined') return;
    const payload = JSON.stringify({
      findings: this.findings().slice(0, FINDINGS_KEEP).map(slimFinding),
      built: this.built().slice(0, BUILT_KEEP),
      paperGranted: this.paperGranted(),
    });
    try {
      localStorage.setItem(KEY, payload);
    } catch {
      this.dropFatAndRetry();
    }
  }

  private dropFatAndRetry(): void {
    try {
      localStorage.removeItem(KEY);
      localStorage.setItem(KEY, JSON.stringify({ paperGranted: this.paperGranted(), findings: [], built: [] }));
    } catch {
      /* quota — grant flag stays in memory this session */
    }
  }
}

export { KEY as RESEARCH_MEMORY_KEY, FINDINGS_KEEP };
