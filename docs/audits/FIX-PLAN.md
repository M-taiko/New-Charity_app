# FIX ROUND — instructions for the auditor

Written by the engineer after reading `docs/audits/HANDOFF.md` (188 findings) and checking each group against the code. Nothing in the application has changed since your audit: the tree is commit `470d216` plus two modified style files (`_polish.scss`, `_dark-overrides.scss`) — the build you measured.

Every finding below is in exactly one of four states:

- **FIX** — a work package (W1 … W22) with the cause found in code and the change to make.
- **CLOSE** — not a defect or by design; nothing to change (section 3).
- **OWNER** — needs a product decision; do not change until the owner answers (section 4).
- **RECHECK** — could not be settled from code; one direct measurement decides (section 5).

Path prefixes: `FE` = `frontend/src/app`, `ST` = `frontend/src/styles`, `BE` = `app` (Laravel). Line numbers refer to the tree above.

---

## 1. Rules for this round

1. **Same guard as the audit.** GET passes; every POST / PUT / PATCH / DELETE is answered from the test side except sign-in and sign-out; file-producing GETs get a fake file. Never write to the real database. No migrations, no seeders, no `migrate:*`. Take the database fingerprint before and after as you did for the audit.
2. **No commits, no pushes.** Leave everything in the working tree; the owner commits.
3. **No test code, no test runs.** Do not add or change anything in `frontend/e2e/*.spec.ts`, `frontend/e2e/gates*`, `tests/**`, and do not run `npx playwright test` or `php artisan test`. You verify by direct measurement with your own audit tooling (new measurement scripts go under `frontend/e2e/audit/` only).
4. **Repo rules stay in force:** design tokens only (no raw colours, sizes or margins), no inline styles, no Arabic literal outside `frontend/src/assets/i18n/ar.json`, one table component (`app-data-table`), one primary action per header, buttons through `app-action-button [kind]`, dark theme for everything, WCAG AA, strict TypeScript without `any`; backend: thin controllers, Form Requests, Resources, services, Policies.
5. **Gates after every stage** (all must exit 0): `cd frontend && npm run verify` (lint, stylelint, i18n, contrast, palette, compat, actions, headers, build, pack). For PHP files `php -l`.
6. **If a cause below turns out wrong in the browser**, stop on that item, write what you found, and do not substitute a different fix without saying so.
7. After Stage C (sizes, colours, type) re-run your first-open pass on all 74 routes × A–H and report the findings that are NEW compared with your baseline (a size or colour change can move layout elsewhere).

---

## 2. Work packages

### Stage A — behaviour that is broken

#### W1 — List paging and page size (F-007, F-097, F-003) FIX

Cause, in `FE/shared/ui/data-table/data-table.component.ts`:

- `emitQuery()` (line 1291) reports `page: staticPage() / perPage + 1`. In server mode `staticPage` is never updated, so `queryChange` always carries page 1.
- `onLazyLoad` (1343–1378) emits `pageChange` with the right page and then `emitQuery()` with page 1. Fifteen pages listen to both and take `query.page` — page 1 wins. That is your measurement: every page-2 click asks `GET …?page=1`. The fifteen: `FE/features/{custodies/pages/list, custodies/pages/mine-movements, custodies/pages/movements, custodies/pages/return-requests, expenses/pages/edit-requests, expenses/pages/list, expenses/pages/mine, hr/pages/salary-history-list, procurement/pages/purchase-list, procurement/pages/suppliers, social-cases/pages/list, social-cases/pages/mine, tasks/pages/list, transfers/pages/list, treasury/pages/list}/*.component.ts`. Treasury detail works only because it listens to `pageChange` alone.
- Static mode with its own paging: `onLazyLoad` stores `first` but not `rows`; `displayRows()` (820–827) slices with `perPage()` (the input, 25). Choosing 50 or 100 changes the pager text only (F-097).

Change:

1. Keep the page offset and the page size as two signals in the table (`pageOffset`, `pageSize`, the second initialised from `perPage()`); set both in `onLazyLoad` for both modes; `displayRows()` slices with them; `emitQuery()` derives `page` and `perPage` from them.
2. Emit ONE event per change: when `queryChange.observed` is true emit only `emitQuery()` (it carries page, per page, sort, search, filters); otherwise `pageChange` as today. The per-page `onQuery` handlers already take `query.page`; in those fifteen pages delete the now-unused `(pageChange)` binding and `onPage`, and make `onQuery` take `query.sort` as it comes (an empty string clears the sort — custodies keeps the old one today, line 431).
3. Sorting: do not persist a sort (`saveState`, 1358–1362) before the request succeeded — keep the previous header state when the page's load fails.
4. F-003: `BE/Http/Controllers/Api/V1/TreasuryController.php:23` orders by `transactions_count` without selecting it — add `->withCount('transactions')` (the export on line 55 already does). Frontend: pass `[sortableKeys]="page.meta.sortable"` on the treasury list table and render the count column (it shows «—» today, `FE/features/treasury/pages/list/list.component.ts:137`).

Done when: on custodies, expenses and custody movements page 2 and the last page bring their rows (23 on the last page of 48) and the request carries `page=2`; page size 10 / 50 / 100 changes the rows on custodies, expenses, directions and the directions report; `sort=-transactions_count` answers 200 and the column shows numbers.

#### W2 — The list state and the address bar (F-156, F-057, F-058, F-074, F-157) FIX

Cause:

- `FE/shared/ui/table-filters/table-filters.component.ts:436–454` `syncUrl` navigates with `queryParamsHandling: 'merge'`, so a removed key stays in the address (your `afterClear.url` still holds `filter[status]=accepted`).
- `clearAllFilters` (`data-table.component.ts:1268–1280`) empties the search box but nothing removes `q` from the address (F-156).
- Filters written in the address are restored into `filterValues` (`readFiltersFromUrl`, 1164) but never sent to the server: after the restore nothing emits the query unless `q` or a default saved view exists (F-057).
- The client-side filter engine runs in server mode too: `staticRows` (763) → `filterRows` → every row path. It narrows the server's page a second time. With W3's flat `status` ignored by the server, page 1 (no accepted custody on it) is filtered to nothing under «1 إلى 25 من 48». The `month` type in `rowMatches` (`FE/shared/lib/table-filters.ts:125–139`) accepts full dates only, so a month filter removes every row.
- The page number and page size are not in the address; the saved page size is read at init (line 660) but the page's `[perPage]` binding overrides it after a reload.

