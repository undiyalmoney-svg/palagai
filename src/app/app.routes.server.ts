import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * OAuth / login entry paths must not be static prerenders that hard-redirect
 * to /login and drop ?request_token=.
 */
export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Client },
  { path: 'stories', renderMode: RenderMode.Client },
  { path: 'login', renderMode: RenderMode.Client },
  { path: 'heatmap', renderMode: RenderMode.Client },
  { path: 'paper', renderMode: RenderMode.Client },
  { path: 'dashboard/heatmap', renderMode: RenderMode.Client },
  { path: 'dashboard/paper', renderMode: RenderMode.Client },
  { path: 'research', renderMode: RenderMode.Client },
  { path: 'dashboard/research', renderMode: RenderMode.Client },
  { path: 'kite-callback', renderMode: RenderMode.Client },
  { path: 'dashboard/get-token', renderMode: RenderMode.Client },
  { path: 'dashboard/angel', renderMode: RenderMode.Client },
  { path: 'dashboard/gap', renderMode: RenderMode.Client },
  { path: 'dashboard/trade', renderMode: RenderMode.Client },
  { path: 'dashboard/eod', renderMode: RenderMode.Client },
  { path: 'dashboard/crude-best', renderMode: RenderMode.Client },
  { path: 'dashboard/crude-oil', renderMode: RenderMode.Client },
  { path: 'dashboard/sniper', renderMode: RenderMode.Client },
  { path: 'dashboard/order-test', renderMode: RenderMode.Client },
  { path: 'admin/login', renderMode: RenderMode.Client },
  { path: 'admin/books', renderMode: RenderMode.Client },
  {
    path: '**',
    renderMode: RenderMode.Server,
  },
];
