import {
  ResearchBuiltNote,
  ResearchFinding,
  ResearchLabIdea,
  ResearchMove,
  ResearchPaperIntent,
  ResearchPlanRow,
  ResearchStraddle,
  ResearchStrategy,
  ResearchTestedRow,
  ResearchView,
} from './research-bot.models';

export const RESEARCH_TICK_MS = 1_000;

export interface ResearchDigest {
  looking: string;
  found: string[];
  straddle: ResearchStraddle | null;
  straddleHeadline: string;
  straddleBody: string;
}

export interface ResearchStrategyCard {
  id: string;
  kind: 'straddle' | 'strangle' | 'option' | 'stock';
  group: boolean;
  title: string;
  amountRs: number;
  detail: string;
  intent: ResearchPaperIntent | null;
  expectedNetRs?: number | null;
  chargesRs?: number | null;
  chargesEat?: boolean;
  hourMovePct?: number | null;
  hourSide?: string;
  paperWins?: number;
  paperTrades?: number;
}

function pct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  const x = Number(n);
  return `${x > 0 ? '+' : ''}${x}%`;
}

function money(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  return `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function straddlePlain(row: ResearchStraddle | null | undefined): { headline: string; body: string } {
  if (!row) {
    return {
      headline: 'No straddle pick yet',
      body: 'No F&O stock yet has both a call and a put at the same strike. Start the bot — it keeps watching live Angel quotes.',
    };
  }
  const name = row.label || row.under;
  const strike = row.strike ?? 'ATM';
  const ce = row.ce?.ltp != null ? money(row.ce.ltp) : '—';
  const pe = row.pe?.ltp != null ? money(row.pe.ltp) : '—';
  const move = row.movePct != null ? `${row.movePct}%` : '—';
  if (row.kind === 'short') {
    return {
      headline: `${name} is quiet — study only`,
      body: `${name} at ${strike}: call ${ce}, put ${pe}. The stock barely moved (${move}), so a short straddle is for study only. Do not sell live.`,
    };
  }
  return {
    headline: `Buy both sides on ${name}`,
    body: `${name} looks best for a straddle. Buy the ${strike} call (${ce}) and the ${strike} put (${pe}). The stock moved ${move} today, so buying both sides is the research pick. Paper-test only — live trade is not allowed.`,
  };
}

export function plainBest(best: ResearchStrategy | null | undefined): string {
  if (!best || best.id === 'stand-down') return 'no clean setup this pass';
  if (best.sleeve === 'Straddle' || best.right === 'STRADDLE') {
    const name = best.under || best.title;
    if (/short/i.test(best.title || '')) return `${name} is too quiet for a long straddle (study only)`;
    return `buy both the call and the put on ${name} at ${best.strike ?? 'ATM'}`;
  }
  if (best.right === 'CE') return `${best.instrument || best.title} — the call side looks stronger`;
  if (best.right === 'PE') return `${best.instrument || best.title} — the put side looks stronger`;
  return best.title;
}

export function digestFromView(view: ResearchView | null): ResearchDigest {
  if (!view) {
    return {
      looking:
        'Press Start. I paper-test stocks, options and straddles. Chrome can close — the droplet keeps going. Live trade is not allowed.',
      found: ['Nothing yet. I have not started researching.'],
      straddle: null,
      straddleHeadline: 'No straddle pick yet',
      straddleBody: 'Start the bot to scan F&O stocks for a call-and-put straddle.',
    };
  }
  const looking =
    'Watching live Angel tape. Ideas below are after brokerage. Paper only — live trade is not allowed.';
  const found: string[] = [];
  const best = view.best;
  if (best && best.id !== 'stand-down') {
    found.push(`Best idea: ${plainBest(best)}.`);
  } else {
    found.push('Still discovering. Paper-test, then confirm the sleeve that pays after brokerage.');
  }
  const topStraddle = (view.market?.straddles || [])[0] || null;
  const straddleBits = straddlePlain(topStraddle);
  if (topStraddle) {
    found.push(`Best straddle: ${straddleBits.headline}.`);
  } else {
    found.push('Best straddle: none yet (need both a call and a put quote).');
  }
  const nifty = (view.market?.indices || []).find((i) => /nifty/i.test(`${i.label || ''} ${i.symbol || ''}`));
  if (nifty) {
    found.push(`Nifty: ${nifty.last ?? '—'} (${pct(nifty.changePct)}).`);
  }
  if (view.lab?.marketMove?.text) {
    found.push(view.lab.marketMove.text);
  }
  if (view.lab && (view.lab.closedTrades || 0) > 0) {
    found.push(
      `Paper so far: ${view.lab.profitableTrades || 0} of ${view.lab.closedTrades} trades profitable after charges.`,
    );
  }
  if (view.breadth) {
    found.push(`${view.breadth.pct}% of scanned NSE names are up.`);
  }
  if (view.summary) {
    const net = Number(view.summary.netRs || 0);
    const dir = net > 0 ? 'up' : net < 0 ? 'down' : 'flat';
    const open = Number(view.summary.openCount || 0);
    found.push(
      `Your Angel book is ${dir} ${money(Math.abs(net))} with ${open} open position${open === 1 ? '' : 's'}.`,
    );
  }
  found.push('Nothing is traded live.');
  return {
    looking,
    found,
    straddle: topStraddle,
    straddleHeadline: straddleBits.headline,
    straddleBody: straddleBits.body,
  };
}

export function findingSummaryFromView(view: ResearchView, n: number): string {
  const d = digestFromView(view);
  const idea = plainBest(view.best);
  const straddle = d.straddle
    ? d.straddle.kind === 'short'
      ? `${d.straddle.label || d.straddle.under} is a quiet straddle (study only).`
      : `${d.straddle.label || d.straddle.under} looks good for a straddle — buy both the ${d.straddle.strike} call and put.`
    : '';
  return [
    `Research #${n}: I looked at live Nifty, stocks, options and commodities.`,
    `What I found: ${idea}.`,
    straddle,
    'Paper is on. Live trade is not allowed.',
  ]
    .filter(Boolean)
    .join(' ');
}

