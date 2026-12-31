import type { NavGroup, NavItem } from './nav-items';

/** one page of the navigation: a link row with its glyph */
export interface NavPage {
  /** stable id — the route */
  readonly key: string;
  /** i18n key */
  readonly label: string;
  /** icon-map key */
  readonly icon: string;
  readonly route: string;
  readonly badgeKey?: NavItem['badgeKey'];
  readonly mobilePriority?: number;
}

/** a collapsible group of pages under a module heading */
export interface NavSection {
  /** stable id — the module and the branch it came from */
  readonly key: string;
  /** i18n key */
  readonly label: string;
  /** icon-map key of its heading */
  readonly icon: string;
  readonly pages: readonly NavPage[];
  /** where the heading's pending count comes from */
  readonly badgeKeys: readonly NonNullable<NavItem['badgeKey']>[];
}

/** a module of the sidebar's accordion */
export interface NavModule {
  /** stable id — the group's label key */
  readonly key: string;
  /** i18n key */
  readonly label: string;
  /** icon-map key */
  readonly icon: string;
  /** pages that sit directly under the module heading */
  readonly loose: readonly NavPage[];
  readonly sections: readonly NavSection[];
}

export interface NavModel {
  /** the pages that stand as root links (Home) */
  readonly roots: readonly NavPage[];
  readonly modules: readonly NavModule[];
  /** every page in reading order — what the active page is matched against */
  readonly pages: readonly NavPage[];
}

export const EMPTY_NAV_MODEL: NavModel = { roots: [], modules: [], pages: [] };

type BadgeKey = NonNullable<NavItem['badgeKey']>;

/**
 * The items this user may see. A parent stays when any of its children does — as a heading only,
 * without its own page, when that page is not theirs ("every expense" over an agent's own).
 */
export function visibleNavGroups(groups: readonly NavGroup[], maySee: (item: NavItem) => boolean): NavGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items
        .map((item) => ({ ...item, ...(maySee(item) ? {} : { route: undefined, badgeKey: undefined }), children: (item.children ?? []).filter(maySee) }))
        .filter((item) => item.route !== undefined || item.children.length > 0),
    }))
    .filter((group) => group.items.length > 0);
}

function page(item: NavItem, label: string = item.label): NavPage {
  const base: NavPage = { key: item.route ?? item.label, label, icon: item.icon, route: item.route ?? '' };
  return {
    ...base,
    ...(item.badgeKey ? { badgeKey: item.badgeKey } : {}),
    ...(item.mobilePriority !== undefined ? { mobilePriority: item.mobilePriority } : {}),
  };
}

function section(moduleKey: string, item: NavItem): NavSection {
  // a parent that is a page too leads its own section, so the list itself stays one click away
  const own = item.route ? [page(item, item.allLabel)] : [];
  const children = item.children ?? [];
  const badgeKeys = [item.badgeKey, ...children.map((child) => child.badgeKey)].filter(
    (key): key is BadgeKey => key !== undefined,
  );
  return {
    key: `${moduleKey}/${item.label}`,
    label: item.label,
    icon: item.icon,
    pages: [...own, ...children.map((child) => page(child))],
    badgeKeys,
  };
}

function module(group: NavGroup): NavModule {
  const branches = group.items.filter((item) => (item.children?.length ?? 0) > 0);
  const sections = branches.map((item) => section(group.label, item));
  return {
    key: group.label,
    label: group.label,
    icon: group.icon,
    loose: group.items.filter((item) => (item.children?.length ?? 0) === 0 && item.route).map((item) => page(item)),
    sections,
  };
}

/** the sidebar's shape from the navigation tree: root links, then one module per group */
export function buildNavModel(groups: readonly NavGroup[]): NavModel {
  const roots = groups.filter((group) => group.root).flatMap((group) => group.items.map((item) => page(item)));
  const modules = groups.filter((group) => !group.root).map(module);
  const pages = [...roots, ...modules.flatMap((mod) => [...mod.loose, ...mod.sections.flatMap((sec) => sec.pages)])];
  return { roots, modules, pages };
}

/**
 * The page a route is on: the longest route that prefixes the path — so
 * `/custodies/tracking` beats `/custodies` and `/custodies/101` is "العهد" (B-10).
 */
export function pageAt(model: NavModel, path: string): NavPage | null {
  let best: NavPage | null = null;
  for (const candidate of model.pages) {
    if (candidate.route === '') {
      continue;
    }
    const matches =
      candidate.route === '/dashboard'
        ? path === '/dashboard' || path === '/'
        : path === candidate.route || path.startsWith(candidate.route + '/');
    if (matches && (best === null || candidate.route.length > best.route.length)) {
      best = candidate;
    }
  }
  return best;
}

/** the module a page sits in — a root link has none */
export function moduleOf(model: NavModel, target: NavPage | null): NavModule | null {
  return (
    model.modules.find(
      (mod) =>
        mod.loose.some((candidate) => candidate.key === target?.key) ||
        mod.sections.some((sec) => sec.pages.some((candidate) => candidate.key === target?.key)),
    ) ?? null
  );
}

/** the section a page sits in — a root link or a loose page has none */
export function sectionOf(model: NavModel, target: NavPage | null): NavSection | null {
  return (
    model.modules
      .flatMap((mod) => mod.sections)
      .find((sec) => sec.pages.some((candidate) => candidate.key === target?.key)) ?? null
  );
}
