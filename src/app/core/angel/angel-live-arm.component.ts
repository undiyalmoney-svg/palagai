import { Component, computed, inject } from '@angular/core';
import { AngelLiveApiService, AngelLiveFill, AngelLiveMoney } from './angel-live-api.service';
import { ticketNow, ticketRows, TicketRow } from './crude-mini-ticket';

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

  protected onLots(ev: Event): void {
    this.live.lotsInput.set((ev.target as HTMLInputElement | null)?.value ?? '');
  }

  protected saveLots(): void {
    void this.live.saveLots();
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
  path: string;
  pathTitle: string;
  pathBadge: string;
  pathTone: string;
  scout: string;
  scoutTitle: string;
  scoutBadge: string;
  scoutTone: string;
  skeptic: string;
  skepticTitle: string;
  skepticBadge: string;
  skepticTone: string;
  pay: string;
  payTitle: string;
  payBadge: string;
  payTone: string;
  judge: string;
  judgeTitle: string;
  judgeBadge: string;
  judgeTone: string;
  improve: string;
  improveTitle: string;
  improveBadge: string;
  improveTone: string;
  exit: string;
  exitBadge: string;
  exitTone: string;
  error: string;
  issue: string;
  day: string;
  week: string;
  managerBadge: string;
  managerTone: string;
  managerNow: string;
  entrySuggest: string;
  entryWhen: string;
  exitSuggest: string;
  exitWhen: string;
  managerCall: string;
  managerOpen: string;
  ticketBadge: string;
  ticketTone: string;
  ticketTrade: string;
  ticketPnl: string;
  ticketCharges: string;
  ticketRows: TicketRow[];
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
    buy: money?.buy || lotPhrase(money?.lots),
    cash: cashLine(money),
    fill: fill
      ? `${fill.instrument} ×${fill.qty || lotsOf(money?.lots)} @ ₹${Math.round(Number(fill.entry) || 0)} · SL ${fill.stop} · TP ${fill.target}`
      : '',
    pending: pending?.signalT ? `Confirming ${pending.signalT} ${dir}` : '',
    tick: money?.lastTick ? istClock(money.lastTick) : '',
    trades: `${money?.tradesToday || 0} today`,
    path: sessionDead
      ? debate?.path?.why || 'No tape until TOTP. Cannot pick CE or PE.'
      : debate?.path?.why || 'Read last 5m bars. CE if tape pays up, PE if tape pays down.',
    pathTitle: exitPhase ? 'Hold path' : 'CE / PE',
    pathBadge: sessionDead
      ? 'TOTP'
      : debate?.path?.dir === -1
        ? 'PE'
        : debate?.path?.dir === 1
          ? 'CE'
          : debate?.path?.mode === 'chop'
            ? 'Chop'
            : 'Hunt',
    pathTone: debate?.path?.dir || debate?.path?.mode === 'chop' ? 'down' : 'info',
    scout: sessionDead
      ? debate?.scout?.why || 'Cannot scan Crude Mini — Angel session expired.'
      : debate?.scout?.why || 'Path names CE or PE. Next impulse bar in that direction buys it.',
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
    pay: sessionDead
      ? debate?.pay?.why || 'No session. Do not spend cash.'
      : debate?.pay?.why || 'Only buy when the path can cover Angel One fees.',
    payTitle: exitPhase ? 'Protect' : 'Pay',
    payBadge: sessionDead ? 'TOTP' : debate?.pay?.ok ? 'Pay' : 'Wait',
    payTone: sessionDead || debate?.pay?.ok === false ? 'down' : 'info',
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
      ? `Session dead. Enter TOTP so ${lotPhrase(money?.lots)} can scan again.`
      : money?.learn?.improve || `Learning from the next ${lotPhrase(money?.lots)} fill. Cash first.`,
    improveTitle: sessionDead
      ? 'Protect cash'
      : money?.learn?.sitToday
        ? 'Protect cash'
        : money?.learn?.bestRule === 'pdhl'
          ? 'Prefer PDHL'
          : money?.learn?.bestRule === 'orb'
            ? 'Prefer OR fade'
            : money?.learn?.bestRule === 'trap'
              ? 'Prefer trap'
              : 'Learn from fills',
    improveBadge: sessionDead ? 'TOTP' : money?.learn?.sitToday ? 'Sit' : money?.learn?.bestRule ? 'Prefer' : 'Learn',
    improveTone: sessionDead || money?.learn?.sitToday ? 'down' : 'info',
    ...exitView(money, sessionDead),
    error,
    issue,
    day: rsLine(money?.dayRs, money?.dayNetPts, 'Day'),
    week: rsLine(money?.weekRs, money?.weekNetPts, 'Week'),
    ...managerView({
      money,
      live,
      fill,
      pending,
      debate,
      sessionDead,
      blocked,
      closed,
      badge,
      action,
      dir,
    }),
    ...ticketView(money),
  };
}

