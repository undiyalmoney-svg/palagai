export interface ResearchFill {
  symbol: string;
  name: string;
  side: 'BUY' | 'SELL';
  qty: number;
  px: number;
  right: string;
  time: string;
  orderId: string;
  exchange: string;
  product: string;
}

export interface ResearchClosed {
  symbol: string;
  name: string;
  qty: number;
  buy: number;
  sell: number;
  pnl: number;
  right: string;
}

export interface ResearchOpen {
  symbol: string;
  name: string;
  qty: number;
  avg: number;
  ltp: number | null;
  pnl: number;
  pnlPct: number;
  right: string;
  exchange: string;
  product: string;
}

export interface ResearchSummary {
  fillCount: number;
  closedCount: number;
  openCount: number;
  wins: number;
  losses: number;
  winPct: number;
  realizedRs: number;
  unrealisedRs: number;
  netRs: number;
}

export interface ResearchMove {
  id?: string;
  symbol: string;
  label: string;
  sleeve?: string;
  exchange?: string;
  last: number | null;
  open?: number | null;
  prevClose?: number | null;
  gapPct?: number | null;
  changePct?: number | null;
  vsOpenPct?: number | null;
  state?: string;
  side?: string;
}

export interface ResearchOptionLeg {
  symbol: string;
  name?: string;
  token?: string;
  exchange?: string;
  ltp: number | null;
  right?: string;
}

export interface ResearchOptionPack {
  id?: string;
  under: string;
  label?: string;
  expiry?: string;
  strike: number | null;
  lotSize?: number;
  ce: ResearchOptionLeg | null;
  pe: ResearchOptionLeg | null;
}

export interface ResearchStraddle {
  under: string;
  label?: string;
  strike: number | null;
  expiry?: string;
  lotSize?: number;
  spot?: number | null;
  ce: ResearchOptionLeg | null;
  pe: ResearchOptionLeg | null;
  combined?: number | null;
  costPct?: number | null;
  ratio?: number | null;
  movePct?: number | null;
  kind?: 'long' | 'short';
  score?: number;
}

export interface ResearchMarket {
  connected?: boolean;
  needTotp?: boolean;
  message?: string | null;
  asOf?: string | null;
  indices: ResearchMove[];
  nse: ResearchMove[];
  nseUp?: ResearchMove[];
  nseDown?: ResearchMove[];
  bse: ResearchMove[];
  bseUp?: ResearchMove[];
  bseDown?: ResearchMove[];
  commodities: ResearchMove[];
  options: ResearchOptionPack[];
  straddles?: ResearchStraddle[];
}

export interface ResearchStrategy {
  id: string;
  title: string;
  sleeve: string;
  instrument: string;
  symbol?: string;
  right: string;
  score: number;
  why: string[];
  action: string;
  liveTrading: boolean;
  paperOnly: boolean;
  under?: string;
  strike?: number | null;
  expiry?: string;
  token?: string;
  exchange?: string;
  ltp?: number | null;
  lotSize?: number;
  peSymbol?: string;
  ce?: ResearchOptionLeg | null;
  pe?: ResearchOptionLeg | null;
}

export interface ResearchView {
  status?: string;
  paperOnly: boolean;
  liveTrading: boolean;
  connected: boolean;
  needTotp: boolean;
  message: string | null;
  disclaimer: string;
  fills: ResearchFill[];
  closed: ResearchClosed[];
  open: ResearchOpen[];
  notes: string[];
  summary: ResearchSummary;
  market?: ResearchMarket;
  strategies?: ResearchStrategy[];
  best?: ResearchStrategy | null;
  breadth?: { up: number; down: number; pct: number };
}

export interface ResearchPaperIntent {
  action: 'buy' | 'sell' | 'reset' | 'results' | 'buy-best' | 'straddle';
  symbol?: string;
  name?: string;
  kind?: 'stock' | 'option';
  qty?: number;
  lots?: number;
  lotSize?: number;
  px?: number | null;
  right?: 'CE' | 'PE' | 'STRADDLE';
  strike?: number;
  expiry?: string;
  under?: string;
  token?: string;
  exchange?: string;
  query?: string;
  legs?: ResearchPaperIntent[];
}

export interface ResearchAskView {
  status?: string;
  liveTrading: boolean;
  paperOnly: boolean;
  refusedLive: boolean;
  answer: string;
  paperIntent: ResearchPaperIntent | null;
}

export interface ResearchChatMessage {
  role: 'user' | 'bot';
  text: string;
  refusedLive?: boolean;
}

export interface ResearchFinding {
  id: string;
  n: number;
  at: string;
  title: string;
  score: number;
  sleeve: string;
  instrument: string;
  summary: string;
  why: string[];
  strategyId: string;
  approved: boolean;
  dismissed: boolean;
  paper: ResearchPaperIntent | null;
}

export interface ResearchBuiltNote {
  id: string;
  title: string;
  count: number;
  avgScore: number;
  lastAt: string;
  note: string;
}
