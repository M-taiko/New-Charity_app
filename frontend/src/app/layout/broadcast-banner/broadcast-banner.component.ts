import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import type { ItemResponse } from '@shared/models/api.models';

/** Payload of POST /broadcasts/active (SystemController@activeBroadcast). */
interface ActiveBroadcast {
  id: number;
  title: string;
  message: string;
  level: string;
}

/** the three levels the server sends; anything else reads as a warning */
const LEVEL_TAG: Readonly<Partial<Record<string, string>>> = {
  info: 'z-tag-info',
  warning: 'z-tag-warn',
  danger: 'z-tag-bad',
};

const LEVEL_ICON: Readonly<Partial<Record<string, string>>> = {
  info: 'pi pi-info-circle',
  warning: 'pi pi-exclamation-triangle',
  danger: 'pi pi-exclamation-triangle',
};

const LEVEL_KEY: Readonly<Partial<Record<string, string>>> = {
  info: 'broadcast.level_info',
  warning: 'broadcast.level_warning',
  danger: 'broadcast.level_danger',
};

/**
 * The active urgent broadcast (T3-101): a slim dismissible bar at the top of
 * the workspace, under the top bar. A dismissed broadcast is remembered
 * server-side (the session holds the dismissed ids).
 */
@Component({
  selector: 'app-broadcast-banner',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    @if (broadcast(); as b) {
      <div class="broadcast-banner" role="status">
        <i class="broadcast-banner__icon" [class]="levelIcon(b.level)" aria-hidden="true"></i>
        <strong class="broadcast-banner__title">{{ b.title }}</strong>
        <span class="broadcast-banner__message">{{ b.message }}</span>
        <span class="broadcast-banner__level z-tag z-tag-rounded" [class]="levelTag(b.level)">{{ levelKey(b.level) | translate }}</span>
        <button
          type="button"
          class="z-btn z-btn-text z-btn-rounded z-btn-icon-only z-btn-sm broadcast-banner__close"
          (click)="dismiss()"
          [attr.aria-label]="'broadcast.dismiss' | translate"
          [attr.title]="'broadcast.dismiss' | translate"
        >
          <i class="pi pi-times" aria-hidden="true"></i>
        </button>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BroadcastBannerComponent {
  private http = inject(HttpClient);

  /** active urgent broadcast for the current user (T3-101), null once dismissed */
  readonly broadcast = signal<ActiveBroadcast | null>(null);

  constructor() {
    void this.loadBroadcast();
  }

  /** POST /broadcasts/active — a read wrapped in POST (session-dismissed ids live server-side).
   *  D-02: an empty payload (no title AND no message) renders nothing. */
  private async loadBroadcast(): Promise<void> {
    try {
      const res = await firstValueFrom(this.http.post<ItemResponse<ActiveBroadcast | null>>('/broadcasts/active', {}));
      const b = res.data ?? null;
      this.broadcast.set(b && (b.title?.trim() !== '' || b.message?.trim() !== '') ? b : null);
    } catch {
      this.broadcast.set(null);
    }
  }

  dismiss(): void {
    if (!this.broadcast()) {
      return;
    }
    // optimistic hide — the server records the dismissed id in the session
    this.broadcast.set(null);
    void firstValueFrom(this.http.post<{ ok: boolean }>('/broadcasts/dismiss', {})).catch(() => undefined);
  }

  levelIcon(level: string): string {
    return LEVEL_ICON[level] ?? LEVEL_ICON.warning ?? '';
  }

  levelTag(level: string): string {
    return LEVEL_TAG[level] ?? LEVEL_TAG.warning ?? '';
  }

  levelKey(level: string): string {
    return LEVEL_KEY[level] ?? LEVEL_KEY.warning ?? '';
  }
}