export function findingFromView(view: ResearchView, n: number, at = new Date().toISOString()): ResearchFinding {
  const best = view.best;
  const title = best?.title || 'Discovering a sleeve';
  const score = Number(best?.score) || 0;
  const bothSides = best?.sleeve === 'Straddle' || best?.sleeve === 'Strangle' || best?.right === 'STRADDLE' || best?.right === 'STRANGLE';
  const paper = skipBothSidesInChop(view) && bothSides ? null : paperFromBest(best);
  return {
    id: `r${n}-${at}`,
    n,
    at,
    title,
    score,
    sleeve: best?.sleeve || 'Research',
    instrument: best?.instrument || '—',
    strategyId: best?.id || 'stand-down',
    summary: findingSummaryFromView(view, n),
    why: best?.why?.length ? best.why : view.notes || ['No finding this pass.'],
    approved: false,
    dismissed: false,
    paper,
  };
}

export function paperFromStraddle(row: ResearchStraddle | null | undefined): ResearchPaperIntent | null {
  if (!row || row.kind === 'short') return null;
  return paperFromBest({
    id: `${row.under || row.label}-straddle`,
    title: `${row.label || row.under} ATM long straddle`,
    sleeve: 'Straddle',
    instrument: `${row.label || row.under} ${row.strike ?? ''} CE+PE`.trim(),
    right: 'STRADDLE',
    score: Number(row.score) || 0,
    why: [],
    action: 'Paper-test',
    liveTrading: false,
    paperOnly: true,
    under: row.under,
    strike: row.strike,
    expiry: row.expiry,
    lotSize: row.lotSize,
    exchange: row.ce?.exchange,
    ce: row.ce,
    pe: row.pe,
  });
}

