import { isPlatformBrowser } from '@angular/common';
import { Component, OnInit, PLATFORM_ID, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BrokerProfileService } from '../../core/broker-profile/broker-profile.service';
import { ResearchChatMessage, ResearchMove, ResearchView } from './research-bot.models';
import { ResearchPaperStore } from './research-paper.store';
import { ResearchBotService } from './research-bot.service';

const LIVE_REFUSE =
  'Live trade is not allowed. This bot only reads Angel One data, answers research questions, and paper-trades.';

const CHIPS = [
  'Best setup',
  'My Angel book',
  'NSE BSE commodity options',
  'Paper the best setup',
  'Paper results',
];

function wantsLiveTrade(q: string): boolean {
  const s = String(q || '').toLowerCase();
  if (!s.trim()) return false;
  const live = /\b(live|real[- ]?time|real money|real order)\b/.test(s);
  const paper = /\bpaper\b/.test(s);
  const place = /\bplace\s+(an?\s+)?(live\s+)?order\b/.test(s);
  const action = /\b(buy|sell|short|long|entry|exit|execute|order|trade)\b/.test(s);
  const readOnly =
    /\b(position|positions|book|pnl|trade book|fills?|research|analy[sz]e|scan|how is|what is)\b/.test(s);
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
export class ResearchBotComponent implements OnInit {
  private readonly api = inject(ResearchBotService);
  private readonly profiles = inject(BrokerProfileService);
  private readonly platformId = inject(PLATFORM_ID);
  protected readonly paper = inject(ResearchPaperStore);

  protected readonly view = signal<ResearchView | null>(null);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly asking = signal(false);
  protected readonly draft = signal('');
  protected readonly messages = signal<ResearchChatMessage[]>([
    {
      role: 'bot',
      text: 'I read Angel One — NSE, BSE, options, commodities, and your book. Ask a question or a paper trade. Live trade is not allowed.',
    },
  ]);
  protected readonly chips = CHIPS;

  protected readonly rupee = (n: number | null | undefined) =>
    n == null || !Number.isFinite(Number(n))
      ? '—'
      : Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) this.paper.hydrate();
    void this.run();
  }

  protected async run(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      const snap = await this.api.load(this.profiles.selectedId());
      this.view.set(snap);
    } catch (err) {
      this.error.set(this.err(err) || 'Could not read Angel One research data.');
    } finally {
      this.busy.set(false);
    }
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
      let textOut = reply.answer || 'No answer.';
      if (reply.paperIntent && reply.paperIntent.action !== 'results') {
        textOut = `${textOut} ${this.paper.apply(reply.paperIntent)}`.trim();
      } else if (reply.paperIntent?.action === 'results') {
        textOut = this.paper.resultsText();
      }
      this.push('bot', textOut);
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

  protected movers(rows: ResearchMove[] | undefined, n = 5): ResearchMove[] {
    return (rows || []).filter((r) => r.last != null).slice(0, n);
  }

  private push(role: 'user' | 'bot', text: string, refusedLive = false): void {
    this.messages.update((list) => [...list, { role, text, refusedLive }]);
  }

  private err(err: unknown): string {
    if (err && typeof err === 'object' && 'error' in err) {
      const body = (err as { error?: { message?: string } }).error;
      if (body?.message) return body.message;
    }
    return err && typeof err === 'object' && 'message' in err ? String((err as Error).message) : '';
  }
}
