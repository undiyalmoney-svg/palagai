import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';
import { NiftyDeskComponent } from './nifty-desk.component';
import { UiDialogService } from '../../../shared/ui/dialog/ui-dialog.service';
import { KiteFundsService } from '../../../core/services/kite-funds.service';
import { AngelConnectService } from '../../../core/angel/angel-connect.service';
import type { AngelConnectView } from '../../../core/angel/angel-connect.service';
import { LivePaperService } from '../../../core/paper-desk/live-paper.service';

describe('NiftyDeskComponent', () => {
  let fixture: ComponentFixture<NiftyDeskComponent>;
  const view = signal<AngelConnectView>({
    accounts: [
      {
        id: 'mine',
        label: 'My Angel One',
        connected: true,
        clientcode: 'M1',
        loggedAt: null,
        lastError: null,
        funds: { availableRs: 125000, netRs: 130000 },
      },
      {
        id: 'wife',
        label: "Wife's Angel One",
        connected: true,
        clientcode: 'W1',
        loggedAt: null,
        lastError: null,
        funds: { availableRs: 80000, netRs: 81000 },
      },
    ],
    lastMessage: null,
  });
  const paperSession = signal({ books: [] as Array<Record<string, unknown>>, hunt: undefined });

  beforeEach(async () => {
    paperSession.set({ books: [], hunt: undefined });
    await TestBed.configureTestingModule({
      imports: [NiftyDeskComponent],
      providers: [
        { provide: UiDialogService, useValue: { confirm: async () => false } },
        {
          provide: KiteFundsService,
          useValue: { funds: signal(null), busy: signal(false), error: signal('') },
        },
        {
          provide: AngelConnectService,
          useValue: {
            view,
            busy: signal(false),
            note: signal(''),
            tests: signal([]),
            book: (id: string) => view().accounts.find((a) => a.id === id),
            refresh: async () => undefined,
          },
        },
        {
          provide: LivePaperService,
          useValue: {
            session: paperSession,
            busy: signal(false),
            liveArmedFor: () => false,
            refresh: async () => undefined,
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(NiftyDeskComponent);
    fixture.detectChanges();
  });

  it('renders the mockup desk without fake P&L', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="nifty-desk"]')).toBeTruthy();
    expect(el.textContent).toMatch(/Trading Dashboard|Algo Trading Dashboard/);
    expect(el.textContent).toMatch(/Fixed ₹2,000/);
    expect(el.textContent).not.toMatch(/₹ 2,150/);
  });

  it('shows planned entry, exit and waiting instrument before a fill', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="nifty-ticket-instrument"]')?.textContent).toMatch(/Not selected yet/);
    expect(el.querySelector('[data-testid="nifty-ticket-entry"]')?.textContent).toMatch(/10:35 Top 10/);
    expect(el.querySelector('[data-testid="nifty-ticket-exit"]')?.textContent).toMatch(/Trail ₹500/);
    expect(el.querySelector('[data-testid="nifty-ticket-trend"]')?.textContent).toMatch(/Waiting/);
  });

  it('shows current Angel funds for the selected book and both books', () => {
    const el = fixture.nativeElement as HTMLElement;
    const funds = el.querySelector('[data-testid="nifty-funds"]');
    expect(funds?.textContent).toMatch(/Your funds/);
    expect(funds?.textContent).toMatch(/My Angel One/);
    expect(funds?.textContent).toMatch(/125,000/);
    expect(el.querySelector('[data-testid="nifty-funds-mine"]')?.textContent).toMatch(/125,000/);
    expect(el.querySelector('[data-testid="nifty-funds-wife"]')?.textContent).toMatch(/80,000/);
  });

  it('shows selected NIFTY instrument, entry and exit on a paper ticket', () => {
    paperSession.set({
      hunt: undefined,
      books: [
        {
          id: 'nifty',
          under: 'nifty',
          desk: 'momentum',
          label: 'Nifty 50',
          instrument: 'Nifty 50',
          structure: 'trend',
          optionType: 'CE',
          strike: 24500,
          expiry: '2026-12-09',
          optionSymbol: 'NIFTY26D0924500CE',
          side: 'long',
          entry: 142.5,
          sl: 120,
          tp: 185,
          last: 148,
          liveRs: 350,
          closedRs: 0,
          fills: [],
          lot: 65,
          entryAt: '2026-12-05T05:15:00.000Z',
        },
      ],
    });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="nifty-ticket-trend"]')?.textContent).toMatch(/Trend/);
    expect(el.querySelector('[data-testid="nifty-ticket-instrument"]')?.textContent).toMatch(/24500 CE/);
    expect(el.querySelector('[data-testid="nifty-ticket-entry"]')?.textContent).toMatch(/142\.50/);
    expect(el.querySelector('[data-testid="nifty-ticket-exit"]')?.textContent).toMatch(/Trail ₹500/);
    expect(el.querySelector('[data-testid="nifty-ticket-exit"]')?.textContent).toMatch(/SL ₹120/);
    expect(el.textContent).toMatch(/Current position/);
    expect(el.textContent).toMatch(/Paper · open/);
  });
});