export function paperFromStock(row: ResearchMove | null | undefined): ResearchPaperIntent | null {
  if (!row) return null;
  const symbol = String(row.symbol || '')
    .toUpperCase()
    .trim();
  const px = Number(row.last);
  const move = Number(row.changePct) || Number(row.gapPct) || 0;
  if (!symbol || !(px > 0) || move < 0.3) return null;
  return {
    action: 'buy',
    symbol,
    name: row.label || symbol,
    kind: 'stock',
    qty: 1,
    px,
    exchange: row.exchange,
  };
}

/** Chop skips both-sides. Ruled-out sleeves stay skipped. Keep discovering. */
export function skipBothSidesInChop(view: ResearchView | null): boolean {
  if (!view) return false;
  return view.lab?.marketMove?.side === 'chop' && !(view.lab.pass || []).length;
}

export function ruledOutKind(view: ResearchView | null, kind: string): boolean {
  return (view?.strategy?.ruledOut || []).some((row) => row.kind === kind);
}

export function shouldPaperFromTape(view: ResearchView | null): boolean {
  return !!view;
}

export function paperTestsFromView(view: ResearchView | null): ResearchPaperIntent[] {
  if (!view) return [];
  const skipBoth = skipBothSidesInChop(view) || ruledOutKind(view, 'straddle') || ruledOutKind(view, 'strangle');
  const out: ResearchPaperIntent[] = [];
  if (!skipBoth) {
    const long = (view.market?.straddles || []).find((row) => row.kind !== 'short');
    const straddle = paperFromStraddle(long || null);
    if (straddle) out.push(straddle);
  }
  const best = view.best;
  const bothSides = best?.sleeve === 'Straddle' || best?.sleeve === 'Strangle' || best?.right === 'STRADDLE' || best?.right === 'STRANGLE';
  if (best && !bothSides && !ruledOutKind(view, 'option')) {
    const opt = paperFromBest(best);
    if (opt) out.push(opt);
  }
  if (ruledOutKind(view, 'stock')) return out;
  const seen = new Set(out.filter((t) => t.kind === 'stock').map((t) => t.symbol));
  for (const row of [...(view.market?.nseUp || []), ...(view.market?.nse || [])]) {
    const stock = paperFromStock(row);
    if (!stock || seen.has(stock.symbol)) continue;
    seen.add(stock.symbol);
    out.push(stock);
  }
  return out;
}

