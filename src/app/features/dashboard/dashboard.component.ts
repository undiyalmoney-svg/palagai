import {
  Component,
  NgZone,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter } from 'rxjs/operators';
import { Subscription } from 'rxjs';
import { DecimalPipe } from '@angular/common';
import { AuthService } from '../../core/auth/auth.service';
import { SiteModule } from '../../core/auth/auth.constants';
import { PgIconComponent } from '../../shared/ui/icon/pg-icon.component';
import { UiDialogService } from '../../shared/ui/dialog/ui-dialog.service';
import { KiteFundsService } from '../../core/services/kite-funds.service';
import { ThemeService } from '../../core/theme/theme.service';
import { BrokerProfileService } from '../../core/broker-profile/broker-profile.service';
import { AngelConnectService } from '../../core/angel/angel-connect.service';

interface NavItem {
  label: string;
  shortLabel: string;
  route: string;
  icon: string;
  module: SiteModule | null;
  /** Unique nav/tab test id when two items share a module (e.g. both crude). */
  testId?: string;
  /** false = stay highlighted for nested routes (default: exact match). */
  exact?: boolean;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PgIconComponent, DecimalPipe],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly router     = inject(Router);
  private readonly uiDialog   = inject(UiDialogService);
  private readonly ngZone     = inject(NgZone);
  protected readonly kiteFunds = inject(KiteFundsService);
  protected readonly theme = inject(ThemeService);
  protected readonly profiles = inject(BrokerProfileService);
  protected readonly angel = inject(AngelConnectService);

  protected readonly headerFundsRs = computed(() => {
    const book = this.angel.book(this.profiles.selectedId());
    return book?.funds?.availableRs ?? null;
  });

  private clockTimer:    ReturnType<typeof setInterval>  | null = null;
  private navSub:        Subscription | null = null;
  private progressSub:   Subscription | null = null;
  private onlineHandler:  (() => void) | null = null;
  private offlineHandler: (() => void) | null = null;
  private progressTimer: ReturnType<typeof setTimeout> | null = null;

  /** Route progress bar (0–100) */
  protected readonly navLoading  = signal(false);
  protected readonly navProgress = signal(0);
  protected readonly navError    = signal('');

  /** Network status */
  protected readonly online      = signal(true);
  protected readonly networkSlow = signal(false);

  protected readonly clockLabel = signal('');
  protected readonly pageTitle = signal('Palagai');
  protected readonly pageSubtitle = signal(
    'Kite Connection, Angel One Connection, Trading Dashboard, and EOD Strategy.',
  );
  protected readonly sidebarOpen = signal(true);
  protected readonly profileOpen = signal(false);

  private readonly allNav: NavItem[] = [
    {
      label: 'Gap',
      shortLabel: 'Gap',
      route: '/dashboard/gap',
      icon: 'activity',
      module: 'token',
      testId: 'gap',
    },
    {
      label: 'Angel One Connection',
      shortLabel: 'Angel',
      route: '/dashboard/angel',
      icon: 'zap',
      module: 'token',
      testId: 'angel',
    },
    {
      label: 'Heatmap',
      shortLabel: 'Heat',
      route: '/dashboard/heatmap',
      icon: 'grid',
      module: 'token',
      testId: 'heatmap',
    },
    {
      label: 'Paper Lab',
      shortLabel: 'Paper',
      route: '/dashboard/paper',
      icon: 'trending-up',
      module: 'token',
      testId: 'paper-lab',
    },
    {
      label: 'Research bot',
      shortLabel: 'Bot',
      route: '/dashboard/research',
      icon: 'flask',
      module: 'token',
      testId: 'research-bot',
    },
  ];

  protected readonly extraDesks: NavItem[] = [
    { label: 'Crude Best', shortLabel: 'Best', route: '/dashboard/crude-best', icon: 'shield', module: 'crude', testId: 'crude-best' },
    { label: '5-Minute Sniper', shortLabel: 'Sniper', route: '/dashboard/sniper', icon: 'candles', module: 'crude', testId: 'sniper' },
    { label: 'Test', shortLabel: 'Test', route: '/dashboard/order-test', icon: 'flask', module: 'test', testId: 'test' },
  ];

  private readonly titles: Record<string, { title: string; subtitle: string }> = {
    '/dashboard/order-test': {
      title: 'Test',
      subtitle: 'RELIANCE IP smoke on the droplet. Not the Arise desk.',
    },
    '/dashboard/get-token': {
      title: 'Kite Connection',
      subtitle: 'Connect Kite, copy redirect URLs, and refresh access tokens.',
    },
    '/dashboard/angel': {
      title: 'Angel One Connection',
      subtitle: 'Independent SmartAPI sessions for each Angel profile on the droplet.',
    },
    '/dashboard/gap': {
      title: 'Gap up / gap down',
      subtitle: 'Today’s open vs yesterday’s close for Nifty 50, Bank Nifty, Sensex, and Nifty 50 stocks.',
    },
    '/dashboard/heatmap': {
      title: 'Heatmap',
      subtitle: 'Day %change for Nifty 50, Bank Nifty and Sensex. Not the gap board.',
    },
    '/dashboard/paper': {
      title: 'Paper Lab',
      subtitle: 'Paper stocks and CE/PE. Reset cash anytime. No Angel or Kite order.',
    },
    '/dashboard/research': {
      title: 'Research bot',
      subtitle: 'Start/Stop live Angel research. Research tab is what I found. Positions tab is paper tests. Live trade is not allowed.',
    },
    '/dashboard/trade': {
      title: 'Trading Dashboard',
      subtitle: 'NIFTY 50 options. Paper and Live share one engine — Live is not armed yet.',
    },
    '/dashboard/eod': {
      title: 'Palagai book',
      subtitle: 'Starts from whatever cash Angel has, then compounds after each cash close. Simulated. Not guaranteed.',
    },
    '/dashboard/crude-best': {
      title: 'Crude Best',
      subtitle: 'Token, then Start trading. System picks the next Crude Mini, 1 lot, SL-M, and TP. Not guaranteed.',
    },
    '/dashboard/crude-oil': {
      title: 'Arise',
      subtitle: 'Crude Mini 1 lot CE/PE on Live Angel One until 23:10 IST.',
    },
    '/dashboard/sniper': {
      title: '5-Minute Sniper',
      subtitle: 'Bank Nifty PE. 09:15–09:30 ORB. First 5m close below the range, then the first 40% red tagged at its high. One trade. SL ₹750, sell ₹750. Paper and Live. Not Arise.',
    },
    '/dashboard/settings': {
      title: 'Settings',
      subtitle: 'Lots preference, instruments, and local data tools.',
    },
    '/dashboard/home': {
      title: 'Home',
      subtitle: 'Welcome to Palagai.',
    },
  };

  protected readonly navItems = computed(() =>
    this.allNav.filter((item) => item.module == null || this.authService.hasModule(item.module)),
  );

  protected readonly hideFunds = computed(() => this.authService.isPublic());

  protected readonly extraDeskItems = computed(() =>
    this.extraDesks.filter((item) => item.module == null || this.authService.hasModule(item.module)),
  );

  /** Bottom tab bar on phone — Kite, Angel, Trade. */
  protected readonly mobileTabItems = computed(() => this.navItems());

  protected readonly username = computed(() => {
    const u = this.authService.currentUser();
    if (!u) return 'User';
    if (u.role === 'owner') return `Devil · ${u.username}`;
    if (u.role === 'public' || u.username === 'Public') return 'Public';
    return u.username;
  });

  protected readonly adminNotice = computed(() =>
    String(this.authService.currentUser()?.adminMessage || '').trim(),
  );

  protected readonly liveBadge = computed(() => {
    const u = this.authService.currentUser();
    if (!u) return { label: 'Offline', tone: 'gray' as const };
    return { label: 'Signed in', tone: 'green' as const };
  });

  ngOnInit(): void {
    this.tickClock();
    this.clockTimer = setInterval(() => this.tickClock(), 1000);
    this.syncTitle(this.router.url);
    if (this.isMobileViewport()) {
      this.sidebarOpen.set(false);
    }
    this.navSub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.syncTitle(e.urlAfterRedirects);
        if (this.isMobileViewport()) this.sidebarOpen.set(false);
        this.profileOpen.set(false);
      });

    // ── Route progress bar ────────────────────────────────────────────────
    this.progressSub = this.router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        if (this.progressTimer) clearTimeout(this.progressTimer);
        this.navLoading.set(true);
        this.navProgress.set(14);
        this.progressTimer = setTimeout(() => {
          if (this.navLoading()) this.navProgress.set(72);
        }, 130);
      } else if (event instanceof NavigationEnd) {
        this.navError.set('');
        this.navProgress.set(100);
        this.progressTimer = setTimeout(() => {
          this.navLoading.set(false);
          this.navProgress.set(0);
        }, 360);
      } else if (event instanceof NavigationCancel) {
        this.navProgress.set(100);
        this.progressTimer = setTimeout(() => {
          this.navLoading.set(false);
          this.navProgress.set(0);
        }, 360);
      } else if (event instanceof NavigationError) {
        this.navProgress.set(100);
        this.navError.set(this.fmtNavError(event));
        this.progressTimer = setTimeout(() => {
          this.navLoading.set(false);
          this.navProgress.set(0);
        }, 360);
      }
    });

    // ── Network status ────────────────────────────────────────────────────
    if (typeof window !== 'undefined') {
      this.online.set(window.navigator.onLine);
      this.onlineHandler  = () => this.ngZone.run(() => { this.online.set(true); this.networkSlow.set(false); });
      this.offlineHandler = () => this.ngZone.run(() => this.online.set(false));
      window.addEventListener('online',  this.onlineHandler);
      window.addEventListener('offline', this.offlineHandler);

      const conn = (navigator as any).connection as (EventTarget & { effectiveType?: string }) | undefined;
      if (conn) {
        const checkConn = () => this.ngZone.run(() => {
          this.networkSlow.set(
            ['slow-2g', '2g'].includes((conn as any).effectiveType ?? '') && navigator.onLine,
          );
        });
        conn.addEventListener('change', checkConn);
        checkConn();
      }
    }
    void this.bootAuth();
  }

  private async bootAuth(): Promise<void> {
    const { peekKiteRequestToken } = await import('../../core/kite/kite-request-token.util');
    const onGetToken = this.router.url.includes('/dashboard/get-token');
    const pendingKite = !!peekKiteRequestToken();

    this.authService.ensureHydratedFromStorage();

    // Get Token / mid-OAuth: never bounce to login (consume race used to trip this).
    if (onGetToken || pendingKite) {
      await this.authService.refreshMe();
      if (!this.authService.isPublic()) void this.kiteFunds.refresh();
      if (pendingKite && !onGetToken) {
        void this.router.navigateByUrl('/dashboard/get-token');
      }
      return;
    }

    const ok = await this.authService.refreshMeStrict();
    if (!ok) {
      const here = this.router.url.replace(/\?.*$/, '');
      const bounced =
        here.startsWith('/dashboard/') && here !== '/dashboard/'
          ? `/login?returnUrl=${encodeURIComponent(here)}`
          : '/login';
      void this.router.navigateByUrl(bounced);
      return;
    }
    if (!this.authService.isPublic()) {
      void this.kiteFunds.refresh();
      void this.angel.refresh();
    }
    const url = this.router.url.replace(/\?.*$/, '');
    if (url === '/dashboard' || url === '/dashboard/') {
      const { firstDashboardPath } = await import('../../core/auth/auth.guard');
      void this.router.navigateByUrl(firstDashboardPath(this.authService));
    }
  }

  ngOnDestroy(): void {
    if (this.clockTimer)    clearInterval(this.clockTimer);
    if (this.progressTimer) clearTimeout(this.progressTimer);
    this.navSub?.unsubscribe();
    this.progressSub?.unsubscribe();
    if (typeof window !== 'undefined') {
      if (this.onlineHandler)  window.removeEventListener('online',  this.onlineHandler);
      if (this.offlineHandler) window.removeEventListener('offline', this.offlineHandler);
    }
  }

  protected go(route: string, event?: Event): void {
    // One navigator: block native href (SSR has no localStorage → /login)
    // and stop RouterLink from starting a second navigation that cancels this one.
    event?.preventDefault();
    event?.stopImmediatePropagation();
    this.navError.set('');
    const current = this.router.url.replace(/\?.*$/, '');
    if (current === route) return;
    void this.router.navigateByUrl(route);
  }

  protected goHome(event?: Event): void {
    event?.preventDefault();
    event?.stopImmediatePropagation();
    void import('../../core/auth/auth.guard').then(({ firstDashboardPath }) => {
      void this.router.navigateByUrl(firstDashboardPath(this.authService));
    });
  }

  protected toggleSidebar(): void {
    this.sidebarOpen.update((v) => !v);
  }

  protected dismissNotice(): void {
    void this.authService.dismissAdminMessage();
  }

  private isMobileViewport(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(max-width: 1024px)').matches;
  }

  protected toggleProfile(): void {
    this.profileOpen.update((v) => !v);
  }

  protected async logout(): Promise<void> {
    this.profileOpen.set(false);
    const ok = await this.uiDialog.confirm({
      title: 'Sign out?',
      message: 'You will need to sign in again to access the desk.',
      confirmLabel: 'Sign out',
      cancelLabel: 'Stay',
      tone: 'default',
    });
    if (!ok) return;
    this.authService.logout();
    void this.router.navigate(['/login']);
  }

  private fmtNavError(event: NavigationError): string {
    const raw = event.error;
    const msg =
      raw instanceof Error
        ? raw.message
        : typeof raw === 'string'
          ? raw
          : 'Could not open that desk.';
    if (/crude-best/i.test(`${event.url} ${msg}`)) {
      return 'Could not open Crude Best. Retry, or hard-refresh the tab.';
    }
    if (/crude-oil/i.test(`${event.url} ${msg}`)) {
      return 'Could not open Arise. Retry, or hard-refresh the tab.';
    }
    if (/sniper/i.test(`${event.url} ${msg}`)) {
      return 'Could not open 5-Minute Sniper. Retry, or hard-refresh the tab.';
    }
    return msg || 'Could not open that desk.';
  }

  private syncTitle(url: string): void {
    const path = url.replace(/\?.*$/, '').replace(/\/$/, '') || '/dashboard';
    const hit =
      this.titles[path] ??
      Object.entries(this.titles).find(([key]) => path.startsWith(key))?.[1];
    this.pageTitle.set(hit?.title ?? 'Palagai');
    this.pageSubtitle.set(hit?.subtitle ?? '');
  }

  private tickClock(): void {
    const now = new Date();
    const date = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(now);
    const time = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(now);
    this.clockLabel.set(`${date} · ${time} IST`);
  }
}
