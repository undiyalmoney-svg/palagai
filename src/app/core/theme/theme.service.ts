import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export type PgTheme = 'light' | 'dark';

const KEY = 'palagai_theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly platformId = inject(PLATFORM_ID);
  readonly theme = signal<PgTheme>('dark');

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;
    const saved = (localStorage.getItem(KEY) || '').trim();
    const next: PgTheme = saved === 'light' ? 'light' : 'dark';
    this.apply(next);
  }

  toggle(): void {
    this.apply(this.theme() === 'dark' ? 'light' : 'dark');
  }

  apply(theme: PgTheme): void {
    this.theme.set(theme);
    if (!isPlatformBrowser(this.platformId)) return;
    document.documentElement.dataset['theme'] = theme;
    localStorage.setItem(KEY, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#07111c' : '#fafbfc');
  }
}