Change:

1. One helper (in the table) that rebuilds the list query params: take the current params, drop `q`, `page`, `per_page`, `sort` and every `filter[…]` key, add the current ones; navigate without `merge`. Search, apply, remove-a-chip and clear all go through it. Write `page` and `per_page` as well and restore them on init.
2. After restoring filters from the address in server mode, emit the query once.
3. In server mode `displayRows()` is the server's rows untouched — no client filter and no client search narrowing (the loading body you already have covers the wait).
4. Fix the `month` comparison in the static engine (compare `YYYY-MM`).

Done when: your steps for F-156, F-057 (use a value that exists in the data) and F-058: the address equals what the table shows, a shared link brings its rows, a reload keeps page and page size.

#### W3 — Custodies list: chips and filter panel (F-005, F-006) FIX

Cause: `FE/features/custodies/pages/list/list.component.ts:365` sends flat `status=` / `agent_id=`; `BE/Http/Controllers/Api/V1/CustodyController.php:29–48` declares only `filter[status]` and `filter[agent_id]`; `BE/Support/Api/ApiList.php:64–86` reads only `filter[…]` — the flat keys are dropped silently, so the list is never filtered (F-005). `onQuery` (425–437) makes the same mistake, and the chips keep a second state (`params.status`) that the panel knows nothing about.

Change:

1. Send `...filterParams({...})` (the helper at `FE/shared/lib/table-filters.ts:233–261`; treasury does it right at `FE/features/treasury/pages/list/list.component.ts:276`) from the loader and from `tableExportQuery()`.
2. Add `DataTableComponent.setFilter(key, value)`: writes the table's filter values, goes to the first page, syncs the address, emits the query. The chips call it, so chips, panel, address, saved views and request share one value.
3. `CustodyController@export` (154–159) replays the flat form; make it replay the declared filters like the other exports, so the file matches the table.
4. The chip «المغلقة / الملغاة» counts `closed_or_cancelled` but filters `closed` only (line 409, `CustodyController.php:65`): make it bring what it counts.
5. Then check every other server list the same way — the request's keys against the endpoint's declared filters. Expenses list maps filter values by hand into named params (`FE/features/expenses/pages/list/list.component.ts:579–590`); tasks list, procurement purchase list and social-cases list need the same look. Report what you find and fix what is dropped.

Done when: each chip's rows equal its number (pending 2, accepted 16, active, rejected 2, closed/cancelled 26), Apply with a status brings its rows and the pager total follows, the export carries the same filters.

#### W4 — Directions tree (F-009 — the owner's own complaint, still open) FIX

Cause: `FE/features/directions/pages/list/list.component.ts:82` feeds the flattened tree (188 nodes) through the table's pager (25 rows a page) and its sortable headers. A category's children often sit on another page, so collapsing or expanding it changes nothing on the current page. «توسيع الكل» on a fresh page is a no-op by design: `collapsed` starts empty (line 192), everything is already expanded — the 27 `aria-expanded="false"` you counted are other controls in `main`.

Change: `[staticPaginated]="false"` on that table (the whole visible tree on one page; collapsing is the way to shorten it); no column sorting on a tree (pass an empty sortable set / remove `sortable` from `columns`, 182–189). The start state stays "everything expanded" (see OWNER-4).

Done when: on one screen, collapsing «زكاة» hides its children and the rows below move up; «تجميع الكل» leaves 85 rows; «توسيع الكل» brings back 188; no header sorts.

#### W5 — Forms say nothing when the submit is invalid (F-004, F-010, F-011, F-008) FIX

Cause: the shared helper exists — `FE/shared/ui/form/valid-submit.directive.ts:24–32` marks controls touched and focuses the first invalid one — but nothing renders that state. `FieldComponent` draws `.field__error` only from its `error` input, which every page feeds from the server (`FE/shared/ui/field/field.component.ts:33–41, 54`). So no client-side message exists anywhere; the only errors ever painted are 422 answers. Where the first invalid control is a PrimeNG host (`p-select`, `p-inputnumber`, `p-datepicker` carries `.ng-invalid`, not its inner input) the focus call is a no-op.

Change:

1. `FieldComponent`: read the projected control with `contentChildren(NgControl, { descendants: true })`; when it is `invalid && touched` render the first error in the existing `.field__error` block, the server `error()` winning; give the `<label>` an id and link it (`aria-labelledby`) — see also W10 for PrimeNG controls.
2. i18n keys: `validation.required` (or reuse `common.required_field`), `validation.min_length`, `validation.max_length`, `validation.pattern`, `validation.email`, `validation.password_match`, `validation.fix_errors`.
3. The directive focuses the first focusable descendant of the first `.ng-invalid` (`input, textarea, [role="combobox"], [tabindex]`) and shows one toast `validation.fix_errors`.
4. `FE/shared/ui/form-dialog/form-dialog.component.ts` (`submitNow`, 100–105): the same check before emitting `submit`. Dialog forms today return silently: custodies detail (5 dialogs), my custodies (5), return requests, expenses list, my expenses, hr attendance, kpi, salaries, procurement suppliers, maintenance detail, purchase detail, treasury list, directions.
5. F-010, social case edit: `load()` (`FE/features/social-cases/pages/new/new.component.ts:437–456`) never maps `case_intake_status`, `family_composition`, `children_count`, `disabled_count`, `assistance_type` (all required on the client) nor `researcher_id` (it is resolved by display name against a role-limited lookup; the API already returns the id — `BE/Http/Controllers/Api/V1/SocialCaseController.php:232–241`). Map them, plus the optional `health_conditions`, `other_assistance`, `assistance_reason`, `disability_type`; prepend a researcher missing from the lookup to the options (the pattern of `governorateOptions()`, 489–496). Which fields are required is OWNER-3.
6. F-010, user edit and new: `FE/features/users/pages/new/new.component.ts` — the password is `required` on edit (55–57) but the API never returns one; the API returns role names while the form expects ids 1–5 and the select is single-mode bound to an array (58–60); on create `password_confirmation` is always `''` (92) while the server rule is `confirmed` (`BE/Http/Controllers/UserController.php:31`). From code, creating a user from the SPA always fails with 422 — confirm it without a real write: read the body the guard's mock received and compare it with the server rule. Fix: no password block on edit (or optional), a multiple select with names mapped to ids, a confirmation field or `password_confirmation` sent on create.
7. F-011, profile password form (`FE/features/profile/pages/list/list.component.ts:109–122, 263–266`): covered by 1–3; add the mismatch message under the confirm field.
8. F-008, «إزالة» on the only line: `FE/shared/ui/line-items-editor/line-items-editor.component.ts:101–104` removes the row unconditionally; `preset()` is never called (`FE/features/expenses/pages/new/new.component.ts:134`, `edit-request/edit-request.component.ts:92`); an emptied list is never sent (`if (this.items.length)` — new 387–389, edit-request 282–284) and the edit-request endpoint keys on `has('line_items')` (`BE/Http/Controllers/ExpenseEditRequestController.php:94`). Default (OWNER-7): allow the empty state with a `role="status"` line «لا توجد بنود», always send `line_items` on an edit request once the list was edited (`'[]'` included), call `preset()` from the API's items on the edit-request page, and hide the editor on `/expenses/:id/edit`, where the backend ignores it (`BE/Http/Controllers/ExpenseController.php:325–336`).

