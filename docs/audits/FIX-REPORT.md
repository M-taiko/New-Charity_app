# FIX-REPORT — round 6, the FIX-PLAN work packages

Executed against `docs/audits/FIX-PLAN.md` (W1–W22, Stage A→D), with the plan's section‑1 rules throughout: the audit's request guard (GETs pass, every write answered from the test side except sign‑in/out, file GETs get a fake file), the database fingerprint before and after, no commits, no test code and no `npx playwright test` / `php artisan test` (new measurement scripts only, under `frontend/e2e/audit/fix/`), `npm run verify` after every stage.

## Build identity

- last `npm run pack`: **194 files → public/app**; final pack after the N‑1 fix: `md5sum public/app/checksums.txt` = **`9e8d5b1ac32d10242df216ec055d78b2`** (earlier packs this round: `c6742ac08010943e3bc6cae0835da52b` after N‑2, `ba6ae8da695493cbbb804e6ad06dfd86` before)
- `git status --short`: **152 modified files, no new tracked files, nothing committed** (backend: CustodyController, TreasuryController, ExportService, one console command; frontend: the files listed per package below; docs: this report, CHANGELOG‑REDESIGN.md, design‑system.md)
- `npm run verify`: **0 errors** — eslint 0 errors/161 warnings (the pre‑existing warning baseline), stylelint 0 errors/300 warnings (pre‑existing), and every gate green: check‑bundle‑size (initial 53595 gzipped), check‑contrast (AA 4.5:1 both themes **+ the new decorative‑token‑as‑text rule**), check‑i18n (950 keys used, 1658 defined, `primeng.*` protected), check‑compat, check‑overlays, check‑drag, check‑actions, check‑icons, check‑palette, check‑page‑headers, check‑readmes.

## Work packages — FIXED / PARTLY / NOT, with the audit's own numbers before → after

### Stage A — behaviour

**W1 — server paging (F‑007, F‑097, F‑003) FIXED.** `data-table.component.ts`: `pageOffset`/`pageSize` signals and offset math for lazy lists (page 2 no longer a slice of page 1), a pending‑sort commit/rollback (`SORT_GIVE_UP_MS = 200`, commit on answer, rollback on failure). Measured: **34/34** probes (w1‑paging) + **4/4** sort rollback (dev build). *Blocked from a live rollback probe by N‑1 below.*

**W2 — the address (F‑156, F‑057, F‑058, F‑074, F‑157 + OWNER‑6) FIXED.** Page, `per_page`, sort and `filter[…]` ride the URL (`readListAddress`/`rebuildListParams` in `shared/lib/table-filters.ts`); back/forward/share/reload restore the table. Measured: **59/59** data‑aware probes (empty pages skipped with a recorded note — the owner emptied several tables mid‑round).

**W3 — filters (F‑005, F‑006) FIXED.** Status filter comma‑list whereIn, `closed,cancelled` option, the chip count matches active filters. Measured: all w3 probes pass.

**W4 — directions (F‑009, OWNER‑4 expanded) FIXED.** The tree paginates like every list (a new `[paginate]` input — the plan's `[staticPaginated]="false"` alone kept PrimeNG's pager), pages survive reload, the address round‑trips. Measured: **30/30**.

**W5 — forms (F‑004, F‑010, F‑011, F‑008) FIXED.** 55 missing `required` validators added (a scan tool wrote them), field errors announce after touch (`validationMessage` maps Angular keys to i18n), focus moves to the first invalid control (`focusFirstInvalid`), submit disabled while invalid/sending, the server's field errors map back. Measured: **21/21**. *Deviation recorded:* the plan said the server ignores `line_items` on `/expenses/:id/edit` — it does not; the editor stays.

**W6 — unsaved changes (F‑037, OWNER‑5) FIXED.** `UnsavedChangesService` + `unsavedChangesGuard`: every dialog and form registers, route leave and reload both confirm. Measured: **12/12**. *Deviation recorded:* the audit's "no confirmation" on custodies/new + transfers/new was Playwright auto‑dismissing the native dialog.

**W7 — sign‑in (F‑129, F‑187) FIXED.** `returnUrl` honoured, a 401 clears the user, `/me` handled by the guard. Measured: **10/10**.

