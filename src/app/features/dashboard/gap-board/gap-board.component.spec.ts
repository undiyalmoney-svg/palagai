import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, beforeEach } from 'vitest';
import { GapApiService, GapView } from './gap-api.service';
import { GapBoardComponent } from './gap-board.component';
import { AngelConnectService } from '../../../core/angel/angel-connect.service';
import { BrokerProfileService } from '../../../core/broker-profile/broker-profile.service';

const view: GapView = {
  connected: true,
  needTotp: false,
  message: null,
  asOf: '2026-12-16T04:15:00.000Z',
  indices: {
    up: [
      {
        id: 'nifty',
        symbol: 'Nifty 50',
        label: 'Nifty 50',
        kind: 'index',
        exchange: 'NSE',
        open: 26120,
        prevClose: 26000,
        last: 26150,
        gapPts: 120,
        gapPct: 0.46,
        side: 'up',
        filled: false,
      },
      {
        id: 'sensex',
        symbol: 'SENSEX',
        label: 'Sensex',
        kind: 'index',
        exchange: 'BSE',
        open: 85200,
        prevClose: 85000,
        last: 85100,
        gapPts: 200,
        gapPct: 0.24,
        side: 'up',
        filled: false,
      },
    ],
    down: [
      {
        id: 'banknifty',
        symbol: 'Nifty Bank',
        label: 'Bank Nifty',
        kind: 'index',
        exchange: 'NSE',
        open: 58900,
        prevClose: 59200,
        last: 58850,
        gapPts: -300,
        gapPct: -0.51,
        side: 'down',
        filled: false,
      },
    ],
    rest: [],
  },
  stocks: {
    up: [
      {
        id: 'RELIANCE',
        symbol: 'RELIANCE',
        label: 'RELIANCE',
        kind: 'stock',
        exchange: 'NSE',
        open: 1400,
        prevClose: 1370,
        last: 1405,
        gapPts: 30,
        gapPct: 2.19,
        side: 'up',
        filled: false,
      },
    ],
    down: [
      {
        id: 'TCS',
        symbol: 'TCS',
        label: 'TCS',
        kind: 'stock',
        exchange: 'NSE',
        open: 3000,
        prevClose: 3120,
        last: 3010,
        gapPts: -120,
        gapPct: -3.85,
        side: 'down',
        filled: false,
      },
    ],
    rest: [],
  },
};

describe('GapBoardComponent', () => {
  let fixture: ComponentFixture<GapBoardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GapBoardComponent],
      providers: [
        provideRouter([]),
        {
          provide: GapApiService,
          useValue: {
            view: signal(view),
            busy: signal(false),
            note: signal(''),
            refresh: async () => undefined,
          },
        },
        {
          provide: AngelConnectService,
          useValue: { refresh: async () => undefined },
        },
        {
          provide: BrokerProfileService,
          useValue: { selectedId: () => 'mine' },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(GapBoardComponent);
    fixture.detectChanges();
  });

  it('shows index and Nifty 50 stock gap up and gap down from open vs previous close', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="gap-index-nifty"]')?.textContent).toMatch(/Gap up/);
    expect(el.querySelector('[data-testid="gap-index-nifty"]')?.textContent).toMatch(/\+0\.46%/);
    expect(el.querySelector('[data-testid="gap-index-banknifty"]')?.textContent).toMatch(/Gap down/);
    expect(el.querySelector('[data-testid="gap-index-sensex"]')?.textContent).toMatch(/Gap up/);
    expect(el.querySelector('[data-testid="gap-up-stocks"]')?.textContent).toMatch(/RELIANCE/);
    expect(el.querySelector('[data-testid="gap-up-stocks"]')?.textContent).toMatch(/CE picks/);
    expect(el.querySelector('[data-testid="gap-down-stocks"]')?.textContent).not.toMatch(/TCS/);
    expect(el.querySelector('[data-testid="gap-down-empty"]')?.textContent).toMatch(/holding the open/);
    expect(el.textContent).toMatch(/correct stock/i);
    expect(el.querySelector('[data-testid="gap-stock-results"]')?.textContent).toMatch(/Select these/);
    expect(el.querySelector('[data-testid="gap-result-ce"]')?.textContent).toMatch(/RELIANCE/);
    expect(el.querySelector('[data-testid="gap-result-ce"]')?.textContent).toMatch(/Take CE/);
    expect(el.querySelector('[data-testid="gap-result-pe-empty"]')?.textContent).toMatch(/Skip PE/);
  });

  it('names the tape so empty CE/PE is not mistaken for a quiet market', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="gap-tape"]')?.textContent).toMatch(/CE pick/);
    expect(el.querySelector('[data-testid="gap-tape"]')?.getAttribute('data-kind')).toBe('picks');
  });

  it('show all gaps reveals names that have faded', () => {
    const el = fixture.nativeElement as HTMLElement;
    const toggle = el.querySelector('[data-testid="gap-toggle-all"]') as HTMLButtonElement;
    toggle.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="gap-down-stocks"]')?.textContent).toMatch(/TCS/);
    expect(el.querySelector('[data-testid="gap-down-stocks"]')?.textContent).toMatch(/Fading/);
  });
});