Done when: on the ten "new" pages, the profile and five dialog forms, an empty submit paints the field messages, focuses the first invalid control and shows one toast; `/social-cases/1/edit` opens with only the fields the server requires marked; `/users/1/edit` opens valid.

#### W6 — Unsaved changes (F-037) FIX (OWNER-5 default: yes, everywhere)

Cause: the guard exists (`FE/core/guards/unsaved-changes.guard.ts`) and is wired on nine routes, but eight components have no `hasUnsavedChanges()` (treasury transfer, expenses edit-request, hr employee-form, procurement purchase-new and maintenance-new, tasks new, users new/edit), three routes have no guard (hr/employees/:id/edit, hr/salaries/:id/edit, tasks/:id), and nothing registers `beforeunload`, so a reload or a closed tab never warns.

Change: one shared directive (`form[appUnsavedChanges]`) that provides the dirty check and the `beforeunload` listener; use it in every page form and replace the six copies of `hasUnsavedChanges()`; add the guard to the three routes. A dialog with unsaved input asks before it is discarded (Escape and mask click).

#### W7 — Sign-in redirects (F-129, F-187) FIX

Cause: `FE/core/http/interceptors.ts:51` reads `router.url` during the first navigation, which is still `/`, so the address becomes `/login?returnUrl=%2F`; the guard's own redirect (`FE/core/auth/auth.guard.ts:17`) carries no `returnUrl`. A signed-in user who opens `/app/login` on a full page load stays there because the guard is synchronous and `/me` has not been loaded yet.

Change: the guard becomes `(route, state)` and redirects to `/login` with `returnUrl: state.url` on a failed `/me`; the interceptor does not redirect for the `/me` request (the guard owns it) and takes the target from `router.currentNavigation()`; when `/me` is not loaded yet the guard loads it and sends a signed-in user on `/login` to the dashboard; clear the signed-in user on a 401.

Done when: sign out, open `/app/custodies`, sign in → you land on `/app/custodies`; signed in, open `/app/login` → the dashboard.

#### W8 — Focus after dialogs and menus; the row menu outside the window (F-061, F-062, F-063, F-046, F-049, F-095) FIX

Cause: every dialog is PrimeNG `p-dialog` with `appendTo="body"`; PrimeNG 20.4 never restores focus — on hide it removes the container that held the focused element. The five shared wrappers do nothing on hide: `FE/shared/ui/{form-dialog, content-dialog, confirm-dialog, reason-dialog, confirm-delete}`. The logic already exists twice ad hoc (`FE/shared/ui/quick-view/quick-view.component.ts:97–131`, `FE/layout/command-palette/command-palette.component.ts:193–268`).

Change:

