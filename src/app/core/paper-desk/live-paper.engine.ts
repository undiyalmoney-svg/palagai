/** Live paper: isolated ₹14k books, Kite watch. Paper always records; Live Kite is extra. Motto: buy CE/PE. */

import {
  LIVE_ASSUME_CAPITAL,
  LIVE_ASSUME_CHARGE,
  LIVE_ASSUME_CRUDE_MIN,
  LiveAssumeBar,
  LiveAssumeBookCfg,
  bookSignal,
  momentumGauge,
  morningStructure,
} from './live-assume.engine';
import { ARISE_STOCKS, ariseStockOf, ariseStockQty, isAriseStock } from './arise-stocks';
import { OPTION_14K_BOOKS, OPTION_14K_LIST, Option14kBookId, option14kToPaperCfg } from './option-14k-plan';
import { mixGate } from './paper-mix.util';
import { PaperEvolveFlags, PaperEvolveState, emptyEvolve, reviewEvolvingDesk } from './paper-evolve.util';
import { CheapOtmPick } from '../utils/pick-cheap-otm.util';
import { optionPremiumPx } from './live-fill.util';
import {
  equityMisRoundTripCharges,
  futuresRoundTripCharges,
  optionRoundTripCharges,
  venueForBook,
} from './option-charges.util';
import { SignalCard, SkippedSignal } from './paper-analytics.models';

const ALL = (mode: string) => ({ trend: mode, range: mode, quiet: mode, stand: mode });
/** Hard cap on stop width. Same as the ₹370 SL — a 10% premium crash is ~₹1,400–₹3,000, not allowed. */
export const LIVE_PAPER_MAX_STOP_RS = 370;
/** Sit when today's closed net (after charges) is at least this. */
export const LIVE_PAPER_BANK_RS = 370;
/** Bank this many rupees on a win, after exact charges. */
export const LIVE_PAPER_TARGET_RS = 370;
/** Give back at most this many rupees on a loss. */
export const LIVE_PAPER_STOP_RS = 370;
export type PaperFillGrade = 'A' | 'B' | 'C' | 'D' | 'F';

/** A banks ₹370. B is green short of bank. C is scratch/flat. D is a small loss. F is the stop. */
export function paperFillGrade(f: { rs: number; reason?: string }): PaperFillGrade {
  const rs = Number(f.rs) || 0;
  const why = String(f.reason || '');
  if (why === 'tp' || rs >= LIVE_PAPER_BANK_RS) return 'A';
  if (rs > 0) return 'B';
  if (why === 'scratch' || rs === 0) return 'C';
  if (why === 'sl' || rs <= -LIVE_PAPER_STOP_RS) return 'F';
  return 'D';
}

export function paperFillGradeTone(grade: PaperFillGrade): 'strong' | 'up' | 'info' | 'warn' | 'down' {
  if (grade === 'A') return 'strong';
  if (grade === 'B') return 'up';
  if (grade === 'C') return 'info';
  if (grade === 'D') return 'warn';
  return 'down';
}
export const LIVE_PAPER_CRUDE_TARGET_RS = 370;
export const LIVE_PAPER_CRUDE_STOP_RS = 370;
/** Same 0.8× bar as the index books. 1.5× left evening Crude flat on 2026-11-06. */
export const LIVE_PAPER_CRUDE_MOM_K = 0.8;
const EXIT: Partial<LiveAssumeBookCfg> = {
  backup: {},
  stopPct: 0.4,
  targetPct: 1,
  holdBars: 24,
  maxTradesPerDay: 3,
  minGapBars: 12,
  atm: true,
  noConfirm: false,
  dayStops: true,
  expiryAfterTomorrow: false,
  freshCross: true,
};

/** Paper cards: three index names plus Crude (watch) plus five cash books. */
export const ARISE_UNDERS = [
  'bank',
  'nifty',
  'sensex',
  'crude',
  'hdfcbank',
  'reliance',
  'icicibank',
  'infy',
  'tcs',
] as const;
export type AriseUnder = (typeof ARISE_UNDERS)[number];
/** Live Kite on the Arise tab — three index names plus Crude Mini 1 lot CE/PE until 23:10 IST. */
export const LIVE_TAKE_UNDERS = ['bank', 'nifty', 'sensex', 'crude'] as const;
export type LiveTakeUnder = (typeof LIVE_TAKE_UNDERS)[number];
export const ARISE_METHOD: Record<AriseUnder, string> = {
  bank: 'mom 0.8× skip range',
  nifty: 'mom 0.8× skip range',
  sensex: 'mom 0.8× skip range',
  crude: 'PDHL / OR fade / trap · 1 lot CE/PE until 23:10',
  hdfcbank: 'mom 0.8× skip range+quiet · qty so 1% day = ₹370',
  reliance: 'mom 0.8× skip range+quiet · qty so 1% day = ₹370',
  icicibank: 'mom 0.8× skip range+quiet · qty so 1% day = ₹370',
  infy: 'mom 0.8× skip range+quiet · qty so 1% day = ₹370',
  tcs: 'mom 0.8× skip range+quiet · qty so 1% day = ₹370',
};
export const LIVE_TAKE_METHOD: Record<LiveTakeUnder, string> = {
  bank: ARISE_METHOD.bank,
  nifty: ARISE_METHOD.nifty,
  sensex: ARISE_METHOD.sensex,
  crude: ARISE_METHOD.crude,
};
export const LIVE_TAKE_LABEL: Record<AriseUnder, string> = {
  bank: 'Bank Nifty',
  nifty: 'Nifty 50',
  sensex: 'Sensex',
  crude: 'Crude Mini',
  hdfcbank: 'HDFC Bank',
  reliance: 'Reliance',
  icicibank: 'ICICI Bank',
  infy: 'Infosys',
  tcs: 'TCS',
};
export const LIVE_TAKE_LINE =
  'mom 0.8× skip range on Bank Nifty, Nifty 50, Sensex (one fill, sit at ₹370, skip range mornings). Crude Mini takes 1 lot cheap CE/PE on PDHL / OR fade / trap until 23:10 IST (not 60m mom). Cash skips range and quiet';

const INDEX_CLOCK: Partial<LiveAssumeBookCfg> = {
  orS: 9 * 60 + 15,
  orE: 9 * 60 + 30,
  entryS: 9 * 60 + 45,
  maxTradesPerDay: 1,
  barMinutes: 1,
  minGapMin: 10,
  holdBars: 60,
  stopRs: LIVE_PAPER_STOP_RS,
  targetRs: LIVE_PAPER_TARGET_RS,
};

/** Same mom 0.8× on the three index names. Skip range. One fill. Sit at ₹370. Not 8/10 proven. */
const GREEN_DAY: Partial<LiveAssumeBookCfg> = {
  strategy: 'momentum',
  primary: ALL('momentum'),
  momK: 0.8,
  mix: false,
  skipStructures: ['range'],
  maxTradesPerDay: 1,
  minDayNetRs: LIVE_PAPER_BANK_RS,
  maxStopRs: LIVE_PAPER_MAX_STOP_RS,
  noConfirm: false,
};

/** The only paper desk. Live Kite is the three index names plus Crude Mini 1 lot CE/PE. Cash skips quiet. */
export const PAPER_DESKS: { id: string; label: string; rule: string }[] = [
  {
    id: 'momentum',
    label: 'Daily ₹370',
    rule:
      'Paper always records. Index tickets from 09:45 IST after the 09:15–09:30 opening range. Crude Mini 1 lot CE/PE from 10:30 IST, flatten 23:10, PDHL / OR fade / trap — not 60m mom. Cash stocks from 09:45 IST, share count so a 1% day is ₹370, skip range and quiet mornings. ' +
      `Live Kite on the Arise tab is ${LIVE_TAKE_LINE} only. ` +
      'Target nets ₹370 after charges on the index books; Crude Mini sits at the option TP. Fill at the live bid. When target hits, Live cancels the resting SL and sells MARKET. ' +
      'Hunt stays paper-only. 8 of 10 green days is the aim, not a claim. Not a guaranteed profit.',
  },
];