describe('GapBoardComponent disconnected tape', () => {
  let fixture: ComponentFixture<GapBoardComponent>;

  beforeEach(async () => {
    const idle: GapView = {
      connected: false,
      needTotp: true,
      message: 'Connect Angel One first.',
      asOf: null,
      indices: { up: [], down: [], rest: [] },
      stocks: { up: [], down: [], rest: [] },
      picks: { up: [], down: [], minGapPct: 0.5 },
    };
    await TestBed.configureTestingModule({
      imports: [GapBoardComponent],
      providers: [
        provideRouter([]),
        {
          provide: GapApiService,
          useValue: {
            view: signal(idle),
            busy: signal(false),
            note: signal('Connect Angel One first.'),
            refresh: async () => undefined,
          },
        },
        {
          provide: AngelConnectService,
          useValue: { refresh: async () => undefined },
        },
        {
          provide: BrokerProfileService,
          useValue: { selectedId: () => 'mine' },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(GapBoardComponent);
    fixture.detectChanges();
  });

  it('does not pretend empty CE/PE is a quiet tape', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="gap-tape"]')?.getAttribute('data-kind')).toBe('disconnected');
    expect(el.querySelector('[data-testid="gap-result-ce-empty"]')?.textContent).toMatch(/Connect Angel One/);
    expect(el.querySelector('[data-testid="gap-result-pe-empty"]')?.textContent).toMatch(/Connect Angel One/);
    expect(el.querySelector('[data-testid="gap-result-ce-empty"]')?.textContent).not.toMatch(/holding the open/);
  });
});

describe('GapBoardComponent faded tape', () => {
  let fixture: ComponentFixture<GapBoardComponent>;

  beforeEach(async () => {
    const faded: GapView = {
      ...view,
      stocks: { up: [], down: view.stocks.down, rest: [] },
      picks: { up: [], down: [], minGapPct: 0.5 },
    };
    await TestBed.configureTestingModule({
      imports: [GapBoardComponent],
      providers: [
        provideRouter([]),
        {
          provide: GapApiService,
          useValue: {
            view: signal(faded),
            busy: signal(false),
            note: signal(''),
            refresh: async () => undefined,
          },
        },
        {
          provide: AngelConnectService,
          useValue: { refresh: async () => undefined },
        },
        {
          provide: BrokerProfileService,
          useValue: { selectedId: () => 'mine' },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(GapBoardComponent);
    fixture.detectChanges();
  });

  it('empty lists mean stocks moved then faded, not a broken feed', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="gap-tape"]')?.getAttribute('data-kind')).toBe('faded');
    expect(el.querySelector('[data-testid="gap-tape"]')?.textContent).toMatch(/Stocks did move/);
    expect(el.querySelector('[data-testid="gap-down-empty"]')?.textContent).toMatch(/Show all gaps/);
  });
});
