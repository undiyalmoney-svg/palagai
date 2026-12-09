import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { of, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Instrument } from '../models/instrument.model';
import { pickCheapOtm } from '../utils/pick-cheap-otm.util';
import { emptyBook, emptySession, LIVE_PAPER_BOOKS } from './live-paper.engine';
import { LivePaperService, bestBidAsk, needsOption, nextExpiryAsOf, optionMarkLast } from './live-paper.service';
import { emptyHunt } from './paper-hunt.engine';
import { PAPER_LIVE_ARM_KEY, readPaperLiveArm } from './paper-live-arm.util';

describe('LivePaperService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient()],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    try {
      TestBed.inject(LivePaperService).stop();
    } catch {
      /* module already reset */
    }
    TestBed.resetTestingModule();
  });

  it('refresh does not start a stopped hunt', async () => {
    const svc = TestBed.inject(LivePaperService);
    await svc.refresh();
    expect(svc.session().running).toBe(false);
    expect(svc.session().liveOrders).toBe(false);
  });

  it('refresh keeps printed hunt tickets when the droplet session has none', async () => {
    const svc = TestBed.inject(LivePaperService);
    const day = '2026-11-16';
    const hunt = emptyHunt(day);
    hunt.books[0] = {
      ...hunt.books[0],
      fills: [
        {
          day,
          book: hunt.books[0].id,
          label: hunt.books[0].label,
          side: 'long',
          entry: 160,
          exit: 168,
          sl: 154,
          tp: 168,
          pts: 8,
          rs: 420,
          reason: 'tp',
          mode: 'momentum',
          lot: 65,
        },
      ],
      closedRs: 420,
    };
    hunt.trades = 1;
    svc.session.set({ ...svc.session(), day, hunt, running: false });
    vi.spyOn(svc['paperLiveApi'], 'get').mockResolvedValue({
      running: false,
      dropletWatching: false,
      session: { ...emptySession(day), hunt: emptyHunt(day) },
    });
    await svc.refresh();
    const kept = svc.session().hunt?.books.find((b) => b.id === hunt.books[0].id);
    expect(kept?.fills).toHaveLength(1);
    expect(kept?.fills[0].rs).toBe(420);
    expect(svc.session().hunt?.trades).toBeGreaterThanOrEqual(1);
    expect(svc.session().running).toBe(false);
  });

  it('refuses to start without Token and never places an order', async () => {
    const svc = TestBed.inject(LivePaperService);
    await svc.start();
    const snap = svc.session();
    expect(snap.running).toBe(false);
    expect(snap.liveOrders).toBe(false);
    expect(snap.guaranteed).toBe(false);
    expect(snap.kiteError).toMatch(/Connect Kite/);
    expect(snap.books).toHaveLength(9);
  });

  it('keeps liveOrders off until Live radio is on and a book is ticked', () => {
    const svc = TestBed.inject(LivePaperService);
    expect(svc.liveArmed()).toBe(false);
    svc.setLiveToggle(true);
    expect(svc.liveArmed()).toBe(false);
    expect(svc.session().liveOrders).toBe(false);
    svc.setLiveBook('nifty', true);
    expect(svc.liveArmed()).toBe(false);
    expect(svc.liveArmedFor('nifty')).toBe(false);
    expect(svc.liveArmedFor('bank')).toBe(false);
    expect(svc.session().liveOrders).toBe(false);
    svc.setLiveToggle(false);
    expect(svc.liveArmed()).toBe(false);
    expect(svc.session().liveOrders).toBe(false);
  });

  it('restores Live radio and book checks after a refresh', async () => {
    const svc = TestBed.inject(LivePaperService);
    svc.setLiveToggle(true);
    svc.setLiveBook('crude', true);
    expect(readPaperLiveArm()).toMatchObject({ live: true, books: { crude: true, nifty: false } });
    expect(svc.session().liveOrders).toBe(false);
    expect(localStorage.getItem(PAPER_LIVE_ARM_KEY)).toMatch(/crude/);
    await TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient()],
    });
    const again = TestBed.inject(LivePaperService);
    expect(again.liveToggle()).toBe(true);
    expect(again.liveBooks().crude).toBe(true);
    expect(again.liveArmed()).toBe(false);
    expect(again.liveArmedFor('crude')).toBe(false);
    expect(again.session().liveOrders).toBe(false);
  });

  it('reads best bid and ask from quote depth and returns null when the book is empty', () => {
    expect(
      bestBidAsk({ depth: { buy: [{ price: 171.9 }], sell: [{ price: 172.3 }] } }),
    ).toEqual({ bid: 171.9, ask: 172.3 });
    expect(bestBidAsk({ depth: { buy: [{ price: 0 }], sell: [] } })).toEqual({ bid: null, ask: null });
    expect(bestBidAsk(null)).toEqual({ bid: null, ask: null });
  });

  it('binds any open book that has no option — even one re-opened on the tick it closed', () => {
    const book = emptyBook(LIVE_PAPER_BOOKS[0]);
    expect(needsOption(book)).toBe(false);
    const reopened = { ...book, side: 'long' as const, entry: 9158, status: 'open' as const };
    expect(needsOption(reopened)).toBe(true);
    expect(needsOption({ ...reopened, optionSymbol: 'CRUDEOILM26NOV9250CE' })).toBe(false);
  });

  it('skips an expiry with 1 day or less left and takes the next one', () => {
    const opt = (sym: string, expiry: string): Instrument => ({
      instrumentToken: 7,
      exchangeToken: 0,
      tradingSymbol: sym,
      name: 'SENSEX',
      exchange: 'BFO',
      segment: 'BFO-OPT',
      instrumentType: 'CE',
      expiry,
      strike: 77500,
      tickSize: 0.05,
      lotSize: 20,
      lastPrice: 100,
    });
    const chain = [opt('SENSEX2611577500CE', '2026-11-05'), opt('SENSEX26N1277500CE', '2026-11-12')];
    const asOf = new Date('2026-11-04T05:00:00Z');
    const pick = (at: Date) =>
      pickCheapOtm({ instruments: chain, book: 'sensex', direction: 'BUY', spot: 77300, asOf: at, premiumBudgetRs: 1e7 });
    expect(pick(asOf).expiry).toBe('2026-11-05');
    expect(pick(nextExpiryAsOf(asOf)).expiry).toBe('2026-11-12');
  });

  it('never marks an open option book on the index or future', () => {
    expect(
      optionMarkLast({
        buyOption: true,
        side: 'long',
        optionSymbol: 'NIFTY26N0924450PE',
        optLast: 113,
        prevLast: 150,
        underLast: 24450,
      }),
    ).toBe(113);
    expect(
      optionMarkLast({
        buyOption: true,
        side: 'long',
        optionSymbol: 'NIFTY26N0924450PE',
        optLast: null,
        prevLast: 150,
        underLast: 24450,
      }),
    ).toBe(150);
    expect(
      optionMarkLast({
        buyOption: true,
        side: 'long',
        optionSymbol: '',
        optLast: null,
        prevLast: 150,
        underLast: 24450,
      }),
    ).toBe(150);
    expect(
      optionMarkLast({
        buyOption: true,
        side: 'long',
        optionSymbol: 'BANKNIFTY26N1758000CE',
        optLast: 58_040,
        prevLast: 162,
        underLast: 58_040,
      }),
    ).toBe(162);
  });

  it('Start arms the desk without waiting for the first Kite tick', async () => {
    const svc = TestBed.inject(LivePaperService);
    vi.spyOn(svc['kite'], 'getAuthorizationHeader').mockReturnValue('token key:secret');
    vi.spyOn(svc['paperLiveApi'], 'set').mockResolvedValue(null);
    const csv$ = new Subject<string>();
    vi.spyOn(svc['kiteApi'], 'getInstrumentsCsv').mockReturnValue(csv$.asObservable());
    vi.spyOn(svc['kiteApi'], 'getUserMargins').mockReturnValue(of(null));
    vi.spyOn(svc['kiteApi'], 'getQuotes').mockReturnValue(of({ data: {} }));
    vi.spyOn(svc['kiteApi'], 'getHistoricalData').mockReturnValue(of({ data: { candles: [] } }));
    await svc.start();
    expect(svc.session().running).toBe(true);
    expect(svc.session().kiteError).toBeNull();
    csv$.next('');
    csv$.complete();
  });

  it('Stop clears the 8s loop so a later tick cannot start the desk again', async () => {
    const svc = TestBed.inject(LivePaperService);
    vi.spyOn(svc['kite'], 'getAuthorizationHeader').mockReturnValue('token key:secret');
    vi.spyOn(svc['paperLiveApi'], 'set').mockResolvedValue(null);
    const tick = vi.spyOn(svc, 'tick').mockResolvedValue();
    vi.useFakeTimers();
    await svc.start();
    expect(tick).toHaveBeenCalledTimes(1);
    svc.stop();
    expect(svc.session().running).toBe(false);
    await vi.advanceTimersByTimeAsync(24_000);
    expect(tick).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('a Kite tick that finishes after Stop leaves the desk stopped', async () => {
    const svc = TestBed.inject(LivePaperService);
    vi.spyOn(svc['kite'], 'getAuthorizationHeader').mockReturnValue('token key:secret');
    vi.spyOn(svc['paperLiveApi'], 'set').mockResolvedValue(null);
    const csv$ = new Subject<string>();
    vi.spyOn(svc['kiteApi'], 'getInstrumentsCsv').mockReturnValue(csv$.asObservable());
    vi.spyOn(svc['kiteApi'], 'getUserMargins').mockReturnValue(of(null));
    vi.spyOn(svc['kiteApi'], 'getQuotes').mockReturnValue(of({ data: {} }));
    vi.spyOn(svc['kiteApi'], 'getHistoricalData').mockReturnValue(of({ data: { candles: [] } }));
    void svc.start();
    await Promise.resolve();
    expect(svc.session().running).toBe(true);
    svc.stop();
    expect(svc.session().running).toBe(false);
    csv$.next(
      'instrument_token,exchange_token,tradingsymbol,name,last_price,expiry,strike,tick_size,lot_size,instrument_type,segment,exchange\n',
    );
    csv$.complete();
    await new Promise((r) => setTimeout(r, 0));
    expect(svc.session().running).toBe(false);
  });

  it('tick does nothing when the desk is stopped', async () => {
    const svc = TestBed.inject(LivePaperService);
    vi.spyOn(svc['kite'], 'getAuthorizationHeader').mockReturnValue('token key:secret');
    const csv = vi.spyOn(svc['kiteApi'], 'getInstrumentsCsv');
    await svc.tick();
    expect(csv).not.toHaveBeenCalled();
    expect(svc.session().running).toBe(false);
  });
});
