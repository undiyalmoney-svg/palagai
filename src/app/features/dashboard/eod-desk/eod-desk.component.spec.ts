import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';
import { AngelConnectService } from '../../../core/angel/angel-connect.service';
import type { AngelConnectView } from '../../../core/angel/angel-connect.service';
import { EodDeskComponent } from './eod-desk.component';
import { EodDeskService } from './eod-desk.service';
import type { EodDeskReport } from './eod-desk.service';

describe('EodDeskComponent', () => {
  let fixture: ComponentFixture<EodDeskComponent>;
  const report = signal<EodDeskReport | null>({
    liveOrders: false,
    ready: true,
    capitals: [10000, 20000],
    sessionLabel: 'Cash session is closed — this is the next-day plan.',
    asOfIst: 'Tue 08-12-2026 16:05 IST',
    angel: {
      accounts: [{ id: 'mine', label: 'My Angel One', connected: true, availableRs: 25258, netRs: 25662 }],
      usableCashRs: 25258,
      note: 'capped',
    },
    earn: {
      liveOrders: false,
      startedRs: 25258,
      equityRs: 26110,
      netRs: 852,
      todayRs: 140,
      seeded: true,
      lastMessage: 'Next session: BUY CE × 1 on NIFTY 50. Stake ₹25,258.',
      pending: {
        signalDay: '2026-12-08',
        bookId: 'nifty',
        bookName: 'NIFTY 50',
        strategyName: 'Close momentum',
        dir: 1,
        qty: 1,
        instrument: 'BUY CE',
        workingCapital: 25258,
      },
      fills: [
        {
          tradeDay: '2026-12-08',
          bookName: 'NIFTY 50',
          instrument: 'BUY CE',
          qty: 1,
          pnl: 140,
          equityRs: 26110,
        },
      ],
    },
    desk: {
      strategyId: 'close_mom',
      strategyName: 'Close momentum',
      booksWon: 4,
      booksTried: 5,
      line: 'Close momentum is the EOD pick — dual-profit on 4/5 books.',
    },
    books: [
      {
        id: 'nifty',
        name: 'NIFTY 50',
        symbol: '^NSEI',
        profitableBoth: true,
        pick: {
          id: 'close_mom',
          name: 'Close momentum',
          blurb: 'Follow today’s close versus yesterday’s close into the next open.',
          v10Net: 1840,
          v20Net: 3620,
          v10Trades: 22,
          v20Trades: 22,
          v10WinPct: 61,
          v20WinPct: 61,
          v10Working: 10000,
          v20Working: 20000,
        },
        next10k: {
          dir: 1,
          reason: 'close above prior close',
          instrument: 'BUY CE',
          qty: 1,
        },
      },
      {
        id: 'crudeoilmini',
        name: 'CRUDEOILMINI',
        profitableBoth: false,
        pick: null,
      },
    ],
  });
  const view = signal<AngelConnectView>({
    accounts: [
      {
        id: 'mine',
        label: 'My Angel One',
        connected: true,
        clientcode: 'M1',
        loggedAt: null,
        lastError: null,
        funds: { availableRs: 25258, netRs: 25662 },
      },
      {
        id: 'wife',
        label: "Wife's Angel One",
        connected: false,
        clientcode: '',
        loggedAt: null,
        lastError: null,
        funds: null,
      },
    ],
    lastMessage: null,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EodDeskComponent],
      providers: [
        {
          provide: EodDeskService,
          useValue: {
            report,
            busy: signal(false),
            error: signal(''),
            load: async () => undefined,
            run: async () => undefined,
          },
        },
        {
          provide: AngelConnectService,
          useValue: {
            view,
            busy: signal(false),
            book: (id: string) => view().accounts.find((a) => a.id === id),
            refresh: async () => undefined,
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(EodDeskComponent);
    fixture.detectChanges();
  });

  it('shows the compounding Palagai book ahead of the 10k/20k research sample', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="eod-desk"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="eod-earn"]')?.textContent).toMatch(/25,258/);
    expect(el.querySelector('[data-testid="eod-earn"]')?.textContent).toMatch(/26,110/);
    expect(el.querySelector('[data-testid="eod-pending"]')?.textContent).toMatch(/BUY CE/);
    expect(el.textContent).toMatch(/NIFTY 50/);
    expect(el.textContent).toMatch(/Close momentum/);
    expect(el.textContent).toMatch(/No live orders|Not guaranteed/);
    expect(el.querySelector('[data-testid="eod-run"]')?.textContent).toMatch(/Run tonight/);
    expect(el.querySelector('[data-testid="eod-headline"]')?.textContent).toMatch(/Research sample/);
    expect(el.querySelector('[data-testid="eod-book-nifty"]')?.textContent).toMatch(/Sample profit at 10k and 20k/);
    expect(el.querySelector('[data-testid="eod-book-crudeoilmini"]')?.textContent).toMatch(/No dual-profit method/);
  });

  it('shows Angel available cash as the capital-protection cap', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="eod-funds"]')?.textContent).toMatch(/25,258/);
    expect(el.textContent).toMatch(/Angel available cash is the stake/);
  });
});
