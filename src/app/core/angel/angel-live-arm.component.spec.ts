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
    expect(el.querySelector('[data-testid="angel-live-lots"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="angel-live-lots"]')?.getAttribute('placeholder')).toBe('1');
    const api = fixture.componentInstance['live'];
    api.lotsInput.set('');
    expect(api.resolvedLots()).toBe(1);
    api.lotsInput.set('3');
    expect(api.resolvedLots()).toBe(3);
    expect(el.querySelector('[data-testid="angel-live-manager"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="angel-live-ticket"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="angel-live-ticket"] table')?.textContent).toMatch(/Trade/);
    expect(el.querySelector('[data-testid="angel-live-ticket"] table')?.textContent).toMatch(/After Angel One fees/);
    expect(el.querySelector('[data-testid="angel-live-ticket"] table')?.textContent).toMatch(/Angel One charges/);
    expect(el.querySelector('[data-testid="angel-live-ticket-trade"]')?.textContent).toMatch(/1 lot CE\/PE/);
    expect(el.querySelector('[data-testid="angel-live-ticket-pnl"]')?.textContent).toMatch(/TP/);
    expect(el.querySelector('[data-testid="angel-live-ticket-charges"]')?.textContent).toMatch(/Angel ₹40/);
    expect(el.querySelector('[data-testid="angel-live-manager-entry"]')?.textContent).toMatch(/Start live|Hunt|CE/);
    expect(el.querySelector('[data-testid="angel-live-now"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="angel-live-path"]')?.textContent).toMatch(/Path/);
    expect(el.querySelector('[data-testid="angel-live-scout"]')?.textContent).toMatch(/Scout/);
    expect(el.querySelector('[data-testid="angel-live-skeptic"]')?.textContent).toMatch(/Skeptic/);
    expect(el.querySelector('[data-testid="angel-live-pay"]')?.textContent).toMatch(/Pay/);
    expect(el.querySelector('[data-testid="angel-live-judge"]')?.textContent).toMatch(/Judge/);
    expect(el.querySelector('[data-testid="angel-live-improve"]')?.textContent).toMatch(/Improve/);
    expect(el.querySelector('[data-testid="angel-live-exit"]')?.textContent).toMatch(/Exit/);
    expect(el.querySelector('[data-testid="angel-live-exit-line"]')?.textContent).toMatch(/23:10/);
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
      lastMessage: 'Checked 17:45. No PDHL / OR / trap. Next 5m close hunts CE or PE.',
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
    expect(el.querySelector('[data-testid="angel-live-now-action"]')?.textContent).toMatch(/Checked 17:45/);
    expect(el.querySelector('[data-testid="angel-live-hunt"]')?.textContent).toMatch(/long CE \/ short PE/);
    expect(el.querySelector('[data-testid="angel-live-now-fut"]')?.textContent).toMatch(/CRUDEOILM18DEC26FUT/);
    expect(el.querySelector('[data-testid="angel-live-now-buy"]')?.textContent).toMatch(/1 lot CE\/PE/);
    expect(el.querySelector('[data-testid="angel-live-now-cash"]')?.textContent).toMatch(/13,948/);
    expect(el.querySelector('[data-testid="angel-live-now-cash"]')?.textContent).toMatch(/fits 1 lot CE\/PE/);
    expect(el.querySelector('[data-testid="angel-live-now-day"]')?.textContent).toMatch(/Day/);
    expect(el.querySelector('[data-testid="angel-live-now-week"]')?.textContent).toMatch(/Week/);
    expect(el.querySelector('[data-testid="angel-live-now-tick"]')?.textContent).toMatch(/17:50 IST/);
    expect(el.querySelector('[data-testid="angel-live-path"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="angel-live-scout"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="angel-live-skeptic"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="angel-live-pay"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="angel-live-judge"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="angel-live-now-path"]')?.textContent).toMatch(/CE if tape pays up|5m bars/);
    expect(el.querySelector('[data-testid="angel-live-now-scout"]')?.textContent).toMatch(/Path names CE or PE|Each 5m close hunts/);
    expect(el.querySelector('[data-testid="angel-live-now-pay"]')?.textContent).toMatch(/Angel One fees|cover/);
    expect(el.querySelector('[data-testid="angel-live-now-skeptic"]')?.textContent).toMatch(/No setup to block/);
    expect(el.querySelector('[data-testid="angel-live-now-judge"]')?.textContent).toMatch(/Hunt the next close/);
    expect(el.querySelector('[data-testid="angel-live-improve-line"]')?.textContent).toMatch(/Learning from the next 1 lot/);
    expect(el.querySelector('[data-testid="angel-live-exit-line"]')?.textContent).toMatch(/scratch −10/);
    expect(el.querySelector('[data-testid="angel-live-manager-entry"]')?.textContent).toMatch(/Hunt/);
    expect(el.querySelector('[data-testid="angel-live-manager-enter-when"]')?.textContent).toMatch(/17:55/);
    expect(el.querySelector('[data-testid="angel-live-manager-exit"]')?.textContent).toMatch(/FUT \+25|TP \+25|Exit when first/);
    expect(el.querySelector('[data-testid="angel-live-manager-exit-when"]')?.textContent).toMatch(/Exit when first of/);
    expect(el.querySelector('[data-testid="angel-live-manager-exit-when"]')?.textContent).toMatch(/23:10/);
    expect(el.querySelector('[data-testid="angel-live-ticket-trade"]')?.textContent).toMatch(/1 lot CE\/PE/);
    expect(el.querySelector('[data-testid="angel-live-ticket-charges"]')?.textContent).toMatch(/₹20 buy/);
  });

  it('shows Path, Scout, Skeptic, Pay, and Judge as five cards', () => {
    const live = fixture.componentInstance['live'];
    live.money.set({
      enabled: true,
      liveOrders: true,
      lastMessage: 'Skeptic: Trap lost last time — skip.',
      debate: {
        path: { dir: -1, mode: 'trend', net: -18, why: 'Tape −18 pts. Path is PE.' },
        scout: { dir: -1, rule: 'trap', why: 'Take short on trap at 18:40.' },
        skeptic: { veto: true, why: ['Trap lost last time — skip.'] },
        pay: { ok: false, why: 'Trap already lost. Do not spend cash on it.' },
        judge: { enter: false, why: 'Trap lost last time — skip.' },
      },
      learn: { sitToday: true, improve: 'Lost already — sit the rest of today to protect cash. Skip trap.' },
      fills: [],
    });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="angel-live-now-badge"]')?.textContent).toMatch(/Avoid/);
    expect(el.querySelector('[data-testid="angel-live-path-badge"]')?.textContent).toMatch(/PE/);
    expect(el.querySelector('[data-testid="angel-live-scout-badge"]')?.textContent).toMatch(/Propose/);
    expect(el.querySelector('[data-testid="angel-live-skeptic-badge"]')?.textContent).toMatch(/Avoid/);
    expect(el.querySelector('[data-testid="angel-live-pay-badge"]')?.textContent).toMatch(/Wait/);
    expect(el.querySelector('[data-testid="angel-live-judge-badge"]')?.textContent).toMatch(/Flat/);
    expect(el.querySelector('[data-testid="angel-live-now-path"]')?.textContent).toMatch(/Path is PE/);
    expect(el.querySelector('[data-testid="angel-live-now-scout"]')?.textContent).toMatch(/Take short on trap/);
    expect(el.querySelector('[data-testid="angel-live-now-skeptic"]')?.textContent).toMatch(/Trap lost/);
    expect(el.querySelector('[data-testid="angel-live-now-pay"]')?.textContent).toMatch(/Do not spend cash/);
    expect(el.querySelector('[data-testid="angel-live-now-judge"]')?.textContent).toMatch(/Trap lost/);
    expect(el.querySelector('[data-testid="angel-live-improve-badge"]')?.textContent).toMatch(/Sit/);
    expect(el.querySelector('[data-testid="angel-live-improve-line"]')?.textContent).toMatch(/protect cash/);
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
    expect(fill.entrySuggest).toMatch(/No new entry/);
    expect(fill.exitSuggest).toMatch(/Hold/);
    expect(fill.exitWhen).toMatch(/Exit when first of/);
    expect(fill.exitWhen).toMatch(/23:10/);
    expect(fill.managerOpen).toMatch(/CRUDEOILM16DEC2610000CE/);
    expect(fill.ticketTrade).toMatch(/CRUDEOILM16DEC2610000CE ×1/);
    expect(fill.ticketPnl).toMatch(/Open/);
    expect(fill.ticketCharges).toMatch(/Angel ₹40/);
    const pe = viewNow({
      enabled: true,
      fills: [{ instrument: 'CRUDEOILM16DEC267300PE', qty: 1, entry: 124.95, side: 'S', futEntry: 7349, stop: 105, target: 150 }],
    });
    expect(pe.exitWhen).toMatch(/option ₹150/);
    expect(pe.exitWhen).toMatch(/FUT 7324/);
    expect(pe.exitWhen).toMatch(/23:10/);
    expect(pe.exitWhen).not.toMatch(/Set on fill/);
    const pending = viewNow({
      enabled: true,
      pending: { signalT: '17:40', dir: 1 },
      lastMessage: 'Daily-min long at 17:40 — waiting next bar confirm.',
    });
    expect(pending.badge).toBe('Confirming');
    expect(pending.pending).toMatch(/Confirming 17:40 long/);
    expect(pending.entrySuggest).toMatch(/Confirming long/);
    expect(pending.entryWhen).toMatch(/17:40/);
    expect(pending.exitSuggest).toMatch(/If filled/);
    expect(pending.exitWhen).toMatch(/Exit when first of/);
    expect(pending.exitWhen).toMatch(/23:10/);
    const cash = viewNow({ enabled: true, cashRs: 13_948, cashOk: true, buy: '1 lot CE/PE' });
    expect(cash.cash).toMatch(/13,948/);
    expect(cash.buy).toBe('1 lot CE/PE');
    const twoLots = viewNow({ enabled: true, lots: 2, buy: '2 lots CE/PE', cashRs: 13_948, cashOk: true });
    expect(twoLots.buy).toBe('2 lots CE/PE');
    expect(twoLots.cash).toMatch(/2 lots CE\/PE/);
    const fight = viewNow({
      enabled: true,
      debate: {
        scout: { dir: 1, why: 'Take long on PDHL at 10:05.' },
        skeptic: { veto: false, why: ['No veto.'] },
        judge: { enter: false, why: 'Waiting next bar confirm.' },
      },
      pending: { signalT: '10:05', dir: 1 },
    });
    expect(fight.badge).toBe('Confirming');
    expect(fight.scout).toMatch(/PDHL/);
    expect(fight.scoutBadge).toBe('Propose');
    expect(fight.skeptic).toBe('No veto.');
    expect(fight.skepticBadge).toBe('Clear');
    expect(fight.judge).toMatch(/Waiting next bar confirm/);
    expect(fight.judgeBadge).toBe('Wait');
    const cut = viewNow({
      enabled: true,
      fills: [{ instrument: 'CRUDEOILM16DEC2610000CE', qty: 1, entry: 148, stop: 128, target: 173 }],
      debate: {
        phase: 'exit',
        scout: { dir: 0, flatten: false, why: 'Hold 1 lot. −2 · 25 to TP · 18 to SL.' },
        skeptic: { veto: false, why: ['No veto. Hold.'] },
        judge: { enter: false, flatten: false, why: 'Hold. SL / scratch / TP / 23:10 still live.' },
      },
    });
    expect(cut.scoutTitle).toBe('Cut');
    expect(cut.skepticTitle).toBe('Hold');
    expect(cut.judgeTitle).toBe('Flatten');
    expect(cut.scoutBadge).toBe('Hold');
    expect(cut.judgeBadge).toBe('Hold');
    expect(cut.scout).toMatch(/Hold 1 lot/);
    const sell = viewNow({
      enabled: true,
      fills: [{ instrument: 'CRUDEOILM16DEC2610000CE', qty: 1, entry: 148, stop: 128, target: 173 }],
      debate: {
        phase: 'exit',
        scout: { dir: -1, flatten: true, why: 'Adverse −10. Scratch to protect cash.' },
        skeptic: { veto: false, why: ['No veto. Flatten.'] },
        judge: { enter: false, flatten: true, why: 'Confirm flatten (SCRATCH).' },
      },
    });
    expect(sell.scoutBadge).toBe('Cut');
    expect(sell.judgeBadge).toBe('Sell');
    expect(sell.judge).toMatch(/SCRATCH/);
    const done = viewNow({
      enabled: true,
      lastExit: { reason: 'SCRATCH', pts: -10, rule: 'orb', signalT: '14:50' },
      learn: { sitToday: true, improve: 'Lost already — sit the rest of today to protect cash.' },
      debate: {
        phase: 'exit',
        scout: { dir: -1, flatten: true, why: 'OR fade SCRATCH −10 at 14:50. 1 lot is out.' },
        skeptic: { veto: true, why: ['Lost already today — protect cash. No re-entry.'] },
        judge: { enter: false, flatten: true, why: 'Flatten done (SCRATCH). Stay flat.' },
      },
    });
    expect(done.scoutTitle).toBe('Cut');
    expect(done.judgeTitle).toBe('Flatten');
    expect(done.judgeBadge).toBe('Sell');
    expect(done.judge).toMatch(/Flatten done/);
  });

  it('asks for TOTP when the Angel session is dead', () => {
    const dead = viewNow(
      {
        enabled: true,
        lastError: 'Angel One session expired. Enter TOTP.',
        lastMessage: 'Angel One session expired. Enter TOTP on Angel Connection.',
      },
      'Angel One session expired. Enter TOTP.',
    );
    expect(dead.badge).toBe('TOTP');
    expect(dead.action).toMatch(/Enter TOTP/);
    expect(dead.scout).toMatch(/session expired/);
    expect(dead.skeptic).toMatch(/Stay flat/);
    expect(dead.judge).toMatch(/Enter TOTP/);
    expect(dead.improve).toMatch(/Enter TOTP/);
    expect(dead.issue).toMatch(/TOTP/);
  });

  it('shows TOTP when sessionOk is false after Start', () => {
    const dead = viewNow({ enabled: true, sessionOk: false, lastMessage: 'Angel One session missing. Open Angel Connection and enter TOTP.' });
    expect(dead.badge).toBe('TOTP');
    expect(dead.issue).toMatch(/TOTP/);
  });

  it('titles Improve as Prefer PDHL instead of Protect cash', () => {
    const prefer = viewNow({
      enabled: true,
      learn: { bestRule: 'pdhl', sitToday: false, improve: 'Prefer PDHL (net +44).' },
    });
    expect(prefer.improveTitle).toBe('Prefer PDHL');
    expect(prefer.improveBadge).toBe('Prefer');
    expect(prefer.improve).toBe('Prefer PDHL (net +44).');
    const sit = viewNow({ enabled: true, learn: { sitToday: true, improve: 'Lost already — protect cash.' } });
    expect(sit.improveTitle).toBe('Protect cash');
  });

  it('hunts PE after CE longs lost instead of sitting', () => {
    const n = viewNow({
      enabled: true,
      dayRs: -514,
      tradesToday: 10,
      learn: { sitToday: false, skipLong: true, improve: 'CE longs lost — hunt PE.' },
      debate: {
        scout: { dir: -1, rule: 'trap', why: 'Take short on trap at 16:05.' },
        skeptic: { veto: false, why: ['No veto.'] },
        judge: { enter: true, why: 'Confirm trap short.' },
      },
    });
    expect(n.improveTitle).not.toBe('Protect cash');
    expect(n.improve).toMatch(/hunt PE/i);
    expect(n.judgeBadge).toBe('Buy');
    expect(n.day).toMatch(/Day −₹514/);
  });

  it('shows Angel HTTP 403 as the issue, not TOTP', () => {
    const blocked = viewNow(
      { enabled: true, sessionOk: true },
      'Angel One refused the request (HTTP 403). Waiting, then retry. If it stays, reconnect Angel One.',
    );
    expect(blocked.badge).toBe('Angel');
    expect(blocked.issue).toMatch(/HTTP 403/);
    expect(blocked.badge).not.toBe('TOTP');
  });

  it('shows day and week rupee P&L on the Now card', () => {
    const pnl = viewNow({ enabled: true, dayRs: -194, weekRs: -415, dayNetPts: -19.4, weekNetPts: -41.5, tradesToday: 1 });
    expect(pnl.day).toMatch(/Day −₹194/);
    expect(pnl.week).toMatch(/Week −₹415/);
    expect(pnl.trades).toMatch(/1 today/);
  });

  it('shows Closed and the MCX message after flatten', () => {
    const n = viewNow({
      enabled: true,
      sessionOk: true,
      lastMessage: 'MCX closed 23:10 IST. Armed for 10:00 IST. Day P&L stays on the Now card.',
    });
    expect(n.badge).toBe('Closed');
    expect(n.issue).toMatch(/MCX closed/);
  });

  it('shows the flatten plan and the last scratch', () => {
    const plan = viewNow({ enabled: true });
    expect(plan.exitBadge).toBe('Plan');
    expect(plan.exit).toMatch(/SL −20/);
    expect(plan.exit).toMatch(/23:10/);
    const open = viewNow({
      enabled: true,
      fills: [{ instrument: 'CRUDEOILM16DEC2610000CE', qty: 1, entry: 148, stop: 128, target: 173 }],
    });
    expect(open.exitBadge).toBe('Hold');
    expect(open.exit).toMatch(/SL 128/);
    expect(open.exit).toMatch(/scratch 138/);
    const out = viewNow({
      enabled: true,
      lastExit: { reason: 'SCRATCH', pts: -10, rule: 'orb', instrument: 'CRUDEOILM16DEC267750CE' },
    });
    expect(out.exitBadge).toBe('Scratch');
    expect(out.exit).toMatch(/−10/);
  });

  it('shows trade, P&L and Angel charges on the ticket card', () => {
    const plan = viewNow({ enabled: true, lots: 1 });
    expect(plan.ticketBadge).toBe('Plan');
    expect(plan.ticketTrade).toMatch(/qty 10/);
    expect(plan.ticketPnl).toMatch(/\+₹250/);
    expect(plan.ticketPnl).toMatch(/after charges/);
    expect(plan.ticketCharges).toMatch(/Angel ₹40/);
    expect(plan.ticketCharges).toMatch(/total ₹/);
    const closed = viewNow({
      enabled: true,
      lastExit: {
        reason: 'TARGET',
        pts: 14.3,
        instrument: 'CRUDEOILM16DEC267250PE',
        entry: 127.15,
        exit: 141.45,
        qty: 1,
      },
    });
    expect(closed.ticketBadge).toBe('TP');
    expect(closed.ticketTrade).toMatch(/CRUDEOILM16DEC267250PE/);
    expect(closed.ticketPnl).toMatch(/\+₹143/);
    expect(closed.ticketPnl).toMatch(/after Angel charges/);
    expect(closed.ticketCharges).toMatch(/₹20 buy \+ ₹20 sell/);
    const two = viewNow({ enabled: true, lots: 2 });
    expect(two.ticketTrade).toMatch(/2 lots/);
    expect(two.ticketTrade).toMatch(/qty 20/);
    expect(two.ticketCharges).toMatch(/Angel ₹40/);
  });

  it('lists every Angel Crude Mini ticket plus a Total row', () => {
    const out = viewNow({
      enabled: true,
      tickets: [
        {
          instrument: 'CRUDEOILM16DEC267100PE',
          lots: 1,
          qty: 10,
          buy: 133.95,
          sell: 145.35,
          open: false,
          gross: 114,
          charges: 49.2,
          net: 64.8,
          brokerage: 40,
          gst: 7.2,
          ctt: 0.73,
          mcx: 1.17,
          stamp: 0.04,
        },
        {
          instrument: 'CRUDEOILM16DEC267150PE',
          lots: 2,
          qty: 20,
          buy: 133.53,
          sell: 146.15,
          open: false,
          gross: 252.4,
          charges: 58.1,
          net: 194.3,
          brokerage: 40,
        },
        {
          instrument: 'CRUDEOILM16DEC267200PE',
          lots: 2,
          qty: 20,
          buy: 134.22,
          sell: 144.82,
          open: false,
          gross: 212,
          charges: 57.4,
          net: 154.6,
          brokerage: 40,
        },
        {
          instrument: 'CRUDEOILM16DEC267250PE',
          lots: 1,
          qty: 10,
          buy: 127.7,
          sell: 142.5,
          open: false,
          gross: 148,
          charges: 49.1,
          net: 98.9,
          brokerage: 40,
        },
        {
          instrument: 'CRUDEOILM16DEC267300PE',
          lots: 1,
          qty: 10,
          buy: 124.95,
          sell: 140,
          open: false,
          gross: 150.5,
          charges: 48.9,
          net: 101.6,
          brokerage: 40,
        },
      ],
    });
    expect(out.ticketBadge).toBe('5 tickets');
    expect(out.ticketRows.length).toBe(6);
    expect(out.ticketRows[0].trade).toMatch(/CRUDEOILM 16-Dec-26 7100 PE/);
    expect(out.ticketRows[0].pnl).toMatch(/\+₹64\.80 after Angel One/);
    expect(out.ticketRows[0].pnl).toMatch(/gross \+₹114\.00/);
    expect(out.ticketRows[0].charges).toMatch(/₹20 × 2 orders/);
    expect(out.ticketRows[1].trade).toMatch(/×2/);
    expect(out.ticketRows[4].pnl).toMatch(/after Angel One/);
    const total = out.ticketRows[5];
    expect(total.total).toBe(true);
    expect(total.trade).toMatch(/Total/);
    expect(total.pnl).toMatch(/\+₹614\.20 after Angel One/);
    expect(total.pnl).toMatch(/gross \+₹876\.90/);
  });
});