1. Extract it into one directive (`FE/core/primeng/dialog-focus-restore.directive.ts`): save `document.activeElement` when the dialog opens; on hide, after the overlay is gone, focus it when still connected, else `#main-content` (`tabindex="-1"`, `FE/layout/shell/shell.component.ts:159`). Import it in the five wrappers; quick-view and the palette drop their copies.
2. The dialog close button has no accessible name in any language (PrimeNG's `closeAriaLabel` has no default): add `[closeAriaLabel]="'common.close' | translate"` to the five wrappers and the command palette.
3. F-046 / F-049: the split button's arrow (`FE/shared/ui/actions/split-action-button.component.ts:20–33`) passes no `expandAriaLabel`, and its menu targets the non-focusable host, so focus drops to `<body>` on close. Add `[expandAriaLabel]` and refocus the arrow on menu hide.
4. F-095: the row-actions «⋯» menu is hand-rolled inside the table cell (`FE/shared/ui/row-actions/row-actions.component.ts:73–120`, placed by `ST/03-blocks/page-states.scss:85–99`) under three `overflow: hidden` ancestors, with no flip or clamp. Replace it with the popup the header menus already use (`<p-menu appendTo="body" popup="true">`, `FE/shared/ui/page-actions/page-actions.component.ts:59–60`), which flips and clamps. Same panel, same items, Escape and outside click as today.

Done when: on the 17 pages, each of the three close ways puts focus back on the opener (you already measure it); the directions row menu in the last row opens inside the window.

#### W9 — Write actions offered without the ability (F-148) FIX, part 1 only

Cause: abilities reach templates through `AuthService.can()` (`FE/core/auth/auth.service.ts:66–72`); `PageAction.visible` is honoured only by `app-page-actions`; the structural `CanDirective` (`FE/core/permissions/permissions.ts:8–21`) is used nowhere; no route carries `data`. Three call sites use permission names instead of ability keys, so they never hide: `FE/layout/shell/shell.component.ts:194` (`spend_money`), `FE/features/custodies/pages/detail/detail.component.ts:600` (`manage_treasury`), `FE/features/transfers/pages/list/list.component.ts:181` (`approve_custody_transfer`).

Change (existing keys only — the twenty keys in `BE/Http/Controllers/Api/V1/AuthController.php:60–83`):

1. Fix the three names (`may_spend`, `may_manage_treasury`, `may_transfer_custody`).
2. Turn `CanDirective` into an attribute directive for `app-action-button` / `p-button` (`[appCan]="'may_create_custody'"`).
3. Apply it to every header primary action and every form submit button whose area has a key: dashboard quick chips, treasury list header and row actions, custodies new/edit, expenses new/edit/edit-request, social cases, users new/edit, settings, profile. Unaffected until OWNER-2: hr, procurement, tasks, chat, broadcasts (no key exists).
4. Route `data: { ability }` + an `abilityGuard` for the new/edit/transfer routes.

Done when: with `/me` answering false for all abilities, no write control with an existing key remains on those pages.

### Stage B — one language, one set of digits

#### W10 — PrimeNG's English strings, the pager's digits, names of controls (F-019, F-023, F-024, F-025, F-026, F-027, F-053, F-071, F-077, F-149, F-153, F-154, F-159, F-036, F-152, F-168) FIX

Cause: `FE/app.config.ts:87–98` `providePrimeNG({ … })` has no `translation`, so PrimeNG's English defaults are used («dropdown trigger» is hard-coded in `primeng-select.mjs:1695`; the pager labels and «Rows per page» come from `aria.*`; «Choose Date» from `chooseDate`; «No results found» from `emptyMessage`). The date-picker popup also shows English weekday and month names.

Change:

1. Add a `primeng` object to `ar.json` holding the keys PrimeNG uses (`Translation` in `node_modules/primeng/api/index.d.ts:1602–1736`): the `aria.*` block in full (`firstPageLabel` «الصفحة الأولى», `prevPageLabel`, `nextPageLabel`, `lastPageLabel`, `rowsPerPageLabel` «عدد الصفوف في الصفحة», `pageLabel` «صفحة {page}», close, previous, next, navigation, selectRow, unselectRow, expandRow, collapseRow, …), `chooseDate` «اختر التاريخ», `chooseMonth`, `chooseYear`, `prevMonth`/`nextMonth`/`prevYear`/`nextYear`, `today`, `weekHeader`, `emptyMessage` / `emptyFilterMessage` / `emptySearchMessage` «لا توجد نتائج», `accept` / `reject`, `dayNames`, `dayNamesShort`, `dayNamesMin`, `monthNames`, `monthNamesShort` in Arabic, `firstDayOfWeek: 6`.
2. A small initializer (`FE/core/primeng/primeng-i18n.ts`) that, after `translate.use('ar')` resolved, calls `PrimeNG.setTranslation` with a DEEP merge of `aria` (the built-in merge is shallow and would drop the keys you do not name), and sets the pass-through `pt: { select: { dropdown: { 'aria-label': … } } }` for «dropdown trigger». Add `/^primeng\./` to `PROTECTED` in `frontend/scripts/check-i18n.mjs:43–50`.
3. Digits (F-149, F-153, F-154): the pager's locale is never bound, so it follows the browser — Arabic-Indic on an Arabic machine — while every app pipe is Western (`money.pipe.ts`, `datetime.pipe.ts`, `chart-format.ts`). Bind `[paginatorLocale]="'en-US'"` on the `p-table` (`data-table.component.ts:251`) and on the standalone `p-paginator` in `FE/features/notifications/pages/list/list.component.ts:141`; bind `[locale]="'en-US'"` on every `p-inputnumber`; `FE/shared/pipes/relative-time.pipe.ts:18` → `'ar-EG-u-nu-latn'`. In `ar.json` make the digits Western where they are Arabic-Indic today (`dashboard.finance.charts.expenses_by_day`, `dashboard.range.7d` / `30d`, `treasury.charts.income_expenses`), and translate the values that are still English (`notifications.muted`, `table.density`, `sidebar.collapsed`, `chart.js`, `report.dashboard.charts.cases`).
4. F-036 / F-077: a `<label for>` cannot name `p-select` — its focus element is a `<span role="combobox">`. `FieldComponent` gives its label an id; every `p-select` inside an `app-field` gets `[ariaLabelledBy]="'<controlId>-label'"`. «input text» is your tool's name for an input without a name: the quantity and price inputs of the line-items editor (`FE/shared/ui/line-items-editor/line-items-editor.component.ts:36, 45` put `aria-label` on the host, which never reaches the input) — pass `inputId` and `[ariaLabelledBy]`; same for `table-filters.component.ts:59, 71, 85, 89, 96`, `FE/features/treasury/pages/detail/detail.component.ts:123`, `FE/features/users/pages/detail/detail.component.ts:65`, and the chat composer (`FE/features/chat/pages/chat/chat.component.ts:184–194`).
5. F-152: the pager's first/previous buttons carry `p-disabled` but stay in the Tab order — set `tabindex="-1"` through the paginator's pass-through when disabled. F-168: rows take focus where `rowActivatable` is set without a `(rowActivate)` handler (edit-requests, directions, the six reports, hr/salaries, suppliers, broadcasts, activity, activity/mine): give the table a tabindex only when `rowActivate.observed`, and remove the input where nothing opens.

Done when: zero English accessible names and options on the pages you listed; the pager shows «1 2 3» and «25» and announces the same; Tab never stops on a disabled pager button or an inactive row.

#### W11 — Raw keys and raw values (F-028, F-029, F-069, F-078, F-079, F-080, F-081, F-082, F-093, F-107, F-110, F-111, F-118, F-144, F-172, F-020, F-090, F-092, F-103, F-085, F-051, F-139, F-176) FIX

- Static `title="key"` on a component stays on the host as a real attribute: `FE/features/treasury/pages/list/list.component.ts:93, 102` and `FE/features/expenses/pages/new/new.component.ts:64, 113, 124, 133, 137`, `edit-request/edit-request.component.ts:57, 91, 94` → bind `[title]="'key'"`. Belt and braces: `host: { '[attr.title]': 'null' }` in `app-form-section` and `app-chart-card`.
- `FE/shared/ui/balance-ring/balance-ring.component.ts:31, 104–106` returns the raw key → translate it.
- `FE/shared/ui/section-nav/section-nav.component.ts:64` pipes `module()` (`'hr'`, an object in `ar.json`) → `nav.section.<module>` keys.
- `FE/features/procurement/pages/purchase-detail/purchase-detail.component.ts:260–263` and `maintenance-detail/…:192` print `String(item.category)` and `String(item.priority)`: use `EnumLabelPipe` with the existing `enums.purchase_category.*` and `enums.priority.*`, and `MoneyPipe` for the two costs.
- `FE/features/activity/pages/list/list.component.ts:51` and `mine/mine.component.ts:49` print the raw event code: add `enums.activity_event.*` (approved, rejected, reviewed, returned, created, updated, deleted, assigned, completed, cancelled, cancel_custody, export, logged, login) and `| enumLabel: 'activity_event'`; add the namespace to `ENUM_NAMESPACES` (`data-table.component.ts:1686–1690`).
- The dashboard feed sentence is built by the server with the file slug: `BE/Services/ExportService.php:64–69` → log the Arabic title that `resolveTitle()` (287–326) already knows. Stored rows keep the slug: add a one-off artisan command that rewrites `event = 'export'` rows with the same map, and run it ONLY if the owner agrees (it writes to the database — see OWNER-8).
- F-172: one name for pending — `case.list.pending` (`ar.json:1161`) and lines 328, 338 → «قيد الانتظار».
- F-020: `ar.json:1801` `show_all` is one string with a dash, rendered with `u-bidi` (LTR on an Arabic sentence) in `FE/shared/ui/chart-card/chart-card.component.ts:211–215` → one phrase without the dash, no `u-bidi`, a 12px margin above.
- `u-bidi` forces `direction: ltr` — only for numbers, codes and dates. Remove it from mixed Arabic text: `field__hint` «تاريخ الطلب: …» (custodies new), any other hint (grep `u-bidi` on elements that hold Arabic words).
- `#` before digits in RTL reads «1#». `KeyValueItem` gets `ltr?: boolean` rendered in a `u-bidi` span (`FE/shared/ui/key-value-list/key-value-list.component.ts`) for dates, money and ids (F-085: `expenses/pages/detail/detail.component.ts:340–341`, `social-cases/pages/detail/detail.component.ts:382–386`, `edit-request-detail.component.ts:163`). Page titles: `edit-request-detail.component.ts:139–142` is `${expense_id} #${id}` with no Arabic at all → a translated title with «رقم»; `social-cases/pages/detail/detail.component.ts:311–313` likewise; `expenses/pages/edit-request/edit-request.component.ts:48` chart title → the reference in a `u-bidi` span (or an optional `ref` input on `app-page-header`).
- F-139 / F-176: ellipsized text without a full-text title (dashboard activity lines; one cell of the purchase list at 360) → `[attr.title]` or let it wrap.

#### W12 — Not defects (close): F-108 (year digits), F-099–F-102 (names stored in English — known item 4), and the bidi sentences F-015, F-041, F-042, F-055, F-056, F-117 — a number or `#48` inside an Arabic sentence is rendered correctly by the algorithm; your rule demanded an isolation the text does not need.

### Stage C — colour and type

#### W13 — Contrast (F-043, F-044, F-064–F-068, F-086–F-089, F-104–F-106, F-120–F-127, F-018, F-022, F-109, F-114, F-115, F-128 footer) FIX

No stray colour anywhere — each failure is a `*-fg` token used as text colour, or the unlayered reset beating PrimeNG's cascade layer.

| Where | Cause | Change |
|---|---|---|
| green tile numbers (2.5:1) | `ST/03-blocks/stat-tile.scss:144–146, 222–229` use `--status-active-fg` as text | `--status-active-text` (light `#047857` 5.5:1, dark `#34d399`) |
| «الموافقة» filled success button | `FE/shared/ui/actions/action-kind.ts:39` filled + white label forced by `ST/02-primeng/_dark-overrides.scss:7–9` | background `var(--status-active-text)` (white label passes) |
| «طلب عهدة جديدة» | by code it is a soft button that passes; if it fails in the DOM the `p-button-soft` class is missing — check `className` of `a.p-button-success` on `/custodies/1` and fix the class binding | |
| reports insight values | `ST/03-blocks/dashboard-bento.scss:532–546` `is-warn/is-info/is-danger/is-pos` use `*-fg` | `--status-warning-text`, `--status-info-text`, `--status-danger-text`, `--status-active-text` |
| danger «حذف» ink on red (3.6:1, 2.7:1 on hover) | the unlayered reset `button { color: inherit }` (`ST/01-base/_reset.scss:49–55`) beats PrimeNG's `.p-button-danger { color }`; the forced-white rule excludes `.p-button-danger` | narrow the exclusion to `.p-button-danger:is(.p-button-text, .p-button-outlined)` so a filled danger button keeps a white label (4.7:1) |
| row-action hover info 3.4:1 / danger 4.3:1 (and the success hover you did not report, 2.41:1) | `ST/03-blocks/data-table.scss:201–221` | `--status-info-text`, `--status-danger-text`, `--status-active-text` |
| select chevron in dark (3.1:1) | PrimeNG's `form.field.icon.color`; only the root and label are overridden for dark | `ST/02-primeng/_dark-overrides.scss`: `.p-select-dropdown, .p-select-clear-icon { color: var(--color-text-muted) }` |
| chat poll option disabled (1.6:1) | `ST/02-primeng/_polish.scss:48–53, 124–129` disabled colours; a closed poll shows its result in them | `.chat-poll-option:disabled { color: var(--color-text-muted); background: var(--color-surface-inset); opacity: 1 }` in `ST/03-blocks/chat.scss` |
| login footer (1.87:1) | `ST/03-blocks/login.scss:137–146` `color: var(--palette-light); opacity: 0.7` | `color: var(--palette-cream); opacity: 1` |

Also: the same `*-fg`-as-text pattern in `ST/03-blocks/money.scss:26–38` and `page-states.scss:125–157`. Extend `frontend/scripts/check-contrast.mjs` so it reads these SCSS files and fails on a `*-fg` or `--color-success|danger|warning|info` token used as `color` (today it checks five token pairs only).

The "after switching the theme" findings (F-044, F-067, F-068, F-088, F-124–F-127) are the same elements — they close with the rows above.

F-128 placeholder: `ar.json:144` `auth.login.email_placeholder` is `"name@example.com"` → «أدخل بريدك الإلكتروني».

#### W14 — Fonts and the squished label (F-012, F-130, F-186, F-145) FIX, with one investigation first

What is wrong in the font setup, independent of the squishing:

1. `frontend/src/assets/fonts/fonts.css` (generated by `frontend/scripts/build-fonts.mjs:74–80`) lists TWO files in one `src` for the same format and no `unicode-range`. The browser uses the first only, so the Arabic subset serves everything and spaces, digits and Latin fall through to Segoe UI / Tahoma; the four `*-latin.woff2` files are shipped and never fetched. Emit one `@font-face` per file with its fontsource `unicode-range`.
2. `frontend/src/index.html:11` preloads `assets/fonts/cairo-700-arabic.woff2`, but the bundled CSS points at `media/cairo-700-arabic-<hash>.woff2` — the URLs never match (your F-186 warning, and a duplicate download). Take `fonts.css` out of `angular.json` `styles`, link it as a stylesheet from `index.html`, and preload the body face (`ibm-plex-sans-arabic-400-arabic`) and the display face.
3. The button label weight is 500 on a family that ships 400 and 600 only — set the label weight to 600 or 400 explicitly in the theme.

Then the squishing. Ruled out by code: variable fonts, weight ranges, `size-adjust`, negative letter-spacing, a transition on font-weight, filters or backdrop layers. Decide it with these steps, in this order, each at 100 % in your Edge, and record which one removes it:

1. On a squished page read `document.querySelector('.page-header__actions .p-button-label').textContent` and capture the element with `elementHandle.screenshot()`; if that image is clean while the full-page capture is squished, it is a compositor artifact of the capture, not of the page.
2. `localStorage['naguib-selim.motion'] = 'off'` (no transitions, no view transitions), reload.
3. DevTools → Computed → Rendered Fonts on the label: two families in one run confirms cause 1 above; fix 1 and reload.
4. `.p-button-label { font-weight: 400 !important }`.
5. Launch with `--disable-lcd-text`, then with `--disable-gpu`.
6. In `frontend/angular.json` set `optimization.styles.inlineCritical: false` (also F-145: the inlined "critical" block holds only the boot loader and `@font-face`, so the page paints unstyled for 1–4 frames).
7. The same page in Chrome.

Report which step removed it. If none does, leave the three fixes above in place and mark F-012 / F-130 OPEN with your captures.

#### W15 — One size for controls (F-034, F-047, F-072, F-073, F-113, F-134, F-135, F-021, F-038, F-039, F-040, F-048, F-096, F-167, F-180, F-050, F-091, known item 1) FIX

Cause of nearly all of it: the unlayered reset `button, input, select, textarea { font: inherit; color: inherit }` (`ST/01-base/_reset.scss:49–55`) beats PrimeNG's layer, and `body { line-height: 1.7 }` is inherited. Heights are content-driven.

1. Default button: add `.p-button { font-size: var(--p-button-font-size); }` (unlayered, next to `_polish.scss:363–365`) — anchors and real buttons become the same 38 px. Then `size="small"` on the four headers that use the default size today — treasury list (`FE/features/treasury/pages/list/list.component.ts:63–65`), custody tracking (`:95`), expenses list (`:165, 171, 173`), the custodies split button (`FE/shared/ui/actions/split-action-button.component.ts:44`) — so every header primary is 30 px and starts at 24 px (F-134, F-135).
2. Small buttons: replace `_polish.scss:363–365` with
   ```scss
   .p-button.p-button-sm { font-size: var(--p-button-sm-font-size); line-height: 20px; min-block-size: 30px; padding-block: var(--p-button-sm-padding-y); white-space: nowrap; flex-shrink: 0; }
   .p-button.p-button-sm .p-button-label { white-space: nowrap; }
   ```
   and delete the scoped font size in `FE/shared/ui/table-views/table-views.component.ts:159–161` (the 32.1 px you measured). The 26 px at ≤1024 is the expenses in-table «مراجعة» with its label hidden (`ST/03-blocks/data-table.scss:510–513`): keep 30 px there. The 50.8 px on chat at 360 is «إغلاق الاستطلاع» wrapping — add `flex-wrap: wrap` to `.chat__poll .u-flex-between`.
3. One-line controls: add a `--control-h` token and one rule so text inputs, selects, date pickers and number inputs share it (p-select's label is a `<span>` the reset does not touch, hence 41.2 against 37.8):
   ```scss
   .form-section :is(input.p-inputtext, p-select, p-datepicker, p-inputnumber) { block-size: var(--control-h); box-sizing: border-box; }
   .form-section p-select { align-items: stretch; }
   .form-section .p-select-label { padding-block: 0; display: flex; align-items: center; font-size: var(--text-sm); line-height: 1.2; }
   ```
   Drop `size="small"` on the two line-item number inputs if one height is wanted everywhere.
4. Fields in one row (F-091): a label that wraps pushes its control down — reserve two label lines for fields that share a row (`.form-section__grid > app-field:not(:only-child) .field__label { min-block-size: … }`), and make the direction field's outer label a `role="group"`.
5. Icon button «إجراءات إضافية» (F-021): the header one is 38×30, the table toolbar one reuses `topbar__icon-btn` (40×40) — `FE/shared/ui/data-table/data-table.component.ts:208–218`, `ST/03-blocks/topbar.scss:174–187`: give it its own 30×30 class.
6. The paginator's rows-per-page select is the default size (F-038–040): `.p-paginator .p-select-label` small in `data-table.scss`.
7. Icons: the directions chevron is 14 (`FE/features/directions/pages/list/list.component.ts:101`) against 16 in `row-actions.component.ts` → 16 (F-096); a raw `<svg>` that is a flex item shrinks (`_reset.scss:43–47`) — `:host { display: inline-flex; flex-shrink: 0 }` on `app-action-icon`, `flex-shrink: 0` for `.line-items__warning svg` and `.p-button svg` (F-167, F-180).
8. Known item 1 / F-050: `ST/03-blocks/form-section.scss:26` `minmax(320px, 1fr)` cannot shrink below 320 → `minmax(min(20rem, 100%), 1fr)` with a token; `ST/03-blocks/chart-card.scss:378` `minmax(0, 1fr)`; on phones `.form-section { padding: var(--space-4) }`. Overflow = 394 − viewport, which is why it starts under 394 px.

F-048 (different action sets per row) is by design — rows offer what their state allows.

#### W16 — Focus rings (F-033, F-035, F-052, F-075, F-076, F-116) FIX

Cause: the always-on indicator is a 2 px halo in `--palette-sand` (≈1.3:1) or `--dark-4` (≈1.4:1) — `_polish.scss:41–46, 117–122` and `_dark-overrides.scss:50–55`; the ≥3:1 outline exists only under `:focus-visible`, so it is absent for programmatic and pointer focus; every `.p-select:focus` rule can never match (the focus is inside); the date-picker trigger has no rule at all.

Change: one block in `_polish.scss`, the three old ones removed:
```scss
.p-inputtext:focus, .p-textarea:focus,
.p-select:where(.p-focus, :focus-within),
.p-datepicker:focus-within, .p-inputnumber:focus-within {
  outline: 2px solid var(--color-focus);
  outline-offset: 0;
  border-color: var(--color-focus);
  box-shadow: none;
}
```
and in dark `[data-theme='dark'] .p-datepicker-dropdown { background: var(--dark-3); border-color: var(--dark-4); color: var(--palette-cream); }`.

#### W17 — Clipped text and overflow (F-013, F-140, F-141, F-032, F-142, F-083, F-084, F-119, F-133, F-160, F-162, F-163) FIX

- Quick-action chips (labels cut to 40 px): `ST/03-blocks/dashboard-bento.scss:138–156` three fixed tracks with `white-space: nowrap` → `grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr))`, label `white-space: normal; overflow: visible; overflow-wrap: anywhere; line-height: 1.4`; remove the ≤640 override.
- Crumbs on phones (F-032): `ST/03-blocks/topbar.scss:24–30` — the trail is the only shrinking item; `flex-shrink: 0; overflow: visible` on `.topbar__crumb--current`, hide the older crumbs and separators under 640, let the search shrink. (Also the missing breadcrumb labels — W19.)
- Brand name (F-142): `[attr.title]` on `FE/layout/shell/shell.component.ts:41`.
- Sideways scroll at 1024 (F-083): `ST/03-blocks/key-value-list.scss:6` `minmax(300px, 1fr)` → `minmax(min(300px, 100%), 1fr)`.
- Cards side by side (F-084): `ST/03-blocks/chart-card.scss:311` `.detail-grid { align-items: start }` → `stretch`.
- Dialog cards stacked (F-160): the dialog is outside `main`, so its `.kpi-grid` finds no size container — add `.p-dialog-content { container-type: inline-size; }` next to `ST/03-blocks/kpi-grid.scss:53–56`.
- Line items at ≤576 (F-162, F-163): `ST/03-blocks/line-items.scss:44–52` — the remove button has no grid place and lands on a third row; place it (`grid-column: 3; grid-row: 1`) and the price cell on row 2.
- Notification panel on phones (F-133): `FE/layout/notification-bell/notification-bell.component.ts:113–123` is absolute inside the 40 px bell → `position: fixed; inset-block-start: calc(var(--topbar-h) + 2px); inset-inline-start: var(--space-3); inline-size: min(380px, calc(100vw - 2 * var(--space-3)))`, moved into `notification-bell.scss`.
- Report tiles (F-119): RECHECK — at 1024 the four tiles lay out 2×2; compare two tiles of the same row. If they differ, `kpi-grid.scss:58–65` is the place.

#### W18 — Empty states and the filter panel (F-030, F-031, F-045, F-060, F-155, F-002, F-059, F-098) FIX

- Pager under an empty or short list (F-155, and «1 إلى 5 من 5» under five-row tables): `[paginator]="total > 10"` on the `p-table` (`data-table.component.ts:251`) — the smallest page size stays reachable.
- Blank tables without words (F-030: `/custodies/1`, `/expenses/edit-requests/1`): tables with neither an `empty` slot nor `emptyLabel` render nothing — give the table a default `app-empty-state` with `common.no_data` in that branch (376–400).
- "No records" that speaks of filters: `custody.movements.empty` is «لا توجد حركات مطابقة للفلاتر» and the treasury empty text equals the no-results text — word them as "nothing yet" (with the first-step hint), and keep «لا توجد نتائج تطابق» for the filtered state only. F-031: on treasury the toolbar disappears with "no results" and there is no way back — keep the table (and its search) in that state.
- Empty state wider than its card (F-045, F-060): it spans the over-wide table, not the card — wrap it in an element with `position: sticky; inset-inline-start: 0; inline-size: 100cqw` (the table card is a size container).
- Filter panel below the window (F-002, F-059): `table-filters.component.ts:143–165` always opens below the trigger. Measure after opening: when the panel's bottom is past the viewport, open it above the trigger when there is room, else scroll it into view; clamp its width to the viewport on phones. Re-measure treasury, the directions report and the governorates report at 1280 and dark 360.
- «[object Object]» options (F-098): `deriveFilters` (`FE/shared/lib/table-filters.ts:167–204`) keeps object-valued cells and stringifies them — when every value of a column is a `{ id, name }` object, build `{ value: id, label: name }` options with `field: '<column>.id'`.

### Stage D — shell, names, loading

#### W19 — Shell (F-070, F-132, F-188, F-020) FIX

- No active sidebar item on `/transfers*` (F-070): `FE/layout/shell/nav-items.ts` has no transfers entry — add «التحويلات» (`nav.transfers` exists) as a child of the treasury group; `/notifications` and `/profile` have the same gap.
- Collapsed sidebar groups without a name (F-132): `FE/layout/shell/shell.component.ts:68–76` — add `[attr.aria-expanded]`, `[attr.title]` and `[attr.aria-label]` when collapsed.
- Breadcrumbs (F-188): the two hard-coded maps in `FE/layout/topbar/topbar.component.ts:228–296` lack entries for the seven report pages, `/hr/salary-history`, `/activity/mine` and `/expenses/:id/edit-request` (they read «فتح»), and `new` is the generic «إضافة». Give every route `data: { breadcrumb: '<key>' }` and read it in `crumbs()`; minimum: the missing entries and the page's own title key for new/edit.

#### W20 — Accessible names that omit the visible text (F-146, F-147, F-169) FIX

- `FE/layout/user-menu/user-menu.component.ts:44` overrides the visible name with «قائمة المستخدم» → remove the binding, add a visually hidden span with it.
- `FE/shared/ui/chart-card/chart-card.component.ts:198, 226` build `aria-label` without the visible percentage → delete the bindings (the name comes from the content).

#### W21 — Loading (F-150, F-151, F-094) FIX

- The jump from skeleton to content is the scrollbar appearing: `html { scrollbar-gutter: stable; }` in `_reset.scss`. (The skeleton's own height is by design.)
- A focused control can sit under the sticky action bar or the top bar (F-094): `html { scroll-padding-block-start: calc(var(--topbar-h) + var(--space-2)); scroll-padding-block-end: calc(66px + var(--space-2)); }`.

#### W22 — Small polish (F-112, F-164, F-158, F-161, F-166, F-170, F-171, F-173, F-174, F-175, F-178, F-179, F-181, F-182) FIX

- One date format on screen (F-164): the fourteen `p-datepicker` usages show three formats today — nine `dateFormat="yy-mm-dd"` (ISO), one `yy-mm`, four PrimeNG's default `mm/dd/yy` — while every list shows `dd/mm/yy`. Show `dd/mm/yy` in every picker (set it as the PrimeNG translation default and change the nine), keep ISO on the wire: the page converts at its edge (a `Date` in the model or one `toIsoDate` helper for the payload), and the filter ranges keep sending ISO.
- Chat «إرسال» enabled with nothing to send: `[disabled]="!draft().trim() || sendingMsg()"` (`FE/features/chat/pages/chat/chat.component.ts:195–197`).
- Undefined utility classes that do nothing today: `u-gap-2` (88 uses), `u-center`, `u-center-y`, `u-mt-3`, `u-mb-0/1/2/3`, `u-justify-between` — define them in `ST/04-utilities/_utilities.scss`.
- Gaps: paginator gaps 4 px → `var(--space-2)` (`ST/03-blocks/data-table.scss:231–236`); `app-async-page` children 12 vs 16 (`.segmented-links` margin against `.kpi-grid + app-data-table`) → 16; filter chips title on its own line under 640 (`ST/03-blocks/filter-bar.scss:38–43`); `div.u-column.u-gap-2` 8/8/16 → define `u-gap-2` and drop the extra margin on `.line-items__warning`; the profile page margins live on the inner `.form-section` and escape — `app-profile-page > form, app-profile-page > app-form-section { margin-block-end: var(--space-4) }`; `.page-header { margin-block-end: var(--space-5) }` (20 px, off the scale) → `--space-6`; social-cases form: the `u-mt-2` before the submit block (24 px) → one value; `.chat__poll` → a column flex with `gap: var(--space-1)`, no 2 px margins.
- By design, leave: the 32 px before the task comment form (an action row), `.empty-state`'s 16 px before its call to action.

---

## 3. CLOSE — not a defect or by design (no change)

- **F-001 (45 pages) — no error state when the server fails once.** One failed read is sent again by the app itself after 250 ms (`FE/core/http/interceptors.ts:41–44`; only methods the server may receive twice). The page recovers on its own; an error state for a failure the app already repaired would be wrong. One RECHECK remains (section 5).
- **F-016, F-017 — "light colours in the dark theme".** `rgb(94,198,186)` is `#5EC6BA`, the dark value of `--accent-custodies` (`ST/00-tokens/_tokens.scss:217`); the dashboard has no hard-coded colour. Your rule should compare against the dark block of the tokens.
- **F-054 — my custodies "says 2, lists none".** The "2" is the tab «التحويلات المعلقة» (transfers addressed to me); the default tab «العهد النشطة» is empty for this account. Two small improvements are worth doing inside W3: a per-tab empty message («لا توجد عهد نشطة» instead of the page-level «لا توجد عهد مسجلة باسمك»), and the API stat `active_custodies` (`CustodyController.php:213`) counting accepted|active while the tab of the same name counts accepted|active|partially_returned.
- **F-014, F-143, F-184, F-185** — bare widgets (padding 0) hold full-bleed tables; the 24 px gaps are a block's own margin before the next group.
- **F-136, F-137, F-138** — tab bars sit below KPI rows on some list pages and not on others; the 42 px on `/expenses/1/edit` is the active-broadcast banner.
- **F-183** — the error pages were opened directly; they redirect to nothing.
- **F-165, F-177** — an intentional larger gap before an action row.
- **F-048** — rows offer the actions their state allows.

## 4. OWNER — do not change until the owner answers

The default is what will be done if the owner says nothing.

1. **Bottom navigation on phones (F-131).** `app-bottom-nav` exists and is never rendered (`FE/layout/shell/shell.component.ts`); the shell already reserves 104 px above it. Default: render it under 640 px with the five items marked `mobilePriority`.
2. **Write actions in areas without an ability key (F-148, part 2):** hr, procurement, tasks, chat, broadcasts. The server has no keys for them (procurement and chat have no per-user authorisation at all). Needs the role rules from the owner; then: keys added to the `/me` payload (moved into a service and a Resource), Policies for procurement and chat, and the directive from W9 applied. Default: not done this round.
3. **Which social-case fields are required.** The client marks about 16 required, the server three (`name`, `assistance_type`, `researcher_id`), and imported records lack several. Default: map the unmapped fields (W5.5), keep the required flags as they are.
4. **Directions tree start state.** Default: everything expanded, as today (W4 removes the pager and the sorting only).
5. **Unsaved-changes warning on every form and on reload.** Default: yes (W6).
6. **Page and page size in the address bar.** Default: yes (W2).
7. **Line items: may the list be empty?** Default: yes, with a status line and the list always sent on an edit request (W5.8).
8. **Rewriting stored activity lines** with the Arabic report names (W11) writes to the database. Default: the command is written but not run.

## 5. RECHECK — one direct measurement each

- **F-001:** with the API failing on EVERY attempt for 15 s on five pages (dashboard, custodies, expenses list, a detail page, a report), does `app-error-state` with Retry appear (`FE/shared/ui/async-page/async-page.component.ts` `failed`)? If yes, F-001 stays closed; if a page keeps a skeleton or a blank area, report that page as a defect.
- **F-119:** two report tiles of the same row at 1024.
- **F-012 / F-130:** the steps in W14.

---

## 6. What to hand back

1. `docs/audits/FIX-REPORT.md`:
   - build identity at the end (`md5sum public/app/checksums.txt` after the last `npm run pack`), `git status --short`, the output of `npm run verify`;
   - one block per work package: FIXED / PARTLY / NOT FIXED (why), files changed, and the same numbers you measured for the audit, before → after;
   - every finding F-001 … F-188 with its end state: FIXED (package) / CLOSED (section 3) / OWNER-n / OPEN (why);
   - new findings from the re-run of the first-open pass;
   - the database fingerprints before and after;
   - `CHANGELOG-REDESIGN.md`: one new section "Round 6 — audit fixes", one line per package with its measured before → after; `frontend/docs/design-system.md` for each rule that changed (control height token, the small-button rule, the focus-ring rule, PrimeNG translation, font faces, list query in the address).
2. The same summary as one plain-text message between `===== FIX REPORT: START =====` and `===== FIX REPORT: END =====` (parts "PART i OF n" if long), ending with the list of OWNER items still open.