function deskPatch(under: string): Partial<LiveAssumeBookCfg> {
  if (under === 'crude') {
    const plan = OPTION_14K_BOOKS.crude;
    return {
      strategy: 'rules',
      primary: plan.primary,
      backup: plan.backup,
      mix: false,
      atm: false,
      buyOption: true,
      expiryAfterTomorrow: true,
      orS: plan.orS,
      orE: plan.orE,
      entryS: plan.entryS,
      flat: plan.flat,
      quietW: plan.quietW,
      pdMax: plan.pdMax,
      orMin: plan.orMin,
      orMax: plan.orMax,
      trapP: plan.trapP,
      vwapMin: plan.vwapMin,
      sl: plan.slPrem,
      tp: plan.tpPrem,
      scratch: plan.scratchPrem,
      stopRs: plan.oneStopRs,
      targetRs: plan.tpPrem * plan.rsPt,
      maxTradesPerDay: 2,
      minDayNetRs: 150,
      maxStopRs: plan.oneStopRs,
      barMinutes: 5,
      minGapMin: 10,
      holdBars: 12,
      dayStops: true,
      noConfirm: false,
      label: 'Crude Mini · PDHL / OR fade / trap · 1 lot',
      product: 'cheap CE/PE ×1 until 23:10',
    };
  }
  if (under === 'bank') {
    return { ...INDEX_CLOCK, ...GREEN_DAY, label: 'Bank Nifty · mom 0.8× skip range' };
  }
  if (under === 'nifty') {
    return { ...INDEX_CLOCK, ...GREEN_DAY, label: 'Nifty 50 · mom 0.8× skip range' };
  }
  if (under === 'sensex') {
    return { ...INDEX_CLOCK, ...GREEN_DAY, label: 'Sensex · mom 0.8× skip range' };
  }
  if (isAriseStock(under)) {
    const stock = ariseStockOf(under);
    return {
      ...INDEX_CLOCK,
      ...GREEN_DAY,
      skipStructures: ['range', 'quiet'],
      label: `${stock?.label || under} · mom 0.8× skip range+quiet`,
    };
  }
  return { ...INDEX_CLOCK, ...GREEN_DAY };
}

export const PAPER_MOMENTUM: Partial<LiveAssumeBookCfg> = { ...EXIT, ...deskPatch('nifty') };
export const PAPER_TEST_HONEST =
  'Index-proxy pick, not a lock. ATM CE (up) or PE (down), 1 lot at the live ask, exact charges. ' +
  'Index tickets from 09:45 IST after the 09:15–09:30 opening range. Crude Mini 1 lot cheap CE/PE from 10:30 IST until 23:10, PDHL / OR fade / trap — not 60m mom. Cash stocks from 09:45 IST, qty so a 1% day is ₹370, skip range and quiet. ' +
  `Live Kite on the Arise tab is ${LIVE_TAKE_LINE} only — locked for more green/flat days, sample only, 8/10 not proven. ` +
  'Daily bank ₹370 net after charges / stop ₹370 on the index books. When the paper target hits, Live cancels the resting SL and sells MARKET. ' +
  'Hunt on all four names stays paper tickets — Live Kite never sees the hunt. ' +
  'Paper always records, Live on or off. Live Kite on a ticked book adds a 1 lot MARKET buy and a resting SL — a Kite reject does not drop the paper fill. A refresh does not arm Live. ' +
  'Nothing here is a guaranteed ₹370. Not a guaranteed profit.';

export const LIVE_PAPER_BOOKS: LiveAssumeBookCfg[] = [
  ...OPTION_14K_LIST.map((plan) => ({
    ...option14kToPaperCfg(plan),
    ...EXIT,
    ...deskPatch(plan.id),
    id: `${plan.id}-momentum`,
    under: plan.id,
    desk: 'momentum',
    product: plan.id === 'crude' ? 'cheap CE/PE ×1 until 23:10' : `ATM CE/PE ×${plan.lot}`,
  })),
  ...ARISE_STOCKS.map((stock) => ({
    ...option14kToPaperCfg(OPTION_14K_BOOKS.nifty),
    ...EXIT,
    ...deskPatch(stock.id),
    id: `${stock.id}-momentum`,
    under: stock.id,
    desk: 'momentum',
    product: 'MIS · 1% day = ₹370',
    kind: 'eq' as const,
    buyOption: false,
    atm: false,
    rsPt: 1,
    nseSymbol: stock.symbol,
    misPct: 0.2,
    onlyDir: 1 as const,
  })),
];

/** Separate from the five CE/PE desks. VWAP fade on Crude Mini futures + three cash stocks. */
export const PAPER_SCALP = {
  id: 'scalp',
  label: 'Scalp',
  rule: 'Watch — no 3-year after-cost edge on Crude Mini or the three cash names',
};
const SCALP_EXIT: Partial<LiveAssumeBookCfg> = {
  buyOption: false,
  strategy: 'watch',
  primary: ALL('vwap_fade'),
  backup: {},
  stopPct: 0.0015,
  targetPct: 0.0025,
  vwapPct: 0.0025,
  holdBars: 12,
  maxTradesPerDay: 3,
  minGapBars: 6,
  noConfirm: true,
  dayStops: true,
  desk: 'scalp',
  freshCross: true,
  atm: false,
};
const NIFTY_PLAN = option14kToPaperCfg(OPTION_14K_BOOKS.nifty);
const CRUDE_PLAN = option14kToPaperCfg(OPTION_14K_BOOKS.crude);

function scalpStock(id: string, label: string, symbol: string, qty: number): LiveAssumeBookCfg {
  return {
    ...NIFTY_PLAN,
    ...SCALP_EXIT,
    id: `${id}-scalp`,
    under: id,
    desk: 'scalp',
    label,
    product: `MIS ×${qty}`,
    kind: 'eq',
    qty,
    rsPt: qty,
    nseSymbol: symbol,
    misPct: 0.2,
    sl: 2,
    tp: 4,
    scratch: 2,
    entryS: 9 * 60 + 30,
    orS: 9 * 60 + 15,
    orE: 9 * 60 + 30,
    flat: 15 * 60 + 15,
  };
}

export const PAPER_SCALP_BOOKS: LiveAssumeBookCfg[] = [
  {
    ...CRUDE_PLAN,
    ...SCALP_EXIT,
    id: 'crude-scalp',
    under: 'crude',
    desk: 'scalp',
    label: 'Crude Mini',
    product: 'FUT ×10',
    kind: 'fut',
    qty: 10,
    rsPt: 10,
    nseSymbol: 'CRUDEOILM',
    capitalRs: 28_450,
    sl: 15,
    tp: 25,
    scratch: 15,
    entryS: 9 * 60 + 15,
    orS: 9 * 60,
    orE: 9 * 60 + 15,
    flat: 23 * 60 + 10,
  },
  scalpStock('reliance', 'Reliance', 'RELIANCE', 50),
  scalpStock('hdfcbank', 'HDFC Bank', 'HDFCBANK', 50),
  scalpStock('infy', 'Infosys', 'INFY', 50),
];

export const ALL_PAPER_BOOKS: LiveAssumeBookCfg[] = LIVE_PAPER_BOOKS;

export function paperCfg(id: string): LiveAssumeBookCfg {
  return ALL_PAPER_BOOKS.find((b) => b.id === id) || LIVE_PAPER_BOOKS[0];
}

export function underOf(id: string): string {
  return id.split('-')[0] || 'nifty';
}

export function optionUnderOf(id: string): Option14kBookId {
  const u = underOf(id);
  return u === 'crude' || u === 'nifty' || u === 'bank' || u === 'sensex' ? u : 'nifty';
}

export function isIndexMomentumBook(id: string): boolean {
  const u = underOf(id);
  return u === 'nifty' || u === 'bank' || u === 'sensex';
}

/** Bank, then Sensex, then Nifty, then Crude, then the five cash names. */
export function paperTickOrder<T extends { id: string }>(cfgs: readonly T[]): T[] {
  const rank = (id: string) => {
    const u = underOf(id);
    if (u === 'bank') return 0;
    if (u === 'sensex') return 1;
    if (u === 'nifty') return 2;
    if (u === 'crude') return 3;
    const stock = ARISE_STOCKS.findIndex((s) => s.id === u);
    return stock >= 0 ? 4 + stock : 9;
  };
  return [...cfgs].sort((a, b) => rank(a.id) - rank(b.id));
}

