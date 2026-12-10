import { Component, computed, inject } from '@angular/core';
import { AngelLiveApiService, AngelLiveMoney } from './angel-live-api.service';

@Component({
  selector: 'app-angel-live-arm',
  standalone: true,
  templateUrl: './angel-live-arm.component.html',
  styleUrl: './angel-live-arm.component.css',
})
export class AngelLiveArmComponent {
  protected readonly live = inject(AngelLiveApiService);
  protected readonly now = computed(() => viewNow(this.live.money(), this.live.lastError()));

  protected onConfirm(ev: Event): void {
    this.live.confirm.set(!!(ev.target as HTMLInputElement | null)?.checked);
  }

  protected start(): void {
    if (!this.live.confirm()) {
      this.live.lastError.set('Tick confirm first.');
      return;
    }
    void this.live.start();
  }

  protected stop(): void {
    void this.live.stop();
  }
}

export function viewNow(
  money: AngelLiveMoney | null,
  lastError = '',
): {
  badge: string;
  tone: string;
  action: string;
  fut: string;
  option: string;
  buy: string;
  cash: string;
  fill: string;
  pending: string;
  tick: string;
  trades: string;
  scout: string;
  scoutBadge: string;
  scoutTone: string;
  skeptic: string;
  skepticBadge: string;
  skepticTone: string;
  judge: string;
  judgeBadge: string;
  judgeTone: string;
  improve: string;
  improveBadge: string;
  improveTone: string;
  error: string;
} {
  const fill = money?.fills?.[0];
  const pending = money?.pending;
  const live = money?.enabled === true || money?.liveOrders === true;
  const dir = pending && (pending.dir === -1 || pending.dir === 'S') ? 'short' : 'long';
  const debate = money?.debate;
  const error = String(lastError || money?.lastError || '').trim();
  const sessionDead = /TOTP|session expired|Invalid Token|AG8001/i.test(error);
  let badge = 'Idle';
  let tone = 'info';
  if (sessionDead) {
    badge = 'TOTP';
    tone = 'down';
  } else if (live && fill) {
    badge = 'In trade';
    tone = 'down';
  } else if (live && debate?.skeptic?.veto) {
    badge = 'Avoid';
    tone = 'down';
  } else if (live && pending) {
    badge = 'Confirming';
    tone = 'down';
  } else if (live) {
    badge = 'Watching';
    tone = 'down';
  }
  const action = sessionDead
    ? money?.lastMessage || error || 'Angel One session expired. Enter TOTP.'
    : money?.lastMessage || (live ? 'Watching Crude Mini.' : 'Idle. Tick confirm, then Start live.');
  return {
    badge,
    tone,
    action,
    fut: money?.fut?.tradingSymbol || '—',
    option: money?.option?.tradingSymbol || fill?.instrument || '—',
    buy: money?.buy || '1 lot CE/PE',
    cash: cashLine(money),
    fill: fill
      ? `${fill.instrument} ×${fill.qty || 1} @ ₹${Math.round(Number(fill.entry) || 0)} · SL ${fill.stop} · TP ${fill.target}`
      : '',
    pending: pending?.signalT ? `Confirming ${pending.signalT} ${dir}` : '',
    tick: money?.lastTick ? istClock(money.lastTick) : '',
    trades: live ? `${money?.tradesToday || 0} today` : '',
    scout: sessionDead
      ? debate?.scout?.why || 'Cannot scan Crude Mini — Angel session expired.'
      : debate?.scout?.why || 'No PDHL / OR fade / trap yet.',
    scoutBadge: debate?.scout?.dir ? 'Propose' : 'Sit',
    scoutTone: debate?.scout?.dir ? 'down' : 'info',
    skeptic: sessionDead
      ? (Array.isArray(debate?.skeptic?.why) ? debate.skeptic.why.join(' ') : debate?.skeptic?.why) ||
        'No live session. Stay flat.'
      : Array.isArray(debate?.skeptic?.why)
        ? debate.skeptic.why.join(' ')
        : debate?.skeptic?.why || 'No setup to block.',
    skepticBadge: sessionDead || debate?.skeptic?.veto ? 'Avoid' : 'Clear',
    skepticTone: sessionDead || debate?.skeptic?.veto ? 'down' : 'info',
    judge: sessionDead
      ? debate?.judge?.why || 'Enter TOTP on Angel Connection. No confirm.'
      : debate?.judge?.why || 'No confirm. Stay flat.',
    judgeBadge: debate?.judge?.enter ? 'Buy' : live && pending ? 'Wait' : sessionDead ? 'TOTP' : 'Flat',
    judgeTone: debate?.judge?.enter ? 'down' : sessionDead ? 'down' : 'info',
    improve: sessionDead
      ? 'Session dead. Enter TOTP so 1 lot CE/PE can scan again.'
      : money?.learn?.improve || 'Learning from the next 1 lot fill. Cash first.',
    improveBadge: sessionDead ? 'TOTP' : money?.learn?.sitToday ? 'Sit' : money?.learn?.bestRule ? 'Prefer' : 'Learn',
    improveTone: sessionDead || money?.learn?.sitToday ? 'down' : 'info',
    error,
  };
}

function cashLine(money: AngelLiveMoney | null): string {
  const n = Number(money?.cashRs);
  if (!Number.isFinite(n)) return '—';
  const rs = `₹${Math.round(n).toLocaleString('en-IN')}`;
  if (money?.cashOk === false) return `${rs} · too small for 1 lot CE/PE`;
  return `${rs} · fits 1 lot CE/PE`;
}

function istClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const ist = new Date(d.getTime() + 330 * 60 * 1000);
  return `${String(ist.getUTCHours()).padStart(2, '0')}:${String(ist.getUTCMinutes()).padStart(2, '0')}`;
}