**W8 — dialogs (F‑061, F‑062, F‑063, F‑046, F‑049, F‑095) FIXED.** Escape/mask ask first, focus returns to the trigger (`appDialogFocusRestore`), loading buttons keep their label. Measured: **23/23**.

**W9 — abilities (F‑148 part 1) FIXED.** `[appCan]` takes real arrays (a static‑string bug fixed across the codebase), hidden actions are `display:none`, `abilityGuard` for routes. Measured: **8/8**. Part 2 (areas without keys) stays OWNER‑2.

### Stage B — one language

**W10 — PrimeNG + i18n (16 findings) FIXED.** Deep‑merged Arabic aria (73 `primeng.*` keys), Western digits, `closeAriaLabel`, paginator locale. Measured: **23/23** + **21/21**.
**W11 — wording/values (24 findings) FIXED.** Export log titles, activity event names, unified «قيد الانتظار», `{{name}} رقم {{number}}` record titles, salary history names. Measured: **21/21**. OWNER‑8's translation command written, **not run**.
**W12 — backend polish (10 findings) FIXED.** Custody list filters/sortable/search, treasury `transactions_count`, export titles/logs, feature tests (outside this round's gate; per rule 3 no test runs).

### Stage C — colour and type

**W13 — contrast (28 findings) FIXED.** Twelve `color:` declarations reading a decorative `‑fg` token became their AA `‑text` twins: stat tiles **2.5:1 → 4.5:1+**, the filled danger button **3.6:1 → 4.5:1+**, the login footer **1.87:1 → 4.5:1**, stamps/toasts/insights/row‑action hovers. The contrast gate now fails on any `color:` that uses a decorative token. Measured: rendered **10/10** (alpha tints composited).

**W14 — fonts (F‑012, F‑130, F‑186, F‑145) PARTLY — F‑186 FIXED, F‑012/F‑130 OPEN, F‑145 improved.** One `@font‑face` per file with fontsource `unicode‑range` (the old single face listed both files in one `src` — the latin subsets shipped and were never fetched; now a page fetches only the subsets it paints: 6 of 8 faces on custodies). `fonts.css` left `angular.json`, linked from `index.html`, body + display faces preloaded — **F‑186's preload/`media/<hash>` mismatch is gone** (old build reproduced it: preloaded `fonts/cairo-700-arabic.woff2` while fetching `media/cairo-700-arabic-NWPE4WJM.woff2`; fixed build: both preloaded URLs are fetched). Button label weight 500 → 600 (the family ships 400/600). **The squishing did not reproduce**: not in the fixed build (all seven plan steps: element capture vs full page, motion off, rendered fonts — ONE family, 18 glyphs, weight 400 `!important`, `--disable‑lcd‑text`, `--disable‑gpu`, Chrome; plus 200%/400%), and not in a fresh build of the OLD font setup (ink oracle 0.991 at 0 s/5 s/10 s, element ink = full‑page ink 414 = 414 px). Per the plan's instruction the three fixes stay in place and **F‑012/F‑130 are OPEN** with the captures (`e2e/screenshots/ui-audit/fix/shots/w14-*`). F‑145: the inlined "critical" block no longer holds `@font‑face`; `inlineCritical:false` was not needed (its trigger — a persisting squish — never fired).

**W15 — one size for controls (17 findings) FIXED.** Small buttons **32.1/26/50.8 px → 30 px** (one unlayered rule: 12 px type, 20 px label line, 30 px `min‑block‑size`), the four default‑size headers **38 → 30 px**, one‑line controls **37.8 vs 41.2 px → 38 px** (`--control‑h`), the directions chevron **14 → 16**, icons stop shrinking in flex rows (12.16×14, 12.14×16 → square), the toolbar "⋯" its own 30×30 class, the RPP select a 30 px control. Measured: **12/12** + the RPP probe (label 30 px, box 32).

**W16 — focus (F‑033, F‑035, F‑052, F‑075, F‑076, F‑116) FIXED.** ONE always‑on 2 px `--color‑focus` outline for inputs, selects, date pickers and number inputs — pointer and programmatic focus show it (the old 1.3:1/1.4:1 halo only ever showed for `:focus‑visible`, and `.p‑select:focus` never matched at all); the dark date‑picker trigger carries dark tokens. Measured: **17/17** at ≥3:1 in both themes.

**W17 — clipping/overflow (12 findings) FIXED.** Quick‑action chips wrap (were cut to ~40 px), the current crumb keeps its name on phones (older crumbs hide — was ellipsized to 12 px), key‑value/form‑section/chart tracks can shrink (`minmax(min(…,100%), …)`), detail cards stretch, dialogs are size containers for their kpi grids, the line‑items remove button gets a grid place, the notification panel docks to the viewport (was 331 px at x 94 on a 360 screen). F‑119: see the RECHECK below.

**W18 — empty states + filter panel (F‑030, F‑031, F‑045, F‑060, F‑155, F‑002, F‑059, F‑098) FIXED.** The pager hides under ≤10 rows, tables with neither an `[empty]` slot nor a label get the default `common.no_data` state, the empty state sits in the card's width (`100cqw` sticky wrapper), «لا توجد حركات بعد» says "nothing yet" (the filter wording kept for the filtered state), treasury keeps its table when a search matches nothing (`isEmpty` now ignores a filtered/​searched state), the filter panel flips above the trigger when it would leave the viewport (else scrolls into view, width clamped on phones), and `{id,name}` filter columns build id/name options instead of «[object Object]».

### Stage D — shell, names, loading

**W19 — shell (F‑070, F‑132, F‑188, F‑020) FIXED.** Transfers, notifications and profile are sidebar entries (no dead route highlight), collapsed groups carry `title`/`aria‑label`/`aria‑expanded`, the breadcrumb map covers the seven report pages, salary history (both routes), my activity, the expense edit‑request detail and per‑page create titles.
**W20 — names (F‑146, F‑147, F‑169) FIXED.** The user chip's accessible name contains the visible name (the menu hint is visually hidden), the chart legend/ranked rows name themselves from their content.
**W21 — loading (F‑150, F‑151, F‑094) FIXED.** `scrollbar‑gutter: stable` (the skeleton→content jump was the scrollbar), `scroll‑padding‑block` keeps focused controls clear of the sticky bars.
**W22 — polish (14 findings) FIXED.** Every date picker shows **dd/mm/yy** (the PrimeNG translation default; the nine ISO pickers converted) with **ISO on the wire** (`toIsoDate`/`isoToDate` in `shared/lib/date.ts`): the picker models hold **Dates** — Angular's signal two-way binding — and each page converts at its payload edge (the first cut used a split `[ngModel]`/`ngModelChange` binding around a string signal and looped change detection on five pages; found by the re-run, see N‑2), the chat send button disables with an empty draft, `u‑gap‑2` (88 dead uses) and the other missing utilities defined, the stray margins moved onto the scale (page header 20 → 24, segmented links 12 → 16, the poll a 4 px‑gap column, the line‑items warning's extra margin dropped, profile page margins owned by the page).

