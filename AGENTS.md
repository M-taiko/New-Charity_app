# AGENTS.md

You are an expert in PHP, Laravel, TypeScript, and Angular. Write functional, maintainable, and accessible code.

---

## TypeScript

- Strict mode always; no `any` — use `unknown` for uncertain types
- `interface` for object shapes; `type` for unions and aliases
- `readonly` on immutable properties; `Readonly<T>` / `ReadonlyArray<T>` for deep immutability
- `as const` instead of enums
- Prefer `satisfies` over type assertions (`as`) to keep inference intact
- Use utility types (`Partial`, `Pick`, `Omit`, `NonNullable`, `ReturnType`) — avoid duplicating shapes
- Use the path aliases of `tsconfig.json` (`@core/*`, `@layout/*`, `@shared/*`, `@features/*`) — no deep relative imports

---

## PHP / Laravel (Backend)

### Project Layout

`app/{Http,Domain,Providers}`, `database/{migrations,factories,seeders}`, `routes/{api.php,console.php}`, `config/`, `tests/{Unit,Feature}`. Laravel serves as a **pure API backend** — no Blade views for application screens.

- `app/Http/Controllers/Api/` — thin controllers only: validate request → call service/action → return a Resource
- `app/Http/Requests/` — one Form Request per API action (`StoreZakatCalculationRequest`), all validation lives here, never in controllers
- `app/Http/Resources/` — API Resource classes shape every response; never return raw Eloquent models
- `app/Http/Middleware/` — cross-cutting concerns only (auth, tenant scoping, rate limiting)
- `app/Domain/<Domain>/` — one folder per bounded domain, self-contained:
  - `Models/` — Eloquent models, thin: relationships, casts, scopes only — no business logic
  - `Services/` — business rules and orchestration; controllers and models never contain business logic
  - `Engine/` — pure, side-effect-free calculation/business-rule logic with no direct database dependency, fully unit-testable in isolation
  - `Enums/` — native PHP 8.1+ backed enums
  - `Actions/` — single-purpose invokable classes for one discrete operation (`__invoke()`), used when a full service is overkill
  - `DTOs/` — typed data-transfer objects passed between layers instead of raw arrays
  - `Repositories/` — all Eloquent query building lives here; services never call `Model::query()` directly
  - `Events/` + `Listeners/` — cross-domain side effects go through Laravel events, never direct cross-domain service calls
- `app/Providers/` — service providers; register bindings here, never in `boot()` of unrelated classes
- `database/migrations/` — one migration per schema change, named and ordered by timestamp as Laravel expects, never edited after being run in a shared environment
- `database/factories/` + `database/seeders/` — one factory per model; seeders composed per domain, not one monolithic `DatabaseSeeder`
- `tests/Unit/Domain/<Domain>/` — pure engine/unit tests, no database
- `tests/Feature/<Domain>/` — API/integration tests through the HTTP layer

### Naming

- Files: match the class name exactly — `ZakatCalculationService.php` for `class ZakatCalculationService`
- Classes: `PascalCase`; methods and variables: `camelCase`; constants: `SCREAMING_SNAKE_CASE`
- Database tables: `snake_case`, plural (`zakat_calculations`); columns: `snake_case`
- Models: singular `PascalCase` (`ZakatCalculation`) mapped to plural `snake_case` tables per Laravel convention
- Enums: `PascalCase` name, `PascalCase` cases consistently (`AssetTreatment::MarketValue`), never mixed casing across enums
- Routes: `kebab-case` URL segments (`/api/zakat-calculations/{id}/finalize`), RESTful and resourceful naming
- Form Requests: `<Verb><Domain>Request` (`StoreZakatCalculationRequest`, `UpdateZakatCalculationRequest`)
- Resources: `<Domain>Resource` / `<Domain>Collection`

### Database (Eloquent)

