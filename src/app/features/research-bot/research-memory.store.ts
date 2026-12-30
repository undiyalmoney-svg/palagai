import { Injectable, signal } from '@angular/core';
import { ResearchBuiltNote, ResearchFinding } from './research-bot.models';
import { absorbBuilt } from './research-build';

const KEY = 'palagai_research_memory_v1';

interface Memory {
  findings: ResearchFinding[];
  built: ResearchBuiltNote[];
}

function empty(): Memory {
  return { findings: [], built: [] };
}

function load(): Memory {
  if (typeof localStorage === 'undefined') return empty();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as Memory;
    return {
      findings: Array.isArray(parsed.findings) ? parsed.findings : [],
      built: Array.isArray(parsed.built) ? parsed.built : [],
    };
  } catch {
    return empty();
  }
}

@Injectable({ providedIn: 'root' })
export class ResearchMemoryStore {
  readonly findings = signal<ResearchFinding[]>([]);
  readonly built = signal<ResearchBuiltNote[]>([]);

  hydrate(): void {
    const mem = load();
    this.findings.set(mem.findings);
    this.built.set(mem.built);
  }

  prepend(finding: ResearchFinding): void {
    this.findings.update((list) => [finding, ...list].slice(0, 80));
    this.built.update((list) => absorbBuilt(list, finding));
    this.persist();
  }

  mark(id: string, patch: Partial<Pick<ResearchFinding, 'approved' | 'dismissed'>>): void {
    this.findings.update((list) => list.map((f) => (f.id === id ? { ...f, ...patch } : f)));
    this.persist();
  }

  private persist(): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(KEY, JSON.stringify({ findings: this.findings(), built: this.built() }));
  }
}
