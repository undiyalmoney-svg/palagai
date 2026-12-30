import { Routes } from '@angular/router';
import {
  authGuard,
  guestGuard,
  moduleGuard,
  adminGuard,
  dashboardIndexGuard,
} from './core/auth/auth.guard';
import { stashKiteRequestToken } from './core/kite/kite-request-token.util';
import { KiteCallbackComponent } from './features/kite-callback/kite-callback.component';
import { LoginComponent } from './features/login/login.component';
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { DashboardHomeComponent } from './features/dashboard/dashboard-home.component';
import { OrderTestComponent } from './features/dashboard/order-test/order-test.component';
import { GetTokenComponent } from './features/dashboard/get-token/get-token.component';
import { AngelConnectComponent } from './features/dashboard/angel-connect/angel-connect.component';
import { GapBoardComponent } from './features/dashboard/gap-board/gap-board.component';
import { NiftyDeskComponent } from './features/dashboard/nifty-desk/nifty-desk.component';
import { EodDeskComponent } from './features/dashboard/eod-desk/eod-desk.component';
import { CrudeBestComponent } from './features/dashboard/crude-best/crude-best.component';
import { CrudeOilComponent } from './features/dashboard/crude-oil/crude-oil.component';
import { SniperComponent } from './features/dashboard/sniper/sniper.component';
import { SettingsComponent } from './features/dashboard/settings/settings.component';
import { PnlRecordsComponent } from './features/dashboard/pnl-records/pnl-records.component';
import { VaultPageComponent } from './features/dashboard/vault/vault-page.component';
import { AdminLoginComponent } from './features/admin/admin-login.component';
import { AdminShellComponent } from './features/admin/admin-shell.component';
import { AdminPageComponent } from './features/admin/admin-page.component';
import { AdminActionsPageComponent } from './features/admin/admin-actions-page.component';
import { AdminPaymentsPageComponent } from './features/admin/admin-payments-page.component';
import { AdminBooksPageComponent } from './features/admin/admin-books-page.component';
import { StoryShopComponent } from './features/stories/story-shop.component';
import { HeatmapPageComponent } from './features/heatmap/heatmap-page.component';
import { PaperLabComponent } from './features/paper-lab/paper-lab.component';
import { ResearchBotComponent } from './features/research-bot/research-bot.component';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: ({ queryParams }) => {
      const raw = queryParams['request_token'];
      const requestToken = (Array.isArray(raw) ? raw[0] : raw)?.toString().trim();
      if (requestToken) {
        stashKiteRequestToken(requestToken);
        return `/kite-callback?request_token=${encodeURIComponent(requestToken)}`;
      }
      return '/stories';
    },
  },
  {
    path: 'stories',
    component: StoryShopComponent,
  },
  {
    path: 'kite-callback',
    component: KiteCallbackComponent,
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    component: LoginComponent,
  },
  {
    path: 'heatmap',
    redirectTo: 'dashboard/heatmap',
    pathMatch: 'full',
  },
  {
    path: 'paper',
    redirectTo: 'dashboard/paper',
    pathMatch: 'full',
  },
  {
    path: 'research',
    redirectTo: 'dashboard/research',
    pathMatch: 'full',
  },
  {
    path: 'admin/login',
    component: AdminLoginComponent,
  },
  {
    path: 'admin',
    canActivate: [adminGuard],
    component: AdminShellComponent,
    children: [
      { path: '', pathMatch: 'full', component: AdminPageComponent },
      { path: 'actions', component: AdminActionsPageComponent },
      { path: 'payments', component: AdminPaymentsPageComponent },
      { path: 'books', component: AdminBooksPageComponent },
      { path: 'vault', component: VaultPageComponent },
      { path: 'pnl', component: PnlRecordsComponent },
    ],
  },
  {
    path: 'dashboard',
    canActivate: [authGuard],
    component: DashboardComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        canActivate: [dashboardIndexGuard],
        component: DashboardHomeComponent,
      },
      {
        path: 'home',
        component: DashboardHomeComponent,
      },
      { path: 'historical-backtest', redirectTo: 'get-token', pathMatch: 'full' },
      {
        path: 'crude-best',
        canActivate: [moduleGuard('crude')],
        component: CrudeBestComponent,
      },
      {
        path: 'crude-oil',
        canActivate: [moduleGuard('crude')],
        component: CrudeOilComponent,
      },
      {
        path: 'sniper',
        canActivate: [moduleGuard('crude')],
        component: SniperComponent,
      },
      { path: 'momentum', redirectTo: 'get-token', pathMatch: 'prefix' },
      {
        path: 'research',
        canActivate: [moduleGuard('token')],
        component: ResearchBotComponent,
      },
      { path: 'charts', redirectTo: 'get-token', pathMatch: 'full' },
      { path: 'sl-buddy', redirectTo: 'get-token', pathMatch: 'full' },
      { path: 'paper-14k', redirectTo: 'crude-oil', pathMatch: 'full' },
      {
        path: 'order-test',
        canActivate: [moduleGuard('test')],
        component: OrderTestComponent,
      },
      {
        path: 'sr-breakout',
        redirectTo: 'get-token',
        pathMatch: 'full',
      },
      { path: 'orders', redirectTo: '/admin/pnl', pathMatch: 'full' },
      { path: 'pnl-records', redirectTo: '/admin/pnl', pathMatch: 'full' },
      {
        path: 'auto-trader',
        redirectTo: 'get-token',
        pathMatch: 'full',
      },
      {
        path: 'get-token',
        canActivate: [moduleGuard('token')],
        component: GetTokenComponent,
      },
      {
        path: 'angel',
        canActivate: [moduleGuard('token')],
        component: AngelConnectComponent,
      },
      {
        path: 'gap',
        canActivate: [moduleGuard('token')],
        component: GapBoardComponent,
      },
      {
        path: 'heatmap',
        canActivate: [moduleGuard('token')],
        component: HeatmapPageComponent,
      },
      {
        path: 'paper',
        canActivate: [moduleGuard('token')],
        component: PaperLabComponent,
      },
      {
        path: 'trade',
        canActivate: [moduleGuard('token')],
        component: NiftyDeskComponent,
      },
      {
        path: 'eod',
        canActivate: [moduleGuard('token')],
        component: EodDeskComponent,
      },
      { path: 'vault', redirectTo: '/admin/vault', pathMatch: 'full' },
      {
        path: 'settings',
        component: SettingsComponent,
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
