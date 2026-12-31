import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Location } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from '@core/auth/auth.service';
import { LocalStorageService } from '@core/storage/local-storage.service';
import { zadUi } from '@core/zad/zad-ui';
import { FavouritesService } from './favourites.service';
import { NavBadgesService } from './nav-badges.service';
import {
  buildNavModel,
  EMPTY_NAV_MODEL,
  moduleOf,
  pageAt,
  sectionOf,
  visibleNavGroups,
  type NavModel,
  type NavModule,
  type NavPage,
  type NavSection,
} from './nav-model';
import { NAV_GROUPS, type NavItem } from './nav-items';

const QUICK_FALLBACK_SIZE = 5;

/**
 * The state behind the sidebar: the navigation this user may see, the page they
 * are on, and the stars. What is rolled open is the pattern's own rule (ZadUI,
 * the accordion: the page's module and one opened by hand); this holds only the
 * two things the script cannot know — which section is the page's (it
 * opens by itself) and which were turned over by hand.
 */
@Injectable({ providedIn: 'root' })
export class NavStateService {
  private auth = inject(AuthService);
  private router = inject(Router);
  private location = inject(Location);
  private document = inject(DOCUMENT);
  private storage = inject(LocalStorageService);
  private favourites = inject(FavouritesService);
  private badges = inject(NavBadgesService);

  readonly model = computed<NavModel>(() => {
    const abilities = this.auth.abilities();
    if (!abilities) {
      return EMPTY_NAV_MODEL;
    }
    const maySee = (item: NavItem): boolean =>
      !item.hiddenWhen?.(abilities) && (!item.requires || [item.requires].flat().some((ability) => this.auth.can(ability)));
    return buildNavModel(visibleNavGroups(NAV_GROUPS, maySee));
  });

  /** counts finished navigations — the page may be the same as before, its row is still marked again */
  private readonly navigation = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((_, index) => index),
    ),
    { initialValue: -1 },
  );

  /** the shell marks the page again after every navigation and every rebuild of the menu */
  readonly marked = computed(() => {
    this.navigation();
    this.model();
    return this.activePage()?.key ?? null;
  });

  /** current in-app path (no query/hash), reactive to navigation */
  private readonly currentPath = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** B-10: the one highlighted page per route */
  readonly activePage = computed<NavPage | null>(() => pageAt(this.model(), this.path()));

  /** the path of the current page — no query, no hash */
  readonly path = computed<string>(() => this.currentPath().split('?')[0].split('#')[0] ?? '');

  readonly activeModule = computed<NavModule | null>(() => moduleOf(this.model(), this.activePage()));

  /** the section the page on screen hangs under — it stands open; a root link or a loose page has none */
  readonly activeSection = computed<NavSection | null>(() => sectionOf(this.model(), this.activePage()));

  /** sections folded or unfolded by hand, against their default — forgotten on every navigation, as the pattern's accordion does */
  private readonly handToggled = signal<ReadonlySet<string>>(new Set<string>());

  /**
   * Whether Quick access is unfolded (closed until opened — the pattern's
   * default). The pattern's script folds and unfolds modules and section
   * headings, but has no handler for Quick access's own heading, so the app
   * keeps this one; every copy of the menu shows the same state.
   */
  readonly quickOpen = signal(false);

  /**
   * Quick access: the starred pages in navigation order — or, until the first
   * star, the role's most-used pages.
   */
  readonly quickAccess = computed<readonly NavPage[]>(() => {
    const pages = this.model().pages;
    const starred = this.favourites.set();
    if (starred === null) {
      return this.defaultQuick();
    }
    return pages.filter((candidate) => starred.has(candidate.key));
  });

  /**
   * The role's most-used pages — the five the phone bottom bar used to carry.
   * The root page (Home) is left out: it already stands above Quick access, and
   * listing it again put the same route in two highlighted rows.
   */
  private readonly defaultQuick = computed<readonly NavPage[]>(() => {
    const roots = new Set(this.model().roots.map((page) => page.key));
    return this.model()
      .pages.filter((candidate) => candidate.mobilePriority !== undefined && !roots.has(candidate.key))
      .sort((a, b) => (a.mobilePriority ?? 99) - (b.mobilePriority ?? 99))
      .slice(0, QUICK_FALLBACK_SIZE);
  });

  /** aria-current="page" only on the exact match, not a parent that prefixes it */
  readonly activeKey = computed<string | null>(() => {
    const active = this.activePage();
    if (active === null) {
      return null;
    }
    return this.path() === active.route || (active.route === '/dashboard' && this.path() === '/') ? active.key : null;
  });

  constructor() {
    // navigating gives the page back its place: only its own section stays open
    effect(() => {
      this.currentPath();
      untracked(() => {
        this.handToggled.set(new Set<string>());
      });
    });
  }
  toggleQuick(): void {
    this.quickOpen.update((open) => !open);
  }

  isSectionOpen(section: NavSection): boolean {
    // the page's own section is open by default, any other closed — a click turns either one over
    return (this.activeSection()?.key === section.key) !== this.handToggled().has(section.key);
  }

  toggleSection(section: NavSection): void {
    this.handToggled.update((open) => {
      const next = new Set(open);
      if (next.has(section.key)) {
        next.delete(section.key);
      } else {
        next.add(section.key);
      }
      return next;
    });
  }

  /** a listed page wears its star, whether the user set it or the role's default did */
  isFavourite(page: NavPage): boolean {
    const starred = this.favourites.set();
    return starred === null
      ? this.defaultQuick().some((candidate) => candidate.key === page.key)
      : starred.has(page.key);
  }

  /** the first star is set on top of the defaults, so the other default pages stay */
  toggleFavourite(page: NavPage): void {
    if (this.favourites.set() === null) {
      this.favourites.replace(this.defaultQuick().map((candidate) => candidate.key));
    }
    this.favourites.toggle(page.key);
  }

  /** D-01: the pending count on a section's heading, when one of its queues is not empty */
  sectionCount(section: NavSection): number | null {
    const total = section.badgeKeys.reduce((sum, key) => sum + (this.badges.countOf(key) ?? 0), 0);
    return total > 0 ? total : null;
  }

  /**
   * Marks the page on screen in every copy of the menu and unfolds its module
   * alone — the pattern's own `ZadUI.activate`, called once the menu's markup
   * is in the DOM: on the first render, after a navigation and after the model
   * is rebuilt. The script also runs it from a click on a link.
   *
   * It lights the page's link wherever it stands. A page kept in Quick access
   * is lit there alone (the pattern's renderer draws it plain under its
   * section), so that copy is unlit again here.
   */
  activateInShell(): void {
    const page = this.activePage();
    if (!page) {
      return;
    }
    const href = this.location.prepareExternalUrl(page.route);
    const link = this.document.querySelector<HTMLAnchorElement>(
      `.z-nav-column a.z-nav-link[href="${href}"], .z-nav-column a.z-nav-root-link[href="${href}"]`,
    );
    if (!link) {
      return;
    }
    zadUi()?.activate(link);
    if (!this.isFavourite(page)) {
      return;
    }
    this.document.querySelectorAll<HTMLAnchorElement>(`.z-nav-module a.z-nav-link[href="${href}"]`).forEach((copy) => {
      copy.classList.remove('is-active');
      copy.removeAttribute('aria-current');
      copy.closest('.z-nav-row')?.classList.remove('is-active');
    });
  }
}
