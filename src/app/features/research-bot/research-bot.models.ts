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
  ceStrike?: number | null;
  peStrike?: number | null;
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
  strangles?: ResearchStraddle[];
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
  ceStrike?: number | null;
  peStrike?: number | null;
}

export type ResearchLabKind = 'straddle' | 'strangle' | 'impulse-straddle' | 'impulse-strangle';

export interface ResearchLabIdea {
  id: string;
  kind: ResearchLabKind | string;
  sleeve?: string;
  title: string;
  under?: string;
  label?: string;
  strike?: number | null;
  ceStrike?: number | null;
  peStrike?: number | null;
  expiry?: string;
  lotSize?: number;
  combined?: number | null;
  ce?: ResearchOptionLeg | null;
  pe?: ResearchOptionLeg | null;
  hourMovePct?: number | null;
  hourSide?: string;
  impulse?: boolean;
  expectedGrossRs?: number;
  chargesRs?: number;
  expectedNetRs?: number;
  chargesEat?: boolean;
  amountRs?: number;
  score?: number;
  long?: boolean;
  paperOnly?: boolean;
  liveTrading?: boolean;
  why?: string[];
  paperTrades?: number;
  paperWins?: number;
  paperLosses?: number;
  paperNetRs?: number;
  paperChargesRs?: number;
}

export interface ResearchLab {
  ranked: ResearchLabIdea[];
  pass?: ResearchLabIdea[];
  best?: ResearchLabIdea | null;
  marketMove?: {
    side?: string;
    hourMovePct?: number | null;
    niftyPct?: number | null;
    text?: string;
  } | null;
  closedTrades?: number;
  profitableTrades?: number;
  disclaimer?: string;
}

export interface ResearchPaperBookView {
  cashRs: number;
  startRs?: number;
  positions?: unknown[];
  fills?: unknown[];
  realizedRs?: number;
  chargesRs?: number;
  marginRs?: number;
}

export interface ResearchTestedRow {
  id: string;
  title: string;
  kind?: string;
  trades?: number;
  wins?: number;
  losses?: number;
  netRs?: number;
  chargesRs?: number;
}

export interface ResearchPlanRow {
  id: string;
  title: string;
  kind?: string;
  expectedNetRs?: number | null;
  chargesRs?: number | null;
  hourMovePct?: number | null;
  hourSide?: string;
  detail?: string;
}

export interface ResearchTenKBook {
  capitalRs?: number;
  endRs?: number;
  names?: string[];
  trades?: number;
  wins?: number;
  netRs?: number;
  days?: number;
  greenDays?: number;
  redDays?: number;
  greenPct?: number;
  avgDayRs?: number;
  text?: string;
  chargesRs?: number;
  dayRows?: { date: string; netRs: number; green: boolean; names?: string[]; trades?: number; chargesRs?: number }[];
}

export interface ResearchLossCalc {
  text?: string;
  missed?: {
    id?: string;
    label?: string;
    recovered?: number;
    netRs?: number;
    redDays?: number;
    days?: number;
  } | null;
  marks?: { id?: string; label?: string; netRs?: number; redDays?: number; recovered?: number }[];
}

export interface ResearchLossLearner {
  redDates?: string[];
  redDays?: number;
  text?: string;
  lesson?: {
    id?: string;
    label?: string;
    netRs?: number;
    trades?: number;
    wins?: number;
    days?: number;
    greenDays?: number;
    greenPct?: number;
  } | null;
  learned?: {
    id?: string;
    label?: string;
    netRs?: number;
    days?: number;
    greenDays?: number;
    greenPct?: number;
    avgDayRs?: number;
  } | null;
  warn?: { id?: string; label?: string; caught?: number; of?: number } | null;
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
  lab?: ResearchLab | null;
  paper?: ResearchPaperBookView | null;
  dropletPlacing?: boolean;
  ticks?: number;
  lastMessage?: string | null;
  tested?: ResearchTestedRow[];
  plans?: ResearchPlanRow[];
  histActive?: boolean;
  hist?: { names?: string[]; hours?: number; at?: string | null } | null;
  strategy?: {
    id?: string;
    rule?: string;
    why?: string;
    learnedAt?: string;
    confirmed?: {
      kind?: string;
      label?: string;
      netRs?: number;
      wins?: number;
      trades?: number;
      bestName?: string;
    } | null;
    ruledOut?: { kind?: string; label?: string; netRs?: number; trades?: number }[];
    testing?: string[];
    histCheck?: {
      kind?: string;
      label?: string;
      agree?: boolean;
      netRs?: number;
      trades?: number;
      wins?: number;
      bestName?: string;
      text?: string;
    } | null;
    tapeFinding?: {
      id?: string;
      side?: string;
      setup?: string;
      exit?: string;
      trades?: number;
      wins?: number;
      netRs?: number;
      winPct?: number;
      text?: string;
    } | null;
    dailyMaker?: {
      id?: string;
      label?: string;
      days?: number;
      greenDays?: number;
      greenPct?: number;
      netRs?: number;
      trades?: number;
      wins?: number;
      winPct?: number;
      avgDayRs?: number;
      text?: string;
    } | null;
    lossLearner?: ResearchLossLearner | null;
    lossCalc?: ResearchLossCalc | null;
    tenK?: ResearchTenKBook | null;
  } | null;
  lossLearner?: ResearchLossLearner | null;
  lossCalc?: ResearchLossCalc | null;
  tenK?: ResearchTenKBook | null;
  dailyMaker?: {
    id?: string;
    label?: string;
    days?: number;
    greenDays?: number;
    greenPct?: number;
    netRs?: number;
    trades?: number;
    wins?: number;
    winPct?: number;
    avgDayRs?: number;
    text?: string;
  } | null;
  tapeFinding?: {
    id?: string;
    side?: string;
    setup?: string;
    exit?: string;
    trades?: number;
    wins?: number;
    netRs?: number;
    winPct?: number;
    text?: string;
  } | null;
  histCheck?: {
    kind?: string;
    label?: string;
    agree?: boolean;
    netRs?: number;
    trades?: number;
    wins?: number;
    bestName?: string;
    text?: string;
  } | null;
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
  right?: 'CE' | 'PE' | 'STRADDLE' | 'STRANGLE';
  strategyId?: string;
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
