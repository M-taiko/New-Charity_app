import type { ElementRef, OnDestroy} from '@angular/core';
import { ChangeDetectionStrategy, Component, effect, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { PollingService } from '@core/polling/polling.service';
import { NotificationReadService } from '@core/notifications/notification-read.service';
import { LocalStorageService } from '@core/storage/local-storage.service';
import { PopoverFocusDirective } from '@core/popover/popover-focus.directive';
import { RelativeTimePipe } from '@shared/pipes/relative-time.pipe';
import { iconSymbol } from '@shared/ui/icon/icon-symbol';

/**
 * Notification bell (plan 11.15): unread count, a dropdown panel, mark-all-read,
 * and the audible alert (T22) with a mute option remembered per user. The chime
 * is a tiny WebAudio oscillator — no audio file, no external asset.
 *
 * The panel (redesigned 2026-12) is a header popover (popover.scss): fixed
 * under the top bar over a click-away backdrop, with the page scroll-locked
 * while it is open — the page used to keep scrolling behind an open panel. It
 * closes on Escape, keeps Tab inside, and gives the focus back to the bell.
 */
@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [TranslatePipe, ButtonModule, RelativeTimePipe, RouterLink, PopoverFocusDirective],
  template: `
    <div class="notification-bell" #root>
      <button
        type="button"
        class="topbar__icon-btn"
        (click)="toggle()"
        [attr.aria-haspopup]="'dialog'"
        [attr.aria-expanded]="openSignal()"
        [attr.aria-label]="'nav.notifications' | translate"
      >
        <svg width="16" height="16" aria-hidden="true">
          <use href="assets/icons/sprite.svg#tabler-bell" />
        </svg>
        @if (unread() > 0) {
          <span class="notification-bell__badge u-bidi">{{ unread() }}</span>
        }
      </button>

      @if (openSignal()) {
        <div class="popover-backdrop" (click)="openSignal.set(false)" aria-hidden="true"></div>
        <div
          class="notification-bell__panel popover-panel"
          role="dialog"
          tabindex="-1"
          appPopoverFocus
          (closed)="openSignal.set(false)"
          [attr.aria-label]="'nav.notifications' | translate"
        >
          <div class="notification-bell__head">
            <div class="notification-bell__heading">
              <strong class="notification-bell__title">{{ 'nav.notifications' | translate }}</strong>
              @if (unread() > 0) {
                <span class="notification-bell__count u-bidi" [attr.aria-label]="'notifications.unread' | translate">{{ unread() }}</span>
              }
            </div>
            <!-- the panel's first .p-button — what the audit's mark-all click looks for -->
            <p-button
              [label]="'notifications.mark_all' | translate"
              size="small"
              [text]="true"
              [disabled]="markingAll()"
              [loading]="markingAll()"
              (onClick)="markAll()"
            />
          </div>
          <div class="notification-bell__list popover-scroll">
            @for (item of latest(); track item.id) {
              <a
                class="notification-bell__item"
                [class.notification-bell__item--unread]="!item.is_read"
                [routerLink]="item.link || '/notifications'"
                (click)="openItem(item)"
              >
                <!-- an unread row's dot — not colour alone: read rows have none -->
                <span class="notification-bell__dot" aria-hidden="true"></span>
                <span class="notification-bell__item-body">
                  <span class="notification-bell__item-title">{{ item.title }}</span>
                  <span class="notification-bell__item-text notification-bell__item-message">{{ item.message }}</span>
                  <span class="notification-bell__item-text notification-bell__item-time">{{ item.created_at | relativeTime }}</span>
                </span>
              </a>
            } @empty {
              <div class="notification-bell__empty">
                <span class="notification-bell__empty-icon" aria-hidden="true">
                  <svg width="24" height="24">
                    <use [attr.href]="'assets/icons/sprite.svg#tabler-' + iconSymbol('bell')" />
                  </svg>
                </span>
                <p class="notification-bell__empty-text">{{ 'notifications.empty' | translate }}</p>
              </div>
            }
          </div>
          <div class="notification-bell__foot">
            <a routerLink="/notifications" class="notification-bell__all" (click)="openSignal.set(false)">
              {{ 'notifications.view_all' | translate }}
              <svg width="14" height="14" aria-hidden="true">
                <use [attr.href]="'assets/icons/sprite.svg#tabler-' + iconSymbol('chevron')" />
              </svg>
            </a>
            <button
              type="button"
              class="notification-bell__mute"
              (click)="toggleMute()"
              [attr.aria-pressed]="muted()"
              [attr.aria-label]="(muted() ? 'notifications.unmute' : 'notifications.mute') | translate"
              [title]="(muted() ? 'notifications.unmute' : 'notifications.mute') | translate"
            >
              <svg width="16" height="16" aria-hidden="true">
                <use [attr.href]="'assets/icons/sprite.svg#tabler-' + iconSymbol(muted() ? 'closed' : 'bell')" />
              </svg>
            </button>
          </div>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationBellComponent implements OnDestroy {
  readonly iconSymbol = iconSymbol;

  private polling = inject(PollingService);
  private reads = inject(NotificationReadService);
  private storage = inject(LocalStorageService);
  private root = viewChild<ElementRef<HTMLElement>>('root');

  readonly openSignal = signal(false);
  readonly unread = this.polling.unreadCount;
  readonly latest = this.polling.latest;
  readonly muted = signal(this.storage.get('notifications.muted', false));

  private lastChimeCount = this.storage.get('notifications.lastCount', 0);

  /** the bell: open, or shut */
  toggle(): void {
    this.openSignal.update((open) => !open);
  }

  /** an outside click shuts the panel — the backdrop covers what is under it,
   * this catches a click on anything the backdrop cannot reach (the sidebar) */
  private readonly outsideClick = (event: MouseEvent): void => {
    const el = this.root()?.nativeElement;
    if (el && !el.contains(event.target as Node)) {
      this.openSignal.set(false);
    }
  };

  constructor() {
    document.addEventListener('click', this.outsideClick);
    // the chime needs an unlocked AudioContext — the first user gesture
    // anywhere in the app provides it (once per session)
    document.addEventListener('pointerdown', this.unlockAudio, { once: true });
    document.addEventListener('keydown', this.unlockAudio, { once: true });

    // T22: loud chime on a NEW unread notification, unless muted
    effect(() => {
      const count = this.unread();
      if (count > this.lastChimeCount && !this.muted()) {
        this.chime();
      }
      this.lastChimeCount = count;
      this.storage.set('notifications.lastCount', count);
    });
  }

  ngOnDestroy(): void {
    document.removeEventListener('pointerdown', this.unlockAudio);
    document.removeEventListener('keydown', this.unlockAudio);
    document.removeEventListener('click', this.outsideClick);
  }

  toggleMute(): void {
    this.muted.update((v) => !v);
    this.storage.set('notifications.muted', this.muted());
  }

  /** N-06: every read offers its undo in the toast; one mark-all at a time */
  readonly markingAll = signal(false);

  markAll(): void {
    if (this.markingAll()) {
      return;
    }
    this.markingAll.set(true);
    void this.reads.readAll().then(() => {
      this.markingAll.set(false);
    });
  }

  /** close the panel, mark the item read, and let the anchor navigate */
  openItem(item: { id: number; is_read: boolean }): void {
    this.openSignal.set(false);
    if (!item.is_read) {
      void this.reads.read(item.id);
    }
  }

  /** one shared context — created only inside a user gesture (autoplay policy),
   * so the browser never logs "AudioContext was not allowed to start" */
  private audioCtx: AudioContext | null = null;

  private readonly unlockAudio = (): void => {
    try {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) {
        return;
      }
      this.audioCtx = this.audioCtx ?? new Ctx();
      void this.audioCtx.resume();
    } catch {
      this.audioCtx = null;
    }
  };

  private chime(): void {
    try {
      const ctx = this.audioCtx;
      // without a prior user gesture the context stays suspended — skip
      // silently (the unread badge still shows the count)
      if (!ctx || ctx.state !== 'running') {
        return;
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.6, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.65);
    } catch {
      // audio blocked until user gesture — the badge still shows the count
    }
  }
}
