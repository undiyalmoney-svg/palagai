import {
  ResearchBuiltNote,
  ResearchFinding,
  ResearchPaperIntent,
  ResearchView,
} from './research-bot.models';

export const RESEARCH_TICK_MS = 30_000;

export function findingFromView(view: ResearchView, n: number, at = new Date().toISOString()): ResearchFinding {
  const best = view.best;
  const title = best?.title || 'No clean setup';
  const score = Number(best?.score) || 0;
  const paper = paperFromBest(best);
  const bookBits = view.summary
    ? `Angel book net ₹${Number(view.summary.netRs || 0).toLocaleString('en-IN')}.`
    : '';
  const tape = [
    ...(view.market?.indices || []).slice(0, 3).map((r) => `${r.label} ${r.changePct ?? '—'}%`),
    ...(view.market?.commodities || []).slice(0, 2).map((r) => `${r.label} ${r.changePct ?? '—'}%`),
    ...(view.market?.straddles || []).slice(0, 2).map((r) => `straddle ${r.label || r.under}`),
  ].join('; ');
  return {
    id: `r${n}-${at}`,
    n,
    at,
    title,
    score,
    sleeve: best?.sleeve || 'Research',
    instrument: best?.instrument || '—',
    strategyId: best?.id || 'stand-down',
    summary: `Research #${n}: ${title} (score ${score}) on live Angel tape${tape ? ` — ${tape}` : ''}. ${bookBits} Waiting for your approval. Live trade is not allowed.`.trim(),
    why: best?.why?.length ? best.why : view.notes || ['No finding this pass.'],
    approved: false,
    dismissed: false,
    paper,
  };
}

export function paperFromBest(best: ResearchView['best']): ResearchPaperIntent | null {
  if (!best || best.id === 'stand-down') return null;
  if (best.sleeve === 'Straddle' || best.right === 'STRADDLE') {
    if (/short/i.test(best.title || '')) return null;
    const ce = best.ce;
    const pe = best.pe;
    const lotSize = Number(best.lotSize) || 1;
    const cePx = Number(ce?.ltp);
    const pePx = Number(pe?.ltp);
    const ceSym = String(ce?.symbol || '').toUpperCase().trim();
    const peSym = String(pe?.symbol || best.peSymbol || '').toUpperCase().trim();
    if (!ceSym || !peSym || !(cePx > 0) || !(pePx > 0)) return null;
    const leg = (symbol: string, px: number, right: 'CE' | 'PE', token?: string): ResearchPaperIntent => ({
      action: 'buy',
      symbol,
      name: `${best.under || ''} ${best.strike ?? ''} ${right}`.trim(),
      kind: 'option',
      qty: lotSize,
      lots: 1,
      lotSize,
      px,
      right,
      strike: best.strike ?? undefined,
      expiry: best.expiry,
      under: best.under,
      token,
      exchange: best.exchange || ce?.exchange,
    });
    return {
      action: 'straddle',
      symbol: ceSym,
      name: best.instrument || best.title,
      kind: 'option',
      qty: lotSize,
      lots: 1,
      lotSize,
      px: cePx + pePx,
      right: 'STRADDLE',
      strike: best.strike ?? undefined,
      expiry: best.expiry,
      under: best.under,
      token: ce?.token,
      exchange: best.exchange || ce?.exchange,
      legs: [leg(ceSym, cePx, 'CE', ce?.token), leg(peSym, pePx, 'PE', pe?.token)],
    };
  }
  const px = Number(best.ltp);
  const symbol = String(best.symbol || '').toUpperCase().trim();
  if (!symbol || !(px > 0)) return null;
  const lotSize = Number(best.lotSize) || 1;
  const isOpt = best.sleeve === 'Options' || best.sleeve === 'Commodity' || !!best.right;
  return {
    action: 'buy',
    symbol,
    name: best.instrument || best.title,
    kind: isOpt ? 'option' : 'stock',
    qty: isOpt ? lotSize : 1,
    lots: isOpt ? 1 : undefined,
    lotSize: isOpt ? lotSize : 1,
    px,
    right: (best.right as 'CE' | 'PE') || undefined,
    strike: best.strike ?? undefined,
    expiry: best.expiry,
    under: best.under,
    token: best.token,
    exchange: best.exchange,
  };
}

export function absorbBuilt(list: ResearchBuiltNote[], finding: ResearchFinding): ResearchBuiltNote[] {
  if (!finding.strategyId || finding.strategyId === 'stand-down') return list;
  const hit = list.find((b) => b.id === finding.strategyId);
  if (!hit) {
    return [
      {
        id: finding.strategyId,
        title: finding.title,
        count: 1,
        avgScore: finding.score,
        lastAt: finding.at,
        note: `Seen once on live tape (score ${finding.score}). Still waiting for your approval. Live trade is not allowed.`,
      },
      ...list,
    ].slice(0, 12);
  }
  const count = hit.count + 1;
  const avgScore = Math.round(((hit.avgScore * hit.count + finding.score) / count) * 100) / 100;
  const next: ResearchBuiltNote = {
    ...hit,
    title: finding.title,
    count,
    avgScore,
    lastAt: finding.at,
    note:
      count >= 3
        ? `${finding.title} keeps repeating (${count}×, avg score ${avgScore}). Self-built from live tape. Approve if you want a paper test — I will not act alone. Live trade is not allowed.`
        : `${finding.title} seen ${count}×, avg score ${avgScore}. Waiting for your approval. Live trade is not allowed.`,
  };
  return [next, ...list.filter((b) => b.id !== finding.strategyId)].slice(0, 12);
}
