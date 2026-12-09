import { describe, expect, it } from 'vitest';
import { OPEN5_ZONE_PCT, bookSignal, first5MinClose, momentumGauge, momentumSignal } from './live-assume.engine';
import { optionRoundTripCharges } from './option-charges.util';
import {
  LIVE_PAPER_BOOKS,
  LIVE_TAKE_LINE,
  LIVE_TAKE_METHOD,
  LIVE_TAKE_UNDERS,
  LIVE_PAPER_CAPITAL,
  LIVE_PAPER_BANK_RS,
  LIVE_PAPER_MAX_STOP_RS,
  LIVE_PAPER_STOP_RS,
  LIVE_PAPER_TARGET_RS,
  LIVE_PAPER_CRUDE_MOM_K,
  LIVE_PAPER_COOLDOWN_MIN,
  PAPER_TEST_HONEST,
  PAPER_SCALP_BOOKS,
  bindOptionFill,
  optionCappedSl,
  indexDeskBlockReason,
  netRs,
  nightLog,
  paperHoldMin,
  optionRangePts,
  optionStopPts,
  paperTickOrder,
  restoreDayStops,
  booksFundEnd,
  emptyBook,
  emptySession,
  optionPickLabel,
  paperFillGrade,
  summarizePaper,
  tickBook,
} from './live-paper.engine';