function rupeePlain(n: number): string {
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export function amountFromIntent(intent: ResearchPaperIntent | null | undefined): number {
  if (!intent) return 0;
  if (intent.action === 'straddle') {
    return (intent.legs || []).reduce((sum, leg) => sum + Number(leg.qty || 0) * Number(leg.px || 0), 0);
  }
  return Number(intent.qty || 0) * Number(intent.px || 0);
}

function optionFromPack(view: ResearchView): ResearchPaperIntent | null {
  const pack = (view.market?.options || [])[0];
  const ce = pack?.ce;
  const px = Number(ce?.ltp);
  const symbol = String(ce?.symbol || '')
    .toUpperCase()
    .trim();
  if (!pack || !symbol || !(px > 0)) return null;
  const lot = Number(pack.lotSize) || 1;
  return {
    action: 'buy',
    symbol,
    name: `${pack.under || pack.label || ''} ${pack.strike ?? ''} CE`.trim(),
    kind: 'option',
    qty: lot,
    lots: 1,
    lotSize: lot,
    px,
    right: 'CE',
    strike: pack.strike ?? undefined,
    expiry: pack.expiry,
    under: pack.under,
    token: ce?.token,
    exchange: ce?.exchange,
  };
}

function labCard(row: ResearchLabIdea): ResearchStrategyCard {
  const kind: ResearchStrategyCard['kind'] = String(row.kind || '').includes('strangle') ? 'strangle' : 'straddle';
  const intent =
    row.long === false || row.chargesEat
      ? null
      : paperFromBest({
          id: row.id,
          title: row.title,
          sleeve: kind === 'strangle' ? 'Strangle' : 'Straddle',
          instrument: row.title,
          right: kind === 'strangle' ? 'STRANGLE' : 'STRADDLE',
          score: Number(row.score) || 0,
          why: row.why || [],
          action: 'Paper-test',
          liveTrading: false,
          paperOnly: true,
          under: row.under,
          strike: row.strike,
          ceStrike: row.ceStrike,
          peStrike: row.peStrike,
          expiry: row.expiry,
          lotSize: row.lotSize,
          exchange: row.ce?.exchange,
          ce: row.ce,
          pe: row.pe,
        });
  const trades = Number(row.paperTrades) || 0;
  const wins = Number(row.paperWins) || 0;
  const net = row.expectedNetRs;
  const charges = row.chargesRs;
  const hour = row.hourMovePct;
  return {
    id: row.id,
    kind,
    group: true,
    title: row.title,
    amountRs: Number(row.amountRs) || amountFromIntent(intent),
    detail: [
      `${kind === 'strangle' ? 'OTM call+put' : 'Call+put'}${String(row.kind || '').startsWith('impulse') ? ' · 5m mix' : ''}`,
      hour != null ? `1h ~${hour}% ${row.hourSide || ''}`.trim() : '',
      charges != null ? `charges ₹${rupeePlain(charges)}` : '',
      net != null ? `net ₹${rupeePlain(net)}` : '',
      row.chargesEat ? 'charges eat this' : '',
      trades > 0 ? `paper ${wins}/${trades} profitable` : '',
    ]
      .filter(Boolean)
      .join(' · '),
    intent,
    expectedNetRs: net ?? null,
    chargesRs: charges ?? null,
    chargesEat: row.chargesEat === true,
    hourMovePct: hour ?? null,
    hourSide: row.hourSide,
    paperWins: wins,
    paperTrades: trades,
  };
}

export function strategyCardsFromView(view: ResearchView | null): ResearchStrategyCard[] {
  if (!view) return [];
  if (view.lab?.ranked?.length) return view.lab.ranked.map(labCard);
  const cards: ResearchStrategyCard[] = [];
  for (const row of view.market?.straddles || []) {
    const lot = Number(row.lotSize) || 1;
    const ce = Number(row.ce?.ltp) || 0;
    const pe = Number(row.pe?.ltp) || 0;
    const intent = paperFromStraddle(row);
    const amount = amountFromIntent(intent) || lot * (ce + pe);
    cards.push({
      id: `straddle-${row.under}-${row.strike}`,
      kind: 'straddle',
      group: true,
      title: `${row.label || row.under} ${row.strike ?? ''}`.trim(),
      amountRs: amount,
      detail:
        row.kind === 'short'
          ? `Call+put · study only · call ₹${rupeePlain(ce)} + put ₹${rupeePlain(pe)}`
          : `Call+put · call ₹${rupeePlain(ce)} + put ₹${rupeePlain(pe)} · ${lot} qty each`,
      intent,
    });
  }
  for (const row of view.market?.strangles || []) {
    const lot = Number(row.lotSize) || 1;
    const ce = Number(row.ce?.ltp) || 0;
    const pe = Number(row.pe?.ltp) || 0;
    const intent = paperFromBest({
      id: `${row.under}-strangle`,
      title: `${row.label || row.under} long strangle`,
      sleeve: 'Strangle',
      instrument: `${row.label || row.under} strangle`,
      right: 'STRANGLE',
      score: Number(row.score) || 0,
      why: [],
      action: 'Paper-test',
      liveTrading: false,
      paperOnly: true,
      under: row.under,
      strike: row.strike,
      expiry: row.expiry,
      lotSize: lot,
      exchange: row.ce?.exchange,
      ce: row.ce,
      pe: row.pe,
    });
    const skip = row.kind === 'short' ? null : intent;
    cards.push({
      id: `strangle-${row.under}-${row.ce?.symbol}`,
      kind: 'strangle',
      group: true,
      title: `${row.label || row.under} strangle`.trim(),
      amountRs: amountFromIntent(skip) || lot * (ce + pe),
      detail:
        row.kind === 'short'
          ? `OTM call+put · study only · call ₹${rupeePlain(ce)} + put ₹${rupeePlain(pe)}`
          : `OTM call+put · call ₹${rupeePlain(ce)} + put ₹${rupeePlain(pe)} · ${lot} qty each`,
      intent: skip,
    });
  }
  const best = view.best;
  let option: ResearchPaperIntent | null = null;
  if (best && best.sleeve !== 'Straddle' && best.right !== 'STRADDLE') {
    option = paperFromBest(best);
  }
  if (!option) option = optionFromPack(view);
  if (option) {
    cards.push({
      id: `option-${option.symbol}`,
      kind: 'option',
      group: false,
      title: option.name || option.symbol || 'Option',
      amountRs: amountFromIntent(option),
      detail: `Option · ${option.qty} qty @ ₹${rupeePlain(Number(option.px))}`,
      intent: option,
    });
  }
  const stock = paperFromStock((view.market?.nseUp || view.market?.nse || [])[0]);
  if (stock) {
    cards.push({
      id: `stock-${stock.symbol}`,
      kind: 'stock',
      group: false,
      title: stock.name || stock.symbol || 'Stock',
      amountRs: amountFromIntent(stock),
      detail: `Stock · ${stock.qty} share @ ₹${rupeePlain(Number(stock.px))}`,
      intent: stock,
    });
  }
  return cards;
}

export function quotesFromView(view: ResearchView | null): Record<string, number> {
  const out: Record<string, number> = {};
  const put = (symbol: string | null | undefined, ltp: number | null | undefined) => {
    const key = String(symbol || '')
      .toUpperCase()
      .trim();
    const px = Number(ltp);
    if (!key || !(px > 0)) return;
    out[key] = px;
  };
  if (!view) return out;
  for (const row of view.market?.indices || []) put(row.symbol, row.last);
  for (const row of [...(view.market?.nse || []), ...(view.market?.bse || []), ...(view.market?.commodities || [])]) {
    put(row.symbol, row.last);
  }
  for (const pack of view.market?.options || []) {
    put(pack.ce?.symbol, pack.ce?.ltp);
    put(pack.pe?.symbol, pack.pe?.ltp);
  }
  for (const pack of [...(view.market?.straddles || []), ...(view.market?.strangles || [])]) {
    put(pack.ce?.symbol, pack.ce?.ltp);
    put(pack.pe?.symbol, pack.pe?.ltp);
  }
  for (const row of view.lab?.ranked || []) {
    put(row.ce?.symbol, row.ce?.ltp);
    put(row.pe?.symbol, row.pe?.ltp);
  }
  if (view.best) {
    put(view.best.symbol, view.best.ltp);
    put(view.best.ce?.symbol, view.best.ce?.ltp);
    put(view.best.pe?.symbol, view.best.pe?.ltp);
  }
  for (const row of view.open || []) put(row.symbol, row.ltp);
  return out;
}

export function paperFromBest(best: ResearchView['best']): ResearchPaperIntent | null {
  if (!best || best.id === 'stand-down') return null;
  if (best.sleeve === 'Straddle' || best.sleeve === 'Strangle' || best.right === 'STRADDLE' || best.right === 'STRANGLE') {
    if (/short/i.test(best.title || '')) return null;
    const ce = best.ce;
    const pe = best.pe;
    const lotSize = Number(best.lotSize) || 1;
    const cePx = Number(ce?.ltp);
    const pePx = Number(pe?.ltp);
    const ceSym = String(ce?.symbol || '').toUpperCase().trim();
    const peSym = String(pe?.symbol || best.peSymbol || '').toUpperCase().trim();
    if (!ceSym || !peSym || !(cePx > 0) || !(pePx > 0)) return null;
    const isStrangle = best.sleeve === 'Strangle' || best.right === 'STRANGLE';
    const ceStrike = best.ceStrike ?? best.strike;
    const peStrike = best.peStrike ?? best.strike;
    const leg = (symbol: string, px: number, right: 'CE' | 'PE', token?: string, strike?: number | null): ResearchPaperIntent => ({
      action: 'buy',
      symbol,
      name: `${best.under || ''} ${strike ?? ''} ${right}`.trim(),
      kind: 'option',
      qty: lotSize,
      lots: 1,
      lotSize,
      px,
      right,
      strike: strike ?? undefined,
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
      right: isStrangle ? 'STRANGLE' : 'STRADDLE',
      strike: best.strike ?? undefined,
      expiry: best.expiry,
      under: best.under,
      token: ce?.token,
      exchange: best.exchange || ce?.exchange,
      legs: [leg(ceSym, cePx, 'CE', ce?.token, ceStrike), leg(peSym, pePx, 'PE', pe?.token, peStrike)],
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
        note: `Seen once on live tape (score ${finding.score}). Paper is on. Live trade is not allowed.`,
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
        ? `${finding.title} keeps repeating (${count}×, avg score ${avgScore}). Paper is already testing this. Live trade is not allowed.`
        : `${finding.title} seen ${count}×, avg score ${avgScore}. Paper is on. Live trade is not allowed.`,
  };
  return [next, ...list.filter((b) => b.id !== finding.strategyId)].slice(0, 12);
}

export function kindBadge(kind: string | null | undefined): string {
  if (kind === 'straddle' || kind === 'impulse-straddle') return 'Call+Put';
  if (kind === 'strangle' || kind === 'impulse-strangle') return 'OTM Call+Put';
  if (kind === 'option') return 'Option';
  if (kind === 'stock') return 'Stock';
  if (kind === 'buy') return 'Buy';
  if (kind === 'sell') return 'Sell';
  return 'Idea';
}

function sleeveRow(
  row: { kind?: string; label?: string; bestName?: string; netRs?: number; wins?: number; trades?: number } | null | undefined,
  id: string,
  withBestName = false,
): ResearchTestedRow | null {
  if (!row) return null;
  const label = row.label || kindBadge(row.kind);
  return {
    id,
    title: withBestName ? [label, row.bestName].filter(Boolean).join(' · ') : label,
    kind: row.kind,
    trades: Number(row.trades) || 0,
    wins: Number(row.wins) || 0,
    netRs: Number(row.netRs) || 0,
  };
}

export function profitableRows(view: ResearchView | null): ResearchTestedRow[] {
  const hit = sleeveRow(view?.strategy?.confirmed, 'profitable', true);
  return hit ? [hit] : [];
}

export function lostRows(view: ResearchView | null): ResearchTestedRow[] {
  return (view?.strategy?.ruledOut || [])
    .map((row, i) => sleeveRow(row, `lost-${row.kind || i}`, false))
    .filter((row): row is ResearchTestedRow => !!row);
}

export function testedRows(view: ResearchView | null): ResearchTestedRow[] {
  if (Array.isArray(view?.tested)) return view.tested;
  return (view?.lab?.ranked || [])
    .filter((row) => Number(row.paperTrades) > 0)
    .map((row) => ({
      id: row.id,
      title: row.title,
      kind: row.kind,
      trades: Number(row.paperTrades) || 0,
      wins: Number(row.paperWins) || 0,
      losses: Number(row.paperLosses) || 0,
      netRs: Number(row.paperNetRs) || 0,
      chargesRs: Number(row.paperChargesRs) || 0,
    }));
}

export function planRows(view: ResearchView | null): ResearchPlanRow[] {
  if (Array.isArray(view?.plans)) return view.plans;
  const seen = new Set(testedRows(view).map((row) => row.id));
  return strategyCardsFromView(view)
    .filter((card) => !card.chargesEat && !seen.has(card.id))
    .slice(0, 12)
    .map((card) => ({
      id: card.id,
      title: card.title,
      kind: card.kind,
      expectedNetRs: card.expectedNetRs ?? null,
      chargesRs: card.chargesRs ?? null,
      hourMovePct: card.hourMovePct ?? null,
      hourSide: card.hourSide,
      detail: card.detail,
    }));
}
