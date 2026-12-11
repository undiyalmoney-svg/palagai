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
  scoutTitle: string;
  scoutBadge: string;
  scoutTone: string;
  skeptic: string;
  skepticTitle: string;
  skepticBadge: string;
  skepticTone: string;
  judge: string;
  judgeTitle: string;
  judgeBadge: string;
  judgeTone: string;
  improve: string;
  improveBadge: string;
  improveTone: string;
  exit: string;
  exitBadge: string;
  exitTone: string;
  error: string;
  issue: string;
  day: string;
  week: string;
} {
  const fill = money?.fills?.[0];
  const pending = money?.pending;
  const live = money?.enabled === true || money?.liveOrders === true;
  const dir = pending && (pending.dir === -1 || pending.dir === 'S') ? 'short' : 'long';
  const debate = money?.debate;
  const exitPhase = debate?.phase === 'exit' || !!fill;
  const error = String(lastError || money?.lastError || '').trim();
  const sessionDead =
    /TOTP|session expired|Invalid Token|AG8001/i.test(error) ||
    (live && money?.sessionOk === false);
  const blocked = /HTTP 403|rate limit|Too many requests|status code 403/i.test(error);
  const closed = /MCX closed/i.test(String(money?.lastMessage || ''));
  let badge = 'Idle';
  let tone = 'info';
  if (sessionDead) {
    badge = 'TOTP';
    tone = 'down';
  } else if (live && blocked) {
    badge = 'Angel';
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
  } else if (live && closed) {
    badge = 'Closed';
    tone = 'info';
  } else if (live) {
    badge = 'Watching';
    tone = 'down';
  }
  const action = sessionDead
    ? money?.lastMessage || error || 'Angel One session expired. Enter TOTP on Angel Connection.'
    : blocked
      ? error
      : money?.lastMessage || (live ? 'Watching Crude Mini.' : 'Idle. Tick the box, then Start live.');
  const issue = sessionDead
    ? error || money?.lastMessage || 'Enter TOTP on Angel Connection.'
    : error || (live && closed ? String(money?.lastMessage || '').trim() : '');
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
    trades: `${money?.tradesToday || 0} today`,
    scout: sessionDead
      ? debate?.scout?.why || 'Cannot scan Crude Mini — Angel session expired.'
      : debate?.scout?.why || 'Each 5m close hunts PDHL / OR fade / trap. Long = CE, short = PE.',
    scoutTitle: exitPhase ? 'Cut' : 'Entry',
    scoutBadge: exitPhase ? (debate?.scout?.flatten ? 'Cut' : 'Hold') : debate?.scout?.dir ? 'Propose' : 'Hunt',
    scoutTone: debate?.scout?.flatten || debate?.scout?.dir ? 'down' : 'info',
    skeptic: sessionDead
      ? (Array.isArray(debate?.skeptic?.why) ? debate.skeptic.why.join(' ') : debate?.skeptic?.why) ||
        'No live session. Stay flat.'
      : Array.isArray(debate?.skeptic?.why)
        ? debate.skeptic.why.join(' ')
        : debate?.skeptic?.why || 'No setup to block.',
    skepticTitle: exitPhase ? 'Hold' : 'Avoid',
    skepticBadge: sessionDead || debate?.skeptic?.veto ? (exitPhase ? 'Hold' : 'Avoid') : 'Clear',
    skepticTone: sessionDead || debate?.skeptic?.veto ? 'down' : 'info',
    judge: sessionDead
      ? debate?.judge?.why || 'Enter TOTP on Angel Connection. No confirm.'
      : debate?.judge?.why || (exitPhase ? 'Hold. FUT SL / scratch / TP / 23:10 still live.' : 'No 5m setup. Hunt the next close.'),
    judgeTitle: exitPhase ? 'Flatten' : 'Confirm',
    judgeBadge: debate?.judge?.flatten
      ? 'Sell'
      : debate?.judge?.enter
        ? 'Buy'
        : live && pending
          ? 'Wait'
          : sessionDead
            ? 'TOTP'
            : exitPhase
              ? 'Hold'
              : 'Flat',
    judgeTone: debate?.judge?.flatten || debate?.judge?.enter || sessionDead ? 'down' : 'info',
    improve: sessionDead
      ? 'Session dead. Enter TOTP so 1 lot CE/PE can scan again.'
      : money?.learn?.improve || 'Learning from the next 1 lot fill. Cash first.',
    improveBadge: sessionDead ? 'TOTP' : money?.learn?.sitToday ? 'Sit' : money?.learn?.bestRule ? 'Prefer' : 'Learn',
    improveTone: sessionDead || money?.learn?.sitToday ? 'down' : 'info',
    ...exitView(money, sessionDead),
    error,
    issue,
    day: rsLine(money?.dayRs, money?.dayNetPts, 'Day'),
    week: rsLine(money?.weekRs, money?.weekNetPts, 'Week'),
  };
}

function exitView(
  money: AngelLiveMoney | null,
  sessionDead: boolean,
): { exit: string; exitBadge: string; exitTone: string } {
  const plan = money?.exitPlan;
  const sl = Number(plan?.slPts) || 20;
  const scratch = Number(plan?.scratchPts) || 10;
  const tp = Number(plan?.targetPts) || 25;
  const flatten = plan?.flatten || '23:10';
  const line = `FUT SL −${sl} · scratch −${scratch} · TP +${tp} · flatten ${flatten} IST`;
  if (sessionDead) {
    return { exit: `No flatten until TOTP. ${line}`, exitBadge: 'TOTP', exitTone: 'down' };
  }
  const fill = money?.fills?.[0];
  if (fill) {
    const entry = Math.round(Number(fill.entry) || 0);
    return {
      exit: `Open ${fill.instrument} @ ₹${entry} · SL ${fill.stop} · scratch ${Math.max(1, entry - scratch)} · TP ${fill.target} · ${flatten} IST`,
      exitBadge: 'Hold',
      exitTone: 'down',
    };
  }
  const last = money?.lastExit;
  if (last && Number.isFinite(Number(last.pts))) {
    const pts = Number(last.pts);
    const signed = pts > 0 ? `+${pts}` : `${pts}`;
    const reason = String(last.reason || 'flat');
    const badge =
      reason === 'SCRATCH' ? 'Scratch' : reason === 'TARGET' ? 'TP' : reason === 'EOD' ? 'EOD' : reason === 'SL' ? 'SL' : 'Out';
    const name = last.instrument || last.rule || '1 lot';
    return {
      exit: `${name} ${reason} ${signed}. ${line}`,
      exitBadge: badge,
      exitTone: pts < 0 ? 'down' : 'info',
    };
  }
  return { exit: line, exitBadge: 'Plan', exitTone: 'info' };
}

function rsLine(rs: number | undefined, pts: number | undefined, label: string): string {
  const n = Number.isFinite(Number(rs)) ? Number(rs) : Number.isFinite(Number(pts)) ? Math.round(Number(pts) * 10) : NaN;
  if (!Number.isFinite(n)) return `${label} —`;
  const signed = n > 0 ? `+₹${n.toLocaleString('en-IN')}` : n < 0 ? `−₹${Math.abs(n).toLocaleString('en-IN')}` : '₹0';
  return `${label} ${signed}`;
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
