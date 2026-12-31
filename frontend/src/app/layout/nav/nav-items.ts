import type { Abilities } from '@shared/models/api.models';

export interface NavItem {
  label: string; // i18n key under nav.*
  icon: string; // icon-map key (unique across the whole tree, D-01)
  route?: string; // omit on pure accordion parents (e.g. الإدارة)
  /** a parent that is also a page: the i18n key of its own row inside its section ("all the …") */
  allLabel?: string;
  children?: NavItem[];
  /** null = always visible; otherwise one of the /me abilities */
  requires?: string | readonly string[] | null;
  /** hide when true (e.g. supervisor read-only exclusions) */
  hiddenWhen?: (abilities: Abilities) => boolean;
  /** the role's most-used pages (the five of Quick access until the user stars their own); lower = earlier */
  mobilePriority?: number;
  /** D-01: numeric badge source key from /lookups attention_counts */
  badgeKey?: 'pending_custodies' | 'pending_edit_requests';
}

export interface NavGroup {
  label: string; // i18n key under nav.groups.*
  /** icon-map key of the module heading (the root group's is its link's glyph) */
  icon: string;
  /** the group whose pages stand as the sidebar's root links (Home) instead of a module */
  root?: boolean;
  items: NavItem[];
}

/**
 * Navigation (D-01): FOUR groups — الرئيسية · الحسابات · الحالات والتقارير ·
 * الموارد والإدارة. The first is the pattern's root link (Home); each other is
 * a module of the sidebar's accordion whose childless items are loose pages and
 * whose branches are sections (nav-model.ts builds that shape). "Mine" pages and
 * admin screens live under their module as accordion children, so every primary
 * destination is visible without scrolling. Role visibility is preserved per
 * item; a parent shows when it OR any of its children is visible (مصروفاتي must
 * survive for agents even when the management expenses list is hidden). Every
 * item has a UNIQUE icon.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'nav.groups.main',
    icon: 'home',
    root: true,
    items: [{ label: 'nav.dashboard', icon: 'dashboard', route: '/dashboard', mobilePriority: 0 }],
  },
  {
    label: 'nav.groups.accounts',
    icon: 'accounting',
    items: [
      {
        label: 'nav.treasury',
        icon: 'treasury',
        route: '/treasury',
        requires: 'may_manage_treasury',
      },
      /* W19 (round 6, F-070): transfers had no sidebar entry — no active item
         while the user sat on /transfers routes */
      {
        label: 'nav.transfers',
        icon: 'sent',
        route: '/transfers',
        requires: 'may_transfer_custody',
      },
      {
        label: 'nav.custodies',
        icon: 'custody',
        route: '/custodies',
        requires: 'may_manage_treasury',
        badgeKey: 'pending_custodies',
        allLabel: 'nav.custodies_all',
        children: [
          {
            label: 'nav.custody_tracking',
            icon: 'view',
            route: '/custodies/tracking',
            requires: 'may_view_all_records',
          },
          {
            label: 'nav.custody_movements',
            icon: 'transfer',
            route: '/custodies/movements',
            requires: 'may_view_all_records',
          },
          { label: 'nav.my_custodies', icon: 'money', route: '/custodies/mine', mobilePriority: 1 },
          { label: 'nav.my_movements', icon: 'history', route: '/custodies/mine/movements' },
          {
            label: 'nav.return_requests',
            icon: 'return',
            route: '/custodies/return-requests',
            // an agent answers the requests on a custody they asked for
            requires: ['may_view_all_records', 'is_agent'],
          },
        ],
      },
      {
        label: 'nav.expenses',
        icon: 'expense',
        route: '/expenses',
        requires: 'may_view_all_expenses',
        mobilePriority: 2,
        allLabel: 'nav.expenses_all',
        children: [
          { label: 'nav.my_expenses', icon: 'myExpense', route: '/expenses/mine' },
          {
            label: 'nav.edit_requests',
            icon: 'edit',
            route: '/expenses/edit-requests',
            badgeKey: 'pending_edit_requests',
          },
        ],
      },
      { label: 'nav.directions', icon: 'direction', route: '/directions', requires: 'may_manage_expense_items' },
    ],
  },
  {
    label: 'nav.groups.cases_reports',
    icon: 'reports',
    items: [
      {
        label: 'nav.cases',
        icon: 'case',
        route: '/social-cases',
        allLabel: 'nav.cases_all',
        children: [{ label: 'nav.my_cases', icon: 'user', route: '/social-cases/mine' }],
      },
      { label: 'nav.reports', icon: 'reports', route: '/reports', requires: 'may_manage_treasury' },
    ],
  },
  {
    label: 'nav.groups.resources',
    icon: 'users',
    items: [
      {
        label: 'nav.procurement',
        icon: 'purchase',
        children: [
          { label: 'nav.purchase_requests', icon: 'file', route: '/procurement/purchase', mobilePriority: 3 },
          { label: 'nav.maintenance_requests', icon: 'maintenance', route: '/procurement/maintenance' },
          {
            label: 'nav.suppliers',
            icon: 'suppliers',
            route: '/procurement/suppliers',
            requires: 'may_manage_treasury',
          },
        ],
      },
      { label: 'nav.hr', icon: 'hr', route: '/hr', requires: 'may_manage_treasury' },
      {
        label: 'nav.work',
        icon: 'tasks',
        children: [
          { label: 'nav.tasks', icon: 'success', route: '/tasks' },
          { label: 'nav.chat', icon: 'chat', route: '/chat', mobilePriority: 4 },
        ],
      },
      {
        label: 'nav.admin',
        icon: 'settings',
        children: [
          { label: 'nav.activity', icon: 'activity', route: '/activity', requires: 'may_view_all_records' },
          { label: 'nav.users', icon: 'users', route: '/users', requires: 'may_manage_users' },
          { label: 'nav.broadcasts', icon: 'broadcast', route: '/broadcasts', requires: 'is_manager' },
          { label: 'nav.settings', icon: 'sliders', route: '/settings', requires: 'may_manage_settings' },
          /* W19 (round 6, F-070): notifications and profile had no sidebar
             entry either — both are real destinations of the shell */
          { label: 'nav.notifications', icon: 'notification', route: '/notifications' },
          { label: 'nav.profile', icon: 'profile', route: '/profile' },
        ],
      },
    ],
  },
];
