# Design system — "مؤسسة نجيب سليم الخيرية"

## The Zad UI pattern (2026-12) — the shell, the kit, the icons and the type

The app's interface is the **Zad UI pattern**: a frozen UI system whose files
live in the workspace as a byte-identical copy and are never edited.

| Path | What |
|---|---|
| `src/styles/zad/` | the pattern's CSS (`zad-tokens`, `zad-shell`, `zad-nav`, `zad-kit`, `zad-controls`), the Rubik variable font, PrimeIcons |
| `src/assets/zad/js/` | its scripts — `zad-ui.js` (shell behaviour), `chart-presets.js`, `zad-render.js` (the pattern's nav renderer, kept as the source of truth for the nav markup) and `zad-ui.d.ts` (their types) |
| `src/styles/05-zad/` | the only place the pattern is adapted to this app (four partials below) |

Load order (`angular.json`): the app's `main.scss`, then the pattern's files in
its own order, then `05-zad/zad-theme.scss`.

**The contract.** Tokens, shell, nav, dashboard kit, controls, icons and chart
styling are FROZEN — values, class names and structure are the pattern's. The
brand, the nav model, routes, user, languages, notifications, chart data and
every page's text are the app's. The content section is free, built from the
kit's classes and tokens.

**Colours — the pattern without recolouring** (`05-zad/_remap.scss`). Every
`--z-*` token keeps its name; the colour ones are re-pointed at the palette
below: two ramps added to `_tokens.scss` (`--neutral-ramp-*`, the warm paper
scale; `--brand-ramp-*`, brown in light and cream-led in dark) and the shell
tints the pattern blends, resolved once (`--zad-*`). Slate → the neutral ramp,
sky → the brand ramp; status colours stay green / amber / rose; the coloured
shell (`zad-nav-primary`, the pattern's default) is the brand's ink. The
geometry, spacing, radii, type scale, motion and icon tokens stay the
pattern's, and the app's own tokens of those kinds are aliases of them (end of
`_tokens.scss`).

**Chrome 109** (`05-zad/_compat.scss`). The pattern blends with
`color-mix()`; the remap declares the blended tokens solid, and the blended
rule values plus one `light-dark()` are restated under
`@supports not (color: color-mix(…))` with the pattern's own selectors.

**Where the base rules meet the app** (`05-zad/_bridge.scss`). The pattern's
base rules are unlayered and load last: an anchor with no class (a record link
in a table or a list) keeps the link colour, PrimeNG's own anchors keep their
paint (`color: revert-layer`), and the KPI label and unit read as muted text
(the pattern's light ramp step is 1.7:1 under the warm palette).

**The shell.** `<body class="zad zad-nav-primary zad-dark?">` is the pattern's
root, set by `AppComponent`; `ZadUI.mount()` runs once, after the shell's first
render (`ShellComponent` → `afterNextRender`, with the top bar in the DOM —
the script measures it), and the shell is never torn down. Pages that stand
without the chrome (`login`, `forbidden`, `not-found`) carry
`data: { shellless: true }`. The nav's markup is the pattern's renderer's
(`zad-render.js`): a module is the accordion's direct child
(`div[appNavModule]`), because the script looks modules up that way.

- **Top bar** in the pattern's fixed order: brand (the NS stamp + the
  organisation's name) → open-page tabs → search (`#search`, the command
  palette; Ctrl/Cmd+K is the script's) → language → dark toggle → notifications →
  account.
- **Open-page tabs are a working set, not a history.** A page is kept in the bar
  only by a Ctrl+click (Cmd+click) on a link of the sidebar; visiting a page
  records nothing; closing a tab only takes it out of the bar; the set survives
  a reload (the pattern's `zad-tabs`). The pattern's script draws the strip;
  `layout/tabs/open-tabs.component.ts` is the strip's host (`ul.z-tabs`) and
  does what only the app can: a tab's link and a Ctrl+clicked sidebar link are
  routed through Angular (heard before the script, which then only keeps the
  tab), the tab of the page on screen — or of the record under it — is marked
  after each navigation, the close buttons are named in Arabic, and the set
  leaves with the person who kept it.
- **Sidebar** (`layout/nav`): Home, **Quick access directly under it** (its own
  item: the starred pages — until the first star, the role's most-used four —
  each with its star), then the modules as an accordion whose branches are
  sections; the pending counts ride the section headings. At most two modules
  are unfolded — the page's own (its header cannot fold it) and one opened by
  hand, which a navigation clears: that is the script's rule. The page's section
  opens by itself and a click folds or unfolds any section (`NavStateService`); a
  section is a row of its module — glyph, name, count pill, chevron — and its pages
  hang from a guide line under the glyph (`05-zad/_nav.scss`);
  the stars are the app's state. A page kept in Quick access is lit there alone.
- **Nav modes** are the script's (`data-zad-nav`: full, slim, slim-plus, overlay),
  `slim-plus` until the user picks another (`core/zad/zad-ui.ts`),
  switched and remembered from the **dock pill** on the sidebar's edge: its arrow
  closes and opens the sidebar, its second button lists the modes (in the shell).
  In the rails the modules have hidden panels under the list; the script copies one
  into the flyout, its sections folded as in the full menu: only the open page's own
  is unfolded. `ZadFlyoutReachDirective` keeps the flyout inside the window as one opens. The neutral colour and the
  fullscreen button are not offered. Below 960px the phone sheet is the navigation.
- **The breadcrumb** is the open page's path as the sidebar tells it: its
  section (a heading — never a link), the pages above the record (links), then
  the page on screen (never a link); each separator travels inside its crumb's
  step. Sticky, `is-stuck` under scroll (the script's).
- **Popovers** of the bar open under their own button (the script places them);
  `core/zad/zad-popover.directive.ts` moves the focus in, traps Tab, and gives
  the focus back to the opener.
- The bar offers no search box and no language button (owner's decision, 2026-12):
  the command palette answers to Ctrl/Cmd+K alone. The bar is as tall as what it wraps — the script
  measures it and publishes `--z-topbar-h`.

**The kit on the app's components.** A shared component wears the kit's class
and keeps its own BEM names as the hooks the gates and the specs read:
`app-page-header` → `z-page-head` / `z-page-desc` / `z-page-actions`;
`app-stat-tile` → `z-kpi` (glow, tone chip, 30px figure with its unit, the
spark pinned to the card's bottom edge, `z-kpi-foot` and `z-kpi-delta`);
`app-status-stamp` → `z-tag z-tag-rounded` with `-good / -info / -warn / -bad`;
`app-empty-state` → `z-empty`; placeholders → `z-skeleton`; toasts →
`z-toasts` / `z-toast-{info|success|danger}`; the chart card, the form
section and the table card are the `z-card` values; tabs and the section nav
are `z-tab`'s underline shape; PrimeNG takes its radii, control sizes, overlay
radius and dialog paddings from the pattern's tokens through the preset
(`core/theme/brand-preset.ts`). The KPI **grid** stays the app's own: it counts
its tiles so the last row is never a lone card (the pattern's grid is a fixed
1 / 2 / 3).

**Charts** follow the pattern's rules with the charity's hues (`--chart-*`):
11px muted ticks with 8px padding, a dashed grid at 16% of the muted tone and
no border line; bars radius 6, at most 22px thick, a single-series row whose
older bars fade toward 55% and the previous period muted at 30%; the donut's
74% cutout, radius 8, spacing 3. **One tooltip for every chart**: the kit's
`.z-chart-tooltip`, driven from Chart.js through `ZadUI.chartTip` — a heading
naming the item, a line a series (its colour dot, its name, its money-formatted
figure), placed above the pointer and kept inside the window.
Tokens are read on `<body>` (the pattern's root).

**Dialogs** stay PrimeNG's (focus restore, the phone sheet, the unsaved-changes
question) at the pattern's `z-dialog` values, and take the pattern's rule that
**a form's dialog is sized by its number of fields** (`app-form-dialog` counts
its controls): up to five the pattern's dialog (32rem), six to nine twice the
width (64rem, the fields in equal columns), ten or more the whole screen with
the page behind it held still (`zad-blocked`).

**Deliberate departures and kit gaps, recorded.** (1) The focus indicator of
the five one-line control shapes stays W16's 2px outline — the pattern's 25%
halo measures under 3:1 on the card. (2) PrimeNG dialogs stay PrimeNG's.
(3) A button's label weight stays 600 (W14) where the pattern says 500. (4) The
brand mark is the NS stamp in the pattern's logo slot; the pattern's is a wide
wordmark. (5) In light theme the brand is the fill (500) and goes one step
darker per state — the pattern's own relationship, with its sky 700 → 800 → 900
— and muted text reads one step darker (`--neutral-ramp-600`), as the pattern
does for AA. Two things the frozen script (1.1.0) does not do, kept on the
app's side and worth carrying back into the pattern: **Quick access's heading
has no handler** — `NavStateService.toggleQuick()` folds and unfolds it; **the
strip's close buttons are named in English** ("Close …") — the tabs component
names them in Arabic as they are drawn.

---

## The Stitch redesign (RD phases — light + dark)

> Historical: everything below describes the 2026-11/12 redesign that the
> pattern now sits on. Its **colours** are still the app's (the re-pointing
> above reads them); its **shell, fonts, icons and per-block geometry** are
> superseded by the pattern — the sidebar, header menus, Tabler sprite and
  IBM Plex / Cairo statements below are kept for the record only.

The app runs on the **Naguib Selim Foundation** Stitch design system in BOTH
themes. Every color lives in `_tokens.scss` once per theme; components and
blocks only reference `--color-*` / `--status-*` / `--chart-*` tokens —
`npm run check:palette` rejects any hex outside the whitelist in built CSS.

### Colors — Stitch "لوحة ألوان نجيب سليم" (beige & gold / espresso & gold)

The frame (bar + sidebar) is beige `#E9E2D4` with dark text in light, espresso
`#110D0A` in dark (`--zad-col-*`). Gold `#CAA662` (`--color-gold`) is an ornament —
the NS stamp, the open page — and never text on a light surface.

| Role | Light | Dark |
|---|---|---|
| primary / on-primary | `#633F19` / white | `#F1BC8C` / `#492904` (apricot gold) |
| primary-container | `#E9E2D4` | `--dark-3` |
| secondary | `#7E562E` | `#CAA662` |
| surface (cards) | `#FFFFFF` on `#FFF8F5` bg | `#231F1B` on `#17130F` bg |
| hairline / outline | `#D4C3B7` | `#50453B` / `#6B5D52` |
| text / muted | `#1F1B17` / `#50453B` | `#EAE1DB` / `#D4C3B7` |
| success / danger / warning / info | `#10B981` `#E11D48` `#D97706` `#3B82F6` | `#34D399` `#FB7185` `#FBBF24` `#60A5FA` |

Status tints (`--status-active/info/warning/danger/neutral` bg+fg pairs) are
solid hexes in light, channel-alpha rgb() in dark (Chrome 109-safe — never
`color-mix()`). Chart palette `--chart-1..8` + `--chart-muted`/`--chart-track`
per theme; tinted mini-card borders `--tint-blue/rose/green/amber-border`.

### Typography & shape (RD-1.4/1.5)

- ~~**Cairo** 600/700 … **IBM Plex Sans Arabic** 400/600~~ — superseded: the face is **Rubik** (the pattern's), for text and figures alike.
- Type roles: page title = 24/32 w700 (`--text-2xl`), card title 18 w600,
  labels 12 w500/600, body 14; `tabular-nums` everywhere numbers compare.
- Radii: `--radius-s 6 / m 8 / l 12 / xl 16 / full`. Motion fast = 150ms
  ease-out. Shell: 64px topbar, 256px sidebar (64 collapsed), 1280px content.
  The sidebar is its own surface (`--sidebar-bg`: white in light, `--dark-1`
  in dark) behind a hairline edge, so the list always ends where the page
  begins.

### Key patterns added

- **Sidebar** (redesigned 2026-12): three fixed parts — the NS stamp (level
  with the top bar's ruled line; the org name wraps to two lines), the
  scrolling nav, the foot with the collapse toggle. 40px rows on a 42px pitch
  (R3-02: ≤ 48px), children the same height. Every row wears its module
  colour: **a tile of the accent at a tint with the glyph in the accent**
  (`--sidebar-tint`: 14 % in light, 30 % in dark so it still reads as colour
  there; `data-accent` → `--module-accent*`, the bridges in `accent.scss`) —
  the eight modules reuse the page accents, and gold (home), sky (transfers),
  fuchsia (directions) and slate (admin) are the sidebar's own, so no two rows
  share a hue. The active row is a raised pill with the tile SOLID in the
  accent — exactly one `--active` link per route (B-10); a
  parent whose child page is open is `--parent-active` (oriented, not
  highlighted). Children hang beside a tree rail in the gutter and roll open
  and shut through Angular's `animate.enter`/`animate.leave` + a
  `grid-template-rows 0fr → 1fr` keyframe — only once the user has toggled a
  branch, never on a page load, opacity-only under reduced motion. The nav
  scrolls with a thin scrollbar under the pointer and CSS scroll shadows.
  The 64px rail keeps the tiles between hairline separators; the phone drawer
  always renders expanded with its own close button. Row and tile states are
  custom properties set on the row that is hovered or active, so a branch ROW
  reaches the link, tile and badge inside it.
- **Header menus** (notifications, user menu — 2026-12, `popover.scss`): a
  fixed panel under the top bar over a transparent click-away backdrop, **the
  page scroll-locked while one is open** (`body:has(.popover-backdrop)`), the
  focus moving in, Tab trapped, Escape closing, the focus back on the opener
  (`PopoverFocusDirective`). Unread notifications are the primary container
  with a brand dot; the user menu is our own panel (avatar, roles as chips,
  module-tile rows, toggles that stay open). The quick jump stays a PrimeNG
  dialog with the listbox DOM the spec asserts, dressed search-first with
  module tiles and the active row tinted in the row's colour.
- **Menus inside tables — one rule:** a page rebuilds a row's menu on every
  change detection (`[actions]="actionsFor(row)"`), and PrimeNG rebuilds a menu
  whenever its model's identity changes — the items were replaced under the
  pointer, so neither a hover nor a click landed. `app-row-actions` and
  `app-split-action-button` feed PrimeNG through `computed(…, { equal:
  sameMenuItems })` (`shared/lib/menu-items.ts`); a page that drives a raw
  PrimeNG menu memoises its model per row. Never pass a fresh array straight
  to a PrimeNG `model` from a template call.
- **Table header:** the "⋮" group is the last element of every table header
  (after a page's `[toolbar]` buttons), at the far end.
- **Avatar** (`app-avatar`): the photo when it is usable, otherwise the user
  glyph on the primary container (`fallback="initials"` for the initials).
- **Detail pages** (the 2026-12 set: maintenance request, user, transfer): a
  `card-hero` facts card first, then a `detail-grid` of `detail-card`
  sections (`detail-card.scss`). A transfer's card is the flow itself —
  sender, the amount on an arrow, receiver (`transfer-detail.scss`). The
  request's path is `app-timeline`: its head and body sit in the text column
  and its date line is one LTR-isolated piece.
- **Soft buttons** (RD-3.1): action-kinds with `variant: 'soft'` render tint
  bg + semantic fg (`.p-button-soft`); in-table "view" row action rests as
  the soft blue pill (`severity: 'info'`).
- **KPI rows & stat tiles** (RD-3.2, reshaped by R4-04) — ONE rule for every
  page. A `.kpi-grid` is a CSS grid whose column count follows from two things
  only: how wide the row is (1 column below 376px, 2 / 3 / 4 / 5 from
  376 / 572 / 768 / 964px — a 180px tile plus 16px gaps) and how many tiles it
  holds (5 → 5, 6 → 3+3, 7 → 4+3, 8 → 4+4, 11 → 4+4+3; the last row is never a
  lone tile). At a 1280px viewport the row is 976px and five tiles sit five-up
  at 182px; a tile narrower than 200px tightens its padding and figure. There
  are no `kpi-grid--N` modifiers any more. Every tile carries its icon (a 20px
  glyph in a 36px soft circle, in the row's module accent) — a row never mixes
  tiles with and without one. `tone` colours the VALUE only, where colour
  carries meaning (incoming green, outgoing red) and never on a zero figure;
  the 4px top-accent bar is retired. `tinted` keeps the custody-detail
  mini-cards.
- **Avatars** (R4-07): `app-avatar` shows the photo when there is a usable one
  — present, loaded, at least half the size it is shown at — otherwise the
  initials on the primary container. A stored picture can be a 1×1 pixel or a
  dead link; both fall back to initials and never flash.
- **LTR values in RTL cells** (R4-03): `app-ltr-cell` for an e-mail address or
  a Latin identifier. Left as bare cell text the browser ellipsized such a
  value at its START; isolated and laid out LTR it truncates at its end, stays
  aligned under its header and carries its full text in a `title`.
- **Role pills** (R4-03): `.role-pills` / `.role-pill` — small NEUTRAL chips, a
  role is a label, not a status (stays `app-status-stamp`); two at most, the
  rest folded into `+N`.
- **Notifications timeline** (R4-06): `.notices` — rows grouped under
  اليوم / أمس / أقدم; an unread row has a brand dot, a bold title and a
  visually-hidden "غير مقروء"; the message wraps in full; the whole row is a
  link to the related record (a button when there is none) that also marks it
  read. The page's one header action is "mark all read".
- **Chart numbers** (R4-02): every number Chart.js paints goes through
  `shared/lib/chart-format.ts` — Western digits, compact ticks, the sign in
  front, and each value pinned between LEFT-TO-RIGHT MARKs. A canvas that
  inherits the page's RTL direction paints `-400K` as `400K-`; a real minus on
  its own does not fix that, the LRM pins do. Chart.js has no root
  `rtl`/`textDirection` switch for axis ticks (only its legend and tooltip
  plugins read one), so Arabic category labels keep the page's direction.
- **Status pills** (RD-3.3): stamps are rounded-full tint+fg pills; money
  color code `.money--pos/neg/link` (green/rose/blue).
- **Spending ratio** (RD-3.3): `app-progress-cell` — slim bar + tabular %.
- **Card-hero** (RD-4.10): detail facts card with the primary header band.
- **Count chips** (RD-4.3): `.filter-chips` — status filter chips with live
  counts (primary-container active chip).
- **Journal ledger** (RD-4.10/5.3): `journalStampClass`/`journalMoneyClass`
  map transaction types to pills + signed money colors.
- **UX layer (Phase 6)**: 2px top progress line under the topbar while API
  calls fly (`pendingRequests`), sticky table headers, bottom-sheet dialogs
  on phones, money-formatted chart tooltips, offline auto-dismiss, and the
  `unsavedChangesGuard` on form routes (components opt in via
  `hasUnsavedChanges()`; the guard's single native `confirm` is the one
  documented exception to the no-alert ban — it must block navigation
  synchronously inside the router guard).
- Print ALWAYS forces the light palette (`print.scss` `:root[data-theme]`
  overrides win in both themes).

---


## Shared page patterns (Task4 — T4-20…T4-26)

Every page composes the same skeleton, in this order:

1. `app-page-header` — always OUTSIDE any async wrapper, so the title never
   disappears while loading or on error. Back link = `common.back_to_list`
   in the `actions` slot.
2. optional status stamp / KPI row (`app-status-stamp`, `app-stat-tile`)
3. filters (`.filter-bar` with `.field` controls)
4. content

- **`app-async-page`** is the page state machine: error → skeleton → empty →
  content. Inputs: the `resource()`, a `variant` (`list` / `detail` /
  `report` / `form`), an `empty` flag, optional `backLink`. It renders
  `app-error-state` (API message + Retry wired to `resource.reload()`,
  403/404 mapped to the standard copy) and `app-page-skeleton`. No page may
  render blank — a failed load always shows the error state.
- **`app-data-table`** stays the one table for interactive lists (pagination,
  column drag, saved state).
- **`app-data-table`** is the ONLY table (T6-20): `mode="static"` covers
  detail pages, reports and secondary lists (client sort/pagination/search/
  filters), totals ride the `[footer]` slot, and `app-ledger-table` is
  DELETED. The `filter-bar` markup survives ONLY as report parameters
  (date range / direction pickers that change the data set) — never for
  row filtering.
- **`app-field`** wraps every form control: label + required marker + hint +
  error with `for`/`id` wiring; server 422 messages land under their field.
  Field groups sit in **`app-form-section`** cards.
- **`app-row-actions`** renders per-row actions: icon buttons with
  aria-label/tooltip, destructive actions last and distinct, collapsing to a
  labelled "⋯" menu under 640 px.
- **No focus, no scroll on load** (B-06, root-caused in R4): PrimeNG's
  `AutoFocus` directive writes a live `autofocus` attribute on every
  `<p-button>` (it receives `undefined` where it expects `false`).
  Chromium focuses such a button and scrolls it into view — on a phone the
  first button below the fold made the page open halfway down
  (/expenses 523px, /dashboard 1,106px at 360px). `core/primeng/
  autofocus-default.ts` stops the attribute before it reaches the DOM; the app
  never uses native autofocus.
- Dialogs are fixed: reject/cancel/resolve → `app-reason-dialog`; delete →
  `app-confirm-delete`; any other modal form → `app-form-dialog`. No page
  hand-rolls a reason/confirm form, and **native browser dialogs
  (`alert()` / `confirm()` / `prompt()`, including `window.*` forms) are
  banned** — enforced by the `no-alert` ESLint error in `npm run lint`.
- Money/dates/numbers only through the shared pipes; status only through
  `app-status-stamp`. No inline `style="…"`, no raw `<table`, no Arabic
  literal outside `ar.json` — `npm run check:i18n` enforces all three.


## Task6 — buttons, colors, tables, filters, print, motion (T6-10…T6-80)

### Buttons — the action-kind map (T6-13)

A button never picks its own severity. `ACTION_KINDS`
(`shared/ui/actions/action-kind.ts`) maps every action kind to
severity + variant + icon; pages use `app-action-button [kind]="…"`
(or the same map for row actions and dialog confirms):

| Meaning | Severity | Variant | Examples |
|---|---|---|---|
| Destructive | `danger` (red) | filled in confirm dialogs, outlined/text elsewhere | delete, reject, cancel, cancel transfer |
| Approve/success | `success` (green) | filled for the decisive action | approve, accept, receive, mark reviewed |
| Caution | `warn` (amber) | outlined | request return, freeze, reopen |
| Informational | `info` (blue-teal) | outlined/text | transfer, view movements |
| Primary | brand brown | filled — ONE per page header or dialog | save, create, apply |
| Secondary | `secondary` | outlined | back, print, export, dialog cancel |
| Row actions | — | icon-only ghost | view, edit, more |

The semantic scales (green/red/amber/blue-teal) are defined ONCE in
`core/theme/brand-preset.ts` (`primitive` section) so button, tag, message,
toast and badge severities can never fall back to PrimeNG defaults.
`check-palette` allows exactly: the 8 brand colors + the semantic scales +
the module accent set (+ the sidebar's four accents: gold, sky, fuchsia,
slate) + the chart palette. `check-actions` fails any
severity outside `{secondary, danger, success, warn, info}` and any
warn-filled button.

### Module accents (T6-40)

Eight accent tokens (`--accent-custodies|expenses|treasury|cases|hr|tasks|
procurement|reports`, light + dark values in `_tokens.scss`) appear as tinted
icon chips (`<app-icon chip="custodies">`), status stamps, charts and
notifications — brand brown stays the chrome of buttons and links. Status
stamps use the semantic colors: pending amber, approved green, rejected red,
info blue, closed gray. The sidebar, the user menu and the quick jump are the
places the accents are navigation: every row's tile is its accent at a tint
and its active pill carries the solid tile (see **Sidebar** above).

### Page anatomy (T6-10/T6-11)

- **`app-section-nav [module]`** — the module sub-nav under every page header
  (custodies, expenses, treasury, hr, procurement, cases). Cross-page links
  live here, never as header buttons.
- **Header rule** — max 3 visible buttons: 1 primary (+ creation variants in a
  split button) and up to 2 secondary; everything else in a `p-menu` More menu.
  `app-page-actions` enforces it (R5-01): the first action of a primary kind is
  THE filled button, the other visible ones render secondary, and a fourth
  action moves into "⋯" — as does any action marked `menu: true` (the custody
  detail's Print). The buttons sit `--space-2` (8px) apart and are one size.
  `app-action-button` renders an anchor for a route and a real `<button>` for
  a handler; PrimeNG's `.p-button-sm` lives in a cascade layer and loses to the
  unlayered `button { font: inherit }` reset, so the bar restates the small
  size for the real button (30px, 12px label). Outside the bar a small
  `<p-button>` still renders at the default size — known, measured, reported
  in the round-5 changelog.
- **Detail pages** — status decisions in ONE `sticky-actions` bar, primary
  decision first, destructive last. The page renders the bar only when it has
  a decision to offer (`@if (hasStickyAction())`); an empty 25px strip under
  the header is worse than no bar. `.sticky-actions:empty { display: none }`
  is the net.
- **Dark theme and text buttons** — the dark general `.p-button` rule paints
  the cream fill; its hover/active ink is scoped to filled buttons
  (`:not(.p-button-text, .p-button-outlined, .p-button-soft)`). Applied to
  every button it turned "تعديل" and each "⋯" trigger from 17:1 to 1.17:1 the
  moment the pointer arrived. `e2e/button-states.spec.ts` measures every
  button kind at rest and under the pointer in both themes.
- **`app-tabs`** — the only tabs pattern (accessible tablist, count badges,
  `?tab=` sync, arrow keys). No page stacks two tables; multi-section pages
  tab them (custody/case detail, tracking, my custodies).

### Tables (T6-20…T6-22, T6-21)

`app-data-table` is the ONLY table component. `app-ledger-table` is retired.

- **`mode="static"`** — client-side sort, pagination, search and filters for
  detail/report tables; server mode stays for paginated lists.
- **Sorting contract (T6-21)** — the server returns `meta.sortable` (accepted
  keys; unknown sort keys are 422 `sort.invalid`, never silently ignored).
  Columns carry `sortKey` when the server key differs; arrows are disabled on
  columns the server cannot sort (dev-mode warns).
- **Columns** — cells render from the ordered column list via
  `<ng-template appCell="field" let-row>` so header, data and totals always
  move together; `pinned` columns (actions) stay last, not draggable or
  resizable; min width 80px; widths/order/sort persist per user.
- **Columns fit their content (R4)** — the table uses automatic layout:
  every column is as wide as what it holds (numbers, dates and short labels
  on one line; a long text column wraps only past 28rem). The table fills its
  card when there is room; when the columns need more than the card is wide
  the table gets wider and **scrolls left/right inside its card** — on any
  screen. There is NO mobile-card variant: phones and desktops see the same
  table. Actions columns get an explicit width
  (`max(160, minWidth)`) because fixed widths are what `table-layout`
  honours; the labelled workflow button in an actions cell fills the width
  left beside the icon slots.
- **Filters (T6-30)** — the table owns filtering: `filters` (JSON defs) or the
  API's `meta.filters`, or `autoFilters` derivation. One "Filters" control
  with chips + active count + `?filter[…]=` URL mirroring everywhere. The
  backend allowlist (`ApiList::paginate(filterable:)`) rejects unknown filter
  keys with 422 `filter.invalid`. Custom renderers (the expense direction
  cascade) ride `appFilterCustom`.
- **Export/Print (T6-71/T6-70, R4)** — the table's "⋯" menu has exactly
  **Excel (xlsx)**, **PDF** and one **Print** action (always portrait). CSV
  was removed (a duplicate of Excel). Export downloads through the
  authenticated blob client as `<table>-<date>.<ext>`; the file replays
  EXACTLY the params the list was fetched with (`tableExportQuery()` on the
  page → `[exportQuery]`, plus the table's live sort/search) so it always
  matches what is on screen; the backend caps at 2000 rows and audit-logs.
  `tests/Feature/ExportRoutesTest.php` asserts every export route returns a
  real file for both formats (the `…/{id}` show-routes once swallowed the
  `…/export` URLs → 404; ids are now `whereNumber`).
- **Phones (R5-03)** — below 768px a table keeps its key columns in reach. On
  a wider screen nothing in this bullet applies.
  - **Every table declares its phone order**: `[phoneFirst]="['title',
    'status', 'amount']"` — those columns lead, the rest keep their order,
    actions stay last (all 49 tables do; the matrix fails one that does not).
  - **The first column is pinned** to the start edge (`position: sticky`),
    at most 160px wide, with a hairline divider on its exposed edge.
    **It is the first cell that RENDERS, not the first in the document.**
    A selectable table puts its selection cell first in every row and hides
    it on a phone; rules written as `th:first-child` pinned that hidden cell
    and the real first column scrolled away, on two lists, while the gate —
    reading the same cell — stayed green. The pinning, the start fade's
    offset, the row's focus ring and the selection tint all follow the first
    rendered cell (`:where([data-selectable='true']) … :nth-child(2)`, which
    adds the condition without adding specificity).
  - **A table wider than its card says so**: an edge fade on each side that
    still has columns behind it (`appScrollEdges` → `data-scroll-start/end`
    on the card) and one line above the table, "اسحب لرؤية بقية الأعمدة".
    A fade is opaque AT ITS EDGE and clears inward. A gradient's first colour
    sits opposite to its direction (`to right, surface, transparent` is
    surface on the LEFT) and gradients do not follow `dir`, so each edge
    states its paint for LTR and for RTL — round 5 shipped both mirrored, and
    the structural check was green the whole time because the elements existed.
    The start fade begins after the pinned column — at the width of the first
    cell that renders.
  - **A scrolling table switches to `border-collapse: separate`**, phones
    only: a sticky cell cannot carry a collapsed border. Nothing else changes
    — every row keeps its line, the last one included, whose line is also what
    separates the body from a totals row (footer cells draw no top border).
- **Row selection and bulk actions (N-04)** — `selectable` adds a checkbox
  column, select-all-on-page and a bar fixed to the bottom of the viewport
  while at least one row is selected (`bulkActions`, each behind a confirm
  with the count and the exact total). A filter, a search or a sort change
  clears the selection. On a phone the column is hidden and the boxes sit in
  the first, pinned cell. The server answers per id — never all-or-nothing.
- **Saved views (N-02)** — `savedViews` on the table adds "العروض المحفوظة":
  filters, search, sort and hidden columns under a name, at most ten, per
  table and per user (`shared/lib/saved-views.ts`). The filters panel and the
  views panel are never open together.
- **Quick view (N-03)** — `rowActivatable` makes a row focusable: a click on
  it, or Enter / Space, opens `app-quick-view` (a drawer on the start side,
  420px, the whole screen on a phone). A click on a link or a button inside
  the row is that control's. The address, the filters and the scroll do not
  change; the focus goes back to the row.
- **Two empty states, never the same words (N-08)** — "no data at all" is the
  page's onboarding (`app-empty-state` with a title, a hint and a call to
  action the role may do); "no results for this filter" keeps the toolbar and
  offers "مسح الفلاتر". **"No results" is read only from rows that answer the
  search on screen**: from a change in the search box or a filter until a
  request that began after it has ended, the table shows its loading body.
  The table narrows the rows it holds by the search text as the user types —
  rows that are the previous answer must not be called empty.
- **The header is one unbreakable row (round 6)** — the select-all box, the
  column's name and its sort arrow are one inline box, as wide as what it
  holds on one line. A column is never narrower than its own header: the name
  never breaks, and the arrow always sits beside it, never under it. The cost
  is measured and accepted: wide tables get wider (the matrix reports an arrow
  under its name, a name on more than one line, or a clipped header).
- **The filter panel fits its card (round 6)** — `app-table-filters`' panel is
  as wide as its fields need on one line and never wider than the table card
  (the card is a size container; `100cqw` is its inner width); its fields wrap;
  a range field holds two controls with room for both; and it opens flush with
  the card's start edge. Options are never raw values: a status filter carries
  the names the stamps use, and a yes/no column is a "نعم / لا" choice.

### Charts — `app-chart-card` (R5-02)

A chart with nothing to plot does not draw an empty axis. When every value of
every series is 0, missing or non-finite — or there is no series at all —
(`chartIsEmpty(series, compare)`, `shared/lib/chart-series.ts`) the card shows
the shared `app-empty-state` instead of the canvas: module accent, icon, and
either the page's own `emptyLabel` ("لا توجد مصروفات خلال آخر 7 أيام" on the
dashboard) or `chart.empty`. The card's "view all" link stays. A chart that
has data but whose every series is switched off in the legend keeps its legend
and shows `chart.all_hidden`, because the legend is the way back.

### Motion levels (T6-50)

`MotionService` is the single source: `data-motion="off|lite|full"` +
`--motion-scale` 0/1/2. **off** = completely static (no CSS
animations/transitions, no count-up, Chart.js `animation:false`, ripple off,
no shimmer, no smooth scroll). **lite** = count-up, 350ms chart
entrance, standard transitions. **full** = lite + the router's own
cross-fade on route change (`withViewTransitions`: old page → new page,
never through a blank), card reveals on scroll (`appCardReveal`),
overlay/dialog entrance animations, micro-interactions (button press,
hover lift, stamp pop), staggered chart entrances (800ms), list FLIP
(`appFlip` via @formkit/auto-animate). **Content is never hidden to be
animated**: the page-enter fade (`appReveal`) was retired because it
rendered every page at opacity 0 on navigation — the "blank then show"
flash. Route chunks are preloaded (`PreloadAllModules`). prefers-reduced-motion
defaults new users to off; a saved choice always wins.

### Transfers (T6-80)

A pending transfer can be cancelled by its sender or a manager
(`POST custody-transfers/{id}/cancel`): releases the frozen amount, notifies
receiver + accountant + managers, writes the activity log; decided transfers
answer 409 `transfer.not_pending`. The API exposes `can_cancel`; a danger
"Cancel transfer" confirm exists on my custodies, the transfer detail page
and the transfers list.

### Print + verify (T6-70, section 5 note 5)

Before any release: `npm run verify`, then open the pages in light AND dark
mode at phone width and list anything unfinished (manual pass, not
automated). Printable pages default portrait; tables with 7+ columns
(custody movements, governorates, items, researchers, salaries) print
landscape via `app-print-sheet orientation="landscape"`.

### The visual matrix and its gates (`e2e/gates.ts`)

`npm run e2e -- visual-matrix.spec.ts` visits every route × light/dark ×
360/1280 against the PHP server and the packed `public/app`, runs every gate
per visit and saves a whole-page screenshot per visit under
`e2e/screenshots/<route>__<theme>__<viewport>.png`.

Each gate is a pair: a `measure…` function that runs in the page and a
`…Violations` function that decides. `e2e/gates.spec.ts` feeds every gate the
defect it was written for and asserts it is reported — **a gate that cannot
fail there is not a gate** (`npm run e2e -- gates.spec.ts`, 60 tests).

| Gate | Fails when |
|---|---|
| theme painted | `data-theme` is not the requested one, or the page background's luminance is ≥ 0.2 in a dark run / ≤ 0.8 in a light run. (R4-01: for three rounds every "dark" screenshot was light — the theme was set on the document before `goto()`, the navigation discarded it and the app restored its saved theme. The theme is now seeded through storage.) |
| no raw literal in a cell | a table cell's whole text is `true` / `false` / `null` / `undefined` / `NaN` / `[object Object]` (R4-03) |
| KPI row | tiles of different width in one grid, a lone tile on the last wrapped row, an icon on some tiles but not all, more than one top-accent colour (R4-04) |
| action area (R5-01) | a page header carries more than one filled primary button (a split button counts as one), two of its buttons are closer than 8px on the same row, or the action area holds an element with a size and nothing visible in it (the empty 25px sticky bar) |
| chart card (R5-02) | a card rendered by `app-chart-card` has nothing to plot and still draws a canvas, or shows no empty state; one with data renders neither a canvas nor a table; every series is hidden and there is no legend to turn them back on |
| phone table (R5-03) | below 768px: a table does not say which columns lead (`[phoneFirst]`), does not start with them, scrolls without a pinned first column / edge fade / hint line, pins one wider than 160px, paints a fade's opaque end away from its edge, has its divider on the far side of the pinned column, or loses the line under its last row. At 768px and above: any of that appears on a desktop table. **The first column is the first cell that renders — a hidden cell is not a column** (round 6 pinned the hidden selection cell of a selectable table and this gate, reading that cell, stayed green): it is read in the header and in the first body row, and a pinned header alone is reported. |
| stray surface | a card, input, table cell or chrome element paints in the other theme's colour (light in dark, dark in light) |
| page header holds the page (round 6) | a table, the state wrapper, the tab bar, a form, a KPI grid, a tile or a chart card is inside `app-page-header`. Three pages shipped with the header never closed — the table came out 0px wide and the page looked empty, through 288 green visits, because `<main>` still had its text. `npm run check:headers` catches it at the source first. |
| table header is one row (round 6) | a sort arrow sits on a line of its own under its name, a name runs on more than one line, or a header is clipped — at both widths |
| page at its top | a fresh navigation does not land at scrollY 0 |
| the older gates | sideways scroll (also while loading), console/page errors, raw i18n keys, empty `<main>`, focus stolen on load, icons that are not PrimeIcons glyphs, ellipsized numbers/dates, more than one active sidebar item, sidebar pitch > 48px, clipped header/action cells (1280), dashboard tile geometry and donut centre, unequal card heights and a row touching the next block, action buttons of different width (1280), a mobile-card variant |

Two things the matrix cannot see have a spec of their own, because a picture
never shows them:

- `e2e/button-states.spec.ts` — hover. For every kind of button on ten pages,
  in both themes: the label's contrast against its real painted background
  (alpha tints composited) at rest and with the pointer on it, ≥ 4.5:1.
  `KNOWN_FAILURES` lists the ones reported and not fixed; an entry that stops
  failing fails the run, so the list cannot go stale.
- `e2e/notifications-unread.spec.ts` — a state the seeded data does not have.
  The account has no unread notification, so every matrix picture shows read
  rows; this spec answers the list request itself (nothing is written to the
  database) and asserts the unread marker.

How the matrix seeds the theme and takes its screenshots matters as much as
the gates: the theme goes through `localStorage` (what the app restores), the
fonts are awaited, and a whole-page screenshot is taken with the real viewport
made as tall as the document — Playwright's `fullPage: true` lets Chromium
relayout the page for a moment and produced frames with the sidebar pushed
out of frame.

## Round 6 — rules the audit fixes changed

- **Control heights (W15):** one height token `--control-h: 38px` for every one-line control (input, select, date picker, number input — `.form-section :is(…) { block-size: var(--control-h) }` in form-section.scss); small buttons are ONE rule in `_polish.scss` — 12 px type, 20 px label line, 30 px box (`min-block-size`), no wrap, `flex-shrink: 0`; the default-size button anchors and real buttons share one 38 px box (`.p-button { font-size: var(--p-button-font-size) }`); header primaries are 30 px on every list page (`size="small"` through `app-action-button`); the paginator's rows-per-page select is a 30 px control; the table toolbar's trailing "⋯" is its own 30 × 30 class (`ledger-table__icon-btn`), never the topbar's 40.
- **Focus (W16):** ONE always-on indicator for the five one-line control shapes — `outline: 2px solid var(--color-focus); outline-offset: 0; border-color: var(--color-focus); box-shadow: none` (unlayered in `_polish.scss`), covering `:focus` (pointer and programmatic), not just `:focus-visible`; the old per-theme halo rules are gone; the dark date-picker trigger carries dark tokens.
- **Fonts (W14):** `fonts.css` is its own stylesheet linked from `index.html` (never in `angular.json` styles — Angular rewrites its URLs to `media/<hash>` and the preloads never match); one `@font-face` per file with its fontsource `unicode-range`, so a page fetches only the subsets it paints; the body face is preloaded (`ibm-plex-sans-arabic-400-arabic`) beside the Cairo 700 display face; button labels ask for weight 600 — the family ships 400/600 only, never 500.
- **PrimeNG translation (W10):** `primeng` block in `ar.json` is the ONE source (aria labels, day/month names, dateFormat `dd/mm/yy`, empty messages); `applyPrimeNgTranslations` merges it one level deep and `check-i18n` protects the `primeng.*` keys.
- **The list query in the address (W2):** page, `per_page`, sort and `filter[…]` ride the URL through `readListAddress`/`rebuildListParams` (shared/lib/table-filters.ts) — back, forward, share and reload restore the table; OWNER-6.
- **Dates (W22):** dd/mm/yy on screen everywhere (the PrimeNG translation default; the nine ISO pickers converted), ISO on the wire — the picker models hold **Dates** (Angular signal two-way binding, never a split ngModel/ngModelChange binding around a string signal — that loops change detection); `toIsoDate`/`isoToDate` in shared/lib/date.ts are the only edge.
- **Spacing (W22):** `u-gap-2` and the other utilities are defined in `_utilities.scss`; the page rhythm is 16/24 on the scale (page header 24, segmented links 16, the poll a 4 px-gap column).
- **Empty states (W18):** a table with neither an `[empty]` slot nor an `emptyLabel` shows the default `common.no_data` compact state inside `ledger-table__empty-wrap` (sticky, `100cqw` — the card's width, not the over-wide table's); the pager only when the list has more than 10 rows.

- **Failed loads (N-1, after the hand-back):** never read `resource().value()` bare in a template — guard it: `(data.hasValue() ? data.value() : null)`; `app-async-page` owns the error state and its Retry, and the page keeps its header.
