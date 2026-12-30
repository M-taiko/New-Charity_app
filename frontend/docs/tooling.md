# Tooling

Node 20 LTS + npm. `package.json` scripts:

| Command | What it does |
|---|---|
| `start` / `build` / `watch` | dev server / production build (`ng build`) |
| `lint` | ESLint (flat): Angular TS rules, `no-console`, strict-typed |
| `lint:styles` | Stylelint for `src/styles/**` (BEM, no IDs/`!important`/`ng-deep`) |
| `check:i18n` | ar.json vs usage: missing keys, Arabic literals, unused keys, inline `style="` and raw `<table>` in `src/app` |
| `check:compat` | source-level Chrome 109 gate: `color-mix()/oklch/lab/lch/light-dark()` and native CSS nesting in styles, JS APIs newer than the baseline (toSorted/groupBy/withResolvers/URL.canParse/Set methods…) in TS/HTML (T7-01) |
| `check:overlays` | every PrimeNG overlay (`appendTo`) is attached to body — no clipped dropdowns (T6-15) |
| `check:drag` | nothing outside the shared data-table is made draggable/resizable (T6-17) |
| `check:actions` | button severities only from the action-kind map; inside `src/app/features` even allowed severities fail — pages must use `<app-action-button kind>` (T6-13/T7-05) |
| `check:palette` | built CSS contains only the eight brand colors, the ramps they were extended into, and what the frozen Zad UI pattern declares (`src/styles/zad/`, read from its files) |
| `check:icons` | every icon a template or `icon-map.ts` names is a PrimeIcons glyph of the pattern (read from `src/styles/zad/icons/primeicons.css`) |
| `check:contrast` / `check:headers` | status text passes AA in both themes / every `<app-page-header>` is closed |
| `check:size` | gzipped bundle budgets (initial/lazy/CSS) — fails over max |
| `check:readmes` | the three READMEs exist (root, frontend, backend API) |
| `verify` | **the gate**: lint + lint:styles + check:compat + check:i18n + check:overlays + check:drag + check:actions + build + size + palette + readmes |
| `test` / `e2e` | Karma unit tests / Playwright e2e (both hard-fail; no `|| echo` fallbacks) |
| `pack` / `bootstrap` | bundle dist into `public/app` / first-run setup |

- `npm run verify` is the pre-push gate; CI runs it plus the backend suite.
- The Zad UI pattern is not built: `src/styles/zad/` and `src/assets/zad/` are a verbatim copy (fonts and icon font included) — to update the pattern, re-copy the files from the skill and check both themes and all four nav modes.
- Page scaffolding generators live in `scripts/gen-pages*.py` (one-shot,
  historical — hand-edit the components now).
- Every script in `frontend/scripts/` is referenced from `package.json` or
  documented here; nothing else may be committed there.