export function indexDeskOpen(
  books: Pick<LivePaperBookState, 'id' | 'side' | 'pendingDir'>[],
): boolean {
  return books.some((b) => isIndexMomentumBook(b.id) && (b.side !== 'flat' || !!b.pendingDir));
}

export function indexDeskNet(books: Pick<LivePaperBookState, 'id' | 'closedRs'>[]): number {
  return Math.round(books.filter((b) => isIndexMomentumBook(b.id)).reduce((s, b) => s + (b.closedRs || 0), 0) * 10) / 10;
}

export function indexDeskFillsToday(
  books: Pick<LivePaperBookState, 'id' | 'fills'>[],
  day: string,
): number {
  return books
    .filter((b) => isIndexMomentumBook(b.id))
    .reduce((n, b) => n + (b.fills || []).filter((f) => f.day === day).length, 0);
}

/** ₹370 / Nifty lot 65 is only ~5.7 premium points — a live bid through that stop printed −₹627. */
export const LIVE_PAPER_MIN_STOP_PTS = 10;

function bankBooks<T extends { id: string }>(books: T[]): T[] {
  return books.filter((b) => underOf(b.id) === 'bank');
}

export function bankDeskNet(books: Pick<LivePaperBookState, 'id' | 'closedRs'>[]): number {
  return Math.round(bankBooks(books).reduce((s, b) => s + (b.closedRs || 0), 0) * 10) / 10;
}

export function bankDeskFillsToday(
  books: Pick<LivePaperBookState, 'id' | 'fills'>[],
  day: string,
): number {
  return bankBooks(books).reduce((n, b) => n + (b.fills || []).filter((f) => f.day === day).length, 0);
}

/** Each book takes its own fill. Nifty/Sensex skip and one-index occupancy hid trades we need to correct. */
export function indexDeskBlockReason(
  _cfgId?: string,
  _books?: Pick<LivePaperBookState, 'id' | 'side' | 'pendingDir' | 'closedRs' | 'fills'>[],
  _day?: string,
): string | null {
  return null;
}

export function deskOf(id: string): string {
  return id.split('-').slice(1).join('-') || 'momentum';
}
export const LIVE_PAPER_CAPITAL = LIVE_ASSUME_CAPITAL;
export const LIVE_PAPER_CHARGE = LIVE_ASSUME_CHARGE;
export const LIVE_PAPER_COOLDOWN_MIN = 60;
/** A signal bar older than this (e.g. the tab slept) is not traded on catch-up. */
export const LIVE_PAPER_MAX_SIGNAL_AGE_MIN = 10;
export const LIVE_PAPER_MAX_LOSSES = 2;
/** Stop = this × the option's median 5-min high−low; target = LIVE_PAPER_TARGET_R × stop. */
export const LIVE_PAPER_STOP_RANGE_MULT = 1.5;
export const LIVE_PAPER_TARGET_R = 2;
const MIN_RANGE_BARS = 3;
const RANGE_LOOKBACK_BARS = 12;

export interface LivePaperFill {
  day: string;
  book: string;
  label: string;
  side: 'long' | 'short';
  entry: number;
  exit: number;
  sl: number;
  tp: number;
  pts: number;
  rs: number;
  reason: string;
  mode: string;
  optionSymbol?: string;
  optionType?: '' | 'CE' | 'PE';
  strike?: number | null;
  expiry?: string;
  lot?: number;
  structure?: string;
  entryBid?: number | null;
  entryAsk?: number | null;
  exitBid?: number | null;
  exitAsk?: number | null;
  entryAt?: string;
  exitAt?: string;
  signal?: SignalCard | null;
  desk?: string;
  under?: string;
  charges?: number;
  underEntry?: number | null;
  holdMin?: number;
  gaugeMove?: number | null;
  gaugeNeed?: number | null;
  exitMin?: number;
  grade?: PaperFillGrade;
  /** Highest option premium (or last) while the ticket was open. */
  maxPx?: number | null;
  /** Lowest option premium (or last) while the ticket was open. */
  minPx?: number | null;
  /** Best rupees the ticket saw (max favorable excursion, after charges). */
  mfeRs?: number | null;
  /** Worst rupees the ticket saw (max adverse excursion, after charges). */
  maeRs?: number | null;
}

