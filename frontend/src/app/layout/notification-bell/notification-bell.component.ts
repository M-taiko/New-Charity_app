import { ChangeDetectionStrategy, Component, OnDestroy, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { PollingService } from '@core/polling/polling.service';
import { NotificationReadService } from '@core/notifications/notification-read.service';
import { LocalStorageService } from '@core/storage/local-storage.service';
import { ZadPopoverDirective } from '@core/zad/zad-popover.directive';
import { zadUi } from '@core/zad/zad-ui';
import { RelativeTimePipe } from '@shared/pipes/relative-time.pipe';

/**
 * Notification bell (plan 11.15): the unread count over the bell, a bar popover
 * (the Zad UI pattern's `#notifications`), mark-all-read, and the audible alert
 * (T22) with a mute option remembered per user. The chime is a tiny WebAudio
 * oscillator — no audio file, no external asset.
 *
 * The pattern's script opens and closes the popover (trigger click, outside
 * click, Escape); `appZadPopover` keeps the keyboard with it. Opening an item
 * closes it, marks the item read and lets the anchor navigate.
 */
@Component({
  selector: 'li[app-notification-bell]',
  standalone: true,
  imports: [TranslatePipe, RelativeTimePipe, RouterLink, ZadPopoverDirective],
  template: `
    <button
      type="button"
      class="z-btn-bar"
      data-zad-popover="notifications"
      data-zad-autofocus="false"
      [attr.data-zad-tooltip]="'nav.notifications' | translate"
      [attr.aria-haspopup]="'dialog'"
      [attr.aria-expanded]="false"
      [attr.aria-label]="'nav.notifications' | translate"
    >
      <span class="z-bell-wrap">
        <i class="pi pi-bell" aria-hidden="true"></i>
        @if (unread() > 0) {
          <span class="z-bell-badge" aria-hidden="true"><span>{{ unread() > 99 ? '99+' : unread() }}</span></span>
          <span class="u-visually-hidden">{{ 'notifications.unread' | translate }}</span>
        }
      </span>
    </button>

    <div
      class="z-popover z-popover--bar notification-bell__panel"
      id="notifications"
      role="dialog"
      tabindex="-1"
      appZadPopover
      [attr.aria-label]="'nav.notifications' | translate"
    >
      <div class="z-popover-head">
        <span class="notification-bell__heading">
          {{ 'nav.notifications' | translate }}
          @if (unread() > 0) {
            <span class="z-badge notification-bell__count">{{ unread() }}</span>
          }
        </span>
        <button type="button" class="z-link" [disabled]="markingAll() || unread() === 0" (click)="markAll()">
          @if (markingAll()) {
            <i class="pi pi-spinner pi-spin" aria-hidden="true"></i>
          }
          {{ 'notifications.mark_all' | translate }}
        </button>
      </div>
      <div class="notification-bell__list">
        @for (item of latest(); track item.id) {
          <a
            class="z-menu-item notification-bell__item"
            [class.notification-bell__item--unread]="!item.is_read"
            [routerLink]="item.link || '/notifications'"
            (click)="openItem(item)"
          >
            <!-- an unread row's dot — not colour alone: read rows have none -->
            <span class="notification-bell__dot" aria-hidden="true"></span>
            <span class="notification-bell__body">
              <span class="notification-bell__title">
                {{ item.title }}
                @if (!item.is_read) {
                  <span class="u-visually-hidden">{{ 'notifications.unread' | translate }}</span>
                }
              </span>
              <span class="notification-bell__message">{{ item.message }}</span>
            </span>
            <span class="z-menu-end">{{ item.created_at | relativeTime }}</span>
          </a>
        } @empty {
          <div class="z-empty notification-bell__empty">
            <i class="pi pi-bell" aria-hidden="true"></i>
            <b>{{ 'notifications.empty' | translate }}</b>
          </div>
        }
      </div>
      <div class="z-menu-sep"></div>
      <div class="notification-bell__foot">
        <a class="z-menu-item" routerLink="/notifications" (click)="close()">
          <i class="pi pi-external-link" aria-hidden="true"></i>
          <span>{{ 'notifications.view_all' | translate }}</span>
        </a>
        <button
          type="button"
          class="z-btn z-btn-text z-btn-rounded z-btn-icon-only z-btn-sm"
          (click)="toggleMute()"
          [attr.aria-pressed]="muted()"
          [attr.aria-label]="muteLabel()"
          [attr.data-zad-tooltip]="muteLabel()"
        >
          <i class="pi" [class]="muted() ? 'pi pi-bell-slash' : 'pi pi-bell'" aria-hidden="true"></i>
        </button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationBellComponent implements OnDestroy {
  private polling = inject(PollingService);
  private reads = inject(NotificationReadService);
  private storage = inject(LocalStorageService);
  private translate = inject(TranslateService);

  readonly unread = this.polling.unreadCount;
  readonly latest = this.polling.latest;
  readonly muted = signal(this.storage.get('notifications.muted', false));

  private lastChimeCount = this.storage.get('notifications.lastCount', 0);

  constructor() {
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
  }

  muteLabel(): string {
    return this.translate.instant(this.muted() ? 'notifications.unmute' : 'notifications.mute');
  }

  toggleMute(): void {
    this.muted.update((value) => !value);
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

  /** close the popover, mark the item read, and let the anchor navigate */
  openItem(item: { id: number; is_read: boolean }): void {
    this.close();
    if (!item.is_read) {
      void this.reads.read(item.id);
    }
  }

  /** a click inside a popover is not an outside click — the pattern leaves it open, so a link out closes it itself */
  close(): void {
    zadUi()?.popover('notifications', false);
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
