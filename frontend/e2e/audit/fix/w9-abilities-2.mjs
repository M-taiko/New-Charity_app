// FIX ROUND / W9 — run once (from frontend/src/app/features): the dashboard's quick chips and the treasury
// list's header and row actions offer a write control only to a user who has an existing ability key.
//   node e2e/audit/fix/w9-abilities-2.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const edit = (file, pairs) => {
  let text = readFileSync(file, 'utf8');
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${file}: missing ${from.slice(0, 70)}`);
    text = text.replace(from, to);
  }
  writeFileSync(file, text);
  console.log('patched', file);
};

// ── the dashboard ────────────────────────────────────────────────────────────────────────────────
edit('dashboard/pages/dashboard/dashboard.component.ts', [
  [`<app-action-button kind="quickAdd" label="dashboard.agent.quick_expense" size="small" [route]="['/expenses/new']" />`,
   `<app-action-button kind="quickAdd" label="dashboard.agent.quick_expense" size="small" [route]="['/expenses/new']" [appCan]="['may_spend', 'owns_custody']" />`],
  [`<app-action-button kind="accept" label="dashboard.agent.accept_transfer" size="small" [loading]="transferBusy() === t.id" (action)="askAccept(t)" />`,
   `<app-action-button kind="accept" label="dashboard.agent.accept_transfer" size="small" [loading]="transferBusy() === t.id" (action)="askAccept(t)" [appCan]="is_agent" />`],
  [`<app-action-button kind="cancel" label="dashboard.agent.cancel_transfer" size="small" [loading]="transferBusy() === t.id" (action)="askCancel(t)" />`,
   `<app-action-button kind="cancel" label="dashboard.agent.cancel_transfer" size="small" [loading]="transferBusy() === t.id" (action)="askCancel(t)" [appCan]="is_agent" />`],
  [`  /** the compact quick-action chips per role (T6-60.2) */
  quickActions(view: string): { route: string; icon: string; accent: 'custodies' | 'expenses' | 'treasury' | 'cases' | 'hr' | 'tasks'; label: string }[] {
    if (view === 'agent') {
      return [
        { route: '/expenses/new', icon: 'receipt', accent: 'expenses', label: 'dashboard.agent.quick_expense' },
        { route: '/custodies/mine', icon: 'wallet', accent: 'custodies', label: 'nav.my_custodies' },
        { route: '/transfers/new', icon: 'arrows-exchange', accent: 'treasury', label: 'custody.list.transfer_custody' },
        { route: '/tasks', icon: 'list-check', accent: 'tasks', label: 'nav.tasks' },
      ];
    }
    if (view === 'researcher') {
      return [
        { route: '/social-cases/new', icon: 'heart-handshake', accent: 'cases', label: 'dashboard.researcher.new_case' },
        { route: '/social-cases/mine', icon: 'user', accent: 'cases', label: 'nav.my_cases' },
        { route: '/tasks', icon: 'list-check', accent: 'tasks', label: 'nav.tasks' },
      ];
    }
    return [
      { route: '/custodies/new', icon: 'wallet', accent: 'custodies', label: 'custody.list.create' },
      { route: '/expenses/new', icon: 'receipt', accent: 'expenses', label: 'expense.list.title' },
      { route: '/treasury/transfer', icon: 'arrows-exchange', accent: 'treasury', label: 'dashboard.quick.transfer' },
      { route: '/social-cases', icon: 'heart-handshake', accent: 'cases', label: 'nav.cases' },
      { route: '/hr', icon: 'briefcase', accent: 'hr', label: 'nav.hr' },
      { route: '/reports', icon: 'report-analytics', accent: 'cases', label: 'nav.reports' },
    ];
  }`,
   `  /**
   * The compact quick-action chips per role (T6-60.2). W9 (round 6): a chip that leads to a write
   * page names the ability key that page needs, and is left out for a user without it.
   */
  quickActions(view: string): { route: string; icon: string; accent: 'custodies' | 'expenses' | 'treasury' | 'cases' | 'hr' | 'tasks'; label: string; ability?: readonly string[] }[] {
    const chips: { route: string; icon: string; accent: 'custodies' | 'expenses' | 'treasury' | 'cases' | 'hr' | 'tasks'; label: string; ability?: readonly string[] }[] = view === 'agent'
      ? [
        { route: '/expenses/new', icon: 'receipt', accent: 'expenses', label: 'dashboard.agent.quick_expense', ability: ['may_spend', 'owns_custody'] },
        { route: '/custodies/mine', icon: 'wallet', accent: 'custodies', label: 'nav.my_custodies' },
        { route: '/transfers/new', icon: 'arrows-exchange', accent: 'treasury', label: 'custody.list.transfer_custody', ability: ['may_transfer_custody'] },
        { route: '/tasks', icon: 'list-check', accent: 'tasks', label: 'nav.tasks' },
      ]
      : view === 'researcher'
        ? [
          { route: '/social-cases/new', icon: 'heart-handshake', accent: 'cases', label: 'dashboard.researcher.new_case', ability: ['may_manage_social_cases', 'is_researcher'] },
          { route: '/social-cases/mine', icon: 'user', accent: 'cases', label: 'nav.my_cases' },
          { route: '/tasks', icon: 'list-check', accent: 'tasks', label: 'nav.tasks' },
        ]
        : [
          { route: '/custodies/new', icon: 'wallet', accent: 'custodies', label: 'custody.list.create', ability: ['may_create_custody', 'is_agent'] },
          { route: '/expenses/new', icon: 'receipt', accent: 'expenses', label: 'expense.list.title', ability: ['may_spend', 'owns_custody'] },
          { route: '/treasury/transfer', icon: 'arrows-exchange', accent: 'treasury', label: 'dashboard.quick.transfer', ability: ['may_manage_treasury'] },
          { route: '/social-cases', icon: 'heart-handshake', accent: 'cases', label: 'nav.cases' },
          { route: '/hr', icon: 'briefcase', accent: 'hr', label: 'nav.hr' },
          { route: '/reports', icon: 'report-analytics', accent: 'cases', label: 'nav.reports' },
        ];
    return chips.filter((chip) => chip.ability === undefined || chip.ability.some((key) => this.auth.can(key)));
  }`],
]);

// ── the treasury list: header, "⋯" menu and row actions ────────────────────────────────────────────
edit('treasury/pages/list/list.component.ts', [
  [`        <app-action-button kind="create" label="treasury.list.record_expense" [route]="['/expenses', 'new']" />
        <app-action-button kind="transfer" label="treasury.list.transfer" [route]="['/treasury', 'transfer']" />
        <app-action-button kind="more" [ariaLabel]="'common.more_actions' | translate" (action)="moreMenu.toggle($event)" />`,
   `        <!-- W9 (round 6): each write control only for a user with its ability key -->
        <app-action-button kind="create" label="treasury.list.record_expense" [route]="['/expenses', 'new']" [appCan]="['may_spend', 'owns_custody']" />
        <app-action-button kind="transfer" label="treasury.list.transfer" [route]="['/treasury', 'transfer']" [appCan]="'may_manage_treasury'" />
        <app-action-button kind="more" [ariaLabel]="'common.more_actions' | translate" (action)="moreMenu.toggle($event)" [appCan]="'may_manage_treasury'" />`],
  [`  readonly moreMenuItems: MenuItem[] = [
    { label: this.translate.instant('treasury.list.receive_donation'), command: () => { this.openDonation(null); } },
    { label: this.translate.instant('treasury.list.add'), routerLink: '/treasury/new' },
  ];`,
   `  readonly moreMenuItems: MenuItem[] = this.auth.can('may_manage_treasury')
    ? [
        { label: this.translate.instant('treasury.list.receive_donation'), command: () => { this.openDonation(null); } },
        { label: this.translate.instant('treasury.list.add'), routerLink: '/treasury/new' },
      ]
    : [];`],
  [`      { icon: 'eye', label: 'common.view', severity: 'info', route: ['/treasury', row.id] },
      { icon: 'wallet', label: 'treasury.list.receive_donation', handler: () => { this.openDonation(row); } },
      { icon: 'pencil', label: 'common.edit', route: ['/treasury', row.id, 'edit'] },
      { icon: 'arrows-exchange', label: 'treasury.list.transfer', route: ['/treasury', 'transfer'] },
      { icon: 'trash', label: 'common.delete', severity: 'danger', handler: () => { this.openDelete(row); } },`,
   `      { icon: 'eye', label: 'common.view', severity: 'info', route: ['/treasury', row.id] },
      // W9 (round 6): the writes only for a user who manages the treasury (the server answers 403 otherwise)
      { icon: 'wallet', label: 'treasury.list.receive_donation', visible: this.auth.can('may_manage_treasury'), handler: () => { this.openDonation(row); } },
      { icon: 'pencil', label: 'common.edit', visible: this.auth.can('may_manage_treasury'), route: ['/treasury', row.id, 'edit'] },
      { icon: 'arrows-exchange', label: 'treasury.list.transfer', visible: this.auth.can('may_manage_treasury'), route: ['/treasury', 'transfer'] },
      { icon: 'trash', label: 'common.delete', severity: 'danger', visible: this.auth.can('may_manage_treasury'), handler: () => { this.openDelete(row); } },`],
]);