describe('Live paper desk', () => {
  it('isolates ₹14,000 and never claims a live order or guarantee', () => {
    const snap = emptySession('2026-11-02');
    expect(snap.liveOrders).toBe(false);
    expect(snap.guaranteed).toBe(false);
    expect(snap.armedOnCrudeBest).toBe(false);
    expect(snap.assumed).toBe(true);
    expect(snap.books).toHaveLength(9);
    expect(new Set(snap.books.map((b) => b.under))).toEqual(
      new Set(['crude', 'nifty', 'bank', 'sensex', 'hdfcbank', 'reliance', 'icicibank', 'infy', 'tcs']),
    );
    expect(new Set(snap.books.map((b) => b.desk))).toEqual(new Set(['momentum']));
    expect(snap.books.every((b) => b.fund === LIVE_PAPER_CAPITAL)).toBe(true);
    expect(booksFundEnd(snap.books)).toBe(126_000);
    expect(snap.honest).toMatch(/Paper always records/);
    expect(snap.honest).toMatch(/No Kite order/i);
    expect(snap.honest).toMatch(/buy CE\/PE/);
    expect(LIVE_PAPER_BOOKS).toHaveLength(9);
    expect(LIVE_PAPER_BOOKS.filter((b) => b.buyOption)).toHaveLength(4);
    expect(LIVE_PAPER_BOOKS.filter((b) => b.kind === 'eq')).toHaveLength(5);
    expect(LIVE_PAPER_BOOKS.filter((b) => b.buyOption).map((b) => b.product).join(' ')).toMatch(/CE\/PE/);
    const live = summarizePaper(snap.books, {
      running: true,
      day: snap.day,
      startedAt: snap.startedAt,
      asOf: snap.asOf,
      source: 'kite',
      kiteFunds: null,
      kiteError: null,
      liveOrders: true,
    });
    expect(live.honest).toMatch(/Paper always records/);
    expect(live.honest).toMatch(/Kite reject does not drop the paper fill/);
    expect(live.liveOrders).toBe(true);
  });

  const mcx = (buy: number, sell: number, qty = 10) =>
    Math.round(((sell - buy) * qty - optionRoundTripCharges(buy, sell, qty, 'MCX')) * 10) / 10;

  it('marks live P/L and banks a target after exact charges', () => {
    const cfg = LIVE_PAPER_BOOKS[0];
    const book = emptyBook(cfg);
    book.side = 'long';
    book.entry = 100;
    book.sl = 80;
    book.tp = 125;
    book.scratch = 90;
    book.status = 'open';
    const live = tickBook(book, cfg, [], 110, '2026-11-02', 12 * 60, 'CRUDEOILM');
    expect(live.side).toBe('long');
    expect(live.liveRs).toBe(mcx(100, 110));
    expect(live.liveRs).toBeLessThan(100 - 40);
    const done = tickBook(book, cfg, [], 125, '2026-11-02', 12 * 60, 'CRUDEOILM');
    expect(done.side).toBe('flat');
    expect(done.reason).toBe('tp');
    expect(done.closedRs).toBe(mcx(100, 125));
    expect(done.fund).toBe(Math.round((14_000 + mcx(100, 125)) * 10) / 10);
    expect(done.fills[0].sl).toBe(80);
    expect(done.fills[0].tp).toBe(125);
    expect(done.fills[0].grade).toBe('A');
  });

  it('grades A for a ₹370 bank, B for a smaller win, C scratch, D a small loss, F a stop', () => {
    expect(paperFillGrade({ rs: 370, reason: 'tp' })).toBe('A');
    expect(paperFillGrade({ rs: 224.6, reason: 'time' })).toBe('B');
    expect(paperFillGrade({ rs: 0, reason: 'scratch' })).toBe('C');
    expect(paperFillGrade({ rs: -80, reason: 'time' })).toBe('D');
    expect(paperFillGrade({ rs: -370, reason: 'sl' })).toBe('F');
    expect(paperFillGrade({ rs: 400, reason: 'time' })).toBe('A');
  });

  it('shows a stop as a closed loss, checking the stop before any scratch', () => {
    const cfg = LIVE_PAPER_BOOKS[0];
    const book = emptyBook(cfg);
    book.side = 'long';
    book.entry = 100;
    book.sl = 80;
    book.tp = 125;
    book.scratch = 90;
    book.status = 'open';
    const done = tickBook(book, cfg, [], 80, '2026-11-02', 12 * 60, 'CRUDEOILM');
    expect(done.reason).toBe('sl');
    expect(done.fills[0].grade).toBe('F');
    expect(done.fills[0].exit).toBe(80);
    expect(done.closedRs).toBe(mcx(100, 80));
    expect(done.side).toBe('flat');
  });

  it('treats a short-underlying PE as a long premium — up is profit', () => {
    const cfg = LIVE_PAPER_BOOKS[0];
    const book = emptyBook(cfg);
    book.side = 'short';
    book.entry = 150;
    book.sl = 130;
    book.tp = 175;
    book.scratch = 140;
    book.status = 'open';
    book.optionType = 'PE';
    const live = tickBook(book, cfg, [], 160, '2026-11-02', 12 * 60, 'CRUDEOILM26NOV5300PE');
    expect(live.liveRs).toBe(mcx(150, 160));
    const done = tickBook(book, cfg, [], 175, '2026-11-02', 12 * 60, 'CRUDEOILM26NOV5300PE');
    expect(done.reason).toBe('tp');
    expect(done.closedRs).toBe(mcx(150, 175));
  });

  const crudePick = () => ({
      instrument: {
        instrumentToken: 9,
        exchangeToken: 0,
        tradingSymbol: 'CRUDEOILM26NOV5500CE',
        name: 'CRUDEOILM',
        exchange: 'MCX',
        segment: 'MCX-OPT',
        instrumentType: 'CE',
        expiry: '2026-11-17',
        strike: 5500,
        tickSize: 0.05,
        lotSize: 10,
        lastPrice: 150,
      },
      source: 'chain',
      side: 'CE',
      strike: 5500,
      expiry: '2026-11-17',
      lotSize: 10,
      lastPrice: 150,
      openCostRs: 1500,
      fitsBudget: true,
    });

  it('binds a cheap CE fill onto premium SL/TP: target 2× stop, no separate scratch', () => {
    const cfg = { ...LIVE_PAPER_BOOKS[0], stopPct: undefined, targetPct: undefined, stopRs: undefined, targetRs: undefined };
    const book = emptyBook(cfg);
    book.side = 'long';
    book.entry = 5400;
    book.status = 'open';
    const bound = bindOptionFill(book, cfg, 150, crudePick() as never);
    expect(bound.entry).toBe(150);
    expect(bound.sl).toBe(130);
    expect(bound.tp).toBe(190);
    expect(bound.scratch).toBe(bound.sl);
    expect(bound.optionType).toBe('CE');
    expect(bound.instrument).toBe('CRUDEOILM26NOV5500CE');
    expect(bound.kiteHalt).toBe(false);
    expect(bound.kiteBuyOrderId).toBe('');
  });

  it('clears a previous Kite buy id so the next paper fill may send one BUY', () => {
    const cfg = LIVE_PAPER_BOOKS[0];
    const book = emptyBook(cfg);
    book.side = 'long';
    book.status = 'open';
    book.kiteHalt = true;
    book.kiteBuyOrderId = '99';
    book.kiteNote = 'Kite buy 99';
    const bound = bindOptionFill(book, cfg, 150, crudePick() as never);
    expect(bound.kiteHalt).toBe(false);
    expect(bound.kiteBuyOrderId).toBe('');
    expect(bound.kiteNote).toBe('');
  });

  it('widens the stop to 1.5× the option 5-min range and keeps target at 2× stop', () => {
    const cfg = {
      ...LIVE_PAPER_BOOKS[0],
      stopPct: undefined,
      targetPct: undefined,
      stopRs: undefined,
      targetRs: undefined,
      maxStopRs: undefined,
    };
    const bars = [10, 30, 20, 20, 25].map((r, k) => ({ day: '2026-11-04', min: 600 + 5 * k, open: 100, high: 100 + r, low: 100, close: 100 }));
    expect(optionRangePts(bars)).toBe(20);
    expect(optionRangePts(bars.slice(0, 2))).toBeNull();
    expect(optionStopPts(cfg, 20)).toEqual({ sl: 30, tp: 60 });
    expect(optionStopPts(cfg, 4)).toEqual({ sl: cfg.sl, tp: Math.max(cfg.tp, 2 * cfg.sl) });
    const book = emptyBook(cfg);
    book.side = 'long';
    book.status = 'open';
    const bound = bindOptionFill(book, cfg, 150, crudePick() as never, 20);
    expect(bound.sl).toBe(120);
    expect(bound.tp).toBe(210);
  });

  it('counts a losing close, starts a 60-min cooldown and does not re-open on the same tick', () => {
    const cfg = LIVE_PAPER_BOOKS[0];
    const book = emptyBook(cfg);
    book.side = 'long';
    book.entry = 100;
    book.sl = 80;
    book.tp = 125;
    book.scratch = 80;
    book.status = 'open';
    book.lastBarMin = 11 * 60;
    const bars = [
      { day: '2026-11-04', min: 11 * 60 + 5, open: 5400, high: 5420, low: 5395, close: 5418 },
      { day: '2026-11-04', min: 11 * 60 + 10, open: 5418, high: 5440, low: 5415, close: 5438 },
    ];
    const done = tickBook({ ...book, pendingDir: 0 }, cfg, bars, 79, '2026-11-04', 11 * 60 + 20, 'CRUDEOILM');
    expect(done.side).toBe('flat');
    expect(done.lossesToday).toBe(1);
    expect(done.cooldownUntil).toBe(11 * 60 + 20 + LIVE_PAPER_COOLDOWN_MIN);
    expect(done.lastBarMin).toBe(11 * 60 + 10);
    expect(done.fills).toHaveLength(1);
  });

  it('blocks a confirmed entry during cooldown and after two losses', () => {
    const cfg = { ...LIVE_PAPER_BOOKS[0], strategy: 'rules' as const, noConfirm: false, dayStops: true };
    const bars = [{ day: '2026-11-04', min: 12 * 60, open: 5400, high: 5420, low: 5395, close: 5418 }];
    const pending = () => {
      const b = emptyBook(cfg);
      b.pendingDir = 1;
      b.pendingSig = 5410;
      b.pendingMode = 'pdhl';
      b.lastBarMin = 11 * 60 + 55;
      return b;
    };
    const cooling = tickBook({ ...pending(), cooldownUntil: 12 * 60 + 30 }, cfg, bars, 5418, '2026-11-04', 12 * 60 + 6, 'CRUDEOILM');
    expect(cooling.side).toBe('flat');
    expect(cooling.reason).toBe('cooldown after loss');
    const stopped = tickBook({ ...pending(), lossesToday: 2 }, cfg, bars, 5418, '2026-11-04', 12 * 60 + 6, 'CRUDEOILM');
    expect(stopped.side).toBe('flat');
    expect(stopped.reason).toMatch(/day stop/);
    const free = tickBook({ ...pending(), cooldownUntil: 11 * 60 }, cfg, bars, 5418, '2026-11-04', 12 * 60 + 6, 'CRUDEOILM');
    expect(free.side).toBe('long');
  });

  it('fires pdhl only on the bar that crosses the previous-day high', () => {
    const cfg = { ...LIVE_PAPER_BOOKS[0], pdMax: 1e9 };
    const bars = [
      { day: '2026-11-03', min: 600, open: 100, high: 110, low: 95, close: 105 },
      { day: '2026-11-04', min: 600, open: 106, high: 109, low: 105, close: 108 },
      { day: '2026-11-04', min: 605, open: 108, high: 113, low: 107, close: 112 },
      { day: '2026-11-04', min: 610, open: 112, high: 116, low: 111, close: 115 },
    ];
    expect(bookSignal('pdhl', bars, 2, cfg)).toBe(1);
    expect(bookSignal('pdhl', bars, 3, cfg)).toBe(0);
    expect(bookSignal('pdhl', bars, 3, { ...cfg, freshCross: false })).toBe(1);
  });

  it('fires classic algo signals on a fresh cross, not on every later bar', () => {
    const cfg = { ...LIVE_PAPER_BOOKS[0], orS: 555, orE: 585, vwapMin: 2, orMin: 1, orMax: 1e9, pdMax: 1e9 };
    const inside = [
      { day: '2026-11-16', min: 600, open: 100, high: 110, low: 99, close: 105 },
      { day: '2026-11-16', min: 601, open: 105, high: 108, low: 102, close: 104 },
      { day: '2026-11-16', min: 602, open: 104, high: 112, low: 103, close: 111 },
    ];
    expect(bookSignal('inside_break', inside, 2, cfg)).toBe(1);
    expect(bookSignal('inside_break', inside, 1, cfg)).toBe(0);

    const range = Array.from({ length: 20 }, (_, i) => ({
      day: '2026-11-16',
      min: 600 + i,
      open: 105,
      high: 110,
      low: 100,
      close: 105,
    }));
    const brk = { day: '2026-11-16', min: 620, open: 110, high: 116, low: 109, close: 115 };
    expect(bookSignal('donch20', [...range, brk], 20, cfg)).toBe(1);
    expect(bookSignal('donch20', range, 19, cfg)).toBe(0);

    const down = Array.from({ length: 30 }, (_, i) => 200 - i);
    const up = Array.from({ length: 25 }, (_, i) => 171 + i * 2);
    const closes = [...down, ...up];
    const emaBars = closes.map((c, i) => {
      const open = i ? closes[i - 1] : c;
      return {
        day: '2026-11-16',
        min: 555 + i,
        open,
        high: Math.max(open, c) + 0.2,
        low: Math.min(open, c) - 0.2,
        close: c,
      };
    });
    const emaDirs = emaBars.map((_, i) => bookSignal('ema_cross', emaBars, i, cfg));
    expect(emaDirs.some((d) => d === 1)).toBe(true);
    expect(emaDirs.filter((d) => d !== 0).length).toBeLessThan(6);

    const prev = [{ day: '2026-11-14', min: 900, open: 100, high: 101, low: 99, close: 100 }];
    const gapOpen = { day: '2026-11-16', min: 555, open: 104, high: 105, low: 103, close: 104.5 };
    const gapFade = { day: '2026-11-16', min: 556, open: 104.2, high: 104.3, low: 102, close: 102.5 };
    expect(bookSignal('gap_fade', [...prev, gapOpen, gapFade], 2, cfg)).toBe(-1);

    const orBars = [
      { day: '2026-11-16', min: 555, open: 100, high: 102, low: 99, close: 101 },
      { day: '2026-11-16', min: 570, open: 101, high: 103, low: 100, close: 102 },
      { day: '2026-11-16', min: 585, open: 102, high: 104, low: 101, close: 103 },
      { day: '2026-11-16', min: 586, open: 103, high: 108, low: 102, close: 107 },
      { day: '2026-11-16', min: 587, open: 103.8, high: 106, low: 103.5, close: 105.5 },
    ];
    expect(bookSignal('or_retest', orBars, 4, cfg)).toBe(1);

    const open = 9 * 60 + 15;
    const first5 = Array.from({ length: 5 }, (_, i) => ({
      day: '2026-11-16',
      min: open + i,
      open: 25000,
      high: 25020,
      low: 24980,
      close: 25000,
    }));
    expect(first5MinClose(first5, '2026-11-16', open)).toBe(25000);
    expect(25000 * (1 - OPEN5_ZONE_PCT)).toBeCloseTo(24899.725, 3);
    const bounce = {
      day: '2026-11-16',
      min: open + 5,
      open: 24940,
      high: 24950,
      low: 24890,
      close: 24920,
    };
    const lose = {
      day: '2026-11-16',
      min: open + 5,
      open: 24940,
      high: 24950,
      low: 24870,
      close: 24880,
    };
    expect(bookSignal('open5_zone', [...first5, bounce], 5, { ...cfg, orS: open })).toBe(1);
    expect(bookSignal('open5_zone', [...first5, lose], 5, { ...cfg, orS: open })).toBe(-1);
    expect(bookSignal('open5_zone', first5, 4, { ...cfg, orS: open })).toBe(0);
  });
  it('names the bought contract like SENSEX 77000 CE and keeps it on the closed fill', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'sensex-momentum')!;
    const book = emptyBook(cfg);
    book.side = 'long';
    book.entry = 172.55;
    book.sl = 156.55;
    book.tp = 204.55;
    book.scratch = 164.55;
    book.status = 'open';
    book.optionSymbol = 'SENSEX2661077000CE';
    book.optionType = 'CE';
    book.strike = 77000;
    book.expiry = '2026-11-06';
    book.lot = 20;
    expect(optionPickLabel(book)).toBe('SENSEX 77000 CE · exp 6 Nov');
    const done = tickBook(book, cfg, [], 204.55, '2026-11-03', 12 * 60, 'SENSEX2661077000CE');
    expect(done.side).toBe('flat');
    expect(done.fills[0].optionType).toBe('CE');
    expect(done.fills[0].strike).toBe(77000);
    expect(optionPickLabel({ id: 'sensex', ...done.fills[0] })).toBe('SENSEX 77000 CE · exp 6 Nov');
    expect(optionPickLabel({ id: 'sensex' })).toBe('');
  });
  it('never exits an option on index bars: 76,500 index high is not a hit on a 205 premium target', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'sensex-momentum')!;
    const book = emptyBook(cfg);
    book.side = 'long';
    book.entry = 172.55;
    book.sl = 156.55;
    book.tp = 204.55;
    book.scratch = 164.55;
    book.status = 'open';
    book.lastBarMin = 12 * 60;
    const indexBars = [
      { day: '2026-11-03', min: 12 * 60 + 5, open: 76500, high: 76600, low: 76450, close: 76550 },
    ];
    const held = tickBook(book, cfg, indexBars, 170, '2026-11-03', 12 * 60 + 20, 'SENSEX');
    expect(held.side).toBe('long');
    expect(held.fills).toHaveLength(0);

    const optionBars = [
      { day: '2026-11-03', min: 12 * 60 + 5, open: 172, high: 175, low: 150, close: 152 },
    ];
    const stopped = tickBook(book, cfg, indexBars, 152, '2026-11-03', 12 * 60 + 20, 'SENSEX', optionBars);
    expect(stopped.side).toBe('flat');
    expect(stopped.fills[0].reason).toBe('sl');
    expect(stopped.fills[0].exit).toBe(156.55);

    const target = [{ day: '2026-11-03', min: 12 * 60 + 5, open: 172, high: 206, low: 171, close: 205 }];
    const won = tickBook(book, cfg, indexBars, 205, '2026-11-03', 12 * 60 + 20, 'SENSEX', target);
    expect(won.fills[0].reason).toBe('tp');
  });

  it('does not bank Bank Nifty last as a CE/PE win', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'bank-momentum')!;
    const book = emptyBook(cfg);
    book.side = 'long';
    book.entry = 162;
    book.sl = 150;
    book.tp = 200;
    book.scratch = 150;
    book.status = 'open';
    book.lot = 30;
    book.last = 162;
    book.lastBarMin = 10 * 60;
    book.entryMin = 10 * 60;
    book.optionSymbol = 'BANKNIFTY26N1758000CE';
    const indexBars = [
      { day: '2026-11-16', min: 10 * 60 + 5, open: 58_000, high: 58_100, low: 57_900, close: 58_050 },
    ];
    const marked = tickBook(book, cfg, indexBars, 58_050, '2026-11-16', 10 * 60 + 20, 'BANKNIFTY', [], {
      bid: 58_050,
      ask: 58_100,
    });
    expect(marked.side).toBe('long');
    expect(marked.fills).toHaveLength(0);
    expect(marked.last).toBe(162);
    expect(Math.abs(marked.liveRs)).toBeLessThan(5_000);
  });

  it('fills a stop at the written SL, not the gap open, and a target at the target level', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'sensex-momentum')!;
    const mk = () => {
      const b = emptyBook(cfg);
      b.side = 'long';
      b.entry = 172.55;
      b.sl = 156.55;
      b.tp = 204.55;
      b.scratch = 164.55;
      b.status = 'open';
      b.lastBarMin = 12 * 60;
      return b;
    };
    const gapDown = [{ day: '2026-11-03', min: 12 * 60 + 5, open: 140, high: 150, low: 138, close: 145 }];
    const gapped = tickBook(mk(), cfg, [], 145, '2026-11-03', 12 * 60 + 20, 'SENSEX', gapDown);
    expect(gapped.fills[0].reason).toBe('sl');
    expect(gapped.fills[0].exit).toBe(156.55);

    const gapUp = [{ day: '2026-11-03', min: 12 * 60 + 5, open: 230, high: 240, low: 229, close: 235 }];
    const won = tickBook(mk(), cfg, [], 235, '2026-11-03', 12 * 60 + 20, 'SENSEX', gapUp);
    expect(won.fills[0].reason).toBe('tp');
    expect(won.fills[0].exit).toBe(204.55);
  });

  it('does not stop an ATM CE on the option minute that was still forming when we bought', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'nifty-momentum')!;
    const mk = () => {
      const b = emptyBook(cfg);
      b.side = 'long';
      b.entry = 149;
      b.sl = 147.46;
      b.tp = 151.31;
      b.scratch = 147.46;
      b.status = 'open';
      b.lot = 65;
      b.optionSymbol = 'NIFTY26N0924650CE';
      b.optionType = 'CE';
      b.entryMin = 9 * 60 + 57;
      b.lastBarMin = 9 * 60 + 56;
      return b;
    };
    const sameMinute = [
      { day: '2026-11-06', min: 9 * 60 + 57, open: 138.8, high: 149.2, low: 138.8, close: 146 },
    ];
    const held = tickBook(mk(), cfg, [], 138.8, '2026-11-06', 9 * 60 + 58, 'NIFTY', sameMinute, {
      bid: 148.5,
      ask: 148.8,
    });
    expect(held.side).toBe('long');
    expect(held.fills).toHaveLength(0);
    expect(held.lastBarMin).toBe(9 * 60 + 57);
    expect(held.liveRs).toBeLessThan(0);

    const throughHold = tickBook(mk(), cfg, [], 138.8, '2026-11-06', 9 * 60 + 58, 'NIFTY', sameMinute, {
      bid: 145.75,
      ask: 146.05,
    });
    expect(throughHold.side).toBe('flat');
    expect(throughHold.fills[0].reason).toBe('sl');
    expect(throughHold.fills[0].exit).toBe(147.46);

    const later = [{ day: '2026-11-06', min: 9 * 60 + 58, open: 140, high: 146, low: 139, close: 141 }];
    const stopped = tickBook({ ...mk(), lastBarMin: 9 * 60 + 57 }, cfg, [], 141, '2026-11-06', 9 * 60 + 59, 'NIFTY', later);
    expect(stopped.side).toBe('flat');
    expect(stopped.fills[0].reason).toBe('sl');
    expect(stopped.fills[0].exit).toBe(147.46);

    const bidFill = tickBook(
      { ...mk(), lastBarMin: 9 * 60 + 57 },
      cfg,
      [],
      141,
      '2026-11-06',
      9 * 60 + 59,
      'NIFTY',
      later,
      { bid: 149.5, ask: 150 },
    );
    expect(bidFill.side).toBe('long');
    expect(bidFill.fills).toHaveLength(0);

    const bankedAtBid = tickBook(
      { ...mk(), lastBarMin: 9 * 60 + 57 },
      cfg,
      [],
      141,
      '2026-11-06',
      9 * 60 + 59,
      'NIFTY',
      later,
      { bid: 167.8, ask: 168 },
    );
    expect(bankedAtBid.side).toBe('flat');
    expect(bankedAtBid.fills[0].reason).toBe('tp');
    expect(bankedAtBid.fills[0].exit).toBe(167.8);

    const soldAtBid = tickBook(
      { ...mk(), lastBarMin: 9 * 60 + 57 },
      cfg,
      [],
      141,
      '2026-11-06',
      9 * 60 + 59,
      'NIFTY',
      later,
      { bid: 145.75, ask: 146.05 },
    );
    expect(soldAtBid.side).toBe('flat');
    expect(soldAtBid.fills[0].reason).toBe('sl');
    expect(soldAtBid.fills[0].exit).toBe(147.46);
  });

  it('honors a live bid through SL even when the latest option candle is stale', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'nifty-momentum')!;
    const book = emptyBook(cfg);
    book.side = 'long';
    book.entry = 162.1;
    book.sl = 156.41;
    book.tp = 168.92;
    book.scratch = 156.41;
    book.status = 'open';
    book.lot = 65;
    book.optionSymbol = 'NIFTY26N1725250CE';
    book.optionType = 'CE';
    book.entryMin = 10 * 60 + 52;
    book.lastBarMin = 10 * 60 + 52;
    const stale = [{ day: '2026-11-13', min: 10 * 60 + 52, open: 162, high: 163, low: 160, close: 161 }];
    const dumped = tickBook(book, cfg, [], 141.6, '2026-11-13', 10 * 60 + 62, 'NIFTY', stale, {
      bid: 141.6,
      ask: 141.95,
    });
    expect(dumped.side).toBe('flat');
    expect(dumped.fills[0].reason).toBe('sl');
    expect(dumped.fills[0].exit).toBe(156.41);
    const held = tickBook(book, cfg, [], 141.6, '2026-11-13', 10 * 60 + 62, 'NIFTY', stale, {
      bid: 160.1,
      ask: 160.4,
    });
    expect(held.side).toBe('long');
    expect(held.fills).toHaveLength(0);
  });

  it('catch-up of lagged option bars stops at the bar, not the crashed live bid', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'nifty-momentum')!;
    const book = emptyBook(cfg);
    book.side = 'long';
    book.entry = 162.1;
    book.sl = 156.41;
    book.tp = 168.92;
    book.scratch = 156.41;
    book.status = 'open';
    book.lot = 65;
    book.optionSymbol = 'NIFTY26N1725250CE';
    book.optionType = 'CE';
    book.entryMin = 10 * 60 + 52;
    book.lastBarMin = 10 * 60 + 52;
    const lagged = [
      { day: '2026-11-13', min: 10 * 60 + 53, open: 160, high: 161, low: 155, close: 156 },
      { day: '2026-11-13', min: 10 * 60 + 54, open: 156, high: 157, low: 140, close: 141 },
    ];
    const dumped = tickBook(book, cfg, [], 141.6, '2026-11-13', 10 * 60 + 62, 'NIFTY', lagged, {
      bid: 141.6,
      ask: 141.95,
      evolve: { bidThroughTick: true, barCatchupIgnoresLiveBid: true },
    });
    expect(dumped.side).toBe('flat');
    expect(dumped.fills[0].reason).toBe('sl');
    expect(dumped.fills[0].exit).toBe(156.41);
  });

  it('stops 23 Nov tickets at the ₹370 SL during the 2-min hold, not at the crashed bid', () => {
    const nifty = LIVE_PAPER_BOOKS.find((b) => b.id === 'nifty-momentum')!;
    const n = emptyBook(nifty);
    n.side = 'long';
    n.entry = 261.65;
    n.sl = 255.96;
    n.tp = 268;
    n.scratch = 255.96;
    n.status = 'open';
    n.lot = 65;
    n.optionSymbol = 'NIFTY26N2326000PE';
    n.optionType = 'PE';
    n.entryMin = 11 * 60 + 5;
    n.lastBarMin = 11 * 60 + 5;
    const nStop = tickBook(n, nifty, [], 239.2, '2026-11-23', 11 * 60 + 6, 'NIFTY', [], {
      bid: 239.2,
      ask: 240,
    });
    expect(nStop.side).toBe('flat');
    expect(nStop.fills[0].reason).toBe('sl');
    expect(nStop.fills[0].exit).toBe(255.96);
    expect(nStop.fills[0].rs).toBeGreaterThan(-800);
    expect(nStop.fills[0].rs).toBeLessThan(0);
    expect(nStop.fills[0].maxPx).toBeLessThan(5_000);

    const bank = LIVE_PAPER_BOOKS.find((b) => b.id === 'bank-momentum')!;
    const b = emptyBook(bank);
    b.side = 'long';
    b.entry = 1294.8;
    b.sl = 1244.82;
    b.tp = 1310;
    b.scratch = 1244.82;
    b.status = 'open';
    b.lot = 30;
    b.optionSymbol = 'BANKNIFTY26N2558000PE';
    b.optionType = 'PE';
    b.entryMin = 11 * 60 + 5;
    b.lastBarMin = 11 * 60 + 5;
    const bStop = tickBook(b, bank, [], 1225.05, '2026-11-23', 11 * 60 + 6, 'BANKNIFTY', [], {
      bid: 1225.05,
      ask: 1228,
    });
    expect(bStop.side).toBe('flat');
    expect(bStop.fills[0].reason).toBe('sl');
    expect(bStop.fills[0].exit).toBeCloseTo(1294.8 - LIVE_PAPER_STOP_RS / 30, 2);
    expect(bStop.fills[0].rs).toBeGreaterThan(-800);
    expect(bStop.fills[0].rs).toBeLessThan(0);
  });

  it('fills a through-target at the live bid, not the limit', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'bank-momentum')!;
    const book = emptyBook(cfg);
    book.side = 'long';
    book.entry = 810.7;
    book.sl = 798.37;
    book.tp = 823.03;
    book.scratch = 798.37;
    book.status = 'open';
    book.lot = 30;
    book.optionSymbol = 'BANKNIFTY26N0951700PE';
    book.entryMin = 11 * 60 + 53;
    book.lastBarMin = 11 * 60 + 53;
    const bars = [{ day: '2026-11-06', min: 11 * 60 + 54, open: 820, high: 829, low: 819, close: 828 }];
    const won = tickBook(book, cfg, [], 828, '2026-11-06', 11 * 60 + 55, 'BANKNIFTY', bars, {
      bid: 828.4,
      ask: 829,
    });
    expect(won.side).toBe('flat');
    expect(won.fills[0].reason).toBe('tp');
    expect(won.fills[0].exit).toBe(828.4);
    const held = tickBook(book, cfg, [], 828, '2026-11-06', 11 * 60 + 55, 'BANKNIFTY', bars, {
      bid: 821,
      ask: 822,
    });
    expect(held.side).toBe('long');
    expect(held.fills).toHaveLength(0);
  });

  it('binds the fill to the current minute so older option candles cannot stop it', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'nifty-momentum')!;
    const book = { ...emptyBook(cfg), side: 'long' as const, status: 'open' as const, lastBarMin: 9 * 60 + 56 };
    const bound = bindOptionFill(book, cfg, 149, { ...crudePick(), lotSize: 65 } as never, null, 9 * 60 + 57);
    expect(bound.entryMin).toBe(9 * 60 + 57);
    expect(bound.lastBarMin).toBe(9 * 60 + 57);
    expect(bound.sl).toBe(143.31);
  });

  it('rebuilds today\'s loss count and cooldown from the saved fills', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'nifty-momentum')!;
    const book = emptyBook(cfg);
    const fill = (rs: number, exitAt: string, day = '2026-11-04') =>
      ({ day, book: 'nifty', label: 'Nifty', side: 'long', entry: 90, exit: 88, sl: 85, tp: 100, pts: -2, rs, reason: 'scratch', mode: 'pdhl', exitAt }) as never;
    book.fills = [
      fill(-209, '2026-11-04T05:55:00.000Z'),
      fill(600, '2026-11-04T06:57:00.000Z'),
      fill(-222, '2026-11-04T07:19:00.000Z'),
      fill(-300, '2026-11-03T07:19:00.000Z', '2026-11-03'),
    ];
    const restored = restoreDayStops(book, '2026-11-04');
    expect(restored.lossesToday).toBe(2);
    expect(restored.cooldownUntil).toBe(12 * 60 + 49 + 60);
  });

  const ALL = (mode: string) => ({ trend: mode, range: mode, quiet: mode, stand: mode });
  const asMomentum = <T extends { strategy?: string }>(cfg: T, momK = 0.6): T =>
    ({ ...cfg, strategy: 'momentum', primary: ALL('momentum'), momK, mix: false, noConfirm: false });

  const flatBars = (day: string, n: number, startMin: number, px = 100, rng = 2) =>
    Array.from({ length: n }, (_, k) => ({ day, min: startMin + 5 * k, open: px, high: px + rng / 2, low: px - rng / 2, close: px }));

  it('trades Nifty, Bank, Sensex mom 0.8× skip range; Crude Mini 1 lot CE/PE until 23:10; cash skips quiet', () => {
    const by = (under: string) => LIVE_PAPER_BOOKS.find((b) => b.id === `${under}-momentum`)!;
    expect(LIVE_PAPER_BOOKS).toHaveLength(9);
    expect(LIVE_PAPER_BOOKS.every((b) => b.desk === 'momentum')).toBe(true);
    expect(by('nifty')).toMatchObject({
      strategy: 'momentum',
      momK: 0.8,
      skipStructures: ['range'],
      maxTradesPerDay: 1,
      minDayNetRs: LIVE_PAPER_BANK_RS,
      stopRs: LIVE_PAPER_STOP_RS,
      targetRs: LIVE_PAPER_TARGET_RS,
      label: 'Nifty 50 · mom 0.8× skip range',
      entryS: 9 * 60 + 45,
      orS: 9 * 60 + 15,
      orE: 9 * 60 + 30,
    });
    expect(by('bank')).toMatchObject({
      strategy: 'momentum',
      momK: 0.8,
      mix: false,
      skipStructures: ['range'],
      maxTradesPerDay: 1,
      minDayNetRs: LIVE_PAPER_BANK_RS,
      stopRs: LIVE_PAPER_STOP_RS,
      targetRs: LIVE_PAPER_TARGET_RS,
      label: 'Bank Nifty · mom 0.8× skip range',
      entryS: 9 * 60 + 45,
      orS: 9 * 60 + 15,
      orE: 9 * 60 + 30,
    });
    expect(by('sensex')).toMatchObject({
      strategy: 'momentum',
      momK: 0.8,
      skipStructures: ['range'],
      maxTradesPerDay: 1,
      minDayNetRs: LIVE_PAPER_BANK_RS,
      stopRs: LIVE_PAPER_STOP_RS,
      targetRs: LIVE_PAPER_TARGET_RS,
      label: 'Sensex · mom 0.8× skip range',
      entryS: 9 * 60 + 45,
      orS: 9 * 60 + 15,
      orE: 9 * 60 + 30,
    });
    expect(LIVE_PAPER_CRUDE_MOM_K).toBe(0.8);
    expect(by('crude')).toMatchObject({
      strategy: 'rules',
      buyOption: true,
      atm: false,
      barMinutes: 5,
      entryS: 10 * 60 + 30,
      orS: 10 * 60,
      orE: 10 * 60 + 30,
      flat: 23 * 60 + 10,
      maxTradesPerDay: 2,
      label: 'Crude Mini · PDHL / OR fade / trap · 1 lot',
    });
    expect(LIVE_TAKE_METHOD).toEqual({
      bank: 'mom 0.8× skip range',
      nifty: 'mom 0.8× skip range',
      sensex: 'mom 0.8× skip range',
      crude: 'PDHL / OR fade / trap · 1 lot CE/PE until 23:10',
    });
    expect(PAPER_TEST_HONEST).toMatch(/Index tickets from 09:45 IST/);
    expect(LIVE_TAKE_UNDERS).toEqual(['bank', 'nifty', 'sensex', 'crude']);
    expect(PAPER_TEST_HONEST).toMatch(/1% day is ₹370/);
    expect(PAPER_TEST_HONEST).toMatch(/Not a guaranteed profit/);
    expect(PAPER_TEST_HONEST).toMatch(/Arise tab/);
    expect(PAPER_TEST_HONEST).not.toMatch(/Crude Oil tab/);
    expect(PAPER_TEST_HONEST).not.toMatch(/Crude Mini tab/);
    expect(PAPER_TEST_HONEST).toContain(LIVE_TAKE_LINE);
    expect(PAPER_TEST_HONEST).toMatch(/mom 0\.8× skip range/);
    expect(PAPER_TEST_HONEST).toMatch(/8\/10 not proven/);
    expect(PAPER_TEST_HONEST).toMatch(/cancels the resting SL/);
    expect(PAPER_TEST_HONEST).toMatch(/Daily bank ₹370/);
    expect(PAPER_TEST_HONEST).toMatch(/Live Kite never sees the hunt/);
    expect(PAPER_TEST_HONEST).toMatch(/Paper always records/);
    expect(PAPER_TEST_HONEST).toMatch(/Kite reject does not drop the paper fill/);
    expect(paperTickOrder(LIVE_PAPER_BOOKS).map((b) => b.under)).toEqual([
      'bank',
      'sensex',
      'nifty',
      'crude',
      'hdfcbank',
      'reliance',
      'icicibank',
      'infy',
      'tcs',
    ]);
    expect(by('hdfcbank')).toMatchObject({
      kind: 'eq',
      buyOption: false,
      product: 'MIS · 1% day = ₹370',
      onlyDir: 1,
      nseSymbol: 'HDFCBANK',
      strategy: 'momentum',
      momK: 0.8,
      skipStructures: ['range', 'quiet'],
      maxTradesPerDay: 1,
      stopRs: LIVE_PAPER_STOP_RS,
      targetRs: LIVE_PAPER_TARGET_RS,
      entryS: 9 * 60 + 45,
      label: 'HDFC Bank · mom 0.8× skip range+quiet',
    });
  });

  it('skips a quiet cash morning instead of taking the one long', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'hdfcbank-momentum')!;
    const bars = [...flatBars('2026-11-18', 20, 13 * 60 + 35, 800), ...flatBars('2026-11-19', 8, 9 * 60 + 15, 800)];
    const last = bars.length - 1;
    bars[last] = { ...bars[last], close: 830, high: 831 };
    const book = { ...emptyBook(cfg), lastBarMin: 9 * 60 + 40 };
    const next = tickBook(book, cfg, bars, 830, '2026-11-19', 9 * 60 + 51, 'HDFCBANK');
    expect(next.side).toBe('flat');
    expect(next.pendingDir).toBe(0);
    expect(next.reason).toMatch(/skipped: quiet/);
  });

  it('opens a cash stock with qty so a 1% day is ₹370 (₹100 last → 370 shares)', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'reliance-momentum')!;
    const confirm = {
      day: '2026-11-18',
      min: 9 * 60 + 46,
      open: 1400,
      high: 1412,
      low: 1399,
      close: 1410,
    };
    const next = tickBook(
      { ...emptyBook(cfg), pendingDir: 1, pendingSig: 1400, pendingMode: 'momentum', lastBarMin: 9 * 60 + 45 },
      cfg,
      [confirm],
      1410,
      '2026-11-18',
      9 * 60 + 47,
      'RELIANCE',
    );
    expect(next.side).toBe('long');
    expect(next.lot).toBe(26);
    expect(next.entry).toBe(1400);
    expect(next.sl).toBeCloseTo(1400 - 370 / 26, 1);
    expect((next.tp || 0) - 1400).toBeGreaterThan(370 / 26);
  });

  it('retags a persisted OR-retest book to mom 0.8× skip range on the next tick', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'bank-momentum')!;
    const stale = { ...emptyBook(cfg), label: 'Bank Nifty · algo OR retest' };
    const next = tickBook(stale, cfg, [], null, '2026-11-17', 14 * 60 + 45, cfg.label);
    expect(next.label).toBe('Bank Nifty · mom 0.8× skip range');
  });

  it('takes Crude Mini 1 lot CE/PE after 10:30 IST and never uses 60m mom', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'crude-momentum')!;
    expect(cfg.strategy).toBe('rules');
    expect(cfg.primary).toMatchObject({ trend: 'pdhl', range: 'orb_fade' });
    expect(cfg.entryS).toBe(10 * 60 + 30);
    expect(cfg.flat).toBe(23 * 60 + 10);
    const bars = [...flatBars('2026-11-03', 20, 13 * 60 + 35, 5400), ...flatBars('2026-11-04', 7, 9 * 60, 5400)];
    const last = bars.length - 1;
    bars[last] = { ...bars[last], close: 5420, high: 5421 };
    const book = { ...emptyBook(cfg), lastBarMin: 9 * 60 + 25 };
    const tooEarly = tickBook(book, cfg, bars, 5420, '2026-11-04', 9 * 60 + 31, 'CRUDEOILM');
    expect(tooEarly.side).toBe('flat');
    expect(tooEarly.pendingDir).toBe(0);
  });

  it('fires momentum only past 1.5×√6 × the 20-bar mean range, from the 7th bar of the day', () => {
    const prev = flatBars('2026-11-03', 20, 13 * 60 + 35);
    const today = flatBars('2026-11-04', 7, 9 * 60 + 15);
    const bars = [...prev, ...today];
    const i = bars.length - 1;
    const thr = 1.5 * 2 * Math.sqrt(6);
    bars[i] = { ...bars[i], close: 100 + thr + 0.1, high: 100 + thr + 0.2 };
    expect(momentumSignal(bars, i)).toBe(1);
    bars[i] = { ...bars[i], close: 100 - thr - 0.1, low: 100 - thr - 0.2, high: 101 };
    expect(momentumSignal(bars, i)).toBe(-1);
    bars[i] = { ...bars[i], close: 100 + thr - 0.5, low: 99 };
    expect(momentumSignal(bars, i)).toBe(0);
    const early = [...prev, ...today.slice(0, 6)];
    early[early.length - 1] = { ...early[early.length - 1], close: 130, high: 131 };
    expect(momentumSignal(early, early.length - 1)).toBe(0);
    expect(momentumGauge(early, early.length - 1)?.sessionBars).toBe(6);
    const small = [...prev, ...today];
    small[small.length - 1] = { ...small[small.length - 1], close: 100 + thr * 0.6, high: 100 + thr * 0.6 };
    expect(momentumSignal(small, small.length - 1)).toBe(0);
    expect(momentumSignal(small, small.length - 1, 0.8)).toBe(1);
  });

  it('opens momentum after the confirm bar, binds ₹370 / ₹370 and exits on time', () => {
    const cfg = asMomentum(LIVE_PAPER_BOOKS.find((b) => b.id === 'bank-momentum')!);
    const bars = [...flatBars('2026-11-03', 20, 13 * 60 + 35, 24000), ...flatBars('2026-11-04', 7, 9 * 60 + 15, 24000)];
    const last = bars.length - 1;
    bars[last] = { ...bars[last], close: 24020, high: 24021 };
    const book = { ...emptyBook(cfg), lastBarMin: 9 * 60 + 40 };
    const pending = tickBook(book, cfg, bars, 24020, '2026-11-04', 9 * 60 + 51, 'NIFTY 50');
    expect(pending.side).toBe('flat');
    expect(pending.pendingDir).toBe(1);
    expect(pending.reason).toMatch(/confirm momentum/);
    const more = [
      ...bars,
      { day: '2026-11-04', min: 9 * 60 + 50, open: 24021, high: 24030, low: 24020, close: 24028 },
    ];
    const opened = tickBook(pending, cfg, more, 24028, '2026-11-04', 9 * 60 + 56, 'NIFTY 50');
    expect(opened.side).toBe('long');
    expect(opened.mode).toBe('momentum');
    expect(opened.entry).toBe(24021);
    expect(opened.entryMin).toBe(9 * 60 + 51);
    expect(opened.gauge?.move).toBeGreaterThan(opened.gauge?.need ?? 0);
    const late = tickBook(book, cfg, bars, 24020, '2026-11-04', 10 * 60 + 10, 'NIFTY 50');
    expect(late.side).toBe('flat');
    expect(late.pendingDir).toBe(0);
    expect(late.reason).toMatch(/missed/);
    const bound = bindOptionFill(opened, cfg, 100, { ...crudePick(), lotSize: 65 } as never);
    expect(bound.sl).toBe(94.31);
    expect(bound.tp).toBeGreaterThan(105.69);
    expect(netRs(cfg, { lot: 65 }, 100, bound.tp!, bound.tp! - 100)).toBeGreaterThanOrEqual(LIVE_PAPER_BANK_RS);
    const held = tickBook({ ...bound, lot: 65 }, cfg, [], 100, '2026-11-04', 9 * 60 + 51 + 55, 'NIFTY');
    expect(held.side).toBe('long');
    const timed = tickBook({ ...bound, lot: 65 }, cfg, [], 100, '2026-11-04', 9 * 60 + 51 + 60, 'NIFTY');
    expect(timed.side).toBe('flat');
    expect(timed.fills[0].reason).toBe('time');
  });

  it('binds a ₹370 bank and a ₹370 stop on an expensive ATM', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'nifty-momentum')!;
    const book = { ...emptyBook(cfg), side: 'long' as const, status: 'open' as const };
    const dear = bindOptionFill(book, cfg, 336.6, { ...crudePick(), lotSize: 65 } as never);
    expect(Math.round((336.6 - (dear.sl ?? 0)) * 65)).toBe(LIVE_PAPER_STOP_RS);
    const bankCfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'bank-momentum')!;
    const bankBook = { ...emptyBook(bankCfg), side: 'long' as const, status: 'open' as const };
    const bankAtm = bindOptionFill(bankBook, bankCfg, 1294.8, { ...crudePick(), lotSize: 30 } as never);
    expect(Math.round((1294.8 - (bankAtm.sl ?? 0)) * 30)).toBe(LIVE_PAPER_STOP_RS);
    expect(optionCappedSl(bankCfg, 1294.8, 30, 1244.82)).toBeCloseTo(1294.8 - LIVE_PAPER_STOP_RS / 30, 2);
    expect(Math.round(((dear.tp ?? 0) - 336.6) * 65)).toBeGreaterThan(LIVE_PAPER_TARGET_RS);
    expect(netRs(cfg, { lot: 65 }, 336.6, dear.tp!, dear.tp! - 336.6)).toBeGreaterThanOrEqual(LIVE_PAPER_BANK_RS);
    expect(LIVE_PAPER_MAX_STOP_RS).toBe(LIVE_PAPER_STOP_RS);
    expect(
      LIVE_PAPER_BOOKS.filter((b) => b.under !== 'crude').every(
        (b) => b.maxStopRs === LIVE_PAPER_STOP_RS && b.stopRs === LIVE_PAPER_STOP_RS,
      ),
    ).toBe(true);
  });

  it('sits after one fill or a ₹370 bank, and does not revenge-trade', () => {
    const barsFor = (under: string) => {
      const px = under === 'crude' ? 5400 : 24000;
      const start = under === 'crude' ? 9 * 60 : 9 * 60 + 15;
      const bars = [...flatBars('2026-11-03', 20, 13 * 60 + 35, px), ...flatBars('2026-11-04', 7, start, px)];
      bars[bars.length - 1] = { ...bars[bars.length - 1], close: px + 20, high: px + 21 };
      return bars;
    };
    for (const under of ['bank'] as const) {
      const cfg = asMomentum(LIVE_PAPER_BOOKS.find((b) => b.id === `${under}-momentum`)!);
      const bars = barsFor(under);
      const lastBarMin = 9 * 60 + 40;
      const nowMin = 9 * 60 + 51;
      const win = {
        day: '2026-11-04',
        book: cfg.id,
        label: cfg.label,
        side: 'long' as const,
        entry: 1,
        exit: 1,
        sl: 1,
        tp: 1,
        pts: 0,
        rs: 370,
        reason: 'tp',
        mode: 'momentum',
      };
      const afterWin = tickBook(
        { ...emptyBook(cfg), lastBarMin, fills: [win] },
        cfg,
        bars,
        bars[bars.length - 1].close,
        '2026-11-04',
        nowMin,
        cfg.label,
      );
      expect(afterWin.pendingDir).toBe(0);
      expect(afterWin.reason).toMatch(/banked ₹370 today|max 1 trade today/);
      const once = { ...emptyBook(cfg), lastBarMin, fills: [{ ...win, rs: 10 }] };
      const capped = tickBook(once, cfg, bars, bars[bars.length - 1].close, '2026-11-04', nowMin, cfg.label);
      expect(capped.pendingDir).toBe(0);
      expect(capped.reason).toBe('max 1 trade today');
    }
    const bank = asMomentum(LIVE_PAPER_BOOKS.find((b) => b.id === 'bank-momentum')!);
    const bars = barsFor('bank');
    const yday = {
      day: '2026-11-03',
      book: 'bank',
      label: 'Bank',
      side: 'long' as const,
      entry: 1,
      exit: 1,
      sl: 1,
      tp: 1,
      pts: 0,
      rs: 400,
      reason: 'tp',
      mode: 'momentum',
    };
    const nextDay = tickBook(
      { ...emptyBook(bank), lastBarMin: 9 * 60 + 40, fills: [yday, yday, yday] },
      bank,
      bars,
      24020,
      '2026-11-04',
      9 * 60 + 51,
      'BANKNIFTY',
    );
    expect(nextDay.pendingDir).toBe(1);
    expect(nextDay.reason).toMatch(/confirm momentum/);
  });

  it('lets Nifty, Bank and Sensex each take a fill — occupancy no longer hides them', () => {
    const nifty = LIVE_PAPER_BOOKS.find((b) => b.id === 'nifty-momentum')!;
    const bank = LIVE_PAPER_BOOKS.find((b) => b.id === 'bank-momentum')!;
    const sensex = LIVE_PAPER_BOOKS.find((b) => b.id === 'sensex-momentum')!;
    const bars = [...flatBars('2026-11-03', 20, 13 * 60 + 35, 24000), ...flatBars('2026-11-04', 7, 9 * 60 + 15, 24000)];
    bars[bars.length - 1] = { ...bars[bars.length - 1], close: 24020, high: 24021 };
    const idle = { ...emptyBook(nifty), lastBarMin: 9 * 60 + 40 };
    const openBank = { ...emptyBook(bank), side: 'long' as const, status: 'open' as const, pendingDir: 0 };
    expect(indexDeskBlockReason('nifty-momentum', [idle, openBank])).toBeNull();
    expect(indexDeskBlockReason('sensex-momentum', [idle, openBank])).toBeNull();
    const occupied = tickBook(
      { ...emptyBook(bank), lastBarMin: 9 * 60 + 40 },
      asMomentum(bank),
      bars,
      24020,
      '2026-11-04',
      9 * 60 + 51,
      'BANKNIFTY',
      [],
      {
        blockOpen: 'one index book at a time',
      },
    );
    expect(occupied.side).toBe('flat');
    expect(occupied.pendingDir).toBe(0);
    expect(occupied.reason).toBe('one index book at a time');
    const bankedBank = { ...emptyBook(bank), closedRs: 370 };
    expect(indexDeskBlockReason('nifty-momentum', [idle, bankedBank])).toBeNull();
    expect(indexDeskBlockReason('bank-momentum', [idle, bankedBank])).toBeNull();
    expect(indexDeskBlockReason('crude-momentum', [idle, { ...emptyBook(bank), closedRs: 370 }])).toBeNull();
    const filledBank = {
      ...emptyBook(bank),
      closedRs: 264.3,
      fills: [
        {
          day: '2026-11-04',
          book: 'bank-momentum',
          label: 'Bank',
          side: 'long' as const,
          entry: 1,
          exit: 1,
          sl: 1,
          tp: 1,
          pts: 0,
          rs: 264.3,
          reason: 'tp',
          mode: 'momentum',
        },
      ],
    };
    expect(indexDeskBlockReason('sensex-momentum', [idle, filledBank], '2026-11-04')).toBeNull();
    expect(indexDeskBlockReason('bank-momentum', [idle, filledBank], '2026-11-04')).toBeNull();
    const openSensex = { ...emptyBook(sensex), side: 'long' as const, status: 'open' as const, pendingDir: 0 };
    expect(indexDeskBlockReason('bank-momentum', [idle, openSensex])).toBeNull();
    const lostSensex = {
      ...emptyBook(sensex),
      closedRs: -571.9,
      fills: [
        {
          day: '2026-11-12',
          book: 'sensex-momentum',
          label: 'Sensex',
          side: 'short' as const,
          entry: 796.4,
          exit: 771.95,
          sl: 777.9,
          tp: 1,
          pts: -24.45,
          rs: -571.9,
          reason: 'sl',
          mode: 'momentum',
        },
      ],
    };
    expect(indexDeskBlockReason('nifty-momentum', [lostSensex, emptyBook(bank)], '2026-11-12')).toBeNull();
    expect(indexDeskBlockReason('crude-momentum', [lostSensex, emptyBook(bank)])).toBeNull();
  });

  it('does not open or flatten a day of missed bars when Start is after the session', () => {
    const nifty = LIVE_PAPER_BOOKS.find((b) => b.id === 'nifty-momentum')!;
    const crude = LIVE_PAPER_BOOKS.find((b) => b.id === 'crude-momentum')!;
    const prev = flatBars('2026-11-04', 20, 15 * 60, 24000);
    const niftyDay = Array.from({ length: 375 }, (_, k) => {
      const min = 9 * 60 + 15 + k;
      const thrust = min === 10 * 60;
      return {
        day: '2026-11-05',
        min,
        open: thrust ? 24000 : 23990,
        high: thrust ? 24040 : 23995,
        low: 23980,
        close: thrust ? 24035 : 23990,
      };
    });
    const crudeDay = Array.from({ length: 400 }, (_, k) => {
      const min = 17 * 60 + k;
      const thrust = min === 17 * 60 + 30;
      return {
        day: '2026-11-05',
        min,
        open: thrust ? 5400 : 5380,
        high: thrust ? 5460 : 5385,
        low: 5370,
        close: thrust ? 5450 : 5380,
      };
    });
    const lateNifty = tickBook(emptyBook(nifty), nifty, [...prev, ...niftyDay], 24000, '2026-11-05', 20 * 60 + 33, 'NIFTY 50');
    expect(lateNifty.side).toBe('flat');
    expect(lateNifty.fills).toHaveLength(0);
    expect(lateNifty.pendingDir).toBe(0);
    const lateCrude = tickBook(emptyBook(crude), crude, crudeDay, 5400, '2026-11-05', 20 * 60 + 33, 'CRUDEOILM');
    expect(lateCrude.side).toBe('flat');
    expect(lateCrude.fills).toHaveLength(0);
    expect(lateCrude.pendingDir).toBe(0);
  });

  it('writes a night log with desk totals and every closed fill', () => {
    const cfg = LIVE_PAPER_BOOKS.find((b) => b.id === 'nifty-momentum')!;
    const book = emptyBook(cfg);
    book.side = 'long';
    book.entry = 100;
    book.sl = 60;
    book.tp = 200;
    book.scratch = 60;
    book.status = 'open';
    book.lot = 65;
    book.optionType = 'CE';
    book.strike = 24000;
    book.expiry = '2026-11-06';
    book.optionSymbol = 'NIFTY26N0624000CE';
    book.entryMin = 10 * 60;
    book.lastBarMin = 10 * 60 + 30;
    const done = tickBook(book, cfg, [], 60, '2026-11-05', 10 * 60 + 45, 'NIFTY');
    const snap = emptySession('2026-11-05');
    snap.books = snap.books.map((b) => (b.id === cfg.id ? done : b));
    snap.closedRs = done.closedRs;
    const log = nightLog(snap);
    expect(log.desks).toHaveLength(1);
    const mom = log.desks.find((d) => d.desk === 'momentum')!;
    expect(mom.trades).toBe(1);
    expect(mom.losses).toBe(1);
    expect(log.fills[0]).toMatchObject({
      desk: 'momentum',
      under: 'nifty',
      reason: 'sl',
      grade: 'F',
      optionType: 'CE',
      strike: 24000,
    });
    expect(log.fills[0].charges).toBeGreaterThan(0);
    expect(log.fills[0].holdMin).toBe(45);
    expect(log.review.taken.title).toBe('Why taken');
    expect(log.review.failed.title).toBe('Why it failed');
    expect(log.review.judge.title).toBe('Judge');
    expect(paperHoldMin('2026-11-11T05:18:35.549Z', '2026-11-11T05:18:45.676Z', 4)).toBe(0);
    const sameTick = nightLog({
      ...snap,
      books: snap.books.map((b) =>
        b.id === cfg.id
          ? {
              ...done,
              fills: done.fills.map((f) => ({
                ...f,
                holdMin: 4,
                entryAt: '2026-11-11T05:18:35.549Z',
                exitAt: '2026-11-11T05:18:45.676Z',
              })),
            }
          : b,
      ),
    });
    expect(sameTick.fills[0].holdMin).toBe(0);
  });

  it('keeps scalp off the five CE/PE desks and sizes stop/target as 0.15% / 0.25%', () => {
    expect(PAPER_SCALP_BOOKS).toHaveLength(4);
    expect(PAPER_SCALP_BOOKS.every((b) => b.desk === 'scalp' && b.buyOption === false)).toBe(true);
    expect(PAPER_SCALP_BOOKS.map((b) => b.id)).toEqual([
      'crude-scalp',
      'reliance-scalp',
      'hdfcbank-scalp',
      'infy-scalp',
    ]);
    const cfg = PAPER_SCALP_BOOKS.find((b) => b.id === 'reliance-scalp')!;
    const book = { ...emptyBook(cfg), lastBarMin: 9 * 60 + 25 };
    const bars = [
      { day: '2026-11-05', min: 9 * 60 + 15, open: 1400, high: 1402, low: 1398, close: 1401 },
      { day: '2026-11-05', min: 9 * 60 + 20, open: 1401, high: 1403, low: 1400, close: 1402 },
      { day: '2026-11-05', min: 9 * 60 + 30, open: 1412, high: 1414, low: 1408, close: 1409 },
    ];
    const opened = tickBook(book, cfg, bars, 1409, '2026-11-05', 9 * 60 + 41, 'RELIANCE');
    expect(opened.side).toBe('flat');
    expect(opened.reason).toMatch(/watch only/);
    expect(cfg.strategy).toBe('watch');
    const armed = { ...cfg, strategy: 'rules' as const };
    const live = tickBook(book, armed, bars, 1409, '2026-11-05', 9 * 60 + 41, 'RELIANCE');
    expect(live.side).toBe('short');
    expect(live.sl).toBeCloseTo(1409 * 1.0015, 1);
    expect(live.tp).toBeCloseTo(1409 * 0.9975, 1);
  });
});
