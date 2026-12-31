import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '@core/auth/auth.service';
import { LocalStorageService } from '@core/storage/local-storage.service';
import { ZadPopoverDirective } from '@core/zad/zad-popover.directive';
import { zadUi } from '@core/zad/zad-ui';
import { iconClass } from '@shared/ui/icon/icon-class';
import { NavStateService } from '../nav/nav-state.service';
import {
  SEARCH_DEBOUNCE_MS,
  answerIsFor,
  moveActive,
  needsRecordSearch,
  paletteItems,
  sectionStart,
  splitMatch,
  type GroupInfo,
  type PaletteItem,
  type PageEntry,
  type SearchAnswer,
  type SearchGroupKey,
} from '@shared/lib/command-palette';

const LIST_ID = 'command-palette-list';
const MAX_RECENTS = 6;
const MAX_SUGGESTED_PAGES = 8;
const MAX_MATCHING_PAGES = 5;

type Heading = 'pages' | SearchGroupKey;

/** the headings' translation keys — written out literally so check-i18n sees every one of them */
const HEADING_KEYS: Record<Heading, string> = {
  pages: 'command.pages',
  custodies: 'command.groups.custodies',
  expenses: 'command.groups.expenses',
  social_cases: 'command.groups.social_cases',
  users: 'command.groups.users',
};

/**
 * Command palette (plan 21.2 + N-01): Ctrl+K jumps to any page the user may
 * open, with a "recently opened" list remembered locally — and, from two
 * characters on, searches the records themselves: custodies, expenses,
 * social cases and users, each under the rule of its own list (the server
 * scopes them: GET /api/v1/search). One list for the arrow keys: pages,
 * then each group's records and its "see all results", which opens the
 * group's list page with `?q=`.
 *
 * It is the Zad UI pattern's search popover (`#search`), without the pattern's
 * search box: Ctrl/Cmd+K opens and closes it from here, the pattern's script
 * closes it on Escape or an outside click, and `appZadPopover` gives the focus
 * back to whatever had it. The list keeps the DOM the keyboard and the
 * spec lean on: a combobox over a listbox of options with ids.
 *
 * The decisions that need neither Angular nor the network live in
 * `shared/lib/command-palette.ts`.
 */
