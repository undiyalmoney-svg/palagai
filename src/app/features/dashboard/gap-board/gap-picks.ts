export type GapSide = 'up' | 'down' | 'flat' | 'wait';
export type GapState = 'extending' | 'fading' | 'filled' | 'wait' | 'flat';

export interface GapRow {
  id: string;
  symbol: string;
  label: string;
  kind: 'index' | 'stock';
  exchange: string;
  open: number | null;
  prevClose: number | null;
  last: number | null;
  gapPts: number | null;
  gapPct: number | null;
  side: GapSide;
  filled: boolean;
  state?: GapState;
  vsOpenPct?: number | null;
  remain?: number | null;
  theme?: string;
  optionSide?: 'CE' | 'PE' | null;
}

export const MIN_GAP_PCT = 0.5;

/** One pick per theme so TCS+INFY+TECHM+WIPRO is one IT bet, not four. */
const THEMES: Record<string, readonly string[]> = {
  IT: ['TCS', 'INFY', 'WIPRO', 'TECHM', 'HCLTECH'],
  BANK: ['HDFCBANK', 'ICICIBANK', 'KOTAKBANK', 'SBIN', 'AXISBANK'],
  AUTO: ['BAJAJ-AUTO', 'M&M', 'MARUTI', 'EICHERMOT', 'TATAMOTORS'],
  NBFC: ['BAJFINANCE', 'BAJAJFINSV', 'SHRIRAMFIN'],
  METAL: ['TATASTEEL', 'JSWSTEEL', 'HINDALCO'],
  ENERGY: ['RELIANCE', 'ONGC', 'NTPC', 'POWERGRID', 'COALINDIA'],
  FMCG: ['HINDUNILVR', 'ITC', 'NESTLEIND', 'BRITANNIA', 'TATACONSUM'],
  PHARMA: ['SUNPHARMA', 'CIPLA', 'DRREDDY', 'APOLLOHOSP'],
};

const THEME_OF: Record<string, string> = Object.fromEntries(
  Object.entries(THEMES).flatMap(([theme, names]) => names.map((n) => [n, theme])),
);

