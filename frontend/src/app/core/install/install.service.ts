import { isDevMode, Injectable, computed, signal } from '@angular/core';

/** Chromium's install offer — not in TypeScript's DOM library */
interface InstallOffer extends Event {
  prompt(): Promise<unknown>;
}

const isInstallOffer = (event: Event): event is InstallOffer => 'prompt' in event;

/**
 * Installing the app on the computer or phone. The browser needs the manifest
 * (index.html) and offers the installation with `beforeinstallprompt`; the user
 * menu shows its row while that offer stands. The service worker (public/sw.js)
 * only answers with an offline page, so it is left out of the dev server.
 */
@Injectable({ providedIn: 'root' })
export class InstallService {
  private readonly offer = signal<InstallOffer | null>(null);

  readonly available = computed(() => this.offer() !== null);

  constructor() {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.offer.set(isInstallOffer(event) ? event : null);
    });
    window.addEventListener('appinstalled', () => {
      this.offer.set(null);
    });
    if (!isDevMode() && 'serviceWorker' in navigator) {
      // relative to <base href>, so the worker's scope is the app's own folder
      navigator.serviceWorker.register('sw.js').catch(() => undefined);
    }
  }

  /** an offer can be used once: the browser sends a new one when the user declines */
  async prompt(): Promise<void> {
    const offer = this.offer();
    this.offer.set(null);
    await offer?.prompt();
  }
}