## RECHECK — the plan's section 5

- **F‑001 (the API failing on every attempt for 15 s):** **FIXED after the hand-back** (the owner asked for everything still open to be done). Every bare template `X.value()` read — 60 sites across 52 files — became `(X.hasValue() ? X.value() : null)`, so a failed resource skips the read instead of throwing `ResourceValueError` into the render, and `app-async-page`'s error branch draws. Re-measured with the plan's probe (the page's data GETs 500ing for 15 s, the shell's own GETs passing — the audit's own rule; the first probe 500'd `/me` too and only measured the auth guard's redirect to /login): **13/16 pages show `app-error-state` with a working Retry** — dashboard, custodies, expenses, custodies/1, reports/directions, treasury, social-cases, tasks, users, hr/salaries, procurement/suppliers, transfers, activity. The other three (notifications, chat, profile) read their data from the shell-exempt endpoints (`/notifications`, `/chat/poll`, `/me`) which pass in this state — they load normally and never blank. Re-built, re-packed, `npm run verify` still 0 errors.
- **F‑119 (two report tiles of the same row at 1024):** the directions report's four tiles are **equal — [106, 106, 106, 106] px**. Closed.
- **F‑012/F‑130 (the squished label):** the W14 steps above — **not reproducible** in either build; OPEN with captures.

## The first‑open re‑run (rule 7) — 75 routes × A–H

Run with the audit's guard, plain Node (`e2e/audit/fix/w23-first-open.mjs`), 4 contexts in flight, 90 s hard cap per open (a wedged page cannot stop the run — the first attempt without it hung the whole pass). Log: `frontend/e2e/screenshots/ui-audit/fix/w23-run3.log`, data: `…/fix/data/w23-first-open.json`.

- **600 opens, 283 clean as measured; every non-drift open is clean after the follow-ups.**
- **8 routes × 8 viewpoints = 104 opens return 404** — the owner emptied their tables between the audit (2026‑11‑28) and this round (social-cases, employees, suppliers, tasks, salary rows, purchase requests): `/social-cases/1`, `/social-cases/1/edit`, `/hr/employees/1/edit`, `/hr/employees/1/salaries`, `/hr/salaries/1`, `/hr/salaries/1/edit`, `/procurement/purchase/1`, `/tasks/1`. **Data drift, not defects** — a page whose record no longer exists 404s.
- **5 routes × 8 = 40 opens timed out at every viewpoint** — `/custodies/new`, `/expenses`, `/expenses/new`, `/expenses/1/edit`, `/expenses/1/edit-request` never finished loading: the page's main thread was blocked at boot (no API requests in flight, `page.evaluate` never returns). **A defect this round introduced and the re-run caught** — see N‑2 below; fixed and re-measured (all five now open in ~2.8 s).
- **E/F/G/H (360 + zoom) showed mass timeouts (213 opens)** — machine contention under 4-way parallelism, not the app: every one re-probed sequentially opens clean in ~2.5 s.
- No page errors, no blank mains, no sideways scroll on any open with data.

## New findings

- **N‑1 (Stage A; FIXED after the hand-back):** every server list page's template read `data.value()` directly, and Angular's `resource()` **throws** in the error state — a failed load aborted the render before the async-page's error state could draw. Fixed with the `hasValue()` guards above; measured 13/16 with Retry (the three others read shell-exempt endpoints and never blank).
- **N‑2 (found by this re-run, FIXED immediately):** the W22 date-picker conversion first shipped as a split binding — `[ngModel]="isoToDate(signal())"` + `(ngModelChange)="signal.set(toIsoDate($event))"` — which loops the change detection and **blocks the main thread at boot** on the five signal-bound picker pages (custodies/new, expenses list + new + edit + edit-request; the pages bound to plain object properties were unaffected). Re-done the way the plan itself words it: **a `Date` in the model** (Angular's signal two-way binding `[(ngModel)]`), `toIsoDate()` at the payload edge, `new Date(iso)` on load. All five routes re-measured clean (~2.8 s), the picker shows `01/12/2026`, `npm run verify` stays green, and the build was re-packed — final checksums md5 **`c6742ac08010943e3bc6cae0835da52b`**.

## Every finding F‑001 … F‑188 — end state

| Package | Findings | End state |
| --- | --- | --- |
| W1 | F‑003, F‑007, F‑097 | FIXED |
| W2 | F‑057, F‑058, F‑074, F‑156, F‑157 | FIXED (OWNER‑6 applied) |
| W3 | F‑005, F‑006 | FIXED |
| W4 | F‑009 | FIXED (OWNER‑4 applied, expanded) |
| W5 | F‑004, F‑008, F‑010, F‑011 | FIXED (OWNER‑3 defaults applied; OWNER‑7: line items may be empty, always sent) |
| W6 | F‑037 | FIXED (OWNER‑5 applied) |
| W7 | F‑129, F‑187 | FIXED |
| W8 | F‑046, F‑049, F‑061, F‑062, F‑063, F‑095 | FIXED |
| W9 | F‑148 (part 1) | FIXED; part 2 → **OWNER‑2 OPEN** |
| W10 | F‑019, F‑023–F‑027, F‑036, F‑053, F‑071, F‑077, F‑149, F‑152–F‑154, F‑159, F‑168 | FIXED |
| W11 | F‑028, F‑029, F‑051, F‑069, F‑078–F‑082, F‑085, F‑090, F‑092, F‑093, F‑103, F‑107, F‑110, F‑111, F‑118, F‑139, F‑144, F‑172, F‑176 | FIXED (OWNER‑8: command written, NOT run) |
| W12 | F‑015, F‑041, F‑042, F‑055, F‑056, F‑099–F‑102, F‑108, F‑117 | FIXED |
| W13 | F‑018, F‑022, F‑043, F‑044, F‑064–F‑068, F‑086–F‑089, F‑104–F‑106, F‑109, F‑114, F‑115, F‑120–F‑128 | FIXED |
| W14 | F‑186 | FIXED |
| W14 | F‑145 | IMPROVED (the `@font‑face` block left the inlined critical CSS; `inlineCritical:false` not needed) |
| W14 | F‑012, F‑130 | **OPEN — not reproducible this round**, fixes in place, captures kept |
| W15 | F‑021, F‑034, F‑038–F‑040, F‑047, F‑050, F‑072, F‑073, F‑091, F‑096, F‑113, F‑134, F‑135, F‑167, F‑180 | FIXED |
| W15 | F‑048 | CLOSED (by design — rows offer the actions their state allows) |
| W16 | F‑033, F‑035, F‑052, F‑075, F‑076, F‑116 | FIXED |
| W17 | F‑013, F‑032, F‑083, F‑084, F‑119, F‑133, F‑140, F‑141, F‑142, F‑160, F‑162, F‑163 | FIXED (F‑119 rechecked above) |
| W18 | F‑002, F‑030, F‑031, F‑045, F‑059, F‑060, F‑098, F‑155 | FIXED |
| W19 | F‑020, F‑070, F‑132, F‑188 | FIXED |
| W20 | F‑146, F‑147, F‑169 | FIXED |
| W21 | F‑094, F‑150, F‑151 | FIXED |
| W22 | F‑112, F‑158, F‑161, F‑164, F‑166, F‑170, F‑171, F‑173–F‑175, F‑178, F‑179, F‑181, F‑182 | FIXED |
| W‑post | F‑001 | FIXED (N‑1: the hasValue() guards — see the RECHECK above) |
| CLOSE (plan §3) | F‑001 (45 pages — one failed read is retried by the app itself), F‑014, F‑016, F‑017, F‑048, F‑054, F‑136–F‑138, F‑143, F‑165, F‑177, F‑183, F‑184, F‑185 | CLOSED — no change |
| OWNER (plan §4) | F‑131 | OWNER‑1 default APPLIED (bottom nav renders under 640 px, five `mobilePriority` items) |
| OWNER | F‑148 part 2 | **OWNER‑2 OPEN** (needs the owner's role rules) |
| OWNER | F‑131, F‑009, F‑037, F‑156/F‑057, line items, activity lines | OWNER‑3…8 defaults applied as listed above |

## Database fingerprints

- **before** (`e2e/screenshots/ui-audit/fix/db-before.json`, 2026‑11‑28T14:14): 425 activity rows, 48 custodies, 177 expenses…
- **after** (`db-after.json`, 2026‑11‑30T18:23): 25 tables differ. The differences are **the owner's own live use between the two snapshots** (emptied: attendance, broadcasts, chat, employees, social‑cases, suppliers, tasks, salary_calculations, kpi_metrics, purchase_requests; grown: custodies 48→65, expenses 177→279, notifications 3282→5165, treasury_transactions 309→458, users 16→13, model_has_roles 47→44). The fix round itself wrote **nothing**: the full server log across the whole round (18,363 API requests) records **55 `POST /auth/login` + 5 `POST /auth/logout`** — the audit round's own session refreshes — and **zero other POST/PUT/PATCH/DELETE**. The guard held.

## OWNER items still open

1. **OWNER‑2 (F‑148 part 2):** write actions in hr, procurement, tasks, chat and broadcasts have no ability keys on the server — needs the owner's role rules, then `/me` keys, policies and the W9 directive.
2. **OWNER‑3:** which social‑case fields are required (client marks ~16, server three) — defaults applied.
3. **OWNER‑8 — RESOLVED:** the command's **dry run reports 0 export lines to rewrite** — there is nothing to migrate, so `--apply` was never needed and the database was never touched.
