import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';
import { NiftyDeskComponent } from './nifty-desk.component';
import { UiDialogService } from '../../../shared/ui/dialog/ui-dialog.service';
import { KiteFundsService } from '../../../core/services/kite-funds.service';
import { AngelConnectService } from '../../../core/angel/angel-connect.service';
import type { AngelConnectView } from '../../../core/angel/angel-connect.service';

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

  beforeEach(async () => {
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

  it('shows current Angel funds for the selected book and both books', () => {
    const el = fixture.nativeElement as HTMLElement;
    const funds = el.querySelector('[data-testid="nifty-funds"]');
    expect(funds?.textContent).toMatch(/Your funds/);
    expect(funds?.textContent).toMatch(/My Angel One/);
    expect(funds?.textContent).toMatch(/125,000/);
    expect(el.querySelector('[data-testid="nifty-funds-mine"]')?.textContent).toMatch(/125,000/);
    expect(el.querySelector('[data-testid="nifty-funds-wife"]')?.textContent).toMatch(/80,000/);
  });
});
