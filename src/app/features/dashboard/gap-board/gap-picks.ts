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
