import { moduleOf, pageAt, type NavModel } from '../nav/nav-model';

/**
 * One step of the trail: a translated label or a raw one (`#101`), where it
 * links, and its glyph. A step links only where it names a page of its own: a
 * section's heading and the page on screen are not links.
 */
export interface Crumb {
  readonly labelKey: string;
  readonly raw?: string;
  /** the page the step names; null for a heading and for the page on screen */
  readonly route: string | null;
  /** icon-map key */
  readonly icon: string;
}

/** first URL segment → its name, where the segment is not a page of the navigation */
const MODULE_LABELS: Readonly<Partial<Record<string, string>>> = {
  dashboard: 'nav.dashboard',
  treasury: 'nav.treasury',
  procurement: 'nav.procurement',
  work: 'nav.work',
  admin: 'nav.admin',
};

/** a segment after the first → the page label (compound keys first, then generic) */
const PAGE_LABELS: Readonly<Partial<Record<string, string>>> = {
  'custodies/mine': 'nav.my_custodies',
  'expenses/mine': 'nav.my_expenses',
  'social-cases/mine': 'nav.my_cases',
  'hr/employees': 'hr.employees.title',
  'hr/attendance': 'hr.dashboard.view_attendance',
  'hr/salaries': 'hr.dashboard.total_salaries',
  'hr/kpi': 'hr.dashboard.kpi_achievement',
  /* W19 (round 6, F-188): the report pages, salary history and my activity
     used to fall through to the generic «فتح» */
  'reports/researchers': 'report.researchers.title',
  'reports/case-expenses': 'report.case_expenses.title',
  'reports/agents-balance': 'report.agents_balance.title',
  'reports/items': 'report.items.title',
  'reports/directions': 'report.directions.title',
  'reports/governorates': 'report.governorates.title',
  'reports/reconciliation': 'report.reconciliation.title',
  'hr/salary-history': 'hr.salaries.history_title',
  'hr/employees/salaries': 'hr.salaries.history_title',
  'activity/mine': 'nav.my_activity',
  /* the page's own create title where a clean key exists (F-188: not «إضافة») */
  'custodies/new': 'custody.list.create',
  'treasury/new': 'treasury.form.new_title',
  'expenses/new': 'expense.list.create',
  /* detail follow-ups: the third segment of /:id/… routes */
  'edit-request': 'expense.edit_requests.detail.detail_title',
  salaries: 'hr.salaries.history_title',
  tracking: 'nav.custody_tracking',
  movements: 'nav.custody_movements',
  'return-requests': 'nav.return_requests',
  'edit-requests': 'nav.edit_requests',
  new: 'common.add',
  edit: 'common.edit',
  transfer: 'nav.transfers',
  purchase: 'nav.purchase_requests',
  maintenance: 'nav.maintenance_requests',
  suppliers: 'nav.suppliers',
};

/** the pattern's fallback page glyph when the step is not a page of the navigation */
const FALLBACK_ICON = 'bookmark';

/**
 * D-02 breadcrumb, as the Zad UI pattern tells a trail: the sidebar's section
 * the page hangs under (a heading — not a link), then the pages above the
 * record (links), then the page on screen (never a link). A root page (Home)
 * has no section above it. Deep leaf actions (edit/new) map to their label.
 */
export function crumbTrail(path: string, nav: NavModel): Crumb[] {
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 0) {
    return [{ labelKey: 'nav.dashboard', route: null, icon: pageAt(nav, '/dashboard')?.icon ?? FALLBACK_ICON }];
  }
  const module = moduleOf(nav, pageAt(nav, path));
  const trail: Crumb[] = [];
  if (module) {
    trail.push({ labelKey: module.label, route: null, icon: module.icon });
  }
  return segments.reduce<Crumb[]>((steps, segment, index) => {
    const route = `/${segments.slice(0, index + 1).join('/')}`;
    const last = index === segments.length - 1;
    const page = pageAt(nav, route);
    if (/^\d+$/.test(segment)) {
      steps.push({
        labelKey: '',
        raw: `#${segment}`,
        route: last ? null : route,
        icon: page?.icon ?? steps[0]?.icon ?? FALLBACK_ICON,
      });
      return steps;
    }
    const compound = segments[index - 1] ? `${segments[index - 1]}/${segment}` : '';
    const labelKey =
      PAGE_LABELS[compound] ??
      /* only a page's OWN name: `pageAt` also answers with the page a leaf hangs
         under, and «new» / «edit» repeated their parent («المهام ‹ المهام») */
      (page?.route === route ? page.label : undefined) ??
      PAGE_LABELS[segment] ??
      (index === 0 ? MODULE_LABELS[segment] : undefined) ??
      'common.open';
    steps.push({ labelKey, route: last ? null : route, icon: page?.icon ?? FALLBACK_ICON });
    return steps;
  }, trail);
}
