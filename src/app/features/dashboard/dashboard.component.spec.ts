import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it, beforeEach } from 'vitest';
import { AuthService } from '../../core/auth/auth.service';
import { KiteFundsService } from '../../core/services/kite-funds.service';
import { AngelConnectService } from '../../core/angel/angel-connect.service';
import type { AngelConnectView } from '../../core/angel/angel-connect.service';
import { UiDialogService } from '../../shared/ui/dialog/ui-dialog.service';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent navigation', () => {
  let fixture: ComponentFixture<DashboardComponent>;
  let router: Router;

  beforeEach(async () => {
    if (typeof window !== 'undefined' && !window.matchMedia) {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: () => ({
          matches: false,
          media: '',
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
          dispatchEvent: () => false,
        }),
      });
    }
    const user = signal({
      id: '1',
      username: 'Devil',
      role: 'owner',
      modules: ['token', 'backtest', 'crude', 'test'],
    });
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        provideHttpClient(),
        provideRouter([
          { path: 'dashboard/get-token', component: DashboardComponent },
          { path: 'dashboard/angel', component: DashboardComponent },
          { path: 'dashboard/gap', component: DashboardComponent },
          { path: 'dashboard/trade', component: DashboardComponent },
          { path: 'dashboard/eod', component: DashboardComponent },
          { path: 'dashboard/crude-best', component: DashboardComponent },
          { path: 'dashboard/crude-oil', component: DashboardComponent },
          { path: 'dashboard/sniper', component: DashboardComponent },
          { path: 'dashboard/order-test', component: DashboardComponent },
          { path: 'login', component: DashboardComponent },
          { path: 'dashboard/heatmap', component: DashboardComponent },
          { path: 'dashboard/paper', component: DashboardComponent },
        ]),
        {
          provide: AuthService,
          useValue: {
            hasModule: () => true,
            isPublic: () => false,
            isAuthenticated: () => true,
            currentUser: user.asReadonly(),
            ensureHydratedFromStorage: () => true,
            refreshMe: async () => true,
            refreshMeStrict: async () => true,
            getToken: () => 'tok',
            logout: () => undefined,
            dismissAdminMessage: async () => undefined,
          },
        },
        {
          provide: UiDialogService,
          useValue: { confirm: async () => false },
        },
        {
          provide: KiteFundsService,
          useValue: {
            funds: signal(null),
            busy: signal(false),
            error: signal(''),
            refresh: async () => undefined,
          },
        },
        {
          provide: AngelConnectService,
          useValue: {
            view: signal<AngelConnectView>({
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
            }),
            busy: signal(false),
            book: (id: string) =>
              id === 'mine'
                ? {
                    id: 'mine',
                    label: 'My Angel One',
                    connected: true,
                    clientcode: 'M1',
                    loggedAt: null,
                    lastError: null,
                    funds: { availableRs: 125000, netRs: 130000 },
                  }
                : undefined,
            refresh: async () => undefined,
          },
        },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    await router.navigateByUrl('/dashboard/get-token');
    fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
  });

  it('has no Historical Backtest tab', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="nav-backtest"]')).toBeNull();
    expect(el.textContent).not.toMatch(/Historical Backtest/i);
  });

  it('lists Gap and Angel One as primary nav', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="nav-gap"]')?.textContent).toMatch(/Gap/i);
    expect(el.querySelector('[data-testid="nav-angel"]')?.textContent).toMatch(/Angel One Connection/i);
    expect(el.querySelector('[data-testid="nav-heatmap"]')?.textContent).toMatch(/Heatmap/i);
    expect(el.querySelector('[data-testid="nav-paper-lab"]')?.textContent).toMatch(/Paper Lab/i);
    expect(el.querySelector('[data-testid="nav-research-bot"]')?.textContent).toMatch(/Research bot/i);
    expect(el.querySelector('[data-testid="nav-kite"]')).toBeNull();
    expect(el.querySelector('[data-testid="nav-trade"]')).toBeNull();
    expect(el.querySelector('[data-testid="nav-eod"]')).toBeNull();
    expect(el.querySelector('[data-testid="nav-arise"]')).toBeNull();
    expect(el.querySelector('[data-testid="nav-crude"]')).toBeNull();
    expect(el.querySelector('[data-testid="nav-sniper"]')).toBeNull();
  });

  it('keeps Arise, Sniper and Crude Best reachable', async () => {
    fixture.componentInstance['go']('/dashboard/crude-oil');
    await fixture.whenStable();
    expect(router.url).toBe('/dashboard/crude-oil');
    fixture.componentInstance['go']('/dashboard/sniper');
    await fixture.whenStable();
    expect(router.url).toBe('/dashboard/sniper');
    fixture.componentInstance['go']('/dashboard/crude-best');
    await fixture.whenStable();
    expect(router.url).toBe('/dashboard/crude-best');
  });

  it('does not list Paper test', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="nav-paper-14k"]')).toBeNull();
    expect(el.textContent).not.toMatch(/Paper test/i);
  });

  it('shows Angel available cash for the selected book in the header', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.funds-chip')?.textContent).toMatch(/Funds ₹125,000/);
  });
});