- Inject the repository into the service layer; services never call Eloquent directly
- All query building, eager loading, and raw queries (`DB::raw`, `whereRaw`) belong in the repository layer
- Use `DB::transaction()` for multi-write operations
- Soft deletes via Laravel's `SoftDeletes` trait where records must be recoverable; scope reads accordingly (handled automatically by the trait)
- Paginate with cursor pagination (`cursorPaginate()`) for large datasets; `paginate()` only for small, stable lists
- Always constrain selected columns (`select([...])`) when returning collections that feed a Resource — never leak sensitive columns implicitly
- Use `Decimal`/database numeric column types (`decimal:2`) for all financial amounts — never floating point
- Define explicit `$casts` on every model, including enums and decimals
- Never run raw, unparameterized SQL — always use the query builder or bound parameters

### Modules & Service Providers

- One domain per `app/Domain/<Domain>/` folder; no cross-domain folder reach-ins
- Register domain service bindings in a dedicated `<Domain>ServiceProvider` if the domain needs interface binding, not in `AppServiceProvider`
- No circular dependencies between domains — extract shared logic into a `Shared`/`Support` namespace

### Controllers

- Thin: route + extract validated input (from the Form Request) + delegate to a service or action — no business logic, no direct model queries
- Explicit HTTP status codes (`response()->json($data, 201)`) for non-200 responses
- API versioning via route prefix (`Route::prefix('v1')->group(...)`)
- Group routes by domain in `routes/api.php` via `Route::apiResource()` or explicit route groups

### Services

- All business logic lives here; throw typed exceptions (custom `Exception` subclasses) — never return error arrays
- Constructor-inject dependencies via Laravel's container; keep services mock-friendly for tests
- One responsibility per service — split read/write services for complex domains where useful
- Emit Laravel events for cross-domain side effects — no direct cross-domain service calls

### Repository Layer

- One `<Domain>Repository` per domain (or per aggregate root); the only place Eloquent query methods are called
- All query building, eager loading, and raw SQL belong here
- Services receive plain models/DTOs back — they never build queries themselves
- Always constrain returned columns explicitly when the result feeds an API response

### DTOs & Validation

- Separate request (Form Request) and response (Resource) shapes — never expose raw Eloquent models
- All validation rules live in Form Requests (`rules()`, `messages()`); never inline `$request->validate()` in a controller
- Use DTOs (plain readonly classes or spatie/laravel-data if adopted) to pass validated data between the controller and service layer instead of raw arrays
- Custom Form Request rules for anything beyond built-in validators; keep controllers free of conditional validation logic

### Configuration

- All config in `config/*.php`, read via `config('app.name')` — never `env()` outside config files
- Validate required env vars exist at boot (custom `ServiceProvider::boot()` check, or a startup command) rather than failing silently at runtime
- `.env.example` kept in sync with every new required variable

### Auth & Security

- Laravel Sanctum for SPA/token authentication between the Angular frontend and the API
- Policy classes (`php artisan make:policy`) for authorization — never inline `if ($user->role === ...)` checks in controllers or services
- Route-level `throttle:` middleware on all endpoints, stricter limits on authentication endpoints
- `bcrypt`/`Hash::make()` for all password hashing — never a custom implementation
- Explicit CORS allowlist in `config/cors.php` — never a wildcard origin in production
- Never log passwords, tokens, or full request payloads containing secrets

### Global Setup

- Global exception handling in `app/Exceptions/Handler.php` (or `bootstrap/app.php` in Laravel 11+): consistent JSON error shape `{ message, errors?, timestamp }`; never leak stack traces in production responses (`APP_DEBUG=false`)
- Global `ValidationException` handling returns the full field-level errors array so the frontend can map them to form fields
- A dedicated health check route (`GET /api/health`) checks DB connectivity and any critical dependency
- Register global middleware (auth, CORS, rate limiting) in `bootstrap/app.php` / `app/Http/Kernel.php` — never ad hoc per-route unless intentionally scoped

### Logging

- Laravel's `Log` facade with named channels (`Log::channel('zakat')->info(...)`) — no raw `error_log()`/`dd()`/`dump()` left in committed code
- Structured JSON logging in production (`stack`/`daily` channel configured appropriately)
- Log every unhandled exception server-side with context; never expose it in the response body

