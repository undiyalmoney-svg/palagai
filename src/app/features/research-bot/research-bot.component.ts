import { isPlatformBrowser } from '@angular/common';
import { Component, ElementRef, OnDestroy, OnInit, PLATFORM_ID, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BrokerProfileService } from '../../core/broker-profile/broker-profile.service';
import {
  RESEARCH_TICK_MS,
  digestFromView,
  findingFromView,
  kindBadge,
  lostRows,
  paperTestsFromView,
  planRows,
  profitableRows,
  quotesFromView,
  shouldPaperFromTape,
  testedRows,
} from './research-build';
import {
  ResearchChatMessage,
  ResearchFinding,
  ResearchPaperIntent,
  ResearchView,
} from './research-bot.models';
import { ResearchBotService } from './research-bot.service';
import { ResearchMemoryStore } from './research-memory.store';
import { ResearchPaperStore } from './research-paper.store';

const LIVE_REFUSE =
  'Live trade is not allowed. This bot paper-tests stocks, options, straddles and strangles. It will not place a live Angel order.';

function wantsLiveTrade(q: string): boolean {
  const s = String(q || '').toLowerCase();
  if (!s.trim()) return false;
  const live = /\b(live|real[- ]?time|real money|real order)\b/.test(s);
  const paper = /\bpaper\b/.test(s);
  const place = /\bplace\s+(an?\s+)?(live\s+)?order\b/.test(s);
  const action = /\b(buy|sell|short|long|entry|exit|execute|order|trade)\b/.test(s);
  const readOnly =
    /\b(position|positions|book|pnl|trade book|fills?|research|analy[sz]e|scan|how is|what is|find)\b/.test(s);
  if (place && !paper) return true;
  if (live && action && paper) return true;
  if (live && action && !readOnly) return true;
  if (/\b(buy|sell)\s+(it\s+)?live\b/.test(s)) return true;
  return false;
}

@Component({
  selector: 'app-research-bot',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './research-bot.component.html',
  styleUrl: './research-bot.component.css',
})
export class ResearchBotComponent implements OnInit, OnDestroy {
  private readonly api = inject(ResearchBotService);
  private readonly profiles = inject(BrokerProfileService);
  private readonly platformId = inject(PLATFORM_ID);
  protected readonly paper = inject(ResearchPaperStore);
  protected readonly memory = inject(ResearchMemoryStore);

  protected readonly view = signal<ResearchView | null>(null);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly asking = signal(false);
  protected readonly running = signal(false);
  protected readonly runs = signal(0);
  protected readonly note = signal('');
  protected readonly draft = signal('');
  protected readonly messages = signal<ResearchChatMessage[]>([
    {
      role: 'bot',
      text: 'Press Start. I analyze every second, paper-test every name, and confirm which sleeve pays after brokerage. Fake money. Live trade is not allowed.',
    },
  ]);
  protected readonly grantChecked = signal(true);
  protected readonly digest = computed(() => digestFromView(this.view()));
  protected readonly profitable = computed(() => profitableRows(this.view()));
  protected readonly lost = computed(() => lostRows(this.view()));
  protected readonly tested = computed(() => testedRows(this.view()));
  protected readonly plans = computed(() => planRows(this.view()));
  protected readonly kicker = computed(() => {
    if (!this.running()) return 'Paper idle';
    if (this.view()?.histActive) return '5m candle research';
    if (this.view()?.strategy?.tenK || this.view()?.tenK) return '₹10k book';
    if (this.view()?.strategy?.lossCalc || this.view()?.lossCalc) return 'Loss calc';
    if (this.view()?.strategy?.lossLearner || this.view()?.lossLearner) return 'Loss-day lesson';
    if (this.view()?.strategy?.dailyMaker || this.view()?.dailyMaker) return 'Daily maker';
    if (this.view()?.strategy?.tapeFinding || this.view()?.tapeFinding) return 'Entry finding';
    if (this.view()?.strategy?.histCheck || this.view()?.histCheck) return 'History check';
    return 'LIVE paper · every second';
  });
  protected readonly kindBadge = kindBadge;
  private readonly thread = viewChild<ElementRef<HTMLUListElement>>('thread');

  private timer: ReturnType<typeof setInterval> | null = null;
  private tickLock = false;

