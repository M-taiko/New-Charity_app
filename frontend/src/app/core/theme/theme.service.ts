import { Injectable, signal } from '@angular/core';

type Theme = 'light' | 'dark';

/** the Zad UI pattern's own storage key — its toggle (ZadUI) reads it before the shell mounts */
const ZAD_THEME_KEY = 'zad-theme';

/**
 * Light/dark switching (plan 13). index.html applies the theme before first
 * paint; this service owns it after boot and is the single source of truth —
 * including for the Zad UI pattern, whose shell reads `zad-dark` on <body> and
 * whose top-bar toggle reports back through the shell (the `zad:theme` event).
 * Theme change is instant — no animation, by design.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<Theme>(this.initial());

  constructor() {
    this.apply(this.theme());
  }

  toggle(): void {
    this.set(this.theme() === 'light' ? 'dark' : 'light');
  }

  set(theme: Theme): void {
    localStorage.setItem('naguib-selim.theme', theme);
    this.apply(theme);
    this.theme.set(theme);
  }

  private apply(theme: Theme): void {
    document.documentElement.setAttribute('data-theme', theme);
    document.body.classList.toggle('zad-dark', theme === 'dark');
    try {
      localStorage.setItem(ZAD_THEME_KEY, theme);
    } catch {
      // storage blocked — the class on <body> still carries the theme for this session
    }
    // the phone's status bar and the installed window's title bar. Dark in BOTH themes:
    // some phones keep their white status icons when the colour changes while the app
    // is open, and on a pale bar the clock and the battery vanished
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', theme === 'dark' ? '#110D0A' : '#633F19');
  }

  private initial(): Theme {
    const saved = localStorage.getItem('naguib-selim.theme');
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
}