### Performance

- Laravel's cache facade (`Cache::remember()`) for expensive/repeated reads
- Queued jobs (`ShouldQueue`) for background work (emails, report generation, exports); default queue driver to `sync` or `database` unless a persistent worker is confirmed available on the target host
- Eager-load relationships (`with()`) to avoid N+1 queries; use `Model::preventLazyLoading()` in non-production environments to catch violations early
- Response compression and route/config/view caching (`config:cache`, `route:cache`) enabled for production deploys

### Testing

- Pest (preferred) or PHPUnit for all backend tests
- `tests/Unit/` — pure logic, no database, no HTTP kernel booted
- `tests/Feature/` — full HTTP request/response cycle through the API, using `RefreshDatabase`
- Factories for all test data — never hand-built arrays that drift from the schema
- Test the calculation/engine layer exhaustively since it is pure and side-effect-free

### Error Handling

- Throw typed, custom exception classes — never a bare `throw new \Exception(...)` in domain code
- Always include a descriptive `message` — no empty messages, no raw database error strings surfaced to the client
- Return the full validation `errors` object on `422` responses so the frontend maps them to fields
- Never expose stack traces, SQL, or file paths in API responses — log them server-side only

### Conventions

- `declare(strict_types=1)` at the top of every PHP file
- Named constructors / static factory methods over ambiguous `new Class(...)` calls where multiple construction paths exist
- Never return `null` implicitly from a service method meant to return a model — use `?Model` return types explicitly or throw a `ModelNotFoundException`
- All date/time values stored and transmitted as UTC ISO 8601 strings; use Carbon consistently, never raw `DateTime`
- Money/financial values always as `decimal` columns and typed as strings or a dedicated Money value object in PHP — never native `float`

---

## Angular (Frontend)

The SPA lives in `frontend/`: Angular 20 (standalone, signals, zone.js), PrimeNG 20, ngx-translate, SCSS. PHP serves the build as static files from `public/app`. The details are in `frontend/README.md` and `frontend/docs/` — `design-system.md` before any visual change.

### Project Layout