export interface OptionPickView {
  id: string;
  optionType?: '' | 'CE' | 'PE';
  strike?: number | null;
  expiry?: string;
  optionSymbol?: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function expiryShort(expiry: string | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(expiry || '');
  if (!m) return '';
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ''}`.trim();
}

/** "SENSEX 77000 CE · exp 6 Nov" — the contract the book bought. */
export function optionPickLabel(pick: OptionPickView): string {
  if (!pick.optionType || pick.strike == null) return pick.optionSymbol || '';
  const name = OPTION_14K_BOOKS[optionUnderOf(pick.id)]?.name ?? pick.id.toUpperCase();
  const exp = expiryShort(pick.expiry);
  return `${name} ${pick.strike} ${pick.optionType}${exp ? ` · exp ${exp}` : ''}`;
}

export interface LivePaperBookState {
  id: string;
  desk?: string;
  under?: string;
  label: string;
  product: string;
  instrument: string;
  last: number | null;
  structure: string;
  mode: string;
  side: 'flat' | 'long' | 'short';
  entry: number | null;
  sl: number | null;
  tp: number | null;
  scratch: number | null;
  livePts: number;
  liveRs: number;
  closedRs: number;
  fund: number;
  status: 'watching' | 'pending' | 'open' | 'closed';
  pendingDir: number;
  pendingSig: number;
  pendingMode: string;
  lastBarMin: number;
  reason: string;
  fills: LivePaperFill[];
  optionSymbol: string;
  optionType: '' | 'CE' | 'PE';
  strike: number | null;
  expiry: string;
  lot: number;
  optionToken: number;
  entryBid?: number | null;
  entryAsk?: number | null;
  entryAt?: string;
  signal?: SignalCard | null;
  /** Exchange timestamp of the latest underlying quote, as Kite reported it. */
  quoteAt?: string;
  /** Signals the rules fired but the desk could not take (no listed contract / no live quote). */
  skips?: SkippedSignal[];
  /** Live 1-lot cash needed to copy this book's cheap CE. */
  neededCeRs?: number | null;
  neededCe?: string;
  /** Live 1-lot cash needed to copy this book's cheap PE. */
  neededPeRs?: number | null;
  neededPe?: string;
  neededLot?: number;
  neededAtAsk?: boolean;
  /** MIS / NRML rupees this scalp book is using. */
  capitalUsed?: number;
  /** Losing closes today; the book stands down at LIVE_PAPER_MAX_LOSSES. */
  lossesToday?: number;
  /** IST minute before which no new entry is taken (set after a losing close). */
  cooldownUntil?: number;
  /** IST minute the current trade's fill bar opened (drives the time exit). */
  entryMin?: number | null;
  /** IST minute of the last momentum signal bar (signals must be minGapBars apart). */
  lastSignalMin?: number;
  /** Momentum gauge on the latest completed bar: 30-min move vs the move needed (index points). */
  gauge?: { move: number; need: number; barMin: number; sessionBars: number } | null;
  /** Kite MARKET buy id when Live Kite is armed. */
  kiteBuyOrderId?: string;
  /** Resting SL id on Kite. */
  kiteSlOrderId?: string;
  /** Last live-order note (sent / failed). */
  kiteNote?: string;
  /** True after a BUY was accepted. Rejects stay false so the next tick retries. */
  kiteHalt?: boolean;
  /** Highest mark while this ticket is open (hunt + Closed today). */
  peakPx?: number | null;
  /** Lowest mark while this ticket is open. */
  troughPx?: number | null;
}

export interface LivePaperSession {
  assumed: true;
  liveOrders: boolean;
  guaranteed: false;
  armedOnCrudeBest: false;
  running: boolean;
  day: string;
  startedAt: string | null;
  asOf: string;
  source: string;
  kiteFunds: {
    equityCash: number;
    equityNet: number;
    commodityCash: number;
    commodityNet: number;
  } | null;
  kiteError: string | null;
  books: LivePaperBookState[];
  liveRs: number;
  closedRs: number;
  honest: string;
  /** Judge-applied patches. Survives a new IST day via palagai_paper_evolve_v1. */
  evolve?: PaperEvolveState;
  /** Shadow hunt of named methods. Never a Kite order. */
  hunt?: PaperHuntState;
}

export type PaperHuntFamily = 'momentum' | 'pattern' | 'mix' | 'rule' | 'algo';

export interface PaperHuntMethodStat {
  id: string;
  method: string;
  label: string;
  family: PaperHuntFamily;
  under: string;
  trades: number;
  wins: number;
  losses: number;
  closedRs: number;
  maxPx: number | null;
  minPx: number | null;
  mfeRs: number;
  maeRs: number;
  avgRs: number;
}

export interface PaperHuntState {
  day: string;
  trades: number;
  stats: PaperHuntMethodStat[];
  books: LivePaperBookState[];
  /** Why the blotter is empty (no 1-min bars, skipped bind). Empty when the feed is fine. */
  feed?: string;
}

export function emptyBook(cfg: LiveAssumeBookCfg): LivePaperBookState {
  return {
    id: cfg.id,
    desk: cfg.desk || deskOf(cfg.id),
    under: cfg.under || underOf(cfg.id),
    label: cfg.label,
    product: cfg.product,
    instrument: cfg.label,
    last: null,
    structure: 'wait',
    mode: 'stand',
    side: 'flat',
    entry: null,
    sl: null,
    tp: null,
    scratch: null,
    livePts: 0,
    liveRs: 0,
    closedRs: 0,
    fund: LIVE_PAPER_CAPITAL,
    status: 'watching',
    pendingDir: 0,
    pendingSig: 0,
    pendingMode: '',
    lastBarMin: -1,
    reason: '',
    fills: [],
    optionSymbol: '',
    optionType: '',
    strike: null,
    expiry: '',
    lot: cfg.qty || 0,
    optionToken: 0,
    neededCeRs: null,
    neededCe: '',
    neededPeRs: null,
    neededPe: '',
    neededLot: 0,
    neededAtAsk: false,
    lossesToday: 0,
    cooldownUntil: -1,
    entryMin: null,
    lastSignalMin: -1,
    capitalUsed: capitalUsedOf(cfg, { last: null, entry: null }),
    peakPx: null,
    troughPx: null,
  };
}

export function capitalUsedOf(
  cfg: LiveAssumeBookCfg,
  book: Pick<LivePaperBookState, 'last' | 'entry'> & { lot?: number },
): number {
  if (cfg.capitalRs) return cfg.capitalRs;
  const px = book.last ?? book.entry ?? 0;
  const qty = book.lot || cfg.qty || (cfg.kind === 'eq' ? ariseStockQty(px) : cfg.rsPt) || 0;
  const pct = cfg.misPct ?? 0.2;
  if (!(px > 0) || !(qty > 0)) return 0;
  return Math.round(px * qty * pct);
}

function isOptionBuy(cfg: LiveAssumeBookCfg): boolean {
  return cfg.buyOption === true;
}

/** Median high−low of the last completed option bars, or null when there are too few to trust. */
export function optionRangePts(bars: LiveAssumeBar[]): number | null {
  const ranges = bars
    .slice(-RANGE_LOOKBACK_BARS)
    .map((b) => b.high - b.low)
    .filter((r) => Number.isFinite(r) && r >= 0)
    .sort((a, b) => a - b);
  if (ranges.length < MIN_RANGE_BARS) return null;
  const mid = Math.floor(ranges.length / 2);
  const med = ranges.length % 2 ? ranges[mid] : (ranges[mid - 1] + ranges[mid]) / 2;
  return med > 0 ? med : null;
}

/** Stop and target distances in premium points: wider of the plan stop and 1.5× the option's range. */
export function optionStopPts(cfg: LiveAssumeBookCfg, rangePts: number | null): { sl: number; tp: number } {
  const sl = Math.max(cfg.sl, rangePts != null ? LIVE_PAPER_STOP_RANGE_MULT * rangePts : 0);
  const r = (n: number) => Math.round(n * 100) / 100;
  return { sl: r(sl), tp: r(Math.max(cfg.tp, LIVE_PAPER_TARGET_R * sl)) };
}

/** Percent stop, optionally capped in rupees so an expensive ATM cannot risk ~₹8k. */
export function optionPctStopPts(cfg: LiveAssumeBookCfg, prem: number, lot: number): { sl: number; tp: number } {
  let sl = prem * (cfg.stopPct ?? 0);
  if (cfg.maxStopRs != null && lot > 0) sl = Math.min(sl, cfg.maxStopRs / lot);
  const r = (n: number) => Math.round(n * 100) / 100;
  return { sl: r(sl), tp: r(prem * (cfg.targetPct ?? 0)) };
}

/** Fixed-rupee stop / target in premium points. */
export function optionRupeeStopPts(cfg: LiveAssumeBookCfg, lot: number): { sl: number; tp: number } {
  const r = (n: number) => Math.round(n * 100) / 100;
  return { sl: r((cfg.stopRs ?? 0) / lot), tp: r((cfg.targetRs ?? 0) / lot) };
}

/** Target distance in premium points so a fill at TP nets `targetRs` after exact charges. */
export function optionNetTargetPts(cfg: LiveAssumeBookCfg, prem: number, lot: number): number {
  const r = (n: number) => Math.round(n * 100) / 100;
  const targetRs = cfg.targetRs ?? 0;
  if (!(lot > 0) || !(targetRs > 0)) return r(targetRs);
  if (!(prem > 0)) return r(targetRs / lot);
  const venue = venueForBook(cfg.under || cfg.id);
  let pts = targetRs / lot;
  for (let i = 0; i < 3; i++) {
    const charges = optionRoundTripCharges(prem, prem + pts, lot, venue);
    pts = (targetRs + charges) / lot;
  }
  return r(pts);
}

export function optionBoundStops(
  cfg: LiveAssumeBookCfg,
  prem: number,
  lot: number,
  rangePts: number | null = null,
): { sl: number; tp: number } {
  const r = (n: number) => Math.round(n * 100) / 100;
  const stop =
    cfg.stopRs != null && cfg.targetRs != null && lot > 0
      ? optionRupeeStopPts(cfg, lot)
      : cfg.stopPct != null && cfg.targetPct != null
        ? optionPctStopPts(cfg, prem, lot)
        : optionStopPts(cfg, rangePts);
  const cap = cfg.maxStopRs ?? cfg.stopRs ?? LIVE_PAPER_STOP_RS;
  if (lot > 0 && cap > 0 && stop.sl > cap / lot) return { sl: r(cap / lot), tp: stop.tp };
  return stop;
}

/** Never let an option SL sit wider than the ₹370 rupee cap (Bank 23 Nov wrote 50 pts = ₹1,500). */
export function optionCappedSl(
  cfg: LiveAssumeBookCfg,
  entry: number,
  lot: number,
  written: number | null | undefined,
): number {
  const r = (n: number) => Math.round(n * 100) / 100;
  const cap = cfg.maxStopRs ?? cfg.stopRs ?? LIVE_PAPER_STOP_RS;
  const floor = lot > 0 && cap > 0 ? r(entry - cap / lot) : written ?? 0.05;
  const sl = written != null ? Math.max(written, floor) : floor;
  return Math.max(0.05, sl);
}

export function bindOptionFill(
  book: LivePaperBookState,
  cfg: LiveAssumeBookCfg,
  prem: number,
  pick: CheapOtmPick,
  rangePts: number | null = null,
  atMin?: number,
): LivePaperBookState {
  if (book.side === 'flat' || prem <= 0) return book;
  if (isOptionBuy(cfg) && optionPremiumPx(prem) == null) return book;
  const next: LivePaperBookState = { ...book, fills: [...book.fills] };
  const stop = optionBoundStops(cfg, prem, pick.lotSize, rangePts);
  const tpPts =
    cfg.targetRs != null && pick.lotSize > 0 ? optionNetTargetPts(cfg, prem, pick.lotSize) : stop.tp;
  next.entry = prem;
  next.sl = Math.max(0.05, Math.round((prem - stop.sl) * 100) / 100);
  next.tp = Math.round((prem + tpPts) * 100) / 100;
  next.scratch = next.sl;
  next.instrument = pick.instrument.tradingSymbol;
  next.optionSymbol = pick.instrument.tradingSymbol;
  next.optionType = pick.side;
  next.strike = pick.strike;
  next.expiry = pick.expiry;
  next.lot = pick.lotSize;
  next.optionToken = pick.instrument.instrumentToken;
  next.last = prem;
  next.reason = `open ${pick.side} ${pick.instrument.tradingSymbol}`;
  next.kiteBuyOrderId = '';
  next.kiteSlOrderId = '';
  next.kiteNote = '';
  next.kiteHalt = false;
  // The fill is now, not on the confirm bar. Option candles that opened at or before this
  // minute include price action from before we bought — they must not stop us.
  if (atMin != null) {
    next.entryMin = atMin;
    next.lastBarMin = Math.max(next.lastBarMin, atMin);
  }
  markLive(next, prem, cfg);
  return next;
}

/** Re-derives today's loss count and cooldown from the fills, so a reload or an older saved state cannot reset them. */
export function restoreDayStops(book: LivePaperBookState, day: string): LivePaperBookState {
  const losers = book.fills.filter((f) => f.day === day && f.rs < 0);
  const lastLossMin = losers.reduce((m, f) => {
    const t = f.exitAt ? Date.parse(f.exitAt) : NaN;
    return Number.isFinite(t) ? Math.max(m, istMinutes(new Date(t))) : m;
  }, -1);
  return {
    ...book,
    lossesToday: Math.max(book.lossesToday || 0, losers.length),
    cooldownUntil: Math.max(book.cooldownUntil ?? -1, lastLossMin >= 0 ? lastLossMin + LIVE_PAPER_COOLDOWN_MIN : -1),
  };
}

export function emptySession(day: string, asOf = new Date().toISOString()): LivePaperSession {
  const books = ALL_PAPER_BOOKS.map((cfg) => emptyBook(cfg));
  return summarizePaper(books, {
    running: false,
    day,
    startedAt: null,
    asOf,
    source: 'idle',
    kiteFunds: null,
    kiteError: null,
  });
}

export function hhmm(min: number): string {
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
}

/** Wall-clock minutes between fill timestamps. Falls back to confirm-bar minutes. */
export function paperHoldMin(
  entryAt?: string | null,
  exitAt?: string | null,
  fallback?: number | null,
): number | null {
  if (entryAt && exitAt) {
    const ms = Date.parse(exitAt) - Date.parse(entryAt);
    if (Number.isFinite(ms)) return Math.max(0, Math.round(ms / 60_000));
  }
  return fallback ?? null;
}

export function istDay(d = new Date()): string {
  const ist = new Date(d.getTime() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

export function istMinutes(d = new Date()): number {
  const ist = new Date(d.getTime() + 330 * 60 * 1000);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

export function completedBars(bars: LiveAssumeBar[], day: string, nowMin: number, barMinutes = 5): LiveAssumeBar[] {
  return bars.filter((b) => b.day < day || (b.day === day && b.min + barMinutes <= nowMin));
}

/** Rupee P/L of one round trip after charges: exact Zerodha schedule for option buys, flat charge otherwise. */
export function netRs(cfg: LiveAssumeBookCfg, book: Pick<LivePaperBookState, 'lot'>, entry: number, exit: number, pts: number): number {
  const qty = book.lot || cfg.qty || cfg.rsPt;
  if (cfg.kind === 'eq') {
    const charges = equityMisRoundTripCharges(entry, Math.max(0, exit), qty);
    return Math.round((pts * qty - charges) * 10) / 10;
  }
  if (cfg.kind === 'fut') {
    const charges = futuresRoundTripCharges(entry, Math.max(0, exit), qty, venueForBook(cfg.under || cfg.id));
    return Math.round((pts * qty - charges) * 10) / 10;
  }
  if (!isOptionBuy(cfg)) return Math.round((pts * cfg.rsPt - LIVE_PAPER_CHARGE) * 10) / 10;
  const charges = optionRoundTripCharges(entry, Math.max(0, exit), qty, venueForBook(cfg.under || cfg.id));
  return Math.round((pts * qty - charges) * 10) / 10;
}

function markLive(book: LivePaperBookState, last: number | null, cfg: LiveAssumeBookCfg, underLast?: number | null): void {
  const mark = isOptionBuy(cfg) ? optionPremiumPx(last, underLast) ?? optionPremiumPx(book.last, underLast) : last;
  if (isOptionBuy(cfg)) {
    if (mark != null) book.last = mark;
  } else {
    book.last = mark ?? last;
  }
  if (book.side === 'flat' || book.entry == null) {
    book.livePts = 0;
    book.liveRs = 0;
    return;
  }
  const px = (isOptionBuy(cfg) ? mark : last) ?? book.entry;
  const pts = isOptionBuy(cfg) ? px - book.entry : (book.side === 'long' ? 1 : -1) * (px - book.entry);
  book.livePts = Math.round(pts * 10) / 10;
  book.liveRs = netRs(cfg, book, book.entry, px, pts);
  const peak = isOptionBuy(cfg) ? optionPremiumPx(px, underLast) : px;
  if (peak != null) {
    book.peakPx = book.peakPx == null ? peak : Math.max(book.peakPx, peak);
    book.troughPx = book.troughPx == null ? peak : Math.min(book.troughPx, peak);
  }
}

function closeAt(
  book: LivePaperBookState,
  cfg: LiveAssumeBookCfg,
  exitPx: number,
  reason: string,
  day: string,
  nowMin?: number,
  underLast?: number | null,
): void {
  if (book.side === 'flat' || book.entry == null) return;
  if (isOptionBuy(cfg) && optionPremiumPx(exitPx, underLast) == null) return;
  const pts = isOptionBuy(cfg)
    ? exitPx - book.entry
    : (book.side === 'long' ? 1 : -1) * (exitPx - book.entry);
  const rs = netRs(cfg, book, book.entry, exitPx, pts);
  const qty = book.lot || cfg.qty || cfg.rsPt;
  const charges = cfg.kind === 'eq'
    ? equityMisRoundTripCharges(book.entry, Math.max(0, exitPx), qty)
    : cfg.kind === 'fut'
      ? futuresRoundTripCharges(book.entry, Math.max(0, exitPx), qty, venueForBook(cfg.under || cfg.id))
      : isOptionBuy(cfg)
        ? optionRoundTripCharges(book.entry, Math.max(0, exitPx), qty, venueForBook(cfg.under || cfg.id))
        : LIVE_PAPER_CHARGE;
  const exitMark = isOptionBuy(cfg) ? optionPremiumPx(exitPx, underLast) ?? exitPx : exitPx;
  const peakMark = isOptionBuy(cfg) ? optionPremiumPx(book.peakPx, underLast) : book.peakPx;
  const troughMark = isOptionBuy(cfg) ? optionPremiumPx(book.troughPx, underLast) : book.troughPx;
  const hi = peakMark != null ? Math.max(peakMark, exitMark) : exitMark;
  const lo = troughMark != null ? Math.min(troughMark, exitMark) : exitMark;
  const mfePts = isOptionBuy(cfg) ? hi - book.entry : (book.side === 'long' ? 1 : -1) * (hi - book.entry);
  const maePts = isOptionBuy(cfg) ? lo - book.entry : (book.side === 'long' ? 1 : -1) * (lo - book.entry);
  book.fills.push({
    day,
    book: book.id,
    label: book.label,
    desk: book.desk || deskOf(book.id),
    under: book.under || underOf(book.id),
    side: book.side,
    entry: book.entry,
    exit: exitPx,
    sl: book.sl || 0,
    tp: book.tp || 0,
    pts: Math.round(pts * 10) / 10,
    rs,
    grade: paperFillGrade({ rs, reason }),
    charges: Math.round(charges * 10) / 10,
    reason,
    mode: book.mode,
    optionSymbol: book.optionSymbol,
    optionType: book.optionType,
    strike: book.strike,
    expiry: book.expiry,
    lot: book.lot,
    structure: book.structure,
    entryBid: book.entryBid ?? null,
    entryAsk: book.entryAsk ?? null,
    entryAt: book.entryAt,
    signal: book.signal ?? null,
    holdMin: book.entryMin != null
      ? Math.max(0, (nowMin ?? book.lastBarMin ?? 0) - book.entryMin)
      : undefined,
    gaugeMove: book.gauge?.move ?? null,
    gaugeNeed: book.gauge?.need ?? null,
    exitMin: book.lastBarMin,
    underEntry: book.last != null && book.optionSymbol ? null : book.last,
    maxPx: hi,
    minPx: lo,
    mfeRs: netRs(cfg, book, book.entry, isOptionBuy(cfg) || book.side === 'long' ? hi : lo, mfePts),
    maeRs: netRs(cfg, book, book.entry, isOptionBuy(cfg) || book.side === 'long' ? lo : hi, maePts),
  });
  book.closedRs = Math.round((book.closedRs + rs) * 10) / 10;
  book.fund = Math.round((LIVE_PAPER_CAPITAL + book.closedRs) * 10) / 10;
  book.side = 'flat';
  book.entry = null;
  book.sl = null;
  book.tp = null;
  book.scratch = null;
  book.livePts = 0;
  book.liveRs = 0;
  book.status = 'closed';
  book.reason = reason;
  book.pendingDir = 0;
  book.pendingSig = 0;
  book.pendingMode = '';
  book.optionSymbol = '';
  book.optionType = '';
  book.strike = null;
  book.expiry = '';
  book.lot = 0;
  book.optionToken = 0;
  book.entryBid = null;
  book.entryAsk = null;
  book.entryAt = '';
  book.entryMin = null;
  book.signal = null;
  book.peakPx = null;
  book.troughPx = null;
}

function hitExit(
  book: LivePaperBookState,
  high: number,
  low: number,
  close: number,
  cfg: LiveAssumeBookCfg,
  day: string,
  open: number = close,
  nowMin?: number,
  fillBid?: number | null,
  underLast?: number | null,
): boolean {
  if (book.side === 'flat' || book.entry == null || book.sl == null || book.tp == null || book.scratch == null) {
    return false;
  }
  if (isOptionBuy(cfg)) {
    const bidPx = optionPremiumPx(fillBid, underLast);
    const hi = optionPremiumPx(high, underLast);
    const lo = optionPremiumPx(low, underLast);
    if (bidPx == null && hi == null && lo == null) return false;
    const sl = optionCappedSl(cfg, book.entry, book.lot || cfg.qty || cfg.rsPt, book.sl);
    const scratch = Math.max(book.scratch, sl);
    const fill = (reason: 'sl' | 'scratch' | 'tp', px: number): boolean => {
      closeAt(book, cfg, px, reason, day, nowMin, underLast);
      return book.side === 'flat';
    };
    if (bidPx != null && bidPx <= sl) return fill('sl', sl);
    if (bidPx == null && lo != null && lo <= sl) return fill('sl', sl);
    if (bidPx != null && bidPx <= scratch) return fill('scratch', scratch);
    if (bidPx == null && lo != null && lo <= scratch) {
      return fill('scratch', scratch);
    }
    if (bidPx != null && bidPx >= book.tp) return fill('tp', bidPx);
    if (bidPx == null && hi != null && hi >= book.tp) return fill('tp', book.tp);
    return false;
  }
  const long = book.side === 'long';
  const hasBid = fillBid != null && fillBid > 0;
  if (long) {
    // Sell the stop at the live bid when we have one. A 1-min wick or candle open
    // sitting below the bid is not an executable fill (that printed as Nifty 159.8 vs bid 167.8).
    const throughSl = hasBid ? fillBid <= book.sl : low <= book.sl;
    if (throughSl) {
      closeAt(book, cfg, hasBid ? fillBid : Math.min(book.sl, open), 'sl', day, nowMin, underLast);
      return true;
    }
    const throughScratch = hasBid ? fillBid <= book.scratch : low <= book.scratch;
    if (throughScratch) {
      closeAt(book, cfg, hasBid ? fillBid : Math.min(book.scratch, open), 'scratch', day, nowMin, underLast);
      return true;
    }
    const throughTp = hasBid ? fillBid >= book.tp : high >= book.tp;
    if (throughTp) {
      closeAt(book, cfg, hasBid ? fillBid : book.tp, 'tp', day, nowMin, underLast);
      return true;
    }
    return false;
  }
  if (high >= book.sl) {
    closeAt(book, cfg, book.sl, 'sl', day, nowMin, underLast);
    return true;
  }
  if (high >= book.scratch) {
    closeAt(book, cfg, book.scratch, 'scratch', day, nowMin, underLast);
    return true;
  }
  if (low <= book.tp) {
    closeAt(book, cfg, book.tp, 'tp', day, nowMin, underLast);
    return true;
  }
  return false;
}

function canOpen(book: LivePaperBookState, cfg: LiveAssumeBookCfg, atMin: number, day: string): string | null {
  if (cfg.strategy === 'watch') return 'watch only: no tested edge';
  if (underOf(cfg.id) === 'crude' && LIVE_PAPER_CAPITAL < LIVE_ASSUME_CRUDE_MIN) return 'need ₹8,000 free for Crude';
  if (cfg.maxTradesPerDay != null || cfg.maxWinsPerDay != null || cfg.minDayNetRs != null) {
    const modes = new Set(Object.values(cfg.primary));
    const today = book.fills.filter((f) => f.day === day && modes.has(f.mode));
    const dayNet = today.reduce((s, f) => s + (f.rs || 0), 0);
    if (cfg.minDayNetRs != null && dayNet >= cfg.minDayNetRs) {
      return `banked ₹${cfg.minDayNetRs} today`;
    }
    if (cfg.maxWinsPerDay != null && today.filter((f) => f.rs > 0).length >= cfg.maxWinsPerDay) {
      return `banked ${cfg.maxWinsPerDay} wins today`;
    }
    if (cfg.maxTradesPerDay != null && today.length >= cfg.maxTradesPerDay) {
      return `max ${cfg.maxTradesPerDay} trade${cfg.maxTradesPerDay === 1 ? '' : 's'} today`;
    }
  }
  if (cfg.dayStops !== false) {
    if ((book.lossesToday || 0) >= LIVE_PAPER_MAX_LOSSES) return `day stop: ${LIVE_PAPER_MAX_LOSSES} losses`;
    if (book.cooldownUntil != null && atMin < book.cooldownUntil) return 'cooldown after loss';
  }
  if (book.fund <= 0) return 'fund empty';
  return null;
}

function openAt(
  book: LivePaperBookState,
  cfg: LiveAssumeBookCfg,
  dir: number,
  entry: number,
  mode: string,
  atMin: number,
  day: string,
): void {
  const block = canOpen(book, cfg, atMin, day);
  if (block) {
    book.reason = block;
    book.status = 'watching';
    book.pendingDir = 0;
    return;
  }
  const d = dir === 1 ? 1 : -1;
  book.side = d === 1 ? 'long' : 'short';
  book.entry = entry;
  if (cfg.kind === 'eq' || cfg.kind === 'fut') {
    const lot = cfg.kind === 'eq' ? ariseStockQty(entry) || 1 : cfg.qty || book.lot || 1;
    let stop = entry * (cfg.stopPct || 0.0015);
    let tgt = entry * (cfg.targetPct || 0.0025);
    if (cfg.stopRs != null && lot > 0) stop = cfg.stopRs / lot;
    if (cfg.targetRs != null && lot > 0) {
      tgt = cfg.targetRs / lot;
      if (cfg.kind === 'eq' && entry > 0) {
        for (let i = 0; i < 3; i++) {
          const charges = equityMisRoundTripCharges(entry, Math.max(0, entry + d * tgt), lot);
          tgt = (cfg.targetRs + charges) / lot;
        }
      }
    }
    book.sl = Math.round((entry - d * stop) * 100) / 100;
    book.tp = Math.round((entry + d * tgt) * 100) / 100;
    book.scratch = book.sl;
    book.lot = lot;
  } else if (isOptionBuy(cfg)) {
    book.sl = Math.max(0.05, entry - cfg.sl);
    book.tp = entry + cfg.tp;
    book.scratch = book.sl;
  } else {
    book.sl = entry - d * cfg.sl;
    book.tp = entry + d * cfg.tp;
    book.scratch = entry - d * cfg.scratch;
  }
  book.mode = mode;
  book.status = 'open';
  book.reason = 'open';
  book.entryMin = atMin + (cfg.barMinutes ?? 5);
  book.pendingDir = 0;
  book.pendingSig = 0;
  book.pendingMode = '';
  book.peakPx = entry;
  book.troughPx = entry;
}

function pickSignal(bars: LiveAssumeBar[], i: number, cfg: LiveAssumeBookCfg, structure: string): { dir: number; mode: string } {
  const primary = cfg.primary[structure];
  if (primary) {
    const dir = bookSignal(primary, bars, i, cfg);
    if (dir) return { dir, mode: primary };
  }
  for (const alt of cfg.backup[structure] || []) {
    const dir = bookSignal(alt, bars, i, cfg);
    if (dir) return { dir, mode: alt };
  }
  return { dir: 0, mode: primary || 'stand' };
}

export function tickBook(
  book: LivePaperBookState,
  cfg: LiveAssumeBookCfg,
  bars: LiveAssumeBar[],
  last: number | null,
  day: string,
  nowMin: number,
  instrument: string,
  optionBars: LiveAssumeBar[] = [],
  exec: {
    bid?: number | null;
    ask?: number | null;
    blockOpen?: string | null;
    evolve?: PaperEvolveFlags;
  } = {},
): LivePaperBookState {
  const next: LivePaperBookState = {
    ...book,
    fills: [...book.fills],
    instrument: instrument || book.instrument,
    // Persist keeps yesterday's Start name; cfg is the method that actually ticks.
    label: cfg.label || book.label,
  };
  const done = completedBars(bars, day, nowMin, cfg.barMinutes ?? 5);
  const underLast = [...done].reverse().find((b) => b.day === day)?.close ?? null;
  const optBid = optionPremiumPx(exec.bid, underLast);
  const optAsk = optionPremiumPx(exec.ask, underLast);
  const optLast = isOptionBuy(cfg) ? optionPremiumPx(last, underLast) ?? optionPremiumPx(next.last, underLast) : last;
  if (cfg.strategy === 'momentum' && done.length) {
    const g = done[done.length - 1].day === day ? momentumGauge(done, done.length - 1) : null;
    next.gauge = g
      ? {
          move: Math.round(g.move * 10) / 10,
          need: Math.round(((cfg.momK ?? 1.5) / 1.5) * g.need * 10) / 10,
          barMin: done[done.length - 1].min,
          sessionBars: g.sessionBars,
        }
      : null;
  }
  if (nowMin >= cfg.orE) {
    const st = morningStructure(done, day, cfg.orS, cfg.orE, cfg.quietW);
    if (st !== 'stand' || next.structure === 'wait' || !next.structure) next.structure = st;
  }
  if (exec.blockOpen && next.side === 'flat' && next.pendingDir) {
    next.pendingDir = 0;
    next.pendingSig = 0;
    next.pendingMode = '';
    next.status = 'watching';
    next.reason = exec.blockOpen;
  }

  const fillsBefore = next.fills.length;
  const barMin = cfg.barMinutes ?? 5;
  const sellPx = isOptionBuy(cfg) ? (optBid ?? optLast) : last;
  if (next.side === 'long' || next.side === 'short') {
    if (isOptionBuy(cfg) && next.entry != null && next.sl != null) {
      const capped = optionCappedSl(cfg, next.entry, next.lot || cfg.qty || cfg.rsPt, next.sl);
      if (capped > next.sl) {
        next.sl = capped;
        if (next.scratch != null && next.scratch < capped) next.scratch = capped;
      }
    }
    // SL / TP / scratch are premium levels. Index bars (e.g. 76,500) must never be tested against them.
    const exitBars = isOptionBuy(cfg) ? completedBars(optionBars, day, nowMin, barMin) : done;
    for (const bar of exitBars) {
      if (bar.day !== day || bar.min <= next.lastBarMin) continue;
      // The option minute we bought in still contains prints from before the fill.
      if (isOptionBuy(cfg) && next.entryMin != null && bar.min <= next.entryMin) {
        next.lastBarMin = bar.min;
        continue;
      }
      const lagged = isOptionBuy(cfg) && bar.min + barMin < nowMin;
      const barBid =
        lagged && exec.evolve?.barCatchupIgnoresLiveBid ? null : exec.bid;
      if (hitExit(next, bar.high, bar.low, bar.close, cfg, day, bar.open, nowMin, barBid, underLast)) {
        next.lastBarMin = bar.min;
        break;
      }
      next.lastBarMin = bar.min;
    }
    if ((next.side === 'long' || next.side === 'short') && nowMin >= cfg.flat && last != null) {
      closeAt(next, cfg, sellPx ?? last, 'eod', day, nowMin, underLast);
    }
    if (
      (next.side === 'long' || next.side === 'short') &&
      cfg.holdBars != null &&
      next.entryMin != null &&
      nowMin >= next.entryMin + cfg.holdBars * barMin &&
      last != null
    ) {
      closeAt(next, cfg, sellPx ?? last, 'time', day, nowMin, underLast);
    }
    // Option books follow completed candles after the fill. A last-price check on the next
    // 8s tick would stop on the same bar's earlier low or a stale last sitting below the live bid.
    // A live bid already through SL/TP must not wait for the 2-min tooSoon window (23 Nov −₹1k+).
    const tickExitPx = sellPx ?? last;
    const tooSoon =
      isOptionBuy(cfg) && next.entryMin != null && nowMin <= next.entryMin + barMin;
    const bid = optBid;
    const bidThrough =
      (exec.evolve?.bidThroughTick !== false) &&
      isOptionBuy(cfg) &&
      bid != null &&
      ((next.sl != null && bid <= next.sl) ||
        (next.scratch != null && bid <= next.scratch) ||
        (next.tp != null && bid >= next.tp));
    const barsHandleExit = isOptionBuy(cfg) && optionBars.length > 0 && !bidThrough;
    if (
      (next.side === 'long' || next.side === 'short') &&
      tickExitPx != null &&
      (!tooSoon || bidThrough) &&
      !barsHandleExit
    ) {
      hitExit(next, tickExitPx, tickExitPx, tickExitPx, cfg, day, tickExitPx, nowMin, bid, underLast);
    }
  }

  const closedNow = next.fills.slice(fillsBefore);
  if (closedNow.length) {
    const losses = closedNow.filter((f) => f.rs < 0).length;
    if (losses) {
      next.lossesToday = (next.lossesToday || 0) + losses;
      next.cooldownUntil = nowMin + LIVE_PAPER_COOLDOWN_MIN;
    }
    // A close must not re-open on the same tick at a stale bar open; skip the bars already seen.
    const today = done.filter((b) => b.day === day);
    if (today.length) next.lastBarMin = Math.max(next.lastBarMin, today[today.length - 1].min);
  }

  if (next.side === 'flat' && !closedNow.length) {
    const barMin = cfg.barMinutes ?? 5;
    if (next.lastBarMin < 0) next.lastBarMin = nowMin - LIVE_PAPER_MAX_SIGNAL_AGE_MIN - 1;
    for (let i = 0; i < done.length; i++) {
      const bar = done[i];
      if (bar.day !== day || bar.min <= next.lastBarMin) continue;
      next.lastBarMin = bar.min;
      const stale = nowMin - (bar.min + barMin) > LIVE_PAPER_MAX_SIGNAL_AGE_MIN;
      if (next.pendingDir) {
        if (nowMin >= cfg.flat || stale) {
          next.pendingDir = 0;
          next.pendingSig = 0;
          next.pendingMode = '';
          next.status = 'watching';
          next.reason = nowMin >= cfg.flat
            ? 'session closed'
            : `missed confirm at ${hhmm(bar.min)} (desk was not checking)`;
          continue;
        }
        if (exec.blockOpen) {
          next.pendingDir = 0;
          next.pendingSig = 0;
          next.pendingMode = '';
          next.status = 'watching';
          next.reason = exec.blockOpen;
          continue;
        }
        const ok =
          next.pendingDir === 1
            ? bar.close > bar.open && bar.close > next.pendingSig
            : bar.close < bar.open && bar.close < next.pendingSig;
        if (ok) {
          openAt(next, cfg, next.pendingDir, isOptionBuy(cfg) ? optAsk ?? optLast ?? bar.open : bar.open, next.pendingMode || next.mode, bar.min, day);
        } else {
          next.pendingDir = 0;
          next.pendingSig = 0;
          next.status = 'watching';
          next.reason = 'confirm failed';
        }
        if (next.side !== 'flat') break;
        continue;
      }
      if (bar.min < cfg.entryS || bar.min > cfg.flat - 30) continue;
      if (nowMin >= cfg.flat) {
        next.reason = 'session closed';
        continue;
      }
      const st = next.structure === 'wait' ? 'stand' : next.structure;
      const hit = pickSignal(done, i, cfg, st);
      if (!hit.dir) continue;
      if (cfg.onlyDir && hit.dir !== cfg.onlyDir) continue;
      if (stale) {
        next.reason = `missed ${hit.dir === 1 ? 'up' : 'down'} signal at ${hhmm(bar.min + 5)} (desk was not checking)`;
        continue;
      }
      if (cfg.skipStructures?.includes(st)) {
        next.reason = `skipped: ${st} morning`;
        continue;
      }
      const blocked = canOpen(next, cfg, bar.min, day) || exec.blockOpen || null;
      if (blocked) {
        next.reason = blocked;
        continue;
      }
      const mix = mixGate(done, i, cfg, hit, st);
      if (!mix.ok) {
        next.reason = mix.reason;
        continue;
      }
      const gapMin = cfg.minGapMin ?? (cfg.minGapBars != null ? cfg.minGapBars * barMin : null);
      if (gapMin != null) {
        if (next.lastSignalMin != null && next.lastSignalMin >= 0 && bar.min - next.lastSignalMin <= gapMin) continue;
        next.lastSignalMin = bar.min;
      }
      if (cfg.noConfirm) {
        next.mode = hit.mode;
        openAt(next, cfg, hit.dir, isOptionBuy(cfg) ? optAsk ?? optLast ?? bar.close : bar.close, hit.mode, bar.min, day);
        if (next.side !== 'flat') break;
        continue;
      }
      next.pendingDir = hit.dir;
      next.pendingSig = bar.close;
      next.pendingMode = hit.mode;
      next.mode = hit.mode;
      next.status = 'pending';
      next.reason = `confirm ${hit.mode}`;
    }
  }

  markLive(next, next.side !== 'flat' && isOptionBuy(cfg) && sellPx != null ? sellPx : optLast ?? last, cfg, underLast);
  next.capitalUsed = capitalUsedOf(cfg, next);
  return next;
}

export function summarizePaper(
  books: LivePaperBookState[],
  extra: Pick<
    LivePaperSession,
    'running' | 'day' | 'startedAt' | 'asOf' | 'source' | 'kiteFunds' | 'kiteError' | 'evolve' | 'hunt'
  > & { liveOrders?: boolean },
): LivePaperSession {
  const liveRs = Math.round(books.reduce((s, b) => s + (b.side === 'flat' ? 0 : b.liveRs), 0) * 10) / 10;
  const closedRs = Math.round(books.reduce((s, b) => s + b.closedRs, 0) * 10) / 10;
  const fundsLine = extra.kiteFunds
    ? `Kite equity ₹${extra.kiteFunds.equityCash.toLocaleString('en-IN')} · commodity ₹${extra.kiteFunds.commodityCash.toLocaleString('en-IN')}. `
    : '';
  const live = !!extra.liveOrders;
  return {
    assumed: true,
    liveOrders: live,
    guaranteed: false,
    armedOnCrudeBest: false,
    running: extra.running,
    day: extra.day,
    startedAt: extra.startedAt,
    asOf: extra.asOf,
    source: extra.source,
    kiteFunds: extra.kiteFunds,
    kiteError: extra.kiteError,
    books,
    liveRs,
    closedRs,
    evolve: extra.evolve || emptyEvolve(),
    hunt: extra.hunt,
    honest: live
      ? `Paper always records. LIVE Kite also sends a 1 lot MARKET buy and a resting SL on ticked books. A Kite reject does not drop the paper fill. Motto: buy CE/PE. ` +
        `${fundsLine}${PAPER_TEST_HONEST}`
      : `Paper always records, Live on or off. No Kite order until Live Kite is selected and a book is ticked. Each book takes 1 lot at the live ask and shows that cash. ` +
        `Motto: buy CE/PE. SL, target, and live P/L come from the option. ` +
        `${fundsLine}${PAPER_TEST_HONEST}`,
  };
}

export function allClosedFills(books: LivePaperBookState[]): LivePaperFill[] {
  return books.flatMap((b) => b.fills);
}

export function booksFundEnd(books: LivePaperBookState[]): number {
  return Math.round(books.reduce((s, b) => s + b.fund, 0) * 10) / 10;
}

/** One night-research dump: every closed fill plus desk totals. Copy from Closed today. */
export function nightLog(session: LivePaperSession) {
  const fills = allClosedFills(session.books);
  const desks = PAPER_DESKS.map((d) => {
    const books = session.books.filter((b) => (b.desk || deskOf(b.id)) === d.id);
    const rows = fills.filter((f) => (f.desk || deskOf(f.book)) === d.id);
    const wins = rows.filter((f) => f.rs > 0);
    const losses = rows.filter((f) => f.rs < 0);
    const closedRs = Math.round(books.reduce((s, b) => s + b.closedRs, 0) * 10) / 10;
    return {
      desk: d.id,
      label: d.label,
      rule: d.rule,
      trades: rows.length,
      wins: wins.length,
      losses: losses.length,
      closedRs,
      liveRs: Math.round(books.reduce((s, b) => s + (b.side === 'flat' ? 0 : b.liveRs), 0) * 10) / 10,
      avgRs: rows.length ? Math.round((rows.reduce((s, f) => s + f.rs, 0) / rows.length) * 10) / 10 : 0,
      maxLoss: rows.length ? Math.min(...rows.map((f) => f.rs)) : 0,
      maxWin: rows.length ? Math.max(...rows.map((f) => f.rs)) : 0,
    };
  });
  const mapped = fills.map((f) => ({
    desk: f.desk || deskOf(f.book),
    under: f.under || underOf(f.book),
    book: f.book,
    label: f.label,
    contract: optionPickLabel({ id: f.book, optionType: f.optionType, strike: f.strike, expiry: f.expiry, optionSymbol: f.optionSymbol }),
    optionSymbol: f.optionSymbol || '',
    optionType: f.optionType || '',
    strike: f.strike ?? null,
    expiry: f.expiry || '',
    lot: f.lot || 0,
    side: f.side,
    mode: f.mode,
    structure: f.structure || '',
    entry: f.entry,
    exit: f.exit,
    sl: f.sl,
    tp: f.tp,
    pts: f.pts,
    rs: f.rs,
    grade: f.grade || paperFillGrade(f),
    charges: f.charges ?? null,
    reason: f.reason,
    entryAt: f.entryAt || '',
    exitAt: f.exitAt || '',
    holdMin: paperHoldMin(f.entryAt, f.exitAt, f.holdMin),
    gaugeMove: f.gaugeMove ?? null,
    gaugeNeed: f.gaugeNeed ?? null,
    entryBid: f.entryBid ?? null,
    entryAsk: f.entryAsk ?? null,
    exitBid: f.exitBid ?? null,
    exitAsk: f.exitAsk ?? null,
    maxPx: f.maxPx ?? null,
    minPx: f.minPx ?? null,
    mfeRs: f.mfeRs ?? null,
    maeRs: f.maeRs ?? null,
  }));
  return {
    day: session.day,
    asOf: session.asOf,
    closedRs: session.closedRs,
    liveRs: session.liveRs,
    desks,
    fills: mapped,
    evolve: session.evolve || emptyEvolve(),
    hunt: session.hunt
      ? {
          trades: session.hunt.trades,
          profitable: [...session.hunt.stats]
            .filter((s) => s.closedRs > 0 && s.trades > 0)
            .sort((a, b) => b.closedRs - a.closedRs)
            .slice(0, 20),
        }
      : null,
    review: reviewEvolvingDesk(
      { day: session.day, closedRs: session.closedRs, fills: mapped },
      session.evolve || emptyEvolve(),
    ),
  };
}

export function nightLogJson(session: LivePaperSession): string {
  return JSON.stringify(nightLog(session), null, 2);
}
