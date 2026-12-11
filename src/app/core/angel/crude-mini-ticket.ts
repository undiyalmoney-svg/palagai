import { optionChargeBreakdown } from '../paper-desk/option-charges.util';
import { AngelLiveFill, AngelLiveMoney } from './angel-live-api.service';

/** Crude Mini CE/PE. 1 lot = 10 units. Angel One ₹20 per executed order. */
export const OPTION_LOT = 10;
export const TYPICAL_PREM = 150;
export const TP_PTS = 25;
export const SCRATCH_PTS = 10;
export const SL_PTS = 20;

export function lotsOf(raw: number | null | undefined): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(20, Math.floor(n));
}

export function qtyOf(lots: number | null | undefined): number {
  return lotsOf(lots) * OPTION_LOT;
}

export function signedRs(n: number): string {
  const v = Math.round(n);
  if (v > 0) return `+₹${v.toLocaleString('en-IN')}`;
  if (v < 0) return `−₹${Math.abs(v).toLocaleString('en-IN')}`;
  return '₹0';
}

export function rupee(n: number): string {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function miniCharges(buyPrem: number, sellPrem: number, lots: number | null | undefined) {
  const n = lotsOf(lots);
  const qty = qtyOf(n);
  const buy = Number(buyPrem);
  const sell = Number(sellPrem);
  const b = optionChargeBreakdown(buy > 0 ? buy : TYPICAL_PREM, sell >= 0 ? sell : TYPICAL_PREM, qty, 'MCX');
  const gross = (sell - buy) * qty;
  return {
    lots: n,
    qty,
    brokerage: b.brokerage,
    gst: b.gst,
    ctt: b.sttCtt,
    mcx: b.exchangeTxn,
    stamp: b.stamp,
    total: b.total,
    gross,
    net: gross - b.total,
  };
}

function fee(n: number): string {
  return `₹${n.toFixed(2)}`;
}

export function chargesLine(c: ReturnType<typeof miniCharges>): string {
  return (
    `Angel ₹${Math.round(c.brokerage)} (₹20 buy + ₹20 sell) · GST ${fee(c.gst)} · ` +
    `CTT ${fee(c.ctt)} · MCX ${fee(c.mcx)} · stamp ${fee(c.stamp)} · total ${fee(c.total)}`
  );
}

export function ticketNow(money: AngelLiveMoney | null): {
  badge: string;
  tone: string;
  trade: string;
  pnl: string;
  charges: string;
} {
  const fill = money?.fills?.[0];
  const last = money?.lastExit;
  const lots = lotsOf(fill?.qty || last?.qty || money?.lots);
  if (fill && Number(fill.entry) > 0) {
    return openTicket(fill, lots);
  }
  if (last && Number.isFinite(Number(last.pts))) {
    return closedTicket(last, lots);
  }
  return planTicket(lots);
}

function planTicket(lots: number) {
  const entry = TYPICAL_PREM;
  const tp = miniCharges(entry, entry + TP_PTS, lots);
  const scratch = miniCharges(entry, entry - SCRATCH_PTS, lots);
  const sl = miniCharges(entry, entry - SL_PTS, lots);
  const phrase = lots === 1 ? '1 lot CE/PE' : `${lots} lots CE/PE`;
  return {
    badge: 'Plan',
    tone: 'info' as const,
    trade: `BUY ${phrase} · qty ${qtyOf(lots)} · Angel MIS · not the future`,
    pnl:
      `TP ${signedRs(tp.gross)} → ${signedRs(tp.net)} after charges · ` +
      `scratch ${signedRs(scratch.gross)} → ${signedRs(scratch.net)} · ` +
      `SL ${signedRs(sl.gross)} → ${signedRs(sl.net)}`,
    charges: chargesLine(tp),
  };
}

function openTicket(fill: AngelLiveFill, lots: number) {
  const entry = Number(fill.entry);
  const tpPx = Number(fill.target) > 0 ? Number(fill.target) : entry + TP_PTS;
  const scratchPx = Math.max(1, entry - SCRATCH_PTS);
  const slPx = Math.max(1, Number(fill.stop) > 0 ? Number(fill.stop) : entry - SL_PTS);
  const tp = miniCharges(entry, tpPx, lots);
  const scratch = miniCharges(entry, scratchPx, lots);
  const sl = miniCharges(entry, slPx, lots);
  const name = fill.instrument || lotWord(lots);
  return {
    badge: 'Open',
    tone: 'down' as const,
    trade: `BUY ${name} ×${lots} · qty ${qtyOf(lots)} @ ${rupee(entry)} · Angel MIS`,
    pnl:
      `Open · TP ${signedRs(tp.net)} after charges · ` +
      `scratch ${signedRs(scratch.net)} · SL ${signedRs(sl.net)}`,
    charges: chargesLine(tp),
  };
}

function closedTicket(
  last: NonNullable<AngelLiveMoney['lastExit']>,
  lots: number,
) {
  const pts = Number(last.pts);
  const entry =
    Number(last.entry) > 0 ? Number(last.entry) : TYPICAL_PREM;
  const exit =
    Number(last.exit) > 0 ? Number(last.exit) : Math.max(1, entry + pts);
  const c = miniCharges(entry, exit, lotsOf(last.qty || lots));
  const name = last.instrument || lotWord(c.lots);
  const reason = String(last.reason || 'flat');
  return {
    badge: reason === 'SCRATCH' ? 'Scratch' : reason === 'TARGET' ? 'TP' : reason === 'EOD' ? 'EOD' : reason === 'SL' ? 'SL' : 'Out',
    tone: c.net < 0 ? ('down' as const) : ('info' as const),
    trade: `${name} ×${c.lots} · qty ${c.qty} · ${reason} · buy ${rupee(entry)} · sell ${rupee(exit)}`,
    pnl: `${signedRs(c.gross)} gross · ${signedRs(c.net)} after Angel charges`,
    charges: chargesLine(c),
  };
}

function lotWord(lots: number): string {
  return lots === 1 ? '1 lot' : `${lots} lots`;
}