@Component({
  selector: 'app-command-palette',
  standalone: true,
  imports: [TranslatePipe, ZadPopoverDirective, FormsModule],
  host: { '(document:keydown)': 'onShortcut($event)' },
  template: `
    <div
      class="z-popover z-popover--bar command-palette"
      id="search"
      role="dialog"
      [attr.aria-label]="'command.title' | translate"
      appZadPopover
      (opened)="reset()"
      (closed)="cancel()"
    >
      <!-- the search is the palette's head -->
      <div class="z-field command-palette__search">
        <i class="pi pi-search" aria-hidden="true"></i>
        <input
          #paletteInput
          type="search"
          class="z-input z-input-fluid command-palette__input"
          role="combobox"
          [attr.aria-expanded]="true"
          [attr.aria-controls]="LIST_ID"
          [attr.aria-autocomplete]="'list'"
          [attr.aria-activedescendant]="items().length > 0 ? activeDomId() : null"
          [attr.aria-label]="'command.placeholder' | translate"
          [ngModel]="term()"
          (ngModelChange)="onTerm($event)"
          (keydown)="onKeydown($event)"
          [placeholder]="'command.placeholder' | translate"
          autocomplete="off"
        />
        @if (term()) {
          <button type="button" class="command-palette__clear" tabindex="-1" (click)="onTerm('')" [attr.aria-label]="'command.clear' | translate">
            <i class="pi pi-times" aria-hidden="true"></i>
          </button>
        }
      </div>
      <div class="command-palette__results">
        @if (term().trim() !== '' && !needsRecordSearch(term())) {
          <p class="command-palette__hint">{{ 'command.keep_typing' | translate }}</p>
        }
        <ul id="command-palette-list" role="listbox" [attr.aria-label]="'command.title' | translate">
          @for (item of items(); track $index; let i = $index) {
            @if (sectionStart(items(), i) !== '') {
              <li class="command-palette__group" role="presentation">{{ headingOf(i) | translate }}</li>
            }
            <li
              role="option"
              [id]="itemId(i)"
              [attr.aria-selected]="i === active()"
              class="z-menu-item command-palette__item"
              [class.command-palette__item--active]="i === active()"
              [class.command-palette__item--all]="item.kind === 'all'"
              (click)="activate(item)"
              (mouseenter)="active.set(i)"
            >
              @switch (item.kind) {
                @case ('page') {
                  <i class="pi" [class]="iconClass(item.entry.icon)" aria-hidden="true"></i>
                  <span>{{ item.entry.label | translate }}</span>
                }
                @case ('hit') {
                  <i class="pi" [class]="iconClass(item.group.icon)" aria-hidden="true"></i>
                  <span class="command-palette__record">
                    <span class="command-palette__record-title">
                      @if (splitMatch(item.hit.title, term()); as parts) {
                        {{ parts.before }}<mark>{{ parts.match }}</mark>{{ parts.after }}
                      } @else {
                        {{ item.hit.title }}
                      }
                    </span>
                    <span class="command-palette__record-sub">
                      @if (item.hit.subtitle) {
                        {{ item.hit.subtitle }} ·
                      }
                      #{{ item.hit.id }}
                    </span>
                  </span>
                }
                @case ('all') {
                  <i class="pi pi-angle-right" aria-hidden="true"></i>
                  <span>{{ 'command.see_all' | translate: { group: item.group.label | translate } }}</span>
                }
              }
            </li>
          } @empty {
            <li class="command-palette__empty" role="presentation">
              @if (searching()) {
                {{ 'command.searching' | translate }}
              } @else {
                {{ 'command.no_results' | translate }}
              }
            </li>
          }
        </ul>
      </div>
      <div class="command-palette__foot" aria-hidden="true">
        <span class="command-palette__hint-item">
          <kbd class="command-palette__kbd">↑</kbd>
          <kbd class="command-palette__kbd">↓</kbd>
          {{ 'command.hint_move' | translate }}
        </span>
        <span class="command-palette__hint-item">
          <kbd class="command-palette__kbd u-bidi">Enter</kbd>
          {{ 'command.hint_open' | translate }}
        </span>
        <span class="command-palette__hint-item">
          <kbd class="command-palette__kbd u-bidi">Esc</kbd>
          {{ 'common.close' | translate }}
        </span>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandPaletteComponent {
  readonly iconClass = iconClass;
  /** exposed to the template — templates see class members, not module imports */
  readonly LIST_ID = LIST_ID;
  readonly sectionStart = sectionStart;
  readonly splitMatch = splitMatch;
  readonly needsRecordSearch = needsRecordSearch;

  private router = inject(Router);
  private auth = inject(AuthService);
  private nav = inject(NavStateService);
  private storage = inject(LocalStorageService);
  private http = inject(HttpClient);
  private translate = inject(TranslateService);

  readonly term = signal('');
  readonly recent = signal<string[]>(this.storage.get<string[]>('command.recent', []).filter((route) => typeof route === 'string'));

  /** the server's answer for the term on screen; null: nothing was asked for it */
  private readonly answer = signal<SearchAnswer | null>(null);
  readonly searching = signal(false);
  /** the item the arrow keys are on */
  readonly active = signal(0);

  private debounce: ReturnType<typeof setTimeout> | null = null;
  /** only the newest request's answer is shown */
  private requestNo = 0;

  /** every page this user may open, in navigation order */
  private allEntries = computed<PageEntry[]>(() =>
    this.nav.model().pages.map((page) => ({
      label: page.label,
      text: this.translate.instant(page.label),
      route: page.route,
      icon: page.icon,
    })),
  );

  /** with nothing typed: the pages opened last; with a term: every page, to match against it */
  private pages = computed<PageEntry[]>(() => {
    const entries = this.allEntries();
    if (this.term().trim() !== '') {
      return entries;
    }
    const recents = this.recent()
      .map((route) => entries.find((entry) => entry.route === route))
      .filter((entry): entry is PageEntry => entry !== undefined)
      .map((entry) => ({ ...entry, recent: true }));
    return recents.length > 0 ? recents.slice(0, MAX_RECENTS) : entries.slice(0, MAX_SUGGESTED_PAGES);
  });

  /**
   * The groups of records this user may search — the server's own rule, so
   * nothing is asked for that would come back empty by rule — and where
   * "see all results" takes each of them: the management list or "my" list.
   */
  readonly groups = computed<GroupInfo[]>(() => {
    const can = this.auth.can.bind(this.auth);
    const groups: GroupInfo[] = [];
    if (can('may_manage_treasury') || can('is_agent')) {
      groups.push({ key: 'custodies', label: HEADING_KEYS.custodies, icon: 'custody', list: can('may_manage_treasury') ? '/custodies' : '/custodies/mine', detail: '/custodies' });
    }
    groups.push({ key: 'expenses', label: HEADING_KEYS.expenses, icon: 'expense', list: can('may_view_all_expenses') ? '/expenses' : '/expenses/mine', detail: '/expenses' });
    if (can('is_manager') || can('is_accountant') || can('is_researcher')) {
      groups.push({ key: 'social_cases', label: HEADING_KEYS.social_cases, icon: 'case', list: can('is_manager') || can('is_accountant') ? '/social-cases' : '/social-cases/mine', detail: '/social-cases' });
    }
    if (can('may_manage_users')) {
      groups.push({ key: 'users', label: HEADING_KEYS.users, icon: 'users', list: '/users', detail: '/users' });
    }
    return groups;
  });

  /** everything on screen, in the order the arrow keys walk down it */
  readonly items = computed<PaletteItem[]>(() => paletteItems({ term: this.term(), pages: this.pages(), groups: this.groups(), hits: this.answer()?.data ?? null }, MAX_MATCHING_PAGES));

  constructor() {
    // the list can shrink under the cursor (a character typed, an answer arriving)
    effect(() => {
      const length = this.items().length;
      if (this.active() > Math.max(0, length - 1)) {
        this.active.set(Math.max(0, length - 1));
      }
    });
  }

  /** Ctrl/Cmd+K — by the key's place as well: on an Arabic layout that key types a different letter */
  onShortcut(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || (event.code !== 'KeyK' && event.key.toLowerCase() !== 'k')) {
      return;
    }
    event.preventDefault();
    zadUi()?.popover('search', !(document.getElementById('search')?.classList.contains('is-open') ?? false));
  }

  /** the popover opened: a clean palette, and the field ready */
  reset(): void {
    this.term.set('');
    this.active.set(0);
    this.answer.set(null);
    this.searching.set(false);
  }

  /** the popover closed: an answer on its way no longer has a screen to land on */
  cancel(): void {
    this.clearPending();
    this.requestNo++;
  }

  onTerm(value: string): void {
    this.term.set(value);
    this.active.set(0);
    this.clearPending();
    if (!needsRecordSearch(value)) {
      // too short to ask: the pages alone
      this.requestNo++;
      this.answer.set(null);
      this.searching.set(false);
      return;
    }
    this.searching.set(true);
    const q = value.trim();
    this.debounce = setTimeout(() => {
      void this.search(q);
    }, SEARCH_DEBOUNCE_MS);
  }

  private async search(q: string): Promise<void> {
    const request = ++this.requestNo;
    try {
      const answer = await firstValueFrom(this.http.get<SearchAnswer>('/search', { params: { q } }));
      // a slower answer to an earlier text is dropped
      if (request === this.requestNo && answerIsFor(answer, q)) {
        this.answer.set(answer);
      }
    } catch {
      if (request === this.requestNo) {
        this.answer.set(null);
      }
    } finally {
      if (request === this.requestNo) {
        this.searching.set(false);
      }
    }
  }

  private clearPending(): void {
    if (this.debounce !== null) {
      clearTimeout(this.debounce);
      this.debounce = null;
    }
  }

  // ── the keyboard ──────────────────────────────────────────────────────────

  onKeydown(event: KeyboardEvent): void {
    const length = this.items().length;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.active.set(moveActive(this.active(), 1, length));
        this.scrollActiveIntoView();
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.active.set(moveActive(this.active(), -1, length));
        this.scrollActiveIntoView();
        break;
      case 'Home':
        if (length > 0) {
          event.preventDefault();
          this.active.set(0);
        }
        break;
      case 'End':
        if (length > 0) {
          event.preventDefault();
          this.active.set(length - 1);
        }
        break;
      case 'Enter': {
        event.preventDefault();
        if (this.active() < length) {
          const item: PaletteItem | undefined = this.items()[this.active()];
          if (item) {
            this.activate(item);
          }
        }
        break;
      }
      default:
        break;
    }
  }

  private scrollActiveIntoView(): void {
    document.getElementById(this.activeDomId())?.scrollIntoView({ block: 'nearest' });
  }

  itemId(index: number): string {
    return `${LIST_ID}-${index}`;
  }

  activeDomId(): string {
    return this.itemId(this.active());
  }

  /** the heading above the item at `index`, when it starts a section */
  headingOf(index: number): string {
    const start = sectionStart(this.items(), index);
    // nothing typed: the pages on screen are the ones opened last
    if (start === 'pages' && this.term().trim() === '') {
      return 'command.recent';
    }
    return start === '' ? '' : HEADING_KEYS[start];
  }

  // ── choosing ──────────────────────────────────────────────────────────────

  activate(item: PaletteItem): void {
    if (item.kind === 'page') {
      this.remember(item.entry.route);
      this.navigate(item.entry.route);
      return;
    }
    if (item.kind === 'hit') {
      this.navigate(`${item.group.detail}/${item.hit.id}`);
      return;
    }
    this.navigate(`${item.group.list}?q=${encodeURIComponent(this.term().trim())}`);
  }

  private navigate(route: string): void {
    zadUi()?.popover('search', false);
    void this.router.navigateByUrl(route);
  }

  private remember(route: string): void {
    const recents = [route, ...this.recent().filter((other) => other !== route)].slice(0, 5);
    this.recent.set(recents);
    this.storage.set('command.recent', recents);
  }
}