- `src/app/core/` — app-wide singletons: auth, HTTP client and interceptors, guards, i18n, theme, motion, polling, storage, and the Zad bridge
- `src/app/layout/` — the shell: top bar, navigation, breadcrumb, open tabs, command palette, notification bell, user menu
- `src/app/shared/` — `ui/` (components used by more than one feature), `pipes/`, `models/` (API shapes), `lib/` (pure helpers only)
- `src/app/features/<domain>/` — `<domain>.routes.ts` plus `pages/<page>/<page>.component.ts`; no feature imports from another
- `src/styles/` — `00-tokens`, `01-base`, `02-primeng`, `03-blocks` (one partial per BEM block), `04-utilities`, `05-zad` (the pattern's adaptation), `zad/`
- `src/styles/zad/` and `src/assets/zad/` — the frozen Zad UI pattern: **never edit them**; adapt in `05-zad/` or in a block
- Path aliases `@core/*`, `@layout/*`, `@shared/*`, `@features/*` — no deep relative imports

### Naming

- Files: `kebab-case` with the type suffix (`salary-detail.component.ts`, `unsaved-changes.guard.ts`); shared selectors are prefixed `app-`
- Page classes end in `Page` (`SalaryDetailPage`), shared components in `Component`
- CSS classes: BEM (`detail-card__head`, `stamp--success`); utilities are prefixed `u-`
- Shared domain vocabulary matches the backend and the API payload exactly — `transaction_date` is not `date`

### Components

- Standalone, `ChangeDetectionStrategy.OnPush`, inline templates, `inject()` over constructor parameters
- Signal APIs: `input()`, `output()`, `model()`, `viewChild()`, `computed()`; built-in control flow (`@if`, `@for` with `track`)
- No business logic in templates — derive it in `computed()` or a helper
- A function called in a binding must return a **stable reference**: a new object, array or `Date` on every change detection loops `ngModel` and rebuilds PrimeNG menus (`isoToDate()` and `sameMenuItems` exist for this)
- Reuse `shared/ui` before writing markup: `app-page-header`, `app-async-page`, `app-data-table`, `app-field`, `app-form-section`, `app-form-dialog`, `app-status-stamp`, `app-stat-tile`, `app-empty-state`, `app-row-actions`

### State & Data Fetching

- Server state is a `resource()` in the page, rendered through `app-async-page` (error → skeleton → empty → content) — never copied into a second store
- The `<div empty>` slot of a page is a direct child of `app-async-page`, not of the table that is absent when the list is empty
- Local state is signals; what several screens share is a `providedIn: 'root'` service exposing readonly signals. No state library
- Requests go through `ApiClient` or `HttpClient` with a path relative to the API; the interceptors own the base URL, credentials, repeated-write protection, error handling and progress. Never a raw `fetch()`
- Requests and responses are typed (`ItemResponse<T>`, `ListResponse<T>`, `ActionResponse`)

### Forms

- Template-driven: `ngModel` inside `app-field`, `appValidSubmit` on the form, `appUnsavedChanges` with `unsavedChangesGuard` on the route
- Server `422` errors land under their field through `serverFieldError()`; no error shows on a pristine field
- Submit is disabled while its request is in flight
- Dates cross the edge only through `toIsoDate()` / `isoToDate()` — never `toISOString()` on a picked day, which is the day before in Egypt

### Routing

- Every feature and page is lazy (`loadChildren` / `loadComponent`)
- `authGuard` / `guestGuard` guard the app; `abilityGuard` with `data.ability` guards restricted pages — no inline role checks

### Error Handling

- Show the exact `message` / `errors` the API returned; a generic text only when it sent none
- No page renders blank: a failed load shows `app-error-state` with Retry

### Security

- Authentication is the Laravel session cookie with the XSRF header — no token in `localStorage`
- Never bypass Angular's sanitizer for untrusted content

### Styling & Responsiveness

- Colours, radii, spacing and type come from tokens (`--z-*`, `--color-*`, `--space-*`); no hex values in components or blocks (`check:palette`)
- Every page works from 320px up with no sideways page scroll; wide tables scroll inside their own card
- RTL first: logical properties (`margin-inline-start`, `inset-inline-end`), and directional icons checked in RTL
- Both themes, always; Chrome 109 is the floor — `check:compat` rejects what it lacks
- Icons are PrimeIcons through `app-icon` or `iconClass()`, sized by font size, not `width` / `height`

### Accessibility

- WCAG AA minimum; semantic HTML first, ARIA only when native semantics are not enough
- Icon-only controls carry an accessible name; focus is managed in dialogs, popovers and after errors

### Internationalization

- Every string lives in `src/assets/i18n/ar.json`; no Arabic text in code (`check:i18n`)
- Codes from the API are shown through `enumLabel`, never raw
- Money goes through the `money` pipe with Western digits, isolated left-to-right (`u-bidi`)

### Testing & Checks

- Do not create unit test files (`*.spec.ts`) under `src/`; end-to-end specs live in `frontend/e2e/`
- `npm run verify` runs lint, every `check:*` script and the build — it passes before a change is done
- A visual gate changed in `e2e/gates.ts` gets a case in `e2e/gates.spec.ts` proving it can still fail
- `npm run pack` copies the finished build into `public/app`

---

## Cross-Cutting Conventions

- Shared domain vocabulary is identical across the Laravel models/DB columns, API payloads, and Angular types/components — the same concept is never renamed between layers
- All financial amounts are `decimal` end-to-end: `decimal` columns in MySQL, string-typed decimal values over the API (never native float), parsed and displayed carefully in Angular without floating-point arithmetic on money
- All date/time values are UTC ISO 8601 strings over the wire; formatted/localized only at the point of display in Angular
- The API is the single source of truth for validation — frontend form validators mirror backend Form Request rules for UX purposes, but the backend always re-validates and is authoritative