  protected readonly rupee = (n: number | null | undefined) =>
    n == null || !Number.isFinite(Number(n))
      ? '—'
      : Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.paper.hydrate();
      this.memory.hydrate();
      this.grantChecked.set(this.memory.paperGranted());
      void this.resumeIfDroplet();
    }
  }

  ngOnDestroy(): void {
    this.clearPoll();
  }

  protected start(): void {
    if (this.running()) return;
    this.running.set(true);
    this.error.set('');
    this.push(
      'bot',
      'Started on the droplet. Paper trade is fully granted. I paper-test stocks, options, straddles and strangles after brokerage, and keep going if Chrome closes. A small gross win can still be a loss. Not a guaranteed live profit. Live trade is not allowed.',
    );
    void this.armAndPoll();
  }

  protected stop(): void {
    this.clearPoll();
    if (this.running()) {
      this.running.set(false);
      this.push('bot', `Stopped after ${this.runs()} research run${this.runs() === 1 ? '' : 's'}. Live trade is not allowed.`);
    }
    void this.api.stop().catch(() => undefined);
  }

  protected async tick(): Promise<void> {
    if (!this.running() || this.tickLock) return;
    this.tickLock = true;
    this.busy.set(true);
    try {
      const snap = await this.api.load(this.profiles.selectedId());
      if (!this.running()) return;
      if (snap.liveTrading) {
        this.error.set(LIVE_REFUSE);
        this.stop();
        return;
      }
      this.view.set(snap);
      if (snap.paper) this.paper.hydrateServer(snap.paper);
      this.paper.mergeQuotes(quotesFromView(snap));
      const n = this.runs() + 1;
      this.runs.set(n);
      const finding = findingFromView(snap, n);
      this.memory.prepend(finding);
      if (this.memory.paperGranted() && shouldPaperFromTape(snap)) {
        const result = [this.applyPaper(finding), this.applyTests(paperTestsFromView(snap))]
          .filter(Boolean)
          .join(' ');
        if (result) this.note.set(result);
      }
    } catch (err) {
      this.error.set(this.err(err) || 'Could not read live Angel research data.');
    } finally {
      this.busy.set(false);
      this.tickLock = false;
    }
  }

  protected grantAllPaperTests(): void {
    if (!this.grantChecked() || this.memory.paperGranted()) return;
    this.memory.setPaperGranted(true);
    const pending = [...this.memory.pending()].reverse();
    const notes: string[] = [];
    for (const finding of pending) {
      const result = this.applyPaper(finding);
      if (result) notes.push(`#${finding.n}`);
    }
    const extra = this.applyTests(paperTestsFromView(this.view()));
    const result =
      notes.length > 0 || extra
        ? `All paper tests granted. I paper-tested straddles, stocks and options. Paper P&L is the fake-money number at the top. Live trade is not allowed.`
        : 'All paper tests granted. Future tape picks paper-test without asking. Live trade is not allowed.';
    this.note.set(result);
    this.push('bot', result);
  }

  protected onGrantCheck(ev: Event): void {
    const on = (ev.target as HTMLInputElement).checked;
    this.grantChecked.set(on);
    if (!on && this.memory.paperGranted()) {
      this.memory.setPaperGranted(false);
      this.push(
        'bot',
        'Paper-test grant withdrawn. New findings wait for approval again. Live trade is not allowed.',
      );
    }
  }

  private beginPoll(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), RESEARCH_TICK_MS);
  }

  private clearPoll(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async resumeIfDroplet(): Promise<void> {
    try {
      const st = await this.api.status();
      if (!st?.dropletPlacing) return;
      this.running.set(true);
      this.push(
        'bot',
        'Droplet is still researching after Chrome closed. Paper trade is fully granted. Rank is after charges. Live trade is not allowed.',
      );
      this.beginPoll();
      void this.tick();
    } catch {
      /* idle until Start */
    }
  }

  private async armAndPoll(): Promise<void> {
    try {
      await this.api.start(this.profiles.selectedId());
    } catch (err) {
      this.error.set(this.err(err) || 'Could not arm droplet research.');
      this.running.set(false);
      return;
    }
    this.beginPoll();
    await this.tick();
  }

  private applyPaper(finding: ResearchFinding): string {
    if (finding.approved || finding.dismissed) return '';
    if (!finding.paper || finding.paper.px == null) {
      this.memory.mark(finding.id, { approved: true });
      return '';
    }
    if (this.paper.hasIntent(finding.paper)) {
      this.memory.mark(finding.id, { approved: true });
      return '';
    }
    const result = this.paper.apply(finding.paper);
    this.memory.mark(finding.id, { approved: true });
    return result;
  }

  private applyTests(intents: ResearchPaperIntent[]): string {
    const notes: string[] = [];
    for (const intent of intents) {
      if (!intent || this.paper.hasIntent(intent)) continue;
      notes.push(this.paper.apply(intent));
    }
    return notes.join(' ');
  }

  protected async ask(text?: string): Promise<void> {
    const question = String(text ?? this.draft()).trim();
    if (!question || this.asking()) return;
    this.draft.set('');
    this.push('user', question);
    if (wantsLiveTrade(question)) {
      this.push('bot', LIVE_REFUSE, true);
      return;
    }
    this.asking.set(true);
    try {
      const reply = await this.api.ask({
        question,
        accountId: this.profiles.selectedId(),
        paper: this.paper.snapshot(),
        snapshot: this.view(),
      });
      if (reply.liveTrading || reply.refusedLive) {
        this.push('bot', reply.answer || LIVE_REFUSE, true);
        return;
      }
      if (reply.paperIntent && reply.paperIntent.action !== 'results') {
        if (!this.memory.paperGranted()) {
          this.push(
            'bot',
            'Paper is off. Tick Paper on, then Grant. Live trade is not allowed.',
          );
          return;
        }
        const result = this.paper.apply(reply.paperIntent);
        this.note.set(result);
        this.push('bot', [reply.answer, result].filter(Boolean).join(' '));
        return;
      }
      this.push('bot', reply.answer || this.tellFindings());
    } catch (err) {
      this.push('bot', this.err(err) || 'Could not answer. Live trade is not allowed.');
    } finally {
      this.asking.set(false);
    }
  }

  protected tone(n: number | null | undefined): 'up' | 'down' | 'flat' {
    const x = Number(n);
    if (x > 0) return 'up';
    if (x < 0) return 'down';
    return 'flat';
  }

  private tellFindings(): string {
    const top = this.memory.findings()[0];
    if (!top) return 'No findings yet. Press Start. Live trade is not allowed.';
    return top.summary;
  }

  private push(role: 'user' | 'bot', text: string, refusedLive = false): void {
    this.messages.update((list) => [...list, { role, text, refusedLive }].slice(-40));
    setTimeout(() => {
      const el = this.thread()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  private err(err: unknown): string {
    if (err && typeof err === 'object' && 'error' in err) {
      const body = (err as { error?: { message?: string } }).error;
      if (body?.message) return body.message;
    }
    return err && typeof err === 'object' && 'message' in err ? String((err as Error).message) : '';
  }
}
