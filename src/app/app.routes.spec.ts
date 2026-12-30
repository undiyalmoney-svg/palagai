import { RenderMode } from '@angular/ssr';
import { describe, expect, it } from 'vitest';
import { serverRoutes } from './app.routes.server';
import { routes } from './app.routes';
import { CrudeBestComponent } from './features/dashboard/crude-best/crude-best.component';
import { CrudeOilComponent } from './features/dashboard/crude-oil/crude-oil.component';
import { SniperComponent } from './features/dashboard/sniper/sniper.component';
import { OrderTestComponent } from './features/dashboard/order-test/order-test.component';
import { GapBoardComponent } from './features/dashboard/gap-board/gap-board.component';
import { StoryShopComponent } from './features/stories/story-shop.component';
import { AdminBooksPageComponent } from './features/admin/admin-books-page.component';
import { HeatmapPageComponent } from './features/heatmap/heatmap-page.component';
import { PaperLabComponent } from './features/paper-lab/paper-lab.component';
import { ResearchBotComponent } from './features/research-bot/research-bot.component';

describe('dashboard desk routes', () => {
  const dashboard = routes.find((r) => r.path === 'dashboard');
  const children = dashboard?.children || [];

  it('has no Historical Backtest desk; the old URL goes to Token', () => {
    const backtest = children.find((r) => r.path === 'historical-backtest');
    expect(backtest?.component).toBeUndefined();
    expect(backtest?.redirectTo).toBe('get-token');

    const paper = children.find((r) => r.path === 'paper-14k');
    expect(paper?.component).toBeUndefined();
    expect(paper?.redirectTo).toBe('crude-oil');

    const test = children.find((r) => r.path === 'order-test');
    expect(test?.component).toBe(OrderTestComponent);
    expect(test?.loadComponent).toBeUndefined();

    const crudeBest = children.find((r) => r.path === 'crude-best');
    expect(crudeBest?.component).toBe(CrudeBestComponent);
    expect(crudeBest?.loadComponent).toBeUndefined();
    expect(crudeBest?.canActivate?.length).toBe(1);

    const crude = children.find((r) => r.path === 'crude-oil');
    expect(crude?.component).toBe(CrudeOilComponent);
    expect(crude?.loadComponent).toBeUndefined();
    expect(crude?.canActivate?.length).toBe(1);

    const sniper = children.find((r) => r.path === 'sniper');
    expect(sniper?.component).toBe(SniperComponent);
    expect(sniper?.canActivate?.length).toBe(1);

    const gap = children.find((r) => r.path === 'gap');
    expect(gap?.component).toBe(GapBoardComponent);
    expect(gap?.canActivate?.length).toBe(1);
  });

  it('opens heatmap and paper lab as dashboard tabs like Gap and Angel', () => {
    expect(routes.find((r) => r.path === 'heatmap')?.redirectTo).toBe('dashboard/heatmap');
    expect(routes.find((r) => r.path === 'paper')?.redirectTo).toBe('dashboard/paper');
    const heatmap = children.find((r) => r.path === 'heatmap');
    expect(heatmap?.component).toBe(HeatmapPageComponent);
    expect(heatmap?.canActivate?.length).toBe(1);
    const paper = children.find((r) => r.path === 'paper');
    expect(paper?.component).toBe(PaperLabComponent);
    expect(paper?.canActivate?.length).toBe(1);
    expect(routes.find((r) => r.path === 'research')?.redirectTo).toBe('dashboard/research');
    const research = children.find((r) => r.path === 'research');
    expect(research?.component).toBe(ResearchBotComponent);
    expect(research?.canActivate?.length).toBe(1);
  });

  it('opens a public stories shop and an admin books page', () => {
    const stories = routes.find((r) => r.path === 'stories');
    expect(stories?.component).toBe(StoryShopComponent);
    const admin = routes.find((r) => r.path === 'admin');
    const books = admin?.children?.find((r) => r.path === 'books');
    expect(books?.component).toBe(AdminBooksPageComponent);
  });

  it('renders desks on the client so SSR cannot bounce a signed-in session to login', () => {
    expect(serverRoutes.find((r) => r.path === 'dashboard/historical-backtest')).toBeUndefined();
    const token = serverRoutes.find((r) => r.path === 'dashboard/get-token');
    expect(token?.renderMode).toBe(RenderMode.Client);
    const gap = serverRoutes.find((r) => r.path === 'dashboard/gap');
    expect(gap?.renderMode).toBe(RenderMode.Client);
    expect(serverRoutes.find((r) => r.path === 'dashboard/heatmap')?.renderMode).toBe(RenderMode.Client);
    expect(serverRoutes.find((r) => r.path === 'dashboard/paper')?.renderMode).toBe(RenderMode.Client);
    expect(serverRoutes.find((r) => r.path === 'dashboard/research')?.renderMode).toBe(RenderMode.Client);
    const crudeBest = serverRoutes.find((r) => r.path === 'dashboard/crude-best');
    expect(crudeBest?.renderMode).toBe(RenderMode.Client);
    const crude = serverRoutes.find((r) => r.path === 'dashboard/crude-oil');
    expect(crude?.renderMode).toBe(RenderMode.Client);
    const sniper = serverRoutes.find((r) => r.path === 'dashboard/sniper');
    expect(sniper?.renderMode).toBe(RenderMode.Client);
    const eod = serverRoutes.find((r) => r.path === 'dashboard/eod');
    expect(eod?.renderMode).toBe(RenderMode.Client);
    expect(serverRoutes.find((r) => r.path === 'dashboard/paper-14k')).toBeUndefined();
    expect(serverRoutes.find((r) => r.path === 'stories')?.renderMode).toBe(RenderMode.Client);
    expect(serverRoutes.find((r) => r.path === 'admin/books')?.renderMode).toBe(RenderMode.Client);
  });
});