export interface GapPicks {
  up: GapRow[];
  down: GapRow[];
  minGapPct: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function themeOf(symbol: string | undefined): string {
  const key = String(symbol || '')
    .toUpperCase()
    .trim();
  return THEME_OF[key] || key;
}

export function optionSideOf(side: GapSide | undefined): 'CE' | 'PE' | null {
  if (side === 'up') return 'CE';
  if (side === 'down') return 'PE';
  return null;
}

export function continuationOf(row: Pick<GapRow, 'open' | 'prevClose' | 'last' | 'side'>): {
  state: GapState;
  vsOpenPct: number | null;
  remain: number | null;
} {
  const open = Number(row.open);
  const prevClose = Number(row.prevClose);
  const last = Number(row.last);
  if (!(open > 0 && prevClose > 0 && last > 0)) {
    return { state: 'wait', vsOpenPct: null, remain: null };
  }
  const vsOpenPct = round2(((last - open) / open) * 100);
  const gap = open - prevClose;
  const remain = gap !== 0 ? round2((last - prevClose) / gap) : null;
  let state: GapState = 'flat';
  if (row.side === 'up') {
    if (last >= open) state = 'extending';
    else if (last > prevClose) state = 'fading';
    else state = 'filled';
  } else if (row.side === 'down') {
    if (last <= open) state = 'extending';
    else if (last < prevClose) state = 'fading';
    else state = 'filled';
  }
  return { state, vsOpenPct, remain };
}

export function decorateRow(row: GapRow): GapRow {
  const cont = continuationOf(row);
  return {
    ...row,
    state: row.state || cont.state,
    vsOpenPct: row.vsOpenPct ?? cont.vsOpenPct,
    remain: row.remain ?? cont.remain,
    theme: row.theme || themeOf(row.symbol || row.id),
    optionSide: row.optionSide ?? optionSideOf(row.side),
  };
}

export function pickStocks(rows: GapRow[], minGapPct = MIN_GAP_PCT): GapPicks {
  const decorated = (rows || []).map(decorateRow);
  const ready = decorated.filter((r) => {
    if (r.kind === 'index') return false;
    if (r.side !== 'up' && r.side !== 'down') return false;
    if (Math.abs(r.gapPct || 0) < minGapPct) return false;
    return r.state === 'extending';
  });
  const best = new Map<string, GapRow>();
  for (const row of ready) {
    const key = `${row.side}:${row.theme || themeOf(row.symbol || row.id)}`;
    const cur = best.get(key);
    if (!cur || Math.abs(row.vsOpenPct || 0) > Math.abs(cur.vsOpenPct || 0)) {
      best.set(key, row);
    }
  }
  const picks = [...best.values()];
  const byRun = (a: GapRow, b: GapRow) => Math.abs(b.vsOpenPct || 0) - Math.abs(a.vsOpenPct || 0);
  return {
    up: picks.filter((r) => r.side === 'up').sort(byRun),
    down: picks.filter((r) => r.side === 'down').sort(byRun),
    minGapPct,
  };
}

export function emptyPicks(): GapPicks {
  return { up: [], down: [], minGapPct: MIN_GAP_PCT };
}

export type TapeKind = 'disconnected' | 'waiting' | 'faded' | 'quiet' | 'picks';

export interface TapeTally {
  kind: TapeKind;
  stocks: number;
  waiting: number;
  gappedUp: number;
  gappedDown: number;
  holdingUp: number;
  holdingDown: number;
}

/**
 * Empty CE/PE tables are not always a quiet tape.
 * waiting = quotes have no open yet; faded = names gapped then lost the open; quiet = flat open.
 */
export function diagnoseTape(opts: {
  connected: boolean;
  needTotp?: boolean;
  stocks: GapRow[];
  picks: GapPicks;
}): TapeTally {
  const connected = opts.connected && !opts.needTotp;
  const stocks = (opts.stocks || []).filter((r) => r.kind !== 'index');
  const waiting = stocks.filter((r) => r.side === 'wait').length;
  const gappedUp = stocks.filter((r) => r.side === 'up').length;
  const gappedDown = stocks.filter((r) => r.side === 'down').length;
  const holdingUp = opts.picks?.up?.length || 0;
  const holdingDown = opts.picks?.down?.length || 0;
  let kind: TapeKind = 'quiet';
  if (!connected) kind = 'disconnected';
  else if (stocks.length === 0 || (waiting === stocks.length && stocks.length > 0)) kind = 'waiting';
  else if (holdingUp > 0 || holdingDown > 0) kind = 'picks';
  else if (gappedUp + gappedDown > 0) kind = 'faded';
  return {
    kind,
    stocks: stocks.length,
    waiting,
    gappedUp,
    gappedDown,
    holdingUp,
    holdingDown,
  };
}

export function tapeHeadline(t: TapeTally): string {
  switch (t.kind) {
    case 'disconnected':
      return 'Angel One is not connected. Empty lists are a feed issue, not a quiet tape.';
    case 'waiting':
      return 'Waiting for today’s open. Quotes have no open yet — this is not the same as no stocks moving.';
    case 'faded':
      return `${t.gappedUp} gapped up, ${t.gappedDown} gapped down — none still hold the open at ≥ 0.5%. Stocks did move; skip CE/PE.`;
    case 'quiet':
      return 'Nifty 50 opened with no overnight gap (open vs previous close). No names to list.';
    case 'picks':
      return `${t.holdingUp} CE pick${t.holdingUp === 1 ? '' : 's'}, ${t.holdingDown} PE pick${t.holdingDown === 1 ? '' : 's'} still holding the open.`;
  }
}

export function emptyTableCopy(t: TapeTally, side: 'up' | 'down', showAll: boolean): string {
  const label = side === 'up' ? 'gap-up' : 'gap-down';
  if (t.kind === 'disconnected') return 'Connect Angel One first.';
  if (t.kind === 'waiting') return 'Waiting for today’s open — not a quiet tape yet.';
  if (t.kind === 'quiet') return `No ${label} names. The tape is flat, not broken.`;
  if (!showAll && t.kind === 'faded') {
    const n = side === 'up' ? t.gappedUp : t.gappedDown;
    return n
      ? `${n} ${label} name${n === 1 ? '' : 's'} faded off the open. Tap Show all gaps.`
      : `No ${label} names holding the open at ≥ 0.5%.`;
  }
  if (showAll) return `No ${label} stocks — open did not print on that side.`;
  return `No ${label} names holding the open at ≥ 0.5%.`;
}
