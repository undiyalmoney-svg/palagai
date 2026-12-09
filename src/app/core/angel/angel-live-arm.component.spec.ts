import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';
import { AngelLiveArmComponent, viewNow } from './angel-live-arm.component';

describe('AngelLiveArmComponent', () => {
  let fixture: ComponentFixture<AngelLiveArmComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AngelLiveArmComponent],
      providers: [provideHttpClient()],
    }).compileComponents();
    fixture = TestBed.createComponent(AngelLiveArmComponent);
    fixture.detectChanges();
  });

  it('shows Start live and a Now card for Crude Mini on Angel One', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="angel-live-arm"]')).toBeTruthy();
    expect(el.textContent).toMatch(/Live Crude Mini/);
    expect(el.querySelector('[data-testid="angel-live-start"]')?.textContent).toMatch(/Start live/);
    expect(el.querySelector('[data-testid="angel-live-confirm"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="angel-live-now"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="angel-live-now-action"]')?.textContent).toMatch(/Idle/);
    expect(el.querySelector('[data-testid="angel-live-now-fut"]')?.textContent).toMatch(/—/);
    expect(el.textContent).not.toMatch(/Not a guaranteed profit/);
    expect(el.textContent).not.toMatch(/Confirm, then Start/);
  });

  it('fills the Now card from the live worker', () => {
    const live = fixture.componentInstance['live'];
    live.money.set({
      enabled: true,
      liveOrders: true,
      lastMessage: 'Watching 17:45. No daily-min close.',
      fut: { tradingSymbol: 'CRUDEOILM18DEC26FUT' },
      option: null,
      lastTick: '2026-12-09T12:20:00.000Z',
      tradesToday: 0,
      fills: [],
      cashRs: 13_948,
      buy: '1 lot CE/PE',
      cashOk: true,
    });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="angel-live-now-badge"]')?.textContent).toMatch(/Watching/);
    expect(el.querySelector('[data-testid="angel-live-now-action"]')?.textContent).toMatch(/Watching 17:45/);
    expect(el.querySelector('[data-testid="angel-live-now-fut"]')?.textContent).toMatch(/CRUDEOILM18DEC26FUT/);
    expect(el.querySelector('[data-testid="angel-live-now-buy"]')?.textContent).toMatch(/1 lot CE\/PE/);
    expect(el.querySelector('[data-testid="angel-live-now-cash"]')?.textContent).toMatch(/13,948/);
    expect(el.querySelector('[data-testid="angel-live-now-cash"]')?.textContent).toMatch(/fits 1 lot CE\/PE/);
    expect(el.querySelector('[data-testid="angel-live-now-tick"]')?.textContent).toMatch(/17:50 IST/);
    expect(el.querySelector('[data-testid="angel-live-now-scout"]')?.textContent).toMatch(/—/);
    expect(el.querySelector('[data-testid="angel-live-now-skeptic"]')?.textContent).toMatch(/—/);
    expect(el.querySelector('[data-testid="angel-live-now-judge"]')?.textContent).toMatch(/—/);
  });

  it('shows Scout, Skeptic, and Judge on the Now card', () => {
    const live = fixture.componentInstance['live'];
    live.money.set({
      enabled: true,
      liveOrders: true,
      lastMessage: 'Skeptic: Trap lost last time — skip.',
      debate: {
        scout: { dir: -1, rule: 'trap', why: 'Take short on trap at 18:40.' },
        skeptic: { veto: true, why: ['Trap lost last time — skip.'] },
        judge: { enter: false, why: 'Trap lost last time — skip.' },
      },
      fills: [],
    });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="angel-live-now-badge"]')?.textContent).toMatch(/Avoid/);
    expect(el.querySelector('[data-testid="angel-live-now-scout"]')?.textContent).toMatch(/Take short on trap/);
    expect(el.querySelector('[data-testid="angel-live-now-skeptic"]')?.textContent).toMatch(/Trap lost/);
    expect(el.querySelector('[data-testid="angel-live-now-judge"]')?.textContent).toMatch(/Trap lost/);
  });
});

describe('viewNow', () => {
  it('names an open fill and a pending confirm', () => {
    const fill = viewNow({
      enabled: true,
      fills: [{ instrument: 'CRUDEOILM16DEC2610000CE', qty: 1, entry: 148, stop: 128, target: 173 }],
    });
    expect(fill.badge).toBe('In trade');
    expect(fill.fill).toMatch(/CRUDEOILM16DEC2610000CE ×1/);
    const pending = viewNow({
      enabled: true,
      pending: { signalT: '17:40', dir: 1 },
      lastMessage: 'Daily-min long at 17:40 — waiting next bar confirm.',
    });
    expect(pending.badge).toBe('Confirming');
    expect(pending.pending).toMatch(/Confirming 17:40 long/);
    const cash = viewNow({ enabled: true, cashRs: 13_948, cashOk: true, buy: '1 lot CE/PE' });
    expect(cash.cash).toMatch(/13,948/);
    expect(cash.buy).toBe('1 lot CE/PE');
    const fight = viewNow({
      enabled: true,
      debate: {
        scout: { why: 'Take long on PDHL at 10:05.' },
        skeptic: { veto: false, why: ['No veto.'] },
        judge: { enter: false, why: 'Waiting next bar confirm.' },
      },
      pending: { signalT: '10:05', dir: 1 },
    });
    expect(fight.badge).toBe('Confirming');
    expect(fight.scout).toMatch(/PDHL/);
    expect(fight.skeptic).toBe('No veto.');
    expect(fight.judge).toMatch(/Waiting next bar confirm/);
  });
});
