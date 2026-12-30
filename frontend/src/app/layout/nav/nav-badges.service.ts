import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { LocalStorageService } from '@core/storage/local-storage.service';
import type { ItemResponse } from '@shared/models/api.models';

/** /lookups attention_counts (D-01 badges) — null for viewers */
export interface AttentionCounts {
  pending_custodies: number;
  pending_edit_requests: number;
}

const CACHE_KEY = 'nav.attention_counts';
const CACHE_TTL_MS = 60_000;

interface CachedCounts {
  at: number;
  counts: AttentionCounts;
}

/**
 * D-01: the pending counts the navigation shows (a queue that is not empty is
 * a number on its heading). /lookups is cacheable; a 60 s copy keeps full page
 * loads — and the e2e matrix — from hammering the endpoint. One call per shell.
 */
@Injectable({ providedIn: 'root' })
export class NavBadgesService {
  private http = inject(HttpClient);
  private storage = inject(LocalStorageService);

  readonly counts = signal<AttentionCounts | null>(null);

  constructor() {
    const cached = this.storage.get<CachedCounts | null>(CACHE_KEY, null);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      this.counts.set(cached.counts);
    } else {
      void this.load();
    }
  }

  /** the number to show for a queue, when it is not empty */
  countOf(key: keyof AttentionCounts): number | null {
    const value = this.counts()?.[key];
    return value !== undefined && value > 0 ? value : null;
  }

  private async load(): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.get<ItemResponse<{ attention_counts: AttentionCounts | null }>>('/lookups'),
      );
      const counts = res.data.attention_counts;
      this.counts.set(counts);
      if (counts) {
        this.storage.set(CACHE_KEY, { at: Date.now(), counts } satisfies CachedCounts);
      }
    } catch {
      // the badges are a convenience: without the counts the headings simply show no number
    }
  }
}
