import { Injectable, inject, signal } from '@angular/core';
import { LocalStorageService } from '@core/storage/local-storage.service';

const KEY = 'nav.favourites';

/**
 * The sidebar's stars: the pages the user keeps in Quick access. A star is a
 * page id (its route). Until the first star, the set is "nobody chose yet" and
 * Quick access stands in with the role's most-used pages (nav-items
 * `mobilePriority`) — the five the phone bottom bar used to carry.
 */
@Injectable({ providedIn: 'root' })
export class FavouritesService {
  private storage = inject(LocalStorageService);

  /** null = nothing starred yet */
  private readonly starred = signal<ReadonlySet<string> | null>(this.read());

  readonly set = this.starred.asReadonly();

  isFavourite(key: string): boolean {
    return this.starred()?.has(key) ?? false;
  }

  /** sets the whole list at once — the first change starts from the defaults */
  replace(keys: readonly string[]): void {
    this.starred.set(new Set(keys));
    this.storage.set(KEY, [...keys]);
  }

  toggle(key: string): void {
    const current = this.starred() ?? new Set<string>();
    const next = new Set(current);
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    this.starred.set(next);
    this.storage.set(KEY, [...next]);
  }

  private read(): ReadonlySet<string> | null {
    const stored = this.storage.get<string[] | null>(KEY, null);
    return stored === null ? null : new Set(stored.filter((key) => typeof key === 'string'));
  }
}