function ticketView(money: AngelLiveMoney | null): {
  ticketBadge: string;
  ticketTone: string;
  ticketTrade: string;
  ticketPnl: string;
  ticketCharges: string;
  ticketRows: TicketRow[];
} {
  const t = ticketNow(money);
  const rows = ticketRows(money);
  const n = (money?.tickets || []).length;
  const first = rows[0];
  return {
    ticketBadge: n ? `${n} tickets` : t.badge,
    ticketTone: t.tone,
    ticketTrade: first.trade,
    ticketPnl: first.pnl,
    ticketCharges: first.charges,
    ticketRows: rows,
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

function managerView({
  money,
  live,
  fill,
  pending,
  debate,
  sessionDead,
  blocked,
  closed,
  badge,
  action,
  dir,
}: {
  money: AngelLiveMoney | null;
  live: boolean;
  fill: AngelLiveFill | undefined;
  pending: AngelLiveMoney['pending'];
  debate: AngelLiveMoney['debate'];
  sessionDead: boolean;
  blocked: boolean;
  closed: boolean;
  badge: string;
  action: string;
  dir: string;
}): {
  managerBadge: string;
  managerTone: string;
  managerNow: string;
  entrySuggest: string;
  entryWhen: string;
  exitSuggest: string;
  exitWhen: string;
  managerCall: string;
  managerOpen: string;
} {
  const plan = money?.exitPlan;
  const sl = Number(plan?.slPts) || 20;
  const scratch = Number(plan?.scratchPts) || 10;
  const tp = Number(plan?.targetPts) || 25;
  const flatten = plan?.flatten || '23:10';
  const rule = ruleName(debate?.scout?.rule || pending?.rule);
  const buy = dir === 'short' ? `${lotWord(money?.lots)} PE` : `${lotWord(money?.lots)} CE`;
  const nextClose = money?.lastTick ? nextFiveIst(money.lastTick) : 'the next 5m close';
  const exitLevels = `FUT TP +${tp} · scratch −${scratch} · SL −${sl}`;
  const exitWhenFirst = `Exit when first of: option +${tp} pts, FUT +${tp} pts, scratch −${scratch} pts, SL −${sl} pts, or ${flatten} IST`;

  let entrySuggest = `Hunt the paying path · long CE / short PE · ${rule === 'setup' ? 'PDHL / OR fade / trap' : rule}`;
  let entryWhen = live ? `Next 5m close ${nextClose} IST · window 10:00–23:00` : 'Tick the box, then Start live · window 10:00–23:00 IST';
  let exitSuggest = `Hold after fill until ${exitWhenFirst}.`;
  let exitWhen = `${exitWhenFirst}.`;
  let managerCall = debate?.judge?.why || (live ? 'Hunt the next close.' : 'Stopped.');
  let managerOpen = money?.fut?.tradingSymbol ? `Flat · scan ${money.fut.tradingSymbol}` : 'Flat';

  if (sessionDead) {
    entrySuggest = 'No entry until TOTP on Angel Connection.';
    entryWhen = 'After TOTP, next 5m close · 10:00–23:00 IST';
    exitSuggest = fill ? 'Cannot flatten until TOTP.' : 'No flatten until TOTP.';
    exitWhen = fill
      ? `Open fill waits for TOTP, then ${exitWhenFirst}.`
      : `${exitWhenFirst}.`;
    managerCall = 'Enter TOTP. No buy, no sell.';
  } else if (blocked) {
    entrySuggest = 'No new entry while Angel is rate-limited.';
    entryWhen = 'Retry after the wait, then next 5m close.';
    exitSuggest = fill ? `Still in trade. ${exitLevels}` : exitSuggest;
    managerCall = action;
  } else if (fill) {
    const entry = Math.round(Number(fill.entry) || 0);
    entrySuggest = `No new entry while this ${lotWord(fill.qty || money?.lots)} is open.`;
    entryWhen = 'After this fill is flat, hunt the next 5m close.';
    exitSuggest = debate?.judge?.flatten
      ? `Sell now. ${debate.judge.why || 'Flatten.'}`
      : `Hold. ${exitWhenFirst}.`;
    const futEntry = Number(fill.futEntry);
    if (futEntry > 0) {
      const d = fill.side === 'S' || fill.side === '-1' ? -1 : 1;
      const tpFut = Math.round(futEntry + d * tp);
      const scratchFut = Math.round(futEntry - d * scratch);
      const slFut = Math.round(futEntry - d * sl);
      const optTp = Math.round(Number(fill.target) || Number(fill.entry) + tp);
      exitWhen = `Exit when first of: option ₹${optTp} (TP), FUT ${tpFut} (TP), ${scratchFut} (scratch), ${slFut} (SL), or ${flatten} IST.`;
    } else {
      exitWhen = `${exitWhenFirst}.`;
    }
    managerCall = debate?.judge?.flatten ? `Sell — ${debate.judge.why || 'flatten'}` : debate?.judge?.why || 'Hold.';
    managerOpen = `${fill.instrument} ×${fill.qty || 1} @ ₹${entry}`;
  } else if (pending?.signalT) {
    entrySuggest = `Confirming ${dir} ${rule} → ${buy}`;
    entryWhen = `Next 5m close after ${pending.signalT} IST · buy if close still ${dir}`;
    exitSuggest = `If filled: hold until ${exitWhenFirst}.`;
    exitWhen = `${exitWhenFirst}.`;
    managerCall = debate?.judge?.why || 'Wait next bar confirm.';
  } else if (debate?.judge?.enter && debate?.scout?.dir) {
    const side = debate.scout.dir < 0 ? 'short' : 'long';
    const lot = debate.scout.dir < 0 ? `${lotWord(money?.lots)} PE` : `${lotWord(money?.lots)} CE`;
    entrySuggest = `Buy ${lot} · ${ruleName(debate.scout.rule)} ${side}`;
    entryWhen = 'This 5m close — Judge confirmed.';
    exitSuggest = `If filled: hold until ${exitWhenFirst}.`;
    exitWhen = `${exitWhenFirst}.`;
    managerCall = debate.judge.why || `Buy ${lot}`;
  } else if (debate?.scout?.dir && debate?.skeptic?.veto) {
    entrySuggest = `None. ${Array.isArray(debate.skeptic.why) ? debate.skeptic.why[0] : debate.skeptic.why || 'Skeptic veto.'}`;
    entryWhen = `Skip this bar · hunt ${nextClose} IST`;
    managerCall = debate.judge?.why || 'Stay flat.';
  } else if (closed) {
    entrySuggest = 'No entry. MCX closed.';
    entryWhen = `10:00 IST tomorrow · ${lotPhrase(money?.lots)}`;
    exitSuggest = `No open fill. Next trade holds until ${exitWhenFirst}.`;
    exitWhen = `${exitWhenFirst}.`;
    managerCall = action;
  }

  return {
    managerBadge: badge,
    managerTone: sessionDead || blocked || !!fill || debate?.judge?.flatten || debate?.judge?.enter ? 'down' : 'info',
    managerNow: action,
    entrySuggest,
    entryWhen,
    exitSuggest,
    exitWhen,
    managerCall,
    managerOpen,
  };
}

function ruleName(rule: string | null | undefined): string {
  const r = String(rule || '').toLowerCase();
  if (r === 'pdhl') return 'PDHL';
  if (r === 'orb' || r === 'orfade' || r === 'or fade') return 'OR fade';
  if (r === 'trap') return 'trap';
  if (r === 'path') return 'path';
  return r || 'setup';
}

function nextFiveIst(iso: string): string {
  const clock = istClock(iso);
  if (!clock) return 'the next 5m close';
  const [h, m] = clock.split(':').map(Number);
  const next = Math.ceil(((h || 0) * 60 + (m || 0) + 1) / 5) * 5;
  if (next >= 24 * 60) return '00:00';
  return `${String(Math.floor(next / 60)).padStart(2, '0')}:${String(next % 60).padStart(2, '0')}`;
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
  const lots = lotPhrase(money?.lots);
  if (money?.cashOk === false) return `${rs} · too small for ${lots}`;
  return `${rs} · fits ${lots}`;
}

function lotsOf(raw: number | null | undefined): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(20, Math.floor(n));
}

function lotWord(raw: number | null | undefined): string {
  const n = lotsOf(raw);
  return n === 1 ? '1 lot' : `${n} lots`;
}

function lotPhrase(raw: number | null | undefined): string {
  return `${lotWord(raw)} CE/PE`;
}

function istClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const ist = new Date(d.getTime() + 330 * 60 * 1000);
  return `${String(ist.getUTCHours()).padStart(2, '0')}:${String(ist.getUTCMinutes()).padStart(2, '0')}`;
}
