UI-UX AUDIT — HANDOFF TO THE ENGINEER
Naguib Selim Charity custody & expenses system (Angular 20 + PrimeNG 20 SPA under /app, Laravel API under /api/v1). Written from the saved results of the audit of 27–28 November 2026. Nothing in the application was changed.

A. WHAT WAS AUDITED
---------------------
- Date: 27 and 28 November 2026, local time UTC+2 — first request 27 Nov 19:16:47, last 28 Nov 03:47. Pass 1 (first open, 8 viewpoints) and the pointer / keyboard / theme pass on 27 Nov; Pass 2 (all other states) on 28 Nov 00:12–03:16; shell, sign-in / sign-out and error pages on both days.
- Browser: Microsoft Edge 158.0.4370.45, driven by Playwright 1.55.1, headless (invisible window) for every measurement except one check in a visible Edge window (the garbled button label, section C). Windows 11 (10.0.26300), 12 logical cores, locale ar-EG, RTL.
- Screen widths and zoom: 1280×800 (A light, B dark); 1024×800 (C light, D dark); 360×800 (E light, F dark); zoom 125 % light and dark (G, H) emulated as a 1024×640 CSS viewport at device pixel ratio 1.25 — what real 125 % zoom gives in a 1280×800 window. Device scale 1.0 everywhere else. Real browser zoom was not used.
- Build audited: public/app packed on 2026-11-27 18:54 (index.html mtime 2026-11-27T16:54:08.396Z). Command asked for:  cd E:\Programming\Work\New-Charity_app && md5sum public/app/checksums.txt  →  3471fb9f2a1fe325153783640cebebc2 *public/app/checksums.txt
  Other identities of the same build: md5 public/app/index.html = 7a767c7185b982bc3d108ebb9780ce4f; public/app/styles-WUUP7SVI.css = 9c9ca6a4dbf9a75f519ab8e076ba63e5 (sha1 3afc6833e33f884b); public/app/main-5ZTUOB2T.js = 1e11d2303d887e10ca5498e8995d7437; 179 files in public/app. Checked again at the end of the audit: unchanged. It already contained the two uncommitted style edits (_dark-overrides.scss, _polish.scss), so it was not rebuilt.
- Account: donia.a5ra2019@gmail.com (shown in the app as «محمد طارق»), roles: manager (مدير), accountant (محاسب), agent / mandoub (مندوب), social researcher (باحث اجتماعي). The password is the one in the audit brief and is not repeated here. The account was signed in 179 times (one sign-in per runner process) and signed out 2 times.
- Request guard: on every page of every browser context a Playwright route handler saw every request before it left the browser. GET requests to /api/v1/ passed through, except the GET routes that write or produce a file on the server (…/export, …/payslip, …/download-attachment, …/print), which were answered from the test side with a small fake file. Every POST / PUT / PATCH / DELETE was answered from the test side with a mock JSON («استجابة محاكاة من المدقّق — لم يصل أي طلب إلى الخادم») and never forwarded; the only exceptions were POST /api/v1/auth/login and POST /api/v1/auth/logout. Any non-GET outside the API was aborted. Every page's data states (empty, failed, role-limited) were produced by answering the page's GET requests from the test side; no record was created, edited or deleted.
- Proof, taken before any page was audited (frontend/e2e/screenshots/ui-audit/logs/guard-proof.json):
    step 0, control WITHOUT the guard: signed in on /app/login and landed on /app/dashboard — the server received GET 374, POST 2: the POSTs that reached it were POST /api/v1/auth/login and POST /api/v1/broadcasts/active.
    step 1, WITH the guard: opened /app/custodies and /app/notifications and clicked two real write controls («تعليم الكل كمقروء» on the bell and on the notifications page). Between the two log markers the server received 391 requests: GET 391; POST / PUT / PATCH / DELETE: 0. The guard itself saw 4 POSTs (POST /broadcasts/active; POST /notifications/mark-all-read), each answered with the mock; the toast on screen read «استجابة محاكاة من المدقّق — لم يصل أي طلب إلى الخادم».
    whole audit: the three server instances the audit used received 1,294,719 requests — GET 1,294,522, POST 197. The POSTs: 179 sign-ins, 2 sign-outs, and 16 × POST /api/v1/broadcasts/active (see the next line). No PUT, PATCH or DELETE ever reached the server.
    Not kept, said plainly: those 16 POST /api/v1/broadcasts/active went through although the brief allows only sign-in and sign-out. It is the top bar's own request, sent by the app itself as soon as the shell is drawn (no click triggers it), and it only reads: one SELECT of the active broadcast (app/Http/Controllers/Api/V1/SystemController.php:403). Six came during the first minutes while the guard was being set up and proven (two of them are the deliberate no-guard control of step 0); ten came later from sign-in and shell checks that were opened without the guard by mistake. The guard was then put on every context and the sign-in / sign-out checks were taken again: only the sign-in and the sign-out were forwarded.
- Database, read-only fingerprint (SELECT COUNT(*) + CHECKSUM TABLE on every table; frontend/e2e/audit/tools/db-fingerprint.php): before 27 Nov 19:22, after 28 Nov 03:38 — 39 tables, 4,910 rows; 38 tables identical in row count and checksum. Changed: users — same row count (16 → 16); no user row carries a time stamp after the first fingerprint (tools/db-users-check.php), so no row was created, deleted or saved through the model; Laravel rotates a user's "remember me" token on sign-out and saves it without touching updated_at (Illuminate\Auth\EloquentUserProvider::updateRememberToken), and the audit signed out twice. That is the explanation consistent with every measurement; the column itself cannot be shown from the fingerprints. If the audit account is kept signed in with "remember me" in a browser, that sign-in has to be renewed.
- Scripts (all new, under frontend/e2e/audit/): playwright.config.ts; p0-guard.audit.ts (the guard proof); p1-ready.audit.ts (first open, 8 viewpoints); p2-states.audit.ts (every other state); p3-shell.audit.ts (shell, sign-in / sign-out, redirects, error pages); p2b-verify.audit.ts (direct re-measurements: pager, page size and reload, Save on an incomplete form, repeated pager clicks, "expand all", sorting the treasury table); p4-crops.audit.ts (close-ups); p4b-closeup.audit.ts, p4c-label-cause.audit.ts, p4d-text-grid.audit.ts, p4e-fonts-used.audit.ts, p4f-headed.audit.ts (the garbled label); lib/ (guard.ts, runner.ts, measure.ts, runtime.ts, states.ts, clicker.ts, interact.ts, interact-inpage.ts, serverlog.ts, env.ts); tools/ (analyze.mjs, analyze-inter.mjs, analyze-states.mjs, report.mjs, triage-groups.mjs, progress.mjs, logtally.mjs, disturbed.mjs, handoff.mjs, add-manual-label-findings.mjs, add-manual-extra.mjs, db-fingerprint.php, db-users-check.php, focus_pixels.py, crop_zoom.py, header_montage.py, zoom_montage.py, cpu-line.ps1, cpu-sample.ps1, pw-processes.ps1, p2summary.mjs, show.mjs, triage.mjs).
- Screenshots and frame series (frontend/e2e/screenshots/ui-audit/, not tracked by git): shots/ready/<page>__<A–H>.png — whole page at first open, 592 files (74 pages × 8 viewpoints); frames/<page>~<A–H>/ — one frame per picture of the first open (592 series, 8,669 frames); shots/state/<page>~<A|B|F>__<state>.jpg — 839 files (error, empty, no results, filters, page 2, dialog, toast, form); shots/focus/<page>~<A|B>/ — 238 crops of focused controls; shots/findings/<page>~<vp>/ — 502 close-ups of findings; shots/shell/ — 35 (shell, login page, error pages); shots/verify/ and shots/closeup/ — 91 (direct re-measurements, the garbled label, the visible-window check). data/ready|inter|states|shell — the raw measurements of every visit; logs/ — guard-proof.json, server-log-tally.json, db-before.json, db-after.json, cpu-samples.log, the three server logs.

B. COVERAGE — EVERY PAGE, EVERY VIEWPOINT, EVERY STATE
--------------------------------------------------------
Viewpoints: A light 1280 · B dark 1280 · C light 1024 · D dark 1024 · E light 360 · F dark 360 · G zoom 125 % light and dark (taken as G light and H dark). States: 1 first open / loading · 2 ready · 3 no record at all · 4 no results for a filter · 5 some results · 6 page 2 / last page / page size 10-50-100 / every sort both ways · 7 server fails once + Retry · 8 every dialog, dropdown, menu and drawer closed by button / Escape / outside click, every control clicked · 9 forms: empty submit, cancel, unsaved-changes warning, save · 10 hover and keyboard focus · 11 role-limited view.
✓ = done and measured · ✗ <word> = tried and failed (why) · — = skipped because the page has nothing to measure for that state. A ✓ means the state was produced and measured, whether or not it has a finding.

| page | viewpoints A B C D E F G | states 1–11 | findings | result |
|---|---|---|---|---|
| /app/dashboard | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-001, F-012–F-020, F-139–F-148 | full |
| /app/treasury | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✗ timeout 7✓ 8✓ 10✓ 11✓ | F-001–F-003, F-019, F-021–F-031, F-142, F-145 F-146, F-148–F-154 | partial |
| /app/treasury/new | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7— 8✓ 10✓ 11✓ | F-004, F-032 F-033, F-142, F-145 F-146, F-148 | full |
| /app/treasury/transfer | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7— 8✓ 10✓ 11✓ | F-004, F-018 F-019, F-032, F-034–F-037, F-142, F-145 F-146, F-148 | full |
| /app/treasury/1 | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-018 F-019, F-023–F-027, F-032, F-038–F-044, F-142, F-145 F-146, F-148–F-156 | full |
| /app/treasury/1/edit | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-032 F-033, F-142, F-145 F-146, F-148 | full |
| /app/custodies | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-005–F-007, F-012, F-018 F-019, F-021, F-023–F-027, F-045–F-049, F-142, F-145 F-146, F-149, F-151–F-157 | full |
| /app/custodies/new | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7— 8✓ 10✓ 11✓ | F-004, F-032, F-034, F-037, F-050–F-053, F-142, F-145 F-146, F-148 | full |
| /app/custodies/mine | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-001, F-012, F-019, F-023–F-027, F-032, F-054, F-142, F-145 F-146, F-149, F-151 F-152, F-158 | full |
| /app/custodies/mine/movements | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5— 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-019, F-023–F-027, F-032, F-142, F-145 F-146, F-149, F-151 F-152, F-155, F-158 | full |
| /app/custodies/movements | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-007, F-018 F-019, F-023–F-027, F-030, F-032, F-055–F-059, F-142, F-145 F-146, F-151–F-156, F-159 | full |
| /app/custodies/return-requests | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-018 F-019, F-023–F-027, F-032, F-048, F-060, F-142, F-145 F-146, F-149, F-151–F-156 | full |
| /app/custodies/tracking | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-012, F-019, F-022–F-027, F-032, F-059, F-061–F-063, F-142, F-145 F-146, F-149, F-151–F-156, F-160 | full |
| /app/custodies/1 | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-006, F-012, F-018 F-019, F-023–F-027, F-030, F-043, F-064–F-069, F-141 F-142, F-145 F-146, F-149–F-154, F-156 | full |
| /app/custodies/1/edit | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-032, F-052, F-142, F-145 F-146, F-148 | full |
| /app/transfers | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4— 5— 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-012, F-070, F-141 F-142, F-145 F-146 | full |
| /app/transfers/new | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-001, F-018 F-019, F-032, F-034, F-036 F-037, F-052, F-070 F-071, F-142, F-145 F-146 | full |
| /app/transfers/1 | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6✗ timeout 7✓ 8✓ 10✓ 11✓ | F-001, F-032, F-070, F-142, F-145 F-146, F-151, F-159 | partial |
| /app/expenses | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-007, F-012, F-018 F-019, F-021, F-023–F-027, F-047 F-048, F-059, F-061–F-063, F-072–F-074, F-141 F-142, F-145 F-146, F-149, F-151–F-154, F-156, F-161 | full |
| /app/expenses/new | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-001, F-004, F-018 F-019, F-032, F-034, F-036, F-053, F-071, F-075–F-082, F-142, F-144–F-146, F-148, F-162–F-164 | full |
| /app/expenses/mine | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-001, F-012, F-032, F-061–F-063, F-142, F-145 F-146, F-151, F-165 | full |
| /app/expenses/1 | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6✓ 7✓ 8✓ 10✓ 11✓ | F-032, F-043, F-061–F-063, F-083–F-089, F-142, F-145 F-146, F-148, F-150 F-151 | full |
| /app/expenses/1/edit | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-001, F-008, F-018 F-019, F-032, F-034, F-053, F-075–F-082, F-142, F-144–F-146, F-148, F-150 F-151, F-162, F-166 F-167 | full |
| /app/expenses/edit-requests | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-018 F-019, F-023–F-027, F-032, F-059, F-142, F-145 F-146, F-149, F-151–F-154, F-156, F-168 | full |
| /app/expenses/edit-requests/1 | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5— 6— 7✓ 8✓ 10✓ 11✓ | F-006, F-018 F-019, F-023–F-027, F-030, F-032, F-090, F-142, F-145 F-146, F-149, F-151 | full |
| /app/expenses/1/edit-request | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-008, F-018 F-019, F-032, F-034, F-037, F-052 F-053, F-077 F-078, F-082, F-091–F-094, F-142, F-144–F-146, F-148, F-150 F-151, F-162, F-166 F-167 | full |
| /app/directions | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-009, F-012, F-018 F-019, F-023–F-027, F-032, F-048, F-059, F-061–F-063, F-074, F-095–F-097, F-142, F-145 F-146, F-148 F-149, F-151–F-154, F-156, F-168 | full |
| /app/reports/agents-balance | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✗ no sample row 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-018 F-019, F-023–F-027, F-032, F-059, F-098, F-142, F-145 F-146, F-149, F-151–F-154, F-156, F-168 | partial |
| /app/reports/case-expenses | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-001, F-032, F-142, F-145 F-146, F-151 | full |
| /app/reports/directions | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001 F-002, F-018 F-019, F-023–F-027, F-032, F-048, F-053, F-075 F-076, F-097, F-142, F-145 F-146, F-149, F-151–F-154, F-156, F-168 F-169 | full |
| /app/reports/governorates | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5— 6✓ 7✓ 8✓ 10✓ 11✓ | F-001 F-002, F-018 F-019, F-023–F-027, F-032, F-053, F-075 F-076, F-142, F-145 F-146, F-149, F-151–F-154, F-156, F-168 | full |
| /app/reports/items | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-018 F-019, F-023–F-027, F-032, F-053, F-059, F-076, F-142, F-145 F-146, F-149, F-151–F-154, F-156, F-168 F-169 | full |
| /app/reports/reconciliation | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✗ no sample row 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-018 F-019, F-023–F-027, F-032, F-048, F-059, F-098, F-142, F-145 F-146, F-149, F-151–F-154, F-156, F-161, F-168 | partial |
| /app/reports/researchers | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✗ no sample row 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-018 F-019, F-023–F-027, F-032, F-059, F-098–F-102, F-142, F-145 F-146, F-149–F-154, F-156, F-168 | partial |
| /app/social-cases | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✗ no sample row 6✗ timeout 7✓ 8✓ 10✓ 11✓ | F-001, F-012, F-018 F-019, F-023–F-027, F-032, F-047, F-142, F-145 F-146, F-149, F-151–F-154, F-156, F-170–F-172 | partial |
| /app/social-cases/new | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7— 8✓ 10✓ 11✓ | F-004, F-018 F-019, F-032–F-034, F-091, F-142, F-145 F-146, F-148, F-150, F-173 | full |
| /app/social-cases/mine | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-001, F-012, F-032, F-142, F-145 F-146, F-151, F-165 | full |
| /app/social-cases/1 | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4— 5— 6✓ 7✓ 8✓ 10✓ 11✓ | F-012, F-019, F-023–F-027, F-032, F-043, F-061–F-063, F-068, F-083 F-084, F-086–F-089, F-103–F-106, F-142, F-145 F-146, F-149, F-151 F-152, F-155, F-158 | full |
| /app/social-cases/1/edit | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-010, F-018 F-019, F-032–F-034, F-091, F-142, F-145 F-146, F-148, F-173 | full |
| /app/hr | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-001, F-032, F-107, F-142, F-144–F-146, F-151 | full |
| /app/hr/employees | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-018 F-019, F-023–F-027, F-032, F-107, F-142, F-144–F-146, F-148 F-149, F-152–F-156 | full |
| /app/hr/employees/new | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7— 8✓ 10✓ 11✓ | F-004, F-018 F-019, F-032–F-034, F-053, F-142, F-145 F-146, F-148 | full |
| /app/hr/employees/1/edit | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-018 F-019, F-032–F-034, F-053, F-142, F-145 F-146, F-148 | full |
| /app/hr/employees/1/salaries | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-018 F-019, F-023–F-027, F-032, F-057, F-107, F-142, F-144–F-146, F-149, F-152–F-154, F-156 | full |
| /app/hr/attendance | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-012, F-018 F-019, F-023–F-027, F-032, F-061–F-063, F-107 F-108, F-142, F-144–F-146, F-148 F-149, F-151–F-156 | full |
| /app/hr/kpi | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-012, F-018 F-019, F-023–F-027, F-032, F-061–F-063, F-107, F-141 F-142, F-144–F-146, F-148–F-150, F-152–F-156 | full |
| /app/hr/salaries | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-012, F-018 F-019, F-023–F-027, F-032, F-061–F-063, F-107 F-108, F-142, F-144–F-146, F-148 F-149, F-151–F-156, F-168 | full |
| /app/hr/salaries/1 | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-032, F-142, F-145 F-146, F-159, F-174 F-175 | full |
| /app/hr/salaries/1/edit | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-018 F-019, F-032, F-034, F-052, F-142, F-145 F-146, F-148 | full |
| /app/hr/salary-history | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-018 F-019, F-023–F-027, F-032, F-047, F-107, F-142, F-144–F-146, F-149, F-151–F-154, F-156 | full |
| /app/procurement/purchase | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-012, F-019, F-022–F-027, F-030, F-032, F-061–F-063, F-089, F-109, F-142, F-145 F-146, F-148 F-149, F-151–F-156, F-176 | full |
| /app/procurement/purchase/new | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-001, F-004, F-018 F-019, F-032–F-034, F-053, F-091, F-142, F-144–F-146, F-148 | full |
| /app/procurement/purchase/1 | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-032, F-043, F-061–F-063, F-068, F-086–F-089, F-103–F-106, F-110 F-111, F-142, F-145 F-146, F-148, F-159, F-174 F-175 | full |
| /app/procurement/maintenance | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5— 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-012, F-019, F-022–F-027, F-032, F-061–F-063, F-089, F-109, F-142, F-145 F-146, F-149, F-151–F-156 | full |
| /app/procurement/maintenance/new | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7— 8✓ 10✓ 11✓ | F-004, F-018 F-019, F-032–F-034, F-142, F-144–F-146, F-148, F-150 | full |
| /app/procurement/maintenance/1 | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-032, F-043, F-061–F-063, F-086–F-089, F-103, F-106, F-111, F-142, F-145 F-146, F-174 F-175 | full |
| /app/procurement/suppliers | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-012, F-019, F-023–F-027, F-032, F-057, F-061–F-063, F-089, F-109, F-142, F-145 F-146, F-148 F-149, F-152–F-156, F-168 | full |
| /app/tasks | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-019, F-022–F-027, F-030, F-142, F-145 F-146, F-149, F-151–F-154, F-156 | full |
| /app/tasks/new | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7— 8✓ 10✓ 11✓ | F-004, F-018 F-019, F-032–F-034, F-037, F-053, F-142, F-145 F-146, F-148 | full |
| /app/tasks/1 | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-035, F-037, F-043, F-061–F-063, F-086–F-089, F-141 F-142, F-145 F-146, F-151, F-177 | full |
| /app/chat | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-001, F-061–F-063, F-089, F-109, F-112–F-116, F-141 F-142, F-145 F-146, F-148, F-178–F-180 | full |
| /app/notifications | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4— 5— 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-012, F-018 F-019, F-023–F-027, F-141 F-142, F-145 F-146, F-149, F-151–F-154 | full |
| /app/broadcasts | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-012, F-018 F-019, F-023–F-027, F-032, F-061–F-063, F-089, F-142, F-145 F-146, F-148 F-149, F-152–F-156, F-168 | full |
| /app/activity | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✓ 7✓ 8✓ 10✓ 11✓ | F-001, F-018 F-019, F-023–F-027, F-032, F-056, F-074, F-117 F-118, F-142, F-145 F-146, F-149, F-151–F-156, F-168 | full |
| /app/activity/mine | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-001, F-018 F-019, F-023–F-027, F-032, F-056, F-117 F-118, F-142, F-145 F-146, F-149, F-151–F-155, F-168 | full |
| /app/users | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4✓ 5✓ 6✗ timeout 7✓ 8✓ 10✓ 11✓ | F-001, F-019, F-022–F-027, F-032, F-048, F-142, F-145 F-146, F-149, F-151–F-154, F-156 | partial |
| /app/users/new | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7— 8✓ 10✓ 11✓ | F-004, F-018 F-019, F-032–F-034, F-037, F-142, F-145 F-146, F-148 | full |
| /app/users/1 | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-018 F-019, F-032, F-036, F-142, F-145 F-146, F-148, F-150 | full |
| /app/users/1/edit | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-010, F-018 F-019, F-032–F-034, F-037, F-142, F-145 F-146, F-148 | full |
| /app/settings | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-033, F-141 F-142, F-145 F-146, F-148 | full |
| /app/profile | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7— 8✓ 10✓ 11✓ | F-011, F-018 F-019, F-032–F-034, F-142, F-144–F-146, F-148, F-181 F-182 | full |
| /app/forbidden | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7— 8— 10✓ (theme —) 11✓ | F-145, F-183 | full |
| /app/not-found | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3— 4— 5— 6— 7— 8— 10✓ (theme —) 11✓ | F-145, F-183 | full |
| /app/reports (not in the brief's list; found in reports.routes.ts, the sidebar's «التقارير» opens it) | ✓✓✓✓✓✓✓ | 1✓ 2✓ 3✓ 4— 5— 6— 7✓ 8✓ 10✓ 11✓ | F-001, F-013, F-018 F-019, F-023–F-027, F-032, F-043, F-119–F-127, F-140, F-142, F-145 F-146, F-149, F-151–F-155, F-168 F-169, F-184 F-185 | full |
| /app/login (sign-in page, not signed in) | A✓ B✓ C— D— E✓ F✓ G— | 2✓ 9✓ (empty submit, wrong password) | F-128 F-129 F-187 | partial — 1024 wide and zoom 125 % not taken |
| shell — sidebar (links, accordion, collapsed state, phone drawer) | A✓ B— C✓ D— E✓ F✓ G— | 2✓ 10✓ (Tab through the links; Escape on the phone drawer) | F-131 F-132 | partial — dark 1280, 1024 dark and zoom not taken |
| shell — top bar (crumbs on 37 pages, command palette, bell, user menu, theme toggle) | A✓ B✓ C✓ D— E✓ F✓ G— | 2✓ 10✓ | F-133 | partial — 1024 dark and zoom not taken |
| sign-in / sign-out / «not signed in» redirect / returnUrl | A✓ (wrong password also B, E, F) | sign-in ✓ · sign-out ✓ · 401 → /app/login ✓ · signed-in user on /app/login ✓ · returnUrl ✓ | F-128 F-129 F-187 | partial — one viewport (1280) except the wrong-password check |
| error pages /app/forbidden (403) and /app/not-found (404) | all 8 ✓ (rows 72 and 73 above) and again through a 403 / 404 answer | 2✓ · reached through the API's 403 and 404 ✓ | see rows 72 and 73 | full |
| shell — console, sidebar name, cross-page naming | — | — | F-130 F-186 | — |

Totals: 74 route pages — fully audited 67 (every applicable state measured in all 8 viewpoints), partially audited 7 (listed under F), not audited 0. Shell items and the sign-in page: partially audited as marked.

C. FINDINGS — EVERY ONE OF THEM
-----------------------------
One block per defect: "pages" lists every page where it was seen. 188 findings in this section; the report file counts the same defects per page (1123 page-findings), all in docs/audits/ui-audit-findings.json under the "report ids" named in each block. States were produced from the test side of the guard; "Sign in" means a fresh sign-in with the audit account.

[F-001] P1 — When the server fails the page shows no error state and no Retry — only a toast
pages: /app/dashboard, /app/treasury, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/transfers, /app/transfers/new, /app/transfers/1, /app/expenses, /app/expenses/new, /app/expenses/mine, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/1/edit-request, /app/reports/agents-balance, /app/reports/case-expenses, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/mine, /app/hr, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/purchase/new, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/chat, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
where: light / 1280 / 100 % / 7 (server fails once + Retry)
element: the content area of the page (the list, the cards or the charts that the failed request feeds): no error message and no Retry button
wrong: GET /dashboard, /dashboard/performance, /dashboard/activity answered 500. Error states on the page: 0. Retry button: none. Toasts: none. The user cannot recover without r [/app/dashboard] | GET /treasury, /dashboard/money-flow answered 500. Error states on the page: 0. Retry button: none. Toasts: «حدث خطأ في الخادم ولم يكتمل الطلب. حاول مرة أخرى» «حدث خطأ في [/app/treasury] | GET /custodies answered 500. Error states on the page: 0. Retry button: none. Toasts: none. The user cannot recover without reloading the address bar. [/app/custodies] | … 42 more pages with the same defect, worded per page in ui-audit-findings.json
expected: an error state, and Retry brings the content back   actual: the same on every page: error states on the page 0, Retry button none
steps: 1. Sign in with the audit account. 2. Open /app/dashboard (then the other pages listed). 3. Make the page's data requests answer 500 once (the audit answered them from the test side; a proxy or a stopped API does the same). 4. Look for an error message and a Retry button; wait 5 s for the toast.
how often: every time it was produced (45 measurements on 45 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/dashboard~A__*.jpg · shots/state/treasury~A__*.jpg}  (the same pattern for 43 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (45 pages); not seen on the others
note: the same defect was taken again in dark 1280 and dark 360 (phone): same result; report ids: dashboard/U001, treasury/U001, custodies/U004, … (45 in ui-audit-findings.json)

[F-002] P1 — The filters panel does not work as it announces
pages: /app/treasury, /app/reports/directions, /app/reports/governorates
where: light / 1280 / 100 % / 4 / 6 (filters)
element: the filters panel that opens from «عوامل التصفية» above the list
wrong: the panel leaves the window (571.33×130.58 at x 428.67, y 751.33) [/app/treasury] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: panel inside the window; Apply shows the rows and the pager counts them; Clear restores   actual: /app/treasury: 571.33×130.58 px at x 428.67, y 751.33; /app/reports/directions: 736×363.33 px at x 263.92, y 809.14; /app/reports/governorates: 736×358.23 px at x 264, y 498.39
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Open the filters panel. 4. Choose an option and press Apply. 5. Compare the rows with the pager text; press Clear.
how often: every time it was produced (3 measurements on 3 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/treasury~A__*.jpg · shots/state/reports~directions~A__*.jpg}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: the same defect was taken again in dark 1280 and dark 360 (phone): same result; report ids: treasury/U006, reports/directions/U001, reports/governorates/U007; /app/treasury: starts at y 751.33 px, 130.58 px high, so its bottom is at 881.91 px in an 800 px window — 81.91 px of it below the window; /app/reports/directions: starts at y 809.14 px, 363.33 px high, so its bottom is at 1172.47 px in an 800 px window — entirely below the window; /app/reports/governorates: starts at y 498.39 px, 358.23 px high, so its bottom is at 856.62 px in an 800 px window — 56.62 px of it below the window

[F-003] P1 — Sorting the table by «عدد الحركات» fails with a server error; the header still says "ascending"
pages: /app/treasury
where: light / 1280 / 100 % / 6 (sorts)
element: the column header «عدد الحركات» of the table view (opened with «عرض كجدول»)
wrong: Re-measured directly in the table view (data/verify/sort~treasury.json): the header «عدد الحركات» sends GET /treasury?…&sort=transactions_count and the server answers 500
expected: page 2 / last page / page size / sorts bring the rows the pager announces   actual: the same on every page: measured values {"sort": "transactions_count", "status": 500, "rows_before": 3, "rows_after": 3}
steps: 1. Sign in with the audit account. 2. Open /app/treasury. 3. Switch to the table view («عرض كجدول»). 4. Click the column header «عدد الحركات». 5. Watch the network tab and the toast.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{data/verify/sort~treasury.json}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: treasury/M026

[F-004] P1 — Submitting the empty form gives no feedback
pages: /app/treasury/new, /app/treasury/transfer, /app/custodies/new, /app/expenses/new, /app/social-cases/new, /app/hr/employees/new, /app/procurement/purchase/new, /app/procurement/maintenance/new, /app/tasks/new, /app/users/new
where: light / 1280 / 100 % / 9 (form: empty submit)
element: the form's submit button («حفظ», «إرسال الطلب», «تحويل الأموال», «حفظ المصروف» … on the pages listed)
wrong: the empty submit shows nothing: 1 control is invalid, 2 still untouched, no field error, no toast, no request [/app/treasury/new] | the empty submit shows nothing: 4 controls are invalid, 4 still untouched, no field error, no toast, no request; the same after typing into "ملاحظات التحويل *(هذا الحقل م [/app/treasury/transfer] | … 8 more pages with the same defect, worded per page in ui-audit-findings.json
expected: field errors on an invalid submit; a warning before leaving with unsaved changes   actual: /app/treasury/new: 1 invalid control(s), 2 untouched; no message; /app/treasury/transfer: 4 invalid control(s), 4 untouched; no message; /app/custodies/new: 1 invalid control(s), 3 untouched; no message; /app/expenses/new: 3 invalid control(s), 11 untouched; no message; /app/social-cases/new: 16 invalid control(s), 24 untouched; no message; … 5 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury/new (then the other pages listed). 3. Click the form's submit button («حفظ», «إرسال الطلب», «تحويل الأموال», «حفظ المصروف» … on the pages listed) with nothing filled in. 4. Look for a field error, a message or a toast; watch the network tab.
how often: every time it was produced (10 measurements on 10 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/treasury~new~A__*.jpg · shots/state/treasury~transfer~A__*.jpg}  (the same pattern for 8 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (10 pages); not seen on the others
note: report ids: treasury/new/U001, treasury/transfer/U001, custodies/new/U001, … (10 in ui-audit-findings.json)

[F-005] P1 — Clicking a status chip does nothing: the list stays unfiltered
pages: /app/custodies
where: light / 1280 / 100 % / 6 (status chips)
element: the status chips above the list
wrong: chip "معلقة (2)" says 2; after clicking it the list is still the unfiltered one: 48 in total, pager "إظهار 1 إلى 25 من 48", the same 25 rows on screen as before the click
expected: a chip's number equals the rows it brings   actual: the same on every page: measured values {"count":5}
steps: 1. Sign in with the audit account. 2. Open /app/custodies. 3. Click each status chip in turn. 4. After each click compare the chip's number, the pager total and the rows on screen.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/custodies~A__*.jpg}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/U001; 4 more place(s) with the same defect on this page are listed under the report id

[F-006] P1 — The filters panel does not work as it announces
pages: /app/custodies, /app/custodies/1, /app/expenses/edit-requests/1
where: light / 1280 / 100 % / 4 / 6 (filters)
element: the filters panel that opens from «عوامل التصفية» above the list
wrong: after Apply the pager still says "إظهار 1 إلى 25 من 48" while 0 row(s) are on screen [/app/custodies] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: panel inside the window; Apply shows the rows and the pager counts them; Clear restores   actual: /app/custodies: values in the line above: 1, 25, 48, 0; /app/custodies/1: values in the line above: 1, 5, 5, 1; /app/expenses/edit-requests/1: values in the line above: 1, 6, 6, 0
steps: 1. Sign in with the audit account. 2. Open /app/custodies (then the other pages listed). 3. Open the filters panel. 4. Choose an option and press Apply. 5. Compare the rows with the pager text; press Clear.
how often: every time it was produced (3 measurements on 3 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/custodies~A__*.jpg · shots/state/custodies~1~A__*.jpg}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: custodies/U002, custodies/1/U001, expenses/edit-requests/1/U001

[F-007] P1 — The pager changes but the table does not load the rows it announces
pages: /app/custodies, /app/custodies/movements, /app/expenses
where: light / 1280 / 100 % / 6 (page 2 / last page / page size)
element: the pager: its page buttons, the last-page button and the rows-per-page select
wrong: page 2: pager "إظهار 26 إلى 48 من 48" (=23 rows) but 25 rows on screen [/app/custodies] | page 2 shows page 1's rows (first row "12/11/2026 10:28 PM" on both) — the pager label changes, the table does not [/app/custodies/movements] | page 2 shows page 1's rows (first row "" on both) — the pager label changes, the table does not [/app/expenses]
expected: page 2 / last page / page size / sorts bring the rows the pager announces   actual: /app/custodies: measured values {"page2":25,"should":23}; /app/custodies/movements: measured values {"page2":25,"should":25}; /app/expenses: measured values {"page2":25,"should":25}
steps: 1. Sign in with the audit account. 2. Open /app/custodies (then the other pages listed). 3. Click page 2, then the last page, then choose 50 and 100 rows per page. 4. After each click compare the pager text, the rows on screen and the request in the network tab.
how often: every time it was produced (3 measurements on 3 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/custodies~A__*.jpg · shots/state/custodies~movements~A__*.jpg}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: custodies/U003, custodies/movements/U001, expenses/U001

[F-008] P1 — A control does nothing when it is clicked
pages: /app/expenses/1/edit, /app/expenses/1/edit-request
where: light / 1280 / 100 % / 8 (every control clicked; dialogs, menus, dropdowns)
element: button «إزالة» (p-button.p-button-danger)
wrong: button.p-button.p-button-danger[21] "إزالة" [/app/expenses/1/edit] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: every control does something visible when clicked   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/1/edit (then the other pages listed). 3. Click button «إزالة» (p-button.p-button-danger) once. 4. Watch the page, the network tab and the toasts.
how often: every time it was produced (2 measurements on 2 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~1~edit~A/U001.png · shots/findings/expenses~1~edit-request~A/U001.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: expenses/1/edit/U001, expenses/1/edit-request/U001

[F-009] P1 — A control does nothing when it is clicked
pages: /app/directions
where: light / 1280 / 100 % / 8 (every control clicked; dialogs, menus, dropdowns)
element: button «توسيع الكل» (p-button.p-button-sm)
wrong: button.p-button.p-button-sm[5] "توسيع الكل"
expected: every control does something visible when clicked   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/directions. 3. Click button «توسيع الكل» (p-button.p-button-sm) once. 4. Watch the page, the network tab and the toasts.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/findings/directions~A/U001.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: directions/U001

[F-010] P1 — Save does nothing on the form as the record loads it, and says nothing
pages: /app/social-cases/1/edit, /app/users/1/edit
where: light / 1280 / 100 % / 9 (form: save)
element: the Save button («تحديث البيانات», «حفظ», «تحديث كلمة المرور»)
wrong: the edit form opens with 11 of 24 controls invalid; "تحديث البيانات" sends no request and shows no field error and no toast — the same after typing into "العنوان *(هذا ال [/app/social-cases/1/edit] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: field errors on an invalid submit; a warning before leaving with unsaved changes   actual: /app/social-cases/1/edit: values in the line above: 11, 24, 1; /app/users/1/edit: values in the line above: 1, 6, 1
steps: 1. Sign in with the audit account. 2. Open /app/social-cases/1/edit (then the other pages listed). 3. Leave the required fields as they are (fill one field only). 4. Click the Save button («تحديث البيانات», «حفظ», «تحديث كلمة المرور»). 5. Look for a field error, a message or a toast; watch the network tab.
how often: every time it was produced (2 measurements on 2 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/social-cases~1~edit~A__*.jpg · shots/state/users~1~edit~A__*.jpg}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: social-cases/1/edit/U001, users/1/edit/U001

[F-011] P1 — Save does nothing on a form that is not valid yet, and says nothing
pages: /app/profile
where: light / 1280 / 100 % / 9 (form: save)
element: the form's submit button («حفظ», «إرسال الطلب», «تحويل الأموال», «حفظ المصروف» … on the pages listed)
wrong: button.p-button[8] "تحديث كلمة المرور" clicked with the form not complete: no change, no request, no message
expected: field errors on an invalid submit; a warning before leaving with unsaved changes   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/profile. 3. Leave the required fields as they are (fill one field only). 4. Click the form's submit button («حفظ», «إرسال الطلب», «تحويل الأموال», «حفظ المصروف» … on the pages listed). 5. Look for a field error, a message or a toast; watch the network tab.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/profile~A__*.jpg}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: profile/U001; 1 more place(s) with the same defect on this page are listed under the report id

[F-012] P2 — The primary action's label is drawn with its letters on top of each other — unreadable at 100% scale
pages: /app/dashboard, /app/custodies, /app/custodies/mine, /app/custodies/tracking, /app/custodies/1, /app/transfers, /app/expenses, /app/expenses/mine, /app/directions, /app/social-cases, /app/social-cases/mine, /app/social-cases/1, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/notifications, /app/broadcasts
where: light + dark / 1280, 360 / 100 % / 2 (ready)
element: the dark primary button at the start end of the page header (its label)
wrong: «إنشاء عهدة جديدة» in the dark button at the start end of the page header: the words overlap and the label cannot be read. The labels: /app/dashboard «إنشاء عهدة جديدة», /app/custodies «إنشاء عهدة لمستخدم», /app/custodies/mine «طلب عهدة جديدة», /app/custodies/tracking «إنشاء عهدة جديدة», /app/custodies/1 «طلب عهدة جديدة», /app/transfers «طلب تحويل جديد», /app/expenses «تسجيل مصروف جديد», /app/expenses/mine «مصروف جديد», /app/directions «إضافة مستوى أول», /app/social-cases «إضافة حالة اجتماعية جديدة», /app/social-cases/mine «إنشاء حالة جديدة», /app/social-cases/1 «حذف», /app/hr/attendance «إضافة السجل», /app/hr/kpi «إضافة المؤشر», /app/hr/salaries «حساب المرتبات», /app/procurement/purchase «طلب شراء جديد», /app/procurement/maintenance «إبلاغ عن مشكلة», /app/procurement/suppliers «إضافة مورد», /app/notifications «تعليم الكل كمقروء», /app/broadcasts «إرسال رسالة عاجلة»
expected: the label is readable at 100 % scale, as it is at 200 % and 400 %   actual: the label's layout box is right (its width equals what the browser measures for the text); the browser paints it with the same web font, weight and size as labels that render cleanly; garbled at 100 %, in the headless and in a visible Edge window; clean at 200 % and 400 % device scale and on a plain page with the same font file
steps: 1. Sign in with the audit account. 2. Open /app/dashboard (then the other pages listed). 3. Look at the label of the dark button at the top left of the page. 4. Set the device scale to 200 % (devtools → device emulation) and look again: the label is clean there.
how often: every time it was produced (20 measurements on 20 pages; viewpoints A B E)
evidence: e2e/screenshots/ui-audit/{shots/verify/header-montage-A-1.png · shots/verify/header-montage-A-2.png}  (the same pattern for 2 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (20 pages); not seen on the others
note: report ids: dashboard/M003, custodies/M004, custodies/mine/M005, … (20 in ui-audit-findings.json); confirmed again by eye in a visible Edge window on /app/custodies and /app/expenses (shots/verify/headed~…), and clean at 200 % and 400 % device scale; the trigger was not found; the label's layout box is right and the browser names the same web font, weight and size as for labels that render cleanly; the sidebar's active item is drawn the same way (its own finding below)

[F-013] P2 — Text is cut off: ellipsized to less than 60% of what it needs
pages: /app/dashboard, /app/reports
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: span «إنشاء عهدة جديدة»
wrong: span "إنشاء عهدة جديدة" 40.66px wide, needs 101px [/app/dashboard] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: nothing cut off; 0 px of sideways scroll   actual: /app/dashboard: 40.66 px wide, the text needs 101 px (40 %); /app/reports: 28.22 px wide, the text needs 193 px (15 %)
steps: 1. Sign in with the audit account. 2. Open /app/dashboard (then the other pages listed). 3. Measure the box of span «إنشاء عهدة جديدة» and the width its text needs (scrollWidth).
how often: every time it was produced (15 measurements on 2 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/dashboard~C/U002.png · shots/findings/reports~A/U002.png}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: dashboard/U002, reports/U002, reports/U003

[F-014] P2 — Padding is not the same in every card of one kind, or not the same on its four sides
pages: /app/dashboard
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: section.bento__widget: 7 cards, paddings 0,0,0,0 | 16,16,16,16
wrong: section.bento__widget: 7 cards, paddings 0,0,0,0 | 16,16,16,16
expected: one padding on a card's four sides and for one card kind   actual: the same on every page: measured values {"kinds":1}
steps: 1. Sign in with the audit account. 2. Open /app/dashboard. 3. Measure the padding on the four sides of each card of one kind.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/dashboard~A/U003.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: dashboard/U003

[F-015] P2 — A number or Latin code does not read left-to-right inside Arabic text (outside tables)
pages: /app/dashboard
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: span «تصدير expenses بصيغة xlsx (176 صف)» (dash-activity__text)
wrong: span.dash-activity__text "تصدير expenses بصيغة xlsx (176 صف)" → xlsx (176
expected: numbers and Latin codes read left-to-right inside Arabic   actual: the same on every page: measured values {"count":8}
steps: 1. Sign in with the audit account. 2. Open /app/dashboard. 3. Read span «تصدير expenses بصيغة xlsx (176 صف)» (dash-activity__text) as rendered (direction and isolation of the number or Latin code).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/dashboard~A/U004.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: dashboard/U004; 7 more place(s) with the same defect on this page are listed under the report id

[F-016] P2 — After switching to the dark theme without a reload, surfaces stay painted in the other theme's colours
pages: /app/dashboard
where: light / 1280 / 100 % / theme switch (top-bar toggle)
element: span.dash-rank__fill rgb(94,198,186) luminance 0.46 298.53×8
wrong: span.dash-rank__fill rgb(94,198,186) luminance 0.46 298.53×8
expected: every surface in the theme's colours   actual: the same on every page: measured values {"surfaces":2}
steps: 1. Sign in with the audit account. 2. Open /app/dashboard. 3. Switch the theme with the top-bar toggle. 4. Measure again in the new theme.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/ready/dashboard__A.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: dashboard/U006; 1 more place(s) with the same defect on this page are listed under the report id

[F-017] P2 — Surfaces painted in light colours inside the dark theme
pages: /app/dashboard
where: dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: span.dash-rank__fill ×3 paints rgb(94, 198, 186) luminance 0.46 298.53×8
wrong: span.dash-rank__fill ×3 paints rgb(94, 198, 186) luminance 0.46 298.53×8
expected: every surface in the theme's colours   actual: the same on every page: measured values {"surfaces":7}
steps: 1. Sign in with the audit account. 2. Open /app/dashboard. 3. Switch to the dark theme. 4. Look for surfaces still painted in light colours.
how often: every time it was produced (1 measurement on 1 page; viewpoints B D F H)
evidence: e2e/screenshots/ui-audit/{shots/findings/dashboard~B/U005.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: dashboard/U005; 6 more place(s) with the same defect on this page are listed under the report id

[F-018] P2 — A label's contrast is under 4.5:1 while the pointer is on it
pages: /app/dashboard, /app/treasury/transfer, /app/treasury/1, /app/custodies, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/1, /app/transfers/new, /app/expenses, /app/expenses/new, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/expenses/1/edit-request, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/new, /app/social-cases/1/edit, /app/hr/employees, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salaries/1/edit, /app/hr/salary-history, /app/procurement/purchase/new, /app/procurement/maintenance/new, /app/tasks/new, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users/new, /app/users/1, /app/users/1/edit, /app/profile, /app/reports
where: dark / 1280 / 100 % / 10 (pointer on the control)
element: the label «dropdown trigger» of div.p-select-dropdown
wrong: 3.1:1 "dropdown trigger" div.p-select-dropdown[27] (rest 3.1:1; fg rgb(110,101,94) on rgb(26,24,21)) [/app/dashboard] | … 44 more pages with the same defect, worded per page in ui-audit-findings.json
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 3.1:1 with the pointer on it (rgb(110,101,94) on rgb(26,24,21)); 3.1:1 at rest
steps: 1. Sign in with the audit account. 2. Open /app/dashboard (then the other pages listed). 3. Put the pointer on the label «dropdown trigger» of div.p-select-dropdown. 4. Measure the label's contrast while the pointer is on it.
how often: every time it was produced (69 measurements on 45 pages; viewpoints B)
evidence: e2e/screenshots/ui-audit/{shots/findings/dashboard~B/U007.png · shots/findings/treasury~transfer~B/U004.png}  (the same pattern for 43 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (45 pages); not seen on the others
note: report ids: dashboard/U007, treasury/transfer/U004, treasury/1/U008, … (45 in ui-audit-findings.json)

[F-019] P2 — English text in the interface
pages: /app/dashboard, /app/treasury, /app/treasury/transfer, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/transfers/new, /app/expenses, /app/expenses/new, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/expenses/1/edit-request, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/new, /app/social-cases/1, /app/social-cases/1/edit, /app/hr/employees, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salaries/1/edit, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/purchase/new, /app/procurement/maintenance, /app/procurement/maintenance/new, /app/procurement/suppliers, /app/tasks, /app/tasks/new, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/users/new, /app/users/1, /app/users/1/edit, /app/profile, /app/reports
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: aria-label «dropdown trigger» on div.p-select-dropdown
wrong: "dropdown trigger" (English aria-label, attr, div.p-select-dropdown[27]) [/app/dashboard] | … 54 more pages with the same defect, worded per page in ui-audit-findings.json
expected: Arabic only; no English text or raw code   actual: /app/dashboard: measured values {"count":2}; /app/treasury: measured values {"count":14}; /app/treasury/transfer: measured values {"count":4}; /app/treasury/1: measured values {"count":14}; /app/custodies: measured values {"count":12}; … 50 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/dashboard (then the other pages listed). 3. Look for English or raw text in aria-label «dropdown trigger» on div.p-select-dropdown (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (123 measurements on 55 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/dashboard__A.png · shots/ready/treasury__A.png}  (the same pattern for 53 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (55 pages); not seen on the others
note: report ids: dashboard/U008, treasury/U004, treasury/transfer/U006, … (55 in ui-audit-findings.json)

[F-020] P2 — Two labels run together at the foot of the "الصرف حسب التوجيه" card: "عرض الكل (3) —– الجدول الكامل"
pages: /app/dashboard
where: light + dark / 1280, 1024, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: the sidebar item, the breadcrumb and the page title
wrong: The card's footer holds the "view all (3)" link and the "full table" label with no gap and a stray dash between them; read as one sentence it is nonsense. Seen in the who
expected: one concept, one name   actual: the same on every page: measured values {"gap_px": 0}
steps: 1. Sign in with the audit account. 2. Open /app/dashboard. 3. Compare the words used for one concept in the chip and in the row.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/dash-donut-bottom.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: dashboard/M001

[F-021] P2 — Controls of one kind are not one size: icon button "إجراءات إضافية"
pages: /app/treasury, /app/custodies, /app/expenses
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: icon button "إجراءات إضافية"
wrong: widths 38 / 40, heights 30 / 40 [/app/treasury] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: one kind of control, one size (small button 30 px / 12 px; 1 px)   actual: the same on every page: heights 30/40 px
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Measure the boxes of the controls of one kind (icon button "إجراءات إضافية").
how often: every time it was produced (3 measurements on 3 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/treasury~A/U002.png · shots/findings/custodies~A/U008.png}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: treasury/U002, custodies/U008, expenses/U004

[F-022] P2 — A label's contrast is under 4.5:1 while the pointer is on it
pages: /app/treasury, /app/custodies/tracking, /app/procurement/purchase, /app/procurement/maintenance, /app/tasks, /app/users
where: light + dark / 1280 / 100 % / 10 (pointer on the control)
element: the label «عرض» of a.row-actions__btn.row-actions__btn--info
wrong: 3.4:1 "عرض" a.row-actions__btn.row-actions__btn--info[44] (rest 5.7:1; fg rgb(59,130,246) on rgb(239,246,255)) [/app/treasury] | … 5 more pages with the same defect, worded per page in ui-audit-findings.json
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 3.4:1 with the pointer on it (rgb(59,130,246) on rgb(239,246,255)); 5.7:1 at rest
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Put the pointer on the label «عرض» of a.row-actions__btn.row-actions__btn--info. 4. Measure the label's contrast while the pointer is on it.
how often: every time it was produced (16 measurements on 6 pages; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/treasury~A/U003.png · shots/findings/custodies~tracking~A/U004.png}  (the same pattern for 4 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (6 pages); not seen on the others
note: report ids: treasury/U003, custodies/tracking/U004, procurement/purchase/U004, … (6 in ui-audit-findings.json)

[F-023] P2 — English text in the interface
pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/1, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready); 10 (keyboard focus)
element: aria-label «First Page» on button.p-paginator-first
wrong: "First Page" (English aria-label, attr, button.p-disabled.p-paginator-first[57]) [/app/treasury] | … 36 more pages with the same defect, worded per page in ui-audit-findings.json
expected: Arabic only; no English text or raw code   actual: /app/treasury: measured values {"count":14}; /app/treasury/1: measured values {"count":14}; /app/custodies: measured values {"count":12}; /app/custodies/mine: measured values {"count":12}; /app/custodies/mine/movements: measured values {"count":12}; … 32 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Look for English or raw text in aria-label «First Page» on button.p-paginator-first (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (106 measurements on 37 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/treasury__A.png · shots/findings/treasury~A/U007.png}  (the same pattern for 71 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (37 pages); not seen on the others
note: report ids: treasury/U004, treasury/U007, treasury/1/U010, … (73 in ui-audit-findings.json)

[F-024] P2 — English text in the interface
pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/1, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: aria-label «Previous Page» on button.p-paginator-prev
wrong: "Previous Page" (English aria-label, attr, button.p-disabled.p-paginator-prev[58]) [/app/treasury] | … 36 more pages with the same defect, worded per page in ui-audit-findings.json
expected: Arabic only; no English text or raw code   actual: /app/treasury: measured values {"count":14}; /app/treasury/1: measured values {"count":14}; /app/custodies: measured values {"count":12}; /app/custodies/mine: measured values {"count":12}; /app/custodies/mine/movements: measured values {"count":12}; … 32 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Look for English or raw text in aria-label «Previous Page» on button.p-paginator-prev (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (70 measurements on 37 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/treasury__A.png · shots/ready/treasury~1__A.png}  (the same pattern for 35 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (37 pages); not seen on the others
note: report ids: treasury/U004, treasury/1/U010, custodies/U010, … (37 in ui-audit-findings.json)

[F-025] P2 — English text in the interface
pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/1, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready); 10 (keyboard focus)
element: aria-label «Next Page» on button.p-paginator-next
wrong: "Next Page" (English aria-label, attr, button.p-disabled.p-paginator-next[60]) [/app/treasury] | … 36 more pages with the same defect, worded per page in ui-audit-findings.json
expected: Arabic only; no English text or raw code   actual: /app/treasury: measured values {"count":14}; /app/treasury/1: measured values {"count":14}; /app/custodies: measured values {"count":12}; /app/custodies/mine: measured values {"count":12}; /app/custodies/mine/movements: measured values {"count":12}; … 32 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Look for English or raw text in aria-label «Next Page» on button.p-paginator-next (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (74 measurements on 37 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/treasury__A.png · shots/ready/treasury~1__A.png}  (the same pattern for 44 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (37 pages); not seen on the others
note: report ids: treasury/U004, treasury/1/U010, treasury/1/U011, … (46 in ui-audit-findings.json)

[F-026] P2 — English text in the interface
pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/1, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready); 10 (keyboard focus)
element: aria-label «Last Page» on button.p-paginator-last
wrong: "Last Page" (English aria-label, attr, button.p-disabled.p-paginator-last[61]) [/app/treasury] | … 36 more pages with the same defect, worded per page in ui-audit-findings.json
expected: Arabic only; no English text or raw code   actual: /app/treasury: measured values {"count":14}; /app/treasury/1: measured values {"count":14}; /app/custodies: measured values {"count":12}; /app/custodies/mine: measured values {"count":12}; /app/custodies/mine/movements: measured values {"count":12}; … 32 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Look for English or raw text in aria-label «Last Page» on button.p-paginator-last (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (69 measurements on 37 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/treasury__A.png · shots/ready/treasury~1__A.png}  (the same pattern for 44 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (37 pages); not seen on the others
note: report ids: treasury/U004, treasury/1/U010, treasury/1/U011, … (46 in ui-audit-findings.json)

[F-027] P2 — English text in the interface
pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/1, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready); 10 (keyboard focus)
element: aria-label «Rows per page» on span.p-select-label
wrong: "Rows per page" (English aria-label, attr, span.p-select-label[62]) [/app/treasury] | … 36 more pages with the same defect, worded per page in ui-audit-findings.json
expected: Arabic only; no English text or raw code   actual: /app/treasury: measured values {"count":14}; /app/treasury/1: measured values {"count":14}; /app/custodies: measured values {"count":12}; /app/custodies/mine: measured values {"count":12}; /app/custodies/mine/movements: measured values {"count":12}; … 32 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Look for English or raw text in aria-label «Rows per page» on span.p-select-label (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (70 measurements on 37 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/treasury__A.png · shots/findings/treasury~A/U007.png}  (the same pattern for 68 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (37 pages); not seen on the others
note: report ids: treasury/U004, treasury/U007, treasury/1/U010, … (70 in ui-audit-findings.json)

[F-028] P2 — A raw translation key is visible
pages: /app/treasury
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: title «treasury.charts.income_expenses» on app-chart-card
wrong: "treasury.charts.income_expenses" (English title, attr, app-chart-card)
expected: no raw translation key   actual: the same on every page: measured values {"count":14}
steps: 1. Sign in with the audit account. 2. Open /app/treasury. 3. Inspect title «treasury.charts.income_expenses» on app-chart-card: its title or aria-label shows a translation key.
how often: every time it was produced (2 measurements on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/treasury__A.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: treasury/U004, treasury/U005

[F-029] P2 — A raw translation key is visible
pages: /app/treasury
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: title «treasury.charts.cash_trend» on app-chart-card
wrong: "treasury.charts.cash_trend" (English title, attr, app-chart-card)
expected: no raw translation key   actual: the same on every page: measured values {"count":14}
steps: 1. Sign in with the audit account. 2. Open /app/treasury. 3. Inspect title «treasury.charts.cash_trend» on app-chart-card: its title or aria-label shows a translation key.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/treasury__A.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: treasury/U004

[F-030] P2 — The "no records at all" state is not the designed onboarding
pages: /app/treasury, /app/custodies/movements, /app/custodies/1, /app/expenses/edit-requests/1, /app/procurement/purchase, /app/tasks
where: light / 1280 / 100 % / 3 (no record at all)
element: the place where the list would be, when the list is empty
wrong: "no records at all" and "no results for this filter" use the same words [/app/treasury] | with no filter set the empty state speaks of filters / the search ("لا توجد حركات مطابقة للفلاتر لا توجد بيانات لعرضها") [/app/custodies/movements] | 1 table(s) with a toolbar, column headers and a blank body — no words at all (pager: "shown") [/app/custodies/1] | … 3 more pages with the same defect, worded per page in ui-audit-findings.json
expected: "no records" is the onboarding (icon, title, hint, action)   actual: /app/treasury: measured values {"blank":0}; /app/custodies/movements: measured values {"blank":0}; /app/custodies/1: measured values {"blank":1}; /app/expenses/edit-requests/1: measured values {"blank":1}; /app/procurement/purchase: measured values {"blank":0}; … 1 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Make the page's list request answer an empty list (the audit did it from the test side). 4. Read what the page shows where the list was.
how often: every time it was produced (6 measurements on 6 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/treasury~A__*.jpg · shots/state/custodies~movements~A__*.jpg}  (the same pattern for 4 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (6 pages); not seen on the others
note: report ids: treasury/U008, custodies/movements/U012, custodies/1/U010, … (6 in ui-audit-findings.json)

[F-031] P2 — The "no results for this filter" state is not complete
pages: /app/treasury
where: light / 1280 / 100 % / 4 (no results for a filter)
element: the list and its toolbar when the search matches nothing
wrong: the toolbar (search box) disappears with "no results"; no way back ("مسح الفلاتر" missing)
expected: "no results" keeps the toolbar and a way back   actual: see "wrong"
steps: 1. Sign in with the audit account. 2. Open /app/treasury. 3. Search for a word that matches no row. 4. Look at the toolbar, the message and the way back.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/treasury~A__*.jpg}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: treasury/U009

[F-032] P2 — Text is cut off: ellipsized to less than 60% of what it needs
pages: /app/treasury/new, /app/treasury/transfer, /app/treasury/1, /app/treasury/1/edit, /app/custodies/new, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1/edit, /app/transfers/new, /app/transfers/1, /app/expenses/new, /app/expenses/mine, /app/expenses/1, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/expenses/1/edit-request, /app/directions, /app/reports/agents-balance, /app/reports/case-expenses, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/new, /app/social-cases/mine, /app/social-cases/1, /app/social-cases/1/edit, /app/hr, /app/hr/employees, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salaries/1, /app/hr/salaries/1/edit, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/purchase/new, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/new, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks/new, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/users/new, /app/users/1, /app/users/1/edit, /app/profile, /app/reports
where: light + dark / 360 / 100 % / 2 (ready)
element: span «الخزينة» (topbar__crumb)
wrong: span.topbar__crumb "الخزينة" 15.5px wide, needs 35px [/app/treasury/new] | … 60 more pages with the same defect, worded per page in ui-audit-findings.json
expected: nothing cut off; 0 px of sideways scroll   actual: /app/treasury/new: 15.5 px wide, the text needs 35 px (44 %); /app/treasury/transfer: 12.11 px wide, the text needs 35 px (35 %); /app/treasury/1: 20.73 px wide, the text needs 35 px (59 %); /app/treasury/1/edit: 7.7 px wide, the text needs 35 px (22 %); /app/custodies/new: 13.67 px wide, the text needs 28 px (49 %); … 56 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury/new (then the other pages listed). 3. Measure the box of span «الخزينة» (topbar__crumb) and the width its text needs (scrollWidth).
how often: every time it was produced (109 measurements on 61 pages; viewpoints E F)
evidence: e2e/screenshots/ui-audit/{shots/findings/treasury~new~E/U002.png · shots/findings/treasury~transfer~E/U002.png}  (the same pattern for 59 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (61 pages); not seen on the others
note: report ids: treasury/new/U002, treasury/transfer/U002, treasury/1/U001, … (61 in ui-audit-findings.json)

[F-033] P2 — An interactive element shows no visible focus ring when it is focused by keyboard
pages: /app/treasury/new, /app/treasury/1/edit, /app/social-cases/new, /app/social-cases/1/edit, /app/hr/employees/new, /app/hr/employees/1/edit, /app/procurement/purchase/new, /app/procurement/maintenance/new, /app/tasks/new, /app/users/new, /app/users/1/edit, /app/settings, /app/profile
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: input «اسم الخزينة *(هذا الحقل » (u-full.p-inputtext)
wrong: input#treasury-name.u-full.p-inputtext[28] "اسم الخزينة *(هذا الحقل " — nothing is painted around the control when it is focused (no ring pixel within 3px of the crop mar [/app/treasury/new] | … 12 more pages with the same defect, worded per page in ui-audit-findings.json
expected: a visible focus ring (≥ 3:1) on every focused control   actual: /app/treasury/new: measured values {"count":2}; /app/treasury/1/edit: measured values {"count":2}; /app/social-cases/new: measured values {"count":16}; /app/social-cases/1/edit: measured values {"count":16}; /app/hr/employees/new: measured values {"count":4}; … 8 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury/new (then the other pages listed). 3. Press Tab until input «اسم الخزينة *(هذا الحقل » (u-full.p-inputtext) has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (13 measurements on 13 pages; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/treasury~new~A/U003.png · shots/findings/treasury~1~edit~A/U002.png}  (the same pattern for 11 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (13 pages); not seen on the others
note: report ids: treasury/new/U003, treasury/1/edit/U002, social-cases/new/U006, … (13 in ui-audit-findings.json)

[F-034] P2 — Fields of one form do not share one height
pages: /app/treasury/transfer, /app/custodies/new, /app/transfers/new, /app/expenses/new, /app/expenses/1/edit, /app/expenses/1/edit-request, /app/social-cases/new, /app/social-cases/1/edit, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/salaries/1/edit, /app/procurement/purchase/new, /app/procurement/maintenance/new, /app/tasks/new, /app/users/new, /app/users/1/edit, /app/profile
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: the fields of the form
wrong: form: الخزينة المصدرة * 41.19px (p-select#pn_id_5.p-inputwrapper), الخزينة المستقبلة 41.19px (p-select#pn_id_6.p-inputwrapper), المبلغ المراد تحوي 37.8px (p-inputnumber.p [/app/treasury/transfer] | form: المبلغ (ج.م) * (هذ 37.8px (p-inputnumber.p-inputnumber), تاريخ الطلب * (هذا 39.8px (p-datepicker.p-datepicker) [/app/custodies/new] | form: اختر العهدة * (هذا 41.19px (p-select#pn_id_5.p-inputwrapper), المندوب المستلم * 41.19px (p-select#pn_id_6.p-inputwrapper), المبلغ * (هذا الحق 39.8px (p-inputnumber. [/app/transfers/new] | … 14 more pages with the same defect, worded per page in ui-audit-findings.json
expected: labels, fields and marks line up; one-line controls one height (1 px)   actual: the same on every page: measured values {"forms":1}
steps: 1. Sign in with the audit account. 2. Open /app/treasury/transfer (then the other pages listed). 3. Measure label and field start edges, the tops of fields in one row, and the height of every one-line control.
how often: every time it was produced (17 measurements on 17 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/treasury~transfer__A.png · shots/ready/custodies~new__B.png}  (the same pattern for 15 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (17 pages); not seen on the others
note: report ids: treasury/transfer/U003, custodies/new/U004, transfers/new/U003, … (17 in ui-audit-findings.json)

[F-035] P2 — An interactive element shows no visible focus ring when it is focused by keyboard
pages: /app/treasury/transfer, /app/tasks/1
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: textarea «ملاحظات التحويل *(هذا ال» (u-full.p-textarea)
wrong: textarea#transfer-desc.u-full.p-textarea[33] "ملاحظات التحويل *(هذا ال" — nothing is painted around the control when it is focused (no ring pixel within 3px of the crop m [/app/treasury/transfer] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: a visible focus ring (≥ 3:1) on every focused control   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/treasury/transfer (then the other pages listed). 3. Press Tab until textarea «ملاحظات التحويل *(هذا ال» (u-full.p-textarea) has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (2 measurements on 2 pages; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/treasury~transfer~A/U005.png · shots/findings/tasks~1~A/U007.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: treasury/transfer/U005, tasks/1/U007

[F-036] P2 — An interactive element has no accessible name
pages: /app/treasury/transfer, /app/transfers/new, /app/expenses/new, /app/users/1
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: span#transfer-from.p-select-label.p-select-label-empty[28] (combobox, text "")
wrong: span#transfer-from.p-select-label.p-select-label-empty[28] (combobox, text "") [/app/treasury/transfer] | … 3 more pages with the same defect, worded per page in ui-audit-findings.json
expected: an accessible name, in Arabic, containing the visible label   actual: /app/treasury/transfer: measured values {"count":2}; /app/transfers/new: measured values {"count":2}; /app/expenses/new: measured values {"count":1}; /app/users/1: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/treasury/transfer (then the other pages listed). 3. Press Tab until span#transfer-from.p-select-label.p-select-label-empty[28] (combobox, text "") has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (6 measurements on 4 pages; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/treasury~transfer~A/U007.png · shots/findings/transfers~new~A/U008.png}  (the same pattern for 2 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (4 pages); not seen on the others
note: report ids: treasury/transfer/U007, transfers/new/U008, expenses/new/U011, … (4 in ui-audit-findings.json)

[F-037] P2 — The form lets the user leave with unsaved changes and no warning
pages: /app/treasury/transfer, /app/custodies/new, /app/transfers/new, /app/expenses/1/edit-request, /app/tasks/new, /app/tasks/1, /app/users/new, /app/users/1/edit
where: light / 1280 / 100 % / 9 (form: unsaved changes)
element: the back link («عودة» or «العودة للقائمة») after typing in a field
wrong: after typing in a field, "عودة → /app/treasury" navigated away; no confirmation appeared [/app/treasury/transfer] | … 7 more pages with the same defect, worded per page in ui-audit-findings.json
expected: field errors on an invalid submit; a warning before leaving with unsaved changes   actual: the same on every page: values in the line above: 1
steps: 1. Sign in with the audit account. 2. Open /app/treasury/transfer (then the other pages listed). 3. Type into a field. 4. Click the back link («عودة» or «العودة للقائمة»). 5. Look for a confirmation.
how often: every time it was produced (8 measurements on 8 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/treasury~transfer~A__*.jpg · shots/state/custodies~new~A__*.jpg}  (the same pattern for 6 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (8 pages); not seen on the others
note: report ids: treasury/transfer/U008, custodies/new/U009, transfers/new/U010, … (8 in ui-audit-findings.json)

[F-038] P2 — Controls of one kind are not one size: icon button "dropdown trigger"
pages: /app/treasury/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: icon button "dropdown trigger"
wrong: widths 36, heights 28.4 / 39.2
expected: one kind of control, one size (small button 30 px / 12 px; 1 px)   actual: the same on every page: heights 28.4/39.2 px
steps: 1. Sign in with the audit account. 2. Open /app/treasury/1. 3. Measure the boxes of the controls of one kind (icon button "dropdown trigger").
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/treasury~1~A/U004.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: treasury/1/U004; 2 more place(s) with the same defect on this page are listed under the report id

[F-039] P2 — Controls of one kind are not one size: p-select-dropdown
pages: /app/treasury/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: p-select-dropdown
wrong: heights 28.4 / 39.2 (2)
expected: one kind of control, one size (small button 30 px / 12 px; 1 px)   actual: the same on every page: heights 28.4/39.2 px
steps: 1. Sign in with the audit account. 2. Open /app/treasury/1. 3. Measure the boxes of the controls of one kind (p-select-dropdown).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/treasury~1~A/U003.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: treasury/1/U003; 1 more place(s) with the same defect on this page are listed under the report id

[F-040] P2 — Controls of one kind are not one size: p-select-label
pages: /app/treasury/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: p-select-label
wrong: heights 28.4 / 39.2 (2); font sizes 12 / 16
expected: one kind of control, one size (small button 30 px / 12 px; 1 px)   actual: the same on every page: heights 28.4/39.2 px
steps: 1. Sign in with the audit account. 2. Open /app/treasury/1. 3. Measure the boxes of the controls of one kind (p-select-label).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/treasury~1~A/U002.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: treasury/1/U002; 1 more place(s) with the same defect on this page are listed under the report id

[F-041] P2 — A number or Latin code does not read left-to-right inside Arabic text (outside tables)
pages: /app/treasury/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: td «اخر رصيد خزنة بتاريخ 13-9-2026»
wrong: td "اخر رصيد خزنة بتاريخ 13-9-2026" → 13-9-2026
expected: numbers and Latin codes read left-to-right inside Arabic   actual: the same on every page: measured values {"count":7}
steps: 1. Sign in with the audit account. 2. Open /app/treasury/1. 3. Read td «اخر رصيد خزنة بتاريخ 13-9-2026» as rendered (direction and isolation of the number or Latin code).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/treasury~1~A/U006.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: treasury/1/U006; 6 more place(s) with the same defect on this page are listed under the report id

[F-042] P2 — A number or Latin code does not read left-to-right inside Arabic text (table 1 "حركات الخزينة")
pages: /app/treasury/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: 7 cell(s). row 1 "الوصف": "13-9-2026" in "اخر رصيد خزنة بتاريخ 13-9-2026"; row 8 "الوصف": "#1" in "كيلو لبن للجمعية (من عهدة #1)"; row 13 "الوصف": "#3
wrong: 7 cell(s). row 1 "الوصف": "13-9-2026" in "اخر رصيد خزنة بتاريخ 13-9-2026"; row 8 "الوصف": "#1" in "كيلو لبن للجمعية (من عهدة #1)"; row 13 "الوصف": "#3" in "تحويل لعمر محم
expected: numbers and Latin codes read left-to-right inside Arabic   actual: the same on every page: measured values {"count":7}
steps: 1. Sign in with the audit account. 2. Open /app/treasury/1. 3. Read 7 cell(s). row 1 "الوصف": "13-9-2026" in "اخر رصيد خزنة بتاريخ 13-9-2026"; row 8 "الوصف": "#1" in "كيلو لبن للجمعية (من عهدة #1)"; row 13 "الوصف": "#3 as rendered (direction and isolation of the number or Latin code).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/treasury~1__A.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: treasury/1/U005

[F-043] P2 — Text contrast is under 4.5:1 (3:1 for large text)
pages: /app/treasury/1, /app/custodies/1, /app/expenses/1, /app/social-cases/1, /app/procurement/purchase/1, /app/procurement/maintenance/1, /app/tasks/1, /app/reports
where: light / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: 1 text node(s); worst 2.54:1. 2.5:1 "1,635,823.00" on span.stat-tile__number (fg rgb(16,185,129) on rgb(255,255,255), 24px, content)
wrong: 1 text node(s); worst 2.54:1. 2.5:1 "1,635,823.00" on span.stat-tile__number (fg rgb(16,185,129) on rgb(255,255,255), 24px, content) [/app/treasury/1] | … 7 more pages with the same defect, worded per page in ui-audit-findings.json
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: /app/treasury/1: 1 text node(s), worst 2.54:1; /app/custodies/1: 2 text node(s), worst 2.41:1; /app/expenses/1: 1 text node(s), worst 3.64:1; /app/social-cases/1: 3 text node(s), worst 2.54:1; /app/procurement/purchase/1: 3 text node(s), worst 2.54:1; … 3 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury/1 (then the other pages listed). 3. Measure the contrast of 1 text node(s); worst 2.54:1. 2.5:1 "1,635,823.00" on span.stat-tile__number (fg rgb(16,185,129) on rgb(255,255,255), 24px, content).
how often: every time it was produced (8 measurements on 8 pages; viewpoints A C E G)
evidence: e2e/screenshots/ui-audit/{shots/findings/treasury~1~A/U007.png · shots/findings/custodies~1~A/U002.png}  (the same pattern for 6 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (8 pages); not seen on the others
note: report ids: treasury/1/U007, custodies/1/U002, expenses/1/U006, … (8 in ui-audit-findings.json)

[F-044] P2 — Text under 4.5:1 after switching to the light theme
pages: /app/treasury/1
where: dark / 1280 / 100 % / theme switch (top-bar toggle)
element: the text «1,635,823.00» in span.stat-tile__number (text colour rgb(16,185,129) on rgb(255,255,255))
wrong: 2.54:1 "1,635,823.00" on span.stat-tile__number (fg rgb(16,185,129) on rgb(255,255,255))
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 2.54:1 (rgb(16,185,129) on rgb(255,255,255))
steps: 1. Sign in with the audit account. 2. Open /app/treasury/1. 3. Switch the theme with the top-bar toggle. 4. Measure again in the new theme.
how often: every time it was produced (1 measurement on 1 page; viewpoints B)
evidence: e2e/screenshots/ui-audit/{shots/ready/treasury~1__B.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: treasury/1/U009

[F-045] P2 — The empty-state box is wider than its card
pages: /app/custodies
where: light / 1280 / 100 % / 3 (no record at all)
element: «لا توجد عهدات بعد» x -56.17, width 1039.17px — the card starts at x=24 and is 976px wide
wrong: «لا توجد عهدات بعد» x -56.17, width 1039.17px — the card starts at x=24 and is 976px wide
expected: nothing cut off; 0 px of sideways scroll   actual: the same on every page: box x -56.17, width 1039.17 px; card x 24, width 976 px — the box is 63.17 px wider than the card and starts 80.17 px to the left of it
steps: 1. Sign in with the audit account. 2. Open /app/custodies. 3. Make the page's list request answer an empty list (the audit did it from the test side). 4. Measure the box of the empty-state message and of its card.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/custodies~A__*.jpg}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/U005

[F-046] P2 — A menu does not open fully inside the window or does not close by Escape
pages: /app/custodies
where: light / 1280 / 100 % / 8 (every control clicked; dialogs, menus, dropdowns)
element: menu of "": focus does not return
wrong: menu of "": focus does not return
expected: lists and menus open inside the window and close on Escape   actual: see "wrong"
steps: 1. Sign in with the audit account. 2. Open /app/custodies. 3. Open menu of "": focus does not return. 4. Check that the list lies inside the window and closes on Escape.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/custodies~A__*.jpg}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/U006

[F-047] P2 — Controls of one kind are not one size: p-button.p-button-secondary.p-button-small
pages: /app/custodies, /app/expenses, /app/social-cases, /app/hr/salary-history
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: p-button.p-button-secondary.p-button-small
wrong: small buttons: height 32.1, font 12 (design: 30px / 12px) [/app/custodies] | … 3 more pages with the same defect, worded per page in ui-audit-findings.json
expected: one kind of control, one size (small button 30 px / 12 px; 1 px)   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/custodies (then the other pages listed). 3. Measure the boxes of the controls of one kind (p-button.p-button-secondary.p-button-small).
how often: every time it was produced (4 measurements on 4 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/custodies~A/U007.png · shots/findings/expenses~A/U003.png}  (the same pattern for 2 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (4 pages); not seen on the others
note: report ids: custodies/U007, expenses/U003, social-cases/U003, … (4 in ui-audit-findings.json)

[F-048] P2 — Rows of one table do not carry the same controls in the same size (table 1 "عوامل التصفية العروض المندوب المبلغ (ج.م")
pages: /app/custodies, /app/custodies/return-requests, /app/expenses, /app/directions, /app/reports/directions, /app/reports/reconciliation, /app/users
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: the rows of the table
wrong: 2 different action sets: 18 rows with ["link:30×30"]; 7 rows with ["link:30×30","link:30×30"] — every control keeps one size; the rows differ only in how many state-depen [/app/custodies] | 3 different action sets: 3 rows with ["link:22×22"]; 3 rows with ["link:22×22","button:30×30","button:30×30"]; 3 rows with ["link:22"] — every control keeps one size; the [/app/custodies/return-requests] | 2 different action sets: 24 rows with ["input:checkbox:16×16","button:30","link:30×30","link:30×30"]; 1 rows with ["input:checkbox:16×16","button:30×30","button:30","link [/app/expenses] | … 4 more pages with the same defect, worded per page in ui-audit-findings.json
expected: the same controls and sizes in every row (1 px)   actual: /app/custodies: measured values {"rows":25}; /app/custodies/return-requests: measured values {"rows":9}; /app/expenses: measured values {"rows":25}; /app/directions: measured values {"rows":25}; /app/reports/directions: heights 41.4/61.2 px; … 2 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/custodies (then the other pages listed). 3. Compare the controls in the action cell of each row: count and size.
how often: every time it was produced (7 measurements on 7 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/custodies__A.png · shots/ready/custodies~return-requests__A.png}  (the same pattern for 5 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (7 pages); not seen on the others
note: report ids: custodies/U015, custodies/return-requests/U008, expenses/U007, … (7 in ui-audit-findings.json)

[F-049] P2 — An interactive element has no accessible name
pages: /app/custodies
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: button.p-splitbutton-dropdown.p-button[27] (button, text "")
wrong: button.p-splitbutton-dropdown.p-button[27] (button, text "")
expected: an accessible name, in Arabic, containing the visible label   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/custodies. 3. Press Tab until button.p-splitbutton-dropdown.p-button[27] (button, text "") has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/custodies~A/U011.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/U011

[F-050] P2 — A control lies outside the viewport
pages: /app/custodies/new
where: light + dark / 360 / 100 % / 2 (ready)
element: button «إرسال الطلب» (p-button)
wrong: button.p-button[33] "إرسال الطلب" x -2 w 89.41 (viewport 360)
expected: nothing cut off; 0 px of sideways scroll   actual: the same on every page: x = -2 px, 89.41 px wide, in a 360 px window
steps: 1. Sign in with the audit account. 2. Open /app/custodies/new. 3. Measure the box of button «إرسال الطلب» (p-button) and the width its text needs (scrollWidth).
how often: every time it was produced (1 measurement on 1 page; viewpoints E F)
evidence: e2e/screenshots/ui-audit/{shots/findings/custodies~new~E/U002.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/new/U002

[F-051] P2 — A number or Latin code does not read left-to-right inside Arabic text (outside tables)
pages: /app/custodies/new
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: span «تاريخ الطلب: 2026-11-27» (field__hint.u-bidi)
wrong: span.field__hint.u-bidi "تاريخ الطلب: 2026-11-27" → : 2026-11-27
expected: numbers and Latin codes read left-to-right inside Arabic   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/custodies/new. 3. Read span «تاريخ الطلب: 2026-11-27» (field__hint.u-bidi) as rendered (direction and isolation of the number or Latin code).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/custodies~new~A/U005.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/new/U005

[F-052] P2 — An interactive element shows no visible focus ring when it is focused by keyboard
pages: /app/custodies/new, /app/custodies/1/edit, /app/transfers/new, /app/expenses/1/edit-request, /app/hr/salaries/1/edit
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: input «المبلغ (ج.م) *(هذا الحقل» (p-inputnumber-input.p-inputtext)
wrong: input#amount.p-inputnumber-input.p-inputtext[28] "المبلغ (ج.م) *(هذا الحقل" — nothing is painted around the control when it is focused (no ring pixel within 3px of the cr [/app/custodies/new] | … 4 more pages with the same defect, worded per page in ui-audit-findings.json
expected: a visible focus ring (≥ 3:1) on every focused control   actual: /app/custodies/new: measured values {"count":3}; /app/custodies/1/edit: measured values {"count":2}; /app/transfers/new: measured values {"count":2}; /app/expenses/1/edit-request: measured values {"count":8}; /app/hr/salaries/1/edit: measured values {"count":6}
steps: 1. Sign in with the audit account. 2. Open /app/custodies/new (then the other pages listed). 3. Press Tab until input «المبلغ (ج.م) *(هذا الحقل» (p-inputnumber-input.p-inputtext) has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (5 measurements on 5 pages; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/custodies~new~A/U006.png · shots/findings/custodies~1~edit~A/U002.png}  (the same pattern for 3 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (5 pages); not seen on the others
note: report ids: custodies/new/U006, custodies/1/edit/U002, transfers/new/U005, … (5 in ui-audit-findings.json)

[F-053] P2 — English text in the interface
pages: /app/custodies/new, /app/expenses/new, /app/expenses/1/edit, /app/expenses/1/edit-request, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/hr/employees/new, /app/hr/employees/1/edit, /app/procurement/purchase/new, /app/tasks/new
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready); 10 (keyboard focus)
element: aria-label «Choose Date» on button.p-datepicker-dropdown
wrong: "Choose Date" (English aria-label, attr, button.p-datepicker-dropdown[30]) [/app/custodies/new] | … 10 more pages with the same defect, worded per page in ui-audit-findings.json
expected: Arabic only; no English text or raw code   actual: /app/custodies/new: measured values {"count":2}; /app/expenses/new: measured values {"count":17}; /app/expenses/1/edit: measured values {"count":17}; /app/expenses/1/edit-request: measured values {"count":11}; /app/reports/directions: measured values {"count":14}; … 6 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/custodies/new (then the other pages listed). 3. Look for English or raw text in aria-label «Choose Date» on button.p-datepicker-dropdown (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (31 measurements on 11 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/custodies~new__A.png · shots/findings/custodies~new~A/U008.png}  (the same pattern for 20 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (11 pages); not seen on the others
note: report ids: custodies/new/U007, custodies/new/U008, expenses/new/U008, … (22 in ui-audit-findings.json)

[F-054] P2 — The chip «المقبولة (2)» says two accepted custodies; the list under it says there are none
pages: /app/custodies/mine
where: light / 1280 / 100 % / 2 (ready)
element: the status chips above the list and the list under them
wrong: On "my custodies" the status chips read «الكل (0) · العهد النشطة (0) · قيد الانتظار (0) · المقبولة (2) · المعادة والمنتهية (0)» while the table shows «لا توجد عهد مسجلة ب
expected: a chip's number equals the rows it brings   actual: the same on every page: measured values {"chip_says": 2, "list_rows": 0, "pager_total": 0}
steps: 1. Sign in with the audit account. 2. Open /app/custodies/mine. 3. Look at the status chips above the list and the list under them.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/ready/custodies~mine__A.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/mine/M027

[F-055] P2 — A number or Latin code does not read left-to-right inside Arabic text (outside tables)
pages: /app/custodies/movements
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: td «إعادة فتح عهدة #48 للمندوب بعد حذف المصروف #171 (رصيد متبقٍ: 8199.92 ج.م)»
wrong: td "إعادة فتح عهدة #48 للمندوب بعد حذف المصروف #171 (رصيد متبقٍ: 8199.92 ج.م)" → #48, #171
expected: numbers and Latin codes read left-to-right inside Arabic   actual: the same on every page: measured values {"count":23}
steps: 1. Sign in with the audit account. 2. Open /app/custodies/movements. 3. Read td «إعادة فتح عهدة #48 للمندوب بعد حذف المصروف #171 (رصيد متبقٍ: 8199.92 ج.م)» as rendered (direction and isolation of the number or Latin code).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/custodies~movements~A/U005.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/movements/U005; 7 more place(s) with the same defect on this page are listed under the report id

[F-056] P2 — A number or Latin code does not read left-to-right inside Arabic text (table 1 "عوامل التصفية التاريخ والوقت نوع الحركة ")
pages: /app/custodies/movements, /app/activity, /app/activity/mine
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: 23 cell(s). row 1 "الوصف": "#48" in "إعادة فتح عهدة #48 للمندوب بعد حذف ا"; row 4 "الوصف": "#46" in "مصاريف كتب جامعة بنت عبد الرحمن حامد"; row 5 "الو
wrong: 23 cell(s). row 1 "الوصف": "#48" in "إعادة فتح عهدة #48 للمندوب بعد حذف ا"; row 4 "الوصف": "#46" in "مصاريف كتب جامعة بنت عبد الرحمن حامد"; row 5 "الوصف": "#46" in "مصروف [/app/custodies/movements] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: numbers and Latin codes read left-to-right inside Arabic   actual: /app/custodies/movements: measured values {"count":23}; /app/activity: measured values {"count":6}; /app/activity/mine: measured values {"count":6}
steps: 1. Sign in with the audit account. 2. Open /app/custodies/movements (then the other pages listed). 3. Read 23 cell(s). row 1 "الوصف": "#48" in "إعادة فتح عهدة #48 للمندوب بعد حذف ا"; row 4 "الوصف": "#46" in "مصاريف كتب جامعة بنت عبد الرحمن حامد"; row 5 "الو as rendered (direction and isolation of the number or Latin code).
how often: every time it was produced (3 measurements on 3 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/custodies~movements__A.png · shots/ready/activity__A.png}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: custodies/movements/U004, activity/U003, activity/mine/U003

[F-057] P2 — A filter passed in the address brings no rows although the list has records
pages: /app/custodies/movements, /app/hr/employees/1/salaries, /app/procurement/suppliers
where: light / 1280 / 100 % / 4 (filter in the address)
element: the address bar
wrong: address /custodies/movements?filter%5Btype%5D=custody_return (النوع: رد عهدة) → 0 rows; the unfiltered list has 25 [/app/custodies/movements] | address /hr/employees/1/salaries?filter%5Bmonth%5D=2 (الشهر: فبراير) → 0 rows; the unfiltered list has 3 [/app/hr/employees/1/salaries] | address /procurement/suppliers?filter%5Bactive%5D=false (نشط: لا) → 0 rows; the unfiltered list has 2 [/app/procurement/suppliers]
expected: search and filter in the address; clearing removes them; they bring their rows   actual: /app/custodies/movements: values in the line above: 5, 5, 0, 25; /app/hr/employees/1/salaries: values in the line above: 1, 5, 5, 2, 0, 3; /app/procurement/suppliers: values in the line above: 5, 5, 0, 2
steps: 1. Sign in with the audit account. 2. Open /app/custodies/movements (then the other pages listed). 3. Open the address with the filter in it. 4. Count the rows.
how often: every time it was produced (3 measurements on 3 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/custodies~movements~A__*.jpg · shots/state/hr~employees~1~salaries~A__*.jpg}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: custodies/movements/U009, hr/employees/1/salaries/U007, procurement/suppliers/U008

[F-058] P2 — Browser back does not bring the list back as it was; the page size is not kept after a reload
pages: /app/custodies/movements
where: light / 1280 / 100 % / 6 (back / forward / reload)
element: the list after Back / forward / reload
wrong: Re-measured directly (data/verify/size-reload~custodies~movements.json): after a reload the list shows its 25 rows again and the page size is back to 25 (Pass 2's 'rows 2
expected: back / forward / reload keep the list state   actual: the same on every page: values in the line above: 25, 25, 2, 25, 0, 2
steps: 1. Sign in with the audit account. 2. Open /app/custodies/movements. 3. Go to page 2 / change the page size, open a detail, press Back, then reload. 4. Compare rows and pager with before.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/custodies~movements~A__*.jpg}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: reworded after re-measurement; report ids: custodies/movements/U010

[F-059] P2 — A visual state does not hold in this viewpoint
pages: /app/custodies/movements, /app/custodies/tracking, /app/expenses, /app/expenses/edit-requests, /app/directions, /app/reports/agents-balance, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers
where: light / 1280 / 100 % / F (dark 360 (phone)): the visual states 3 / 4 / 7 / 8 taken again
element: the filters panel leaves the window
wrong: the filters panel leaves the window [/app/custodies/movements] | … 8 more pages with the same defect, worded per page in ui-audit-findings.json
expected: toasts and confirms readable and inside the window   actual: see "wrong"
steps: 1. Sign in with the audit account. 2. Open /app/custodies/movements (then the other pages listed). 3. Produce the state at the dark viewpoints and look at the filters panel leaves the window.
how often: every time it was produced (9 measurements on 9 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/custodies~movements~A__*.jpg · shots/state/custodies~tracking~A__*.jpg}  (the same pattern for 7 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (9 pages); not seen on the others
note: report ids: custodies/movements/U011, custodies/tracking/U007, expenses/U013, … (9 in ui-audit-findings.json)

[F-060] P2 — The empty-state box is wider than its card
pages: /app/custodies/return-requests
where: light / 1280 / 100 % / 3 (no record at all)
element: «لا توجد طلبات رد» x -94.23, width 1077.23px — the card starts at x=24 and is 976px wide
wrong: «لا توجد طلبات رد» x -94.23, width 1077.23px — the card starts at x=24 and is 976px wide
expected: nothing cut off; 0 px of sideways scroll   actual: the same on every page: box x -94.23, width 1077.23 px; card x 24, width 976 px — the box is 101.23 px wider than the card and starts 118.23 px to the left of it
steps: 1. Sign in with the audit account. 2. Open /app/custodies/return-requests. 3. Make the page's list request answer an empty list (the audit did it from the test side). 4. Measure the box of the empty-state message and of its card.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/custodies~return-requests~A__*.jpg}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/return-requests/U003

[F-061] P2 — A dialog is not centred / does not fit / does not close / does not give focus back
pages: /app/custodies/tracking, /app/expenses, /app/expenses/mine, /app/expenses/1, /app/directions, /app/social-cases/1, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/procurement/purchase, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks/1, /app/chat, /app/broadcasts
where: light / 1280 / 100 % / 8 (every control clicked; dialogs, menus, dropdowns)
element: "حركات العهدة": focus does not return to the opener after escape
wrong: "حركات العهدة": focus does not return to the opener after escape [/app/custodies/tracking] | … 16 more pages with the same defect, worded per page in ui-audit-findings.json
expected: dialog centred, fits the window, buttons one height; drawer on the start side   actual: /app/custodies/tracking: measured values {"dialogs":3}; /app/expenses: measured values {"dialogs":10}; /app/expenses/mine: measured values {"dialogs":1}; /app/expenses/1: measured values {"dialogs":1}; /app/directions: measured values {"dialogs":2}; … 12 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/custodies/tracking (then the other pages listed). 3. Open the dialog ("حركات العهدة": focus does not return to the opener after escape). 4. Check its centre, its fit, its buttons' heights; close it with Escape, with its close button and with a click outside; watch the focus.
how often: every time it was produced (31 measurements on 17 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/custodies~tracking~A__*.jpg · shots/state/expenses~A__*.jpg}  (the same pattern for 15 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (17 pages); not seen on the others
note: report ids: custodies/tracking/U003, expenses/U008, expenses/mine/U003, … (17 in ui-audit-findings.json)

[F-062] P2 — A dialog is not centred / does not fit / does not close / does not give focus back
pages: /app/custodies/tracking, /app/expenses, /app/expenses/mine, /app/expenses/1, /app/directions, /app/social-cases/1, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/procurement/purchase, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks/1, /app/chat, /app/broadcasts
where: light / 1280 / 100 % / 8 (every control clicked; dialogs, menus, dropdowns)
element: "حركات العهدة": focus does not return to the opener after closeButton
wrong: "حركات العهدة": focus does not return to the opener after closeButton [/app/custodies/tracking] | … 16 more pages with the same defect, worded per page in ui-audit-findings.json
expected: dialog centred, fits the window, buttons one height; drawer on the start side   actual: /app/custodies/tracking: measured values {"dialogs":3}; /app/expenses: measured values {"dialogs":10}; /app/expenses/mine: measured values {"dialogs":1}; /app/expenses/1: measured values {"dialogs":1}; /app/directions: measured values {"dialogs":2}; … 12 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/custodies/tracking (then the other pages listed). 3. Open the dialog ("حركات العهدة": focus does not return to the opener after closeButton). 4. Check its centre, its fit, its buttons' heights; close it with Escape, with its close button and with a click outside; watch the focus.
how often: every time it was produced (30 measurements on 17 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/custodies~tracking~A__*.jpg · shots/state/expenses~A__*.jpg}  (the same pattern for 15 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (17 pages); not seen on the others
note: report ids: custodies/tracking/U003, expenses/U008, expenses/mine/U003, … (17 in ui-audit-findings.json)

[F-063] P2 — A dialog is not centred / does not fit / does not close / does not give focus back
pages: /app/custodies/tracking, /app/expenses, /app/expenses/mine, /app/expenses/1, /app/directions, /app/social-cases/1, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/procurement/purchase, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks/1, /app/chat, /app/broadcasts
where: light / 1280 / 100 % / 8 (every control clicked; dialogs, menus, dropdowns)
element: "حركات العهدة": focus does not return to the opener after outsideClick
wrong: "حركات العهدة": focus does not return to the opener after outsideClick [/app/custodies/tracking] | … 16 more pages with the same defect, worded per page in ui-audit-findings.json
expected: dialog centred, fits the window, buttons one height; drawer on the start side   actual: /app/custodies/tracking: measured values {"dialogs":3}; /app/expenses: measured values {"dialogs":10}; /app/expenses/mine: measured values {"dialogs":1}; /app/expenses/1: measured values {"dialogs":1}; /app/directions: measured values {"dialogs":2}; … 12 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/custodies/tracking (then the other pages listed). 3. Open the dialog ("حركات العهدة": focus does not return to the opener after outsideClick). 4. Check its centre, its fit, its buttons' heights; close it with Escape, with its close button and with a click outside; watch the focus.
how often: every time it was produced (30 measurements on 17 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/custodies~tracking~A__*.jpg · shots/state/expenses~A__*.jpg}  (the same pattern for 15 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (17 pages); not seen on the others
note: report ids: custodies/tracking/U003, expenses/U008, expenses/mine/U003, … (17 in ui-audit-findings.json)

[F-064] P2 — A control's label is under 4.5:1
pages: /app/custodies/1
where: light / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: the label «طلب عهدة جديدة» of a.p-button.p-button-success (text colour rgb(255,255,255) on rgb(16,185,129))
wrong: 2.5:1 "طلب عهدة جديدة" a.p-button.p-button-success[35] fg rgb(255,255,255) on rgb(16,185,129)
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/custodies/1. 3. Measure the contrast of the label «طلب عهدة جديدة» of a.p-button.p-button-success (text colour rgb(255,255,255) on rgb(16,185,129)).
how often: every time it was produced (1 measurement on 1 page; viewpoints A C E G)
evidence: e2e/screenshots/ui-audit/{shots/findings/custodies~1~A/U003.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/1/U003

[F-065] P2 — A label's contrast is under 4.5:1 while the pointer is on it
pages: /app/custodies/1
where: light / 1280 / 100 % / 10 (pointer on the control)
element: the label «طلب عهدة جديدة» of a.p-button.p-button-success
wrong: 4.4:1 "طلب عهدة جديدة" a.p-button.p-button-success[35] (rest 2.5:1; fg rgb(255,255,255) on rgb(11,138,97))
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 4.4:1 with the pointer on it (rgb(255,255,255) on rgb(11,138,97)); 2.5:1 at rest
steps: 1. Sign in with the audit account. 2. Open /app/custodies/1. 3. Put the pointer on the label «طلب عهدة جديدة» of a.p-button.p-button-success. 4. Measure the label's contrast while the pointer is on it.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/findings/custodies~1~A/U004.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/1/U004

[F-066] P2 — Text contrast is under 4.5:1 (3:1 for large text)
pages: /app/custodies/1
where: light / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: the text «طلب عهدة جديدة» in span.p-button-label (text colour rgb(255,255,255) on rgb(16,185,129))
wrong: 2.5:1 "طلب عهدة جديدة" on span.p-button-label (fg rgb(255,255,255) on rgb(16,185,129), 12px, control)
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 2.5:1 (rgb(255,255,255) on rgb(16,185,129))
steps: 1. Sign in with the audit account. 2. Open /app/custodies/1. 3. Measure the contrast of the text «طلب عهدة جديدة» in span.p-button-label (text colour rgb(255,255,255) on rgb(16,185,129)).
how often: every time it was produced (1 measurement on 1 page; viewpoints A C E G)
evidence: e2e/screenshots/ui-audit/{shots/findings/custodies~1~A/U002.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/1/U002

[F-067] P2 — Text under 4.5:1 after switching to the light theme
pages: /app/custodies/1
where: dark / 1280 / 100 % / theme switch (top-bar toggle)
element: the text «0.01» in span.stat-tile__number (text colour rgb(16,185,129) on rgb(236,253,245))
wrong: 2.41:1 "0.01" on span.stat-tile__number (fg rgb(16,185,129) on rgb(236,253,245))
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 2.41:1 (rgb(16,185,129) on rgb(236,253,245))
steps: 1. Sign in with the audit account. 2. Open /app/custodies/1. 3. Switch the theme with the top-bar toggle. 4. Measure again in the new theme.
how often: every time it was produced (1 measurement on 1 page; viewpoints B)
evidence: e2e/screenshots/ui-audit/{shots/ready/custodies~1__B.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/1/U006

[F-068] P2 — Text under 4.5:1 after switching to the light theme
pages: /app/custodies/1, /app/social-cases/1, /app/procurement/purchase/1
where: dark / 1280 / 100 % / theme switch (top-bar toggle)
element: the text «طلب عهدة جديدة» in span.p-button-label (text colour rgb(255,255,255) on rgb(16,185,129))
wrong: 2.54:1 "طلب عهدة جديدة" on span.p-button-label (fg rgb(255,255,255) on rgb(16,185,129)) [/app/custodies/1] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 2.54:1 (rgb(255,255,255) on rgb(16,185,129))
steps: 1. Sign in with the audit account. 2. Open /app/custodies/1 (then the other pages listed). 3. Switch the theme with the top-bar toggle. 4. Measure again in the new theme.
how often: every time it was produced (3 measurements on 3 pages; viewpoints B)
evidence: e2e/screenshots/ui-audit/{shots/ready/custodies~1__B.png · shots/ready/social-cases~1__B.png}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: custodies/1/U006, social-cases/1/U009, procurement/purchase/1/U007

[F-069] P2 — A raw translation key is visible
pages: /app/custodies/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: aria-label «custody.detail.breakdown.title» on svg.balance-ring__svg
wrong: "custody.detail.breakdown.title" (English aria-label, attr, svg.balance-ring__svg)
expected: no raw translation key   actual: the same on every page: measured values {"count":13}
steps: 1. Sign in with the audit account. 2. Open /app/custodies/1. 3. Inspect aria-label «custody.detail.breakdown.title» on svg.balance-ring__svg: its title or aria-label shows a translation key.
how often: every time it was produced (2 measurements on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/custodies~1__A.png · shots/findings/custodies~1~A/U008.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/1/U007, custodies/1/U008

[F-070] P2 — The current page is not the one item marked active in the sidebar
pages: /app/transfers, /app/transfers/new, /app/transfers/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: the sidebar
wrong: 0 link(s) marked active on transfers [/app/transfers] | 0 link(s) marked active on transfers/new [/app/transfers/new] | 0 link(s) marked active on transfers/1 [/app/transfers/1]
expected: the sidebar marks the current page; every link named   actual: the same on every page: measured values {"active":0}
steps: 1. Sign in with the audit account. 2. Open /app/transfers (then the other pages listed). 3. Open the page and read the sidebar: which item is marked active.
how often: every time it was produced (3 measurements on 3 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/transfers__A.png · shots/ready/transfers~new__A.png}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: transfers/U002, transfers/new/U009, transfers/1/U003

[F-071] P2 — English text in the interface
pages: /app/transfers/new, /app/expenses/new
where: light / 1280 / 100 % / 8 (every control clicked; dialogs, menus, dropdowns)
element: No results found (list of "dropdown trigger")؛ No results found (list of "")
wrong: No results found (list of "dropdown trigger")؛ No results found (list of "") [/app/transfers/new] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: Arabic only; no English text or raw code   actual: see "wrong"
steps: 1. Sign in with the audit account. 2. Open /app/transfers/new (then the other pages listed). 3. Look for English or raw text in No results found (list of "dropdown trigger")؛ No results found (list of "") (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (2 measurements on 2 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/transfers~new~A__*.jpg · shots/state/expenses~new~A__*.jpg}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: transfers/new/U007, expenses/new/U009

[F-072] P2 — Controls of one kind are not one size: p-button.p-button-outlined.p-button-sm
pages: /app/expenses
where: light + dark / 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: p-button.p-button-outlined.p-button-sm
wrong: small buttons: height 26, font 12 (design: 30px / 12px)
expected: one kind of control, one size (small button 30 px / 12 px; 1 px)   actual: the same on every page: measured values {"count":20}
steps: 1. Sign in with the audit account. 2. Open /app/expenses. 3. Measure the boxes of the controls of one kind (p-button.p-button-outlined.p-button-sm).
how often: every time it was produced (1 measurement on 1 page; viewpoints C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~C/U006.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: expenses/U006; 5 more place(s) with the same defect on this page are listed under the report id

[F-073] P2 — Controls of one kind are not one size: p-button.p-button-sm.p-button-soft
pages: /app/expenses
where: light + dark / 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: p-button.p-button-sm.p-button-soft
wrong: small buttons: height 26, font 12 (design: 30px / 12px)
expected: one kind of control, one size (small button 30 px / 12 px; 1 px)   actual: the same on every page: measured values {"count":5}
steps: 1. Sign in with the audit account. 2. Open /app/expenses. 3. Measure the boxes of the controls of one kind (p-button.p-button-sm.p-button-soft).
how often: every time it was produced (1 measurement on 1 page; viewpoints C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~C/U005.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: expenses/U005; 5 more place(s) with the same defect on this page are listed under the report id

[F-074] P2 — Browser back, forward or reload loses the list state
pages: /app/expenses, /app/directions, /app/activity
where: light / 1280 / 100 % / 6 (back / forward / reload)
element: the list after Back / forward / reload
wrong: after a reload the page size is not kept (rows 25 → 0) [/app/expenses] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: back / forward / reload keep the list state   actual: /app/expenses: values in the line above: 25, 0; /app/directions: values in the line above: 25, 0; /app/activity: values in the line above: 100, 25
steps: 1. Sign in with the audit account. 2. Open /app/expenses (then the other pages listed). 3. Go to page 2 / change the page size, open a detail, press Back, then reload. 4. Compare rows and pager with before.
how often: every time it was produced (3 measurements on 3 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/expenses~A__*.jpg · shots/state/directions~A__*.jpg}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: expenses/U012, directions/U011, activity/U009

[F-075] P2 — An interactive element shows no visible focus ring when it is focused by keyboard
pages: /app/expenses/new, /app/expenses/1/edit, /app/reports/directions, /app/reports/governorates
where: light / 1280 / 100 % / 10 (keyboard focus)
element: button «Choose Date» (p-datepicker-dropdown)
wrong: button.p-datepicker-dropdown[35] "Choose Date" — nothing is painted around the control when it is focused (no ring pixel within 3px of the crop margin); background 248,25 [/app/expenses/new] | … 3 more pages with the same defect, worded per page in ui-audit-findings.json
expected: a visible focus ring (≥ 3:1) on every focused control   actual: /app/expenses/new: measured values {"count":7}; /app/expenses/1/edit: measured values {"count":7}; /app/reports/directions: measured values {"count":1}; /app/reports/governorates: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/new (then the other pages listed). 3. Press Tab until button «Choose Date» (p-datepicker-dropdown) has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (4 measurements on 4 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~new~A/U006.png · shots/findings/expenses~1~edit~A/U006.png}  (the same pattern for 2 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (4 pages); not seen on the others
note: report ids: expenses/new/U006, expenses/1/edit/U006, reports/directions/U007, … (4 in ui-audit-findings.json)

[F-076] P2 — An interactive element shows no visible focus ring when it is focused by keyboard
pages: /app/expenses/new, /app/expenses/1/edit, /app/reports/directions, /app/reports/governorates, /app/reports/items
where: dark / 1280 / 100 % / 10 (keyboard focus)
element: input «تاريخ المصروف *(هذا الحق» (p-datepicker-input.p-inputtext)
wrong: input#date.p-datepicker-input.p-inputtext[34] "تاريخ المصروف *(هذا الحق" — ring rgb(74,49,40), 15px, on rgb(32,30,27): 1.39:1 (pixels; a focus indicator needs 3:1) [/app/expenses/new] | … 4 more pages with the same defect, worded per page in ui-audit-findings.json
expected: a visible focus ring (≥ 3:1) on every focused control   actual: /app/expenses/new: measured values {"count":8}; /app/expenses/1/edit: measured values {"count":8}; /app/reports/directions: measured values {"count":2}; /app/reports/governorates: measured values {"count":2}; /app/reports/items: measured values {"count":2}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/new (then the other pages listed). 3. Press Tab until input «تاريخ المصروف *(هذا الحق» (p-datepicker-input.p-inputtext) has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (5 measurements on 5 pages; viewpoints B)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~new~B/U007.png · shots/findings/expenses~1~edit~B/U007.png}  (the same pattern for 3 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (5 pages); not seen on the others
note: report ids: expenses/new/U007, expenses/1/edit/U007, reports/directions/U008, … (5 in ui-audit-findings.json)

[F-077] P2 — English text in the interface
pages: /app/expenses/new, /app/expenses/1/edit, /app/expenses/1/edit-request
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 10 (keyboard focus); 2 (ready)
element: input «input text» (p-inputnumber-input.p-inputtext)
wrong: input.p-inputnumber-input.p-inputtext[42] "input text" (visible: "") [/app/expenses/new] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: Arabic only; no English text or raw code   actual: /app/expenses/new: measured values {"count":3}; /app/expenses/1/edit: measured values {"count":3}; /app/expenses/1/edit-request: measured values {"count":11}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/new (then the other pages listed). 3. Press Tab until input «input text» (p-inputnumber-input.p-inputtext) has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (7 measurements on 3 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~new~A/U012.png · shots/findings/expenses~1~edit~A/U010.png}  (the same pattern for 2 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: expenses/new/U012, expenses/1/edit/U010, expenses/1/edit-request/U009, … (4 in ui-audit-findings.json)

[F-078] P2 — A raw translation key is visible
pages: /app/expenses/new, /app/expenses/1/edit, /app/expenses/1/edit-request
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: title «expense.form.section_basics» on app-form-section
wrong: "expense.form.section_basics" (English title, attr, app-form-section) [/app/expenses/new] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: no raw translation key   actual: /app/expenses/new: measured values {"count":17}; /app/expenses/1/edit: measured values {"count":17}; /app/expenses/1/edit-request: measured values {"count":11}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/new (then the other pages listed). 3. Inspect title «expense.form.section_basics» on app-form-section: its title or aria-label shows a translation key.
how often: every time it was produced (6 measurements on 3 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/expenses~new__A.png · shots/ready/expenses~1~edit__A.png}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: expenses/new/U008, expenses/new/U010, expenses/1/edit/U008, … (6 in ui-audit-findings.json)

[F-079] P2 — A raw translation key is visible
pages: /app/expenses/new, /app/expenses/1/edit
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: title «expense.form.section_direction» on app-form-section.u-mt-4
wrong: "expense.form.section_direction" (English title, attr, app-form-section.u-mt-4) [/app/expenses/new] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: no raw translation key   actual: the same on every page: measured values {"count":17}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/new (then the other pages listed). 3. Inspect title «expense.form.section_direction» on app-form-section.u-mt-4: its title or aria-label shows a translation key.
how often: every time it was produced (4 measurements on 2 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/expenses~new__A.png · shots/ready/expenses~1~edit__A.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: expenses/new/U008, expenses/new/U010, expenses/1/edit/U008, … (4 in ui-audit-findings.json)

[F-080] P2 — A raw translation key is visible
pages: /app/expenses/new, /app/expenses/1/edit
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: title «expense.form.section_details» on app-form-section.u-mt-4
wrong: "expense.form.section_details" (English title, attr, app-form-section.u-mt-4) [/app/expenses/new] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: no raw translation key   actual: the same on every page: measured values {"count":17}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/new (then the other pages listed). 3. Inspect title «expense.form.section_details» on app-form-section.u-mt-4: its title or aria-label shows a translation key.
how often: every time it was produced (4 measurements on 2 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/expenses~new__A.png · shots/ready/expenses~1~edit__A.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: expenses/new/U008, expenses/new/U010, expenses/1/edit/U008, … (4 in ui-audit-findings.json)

[F-081] P2 — A raw translation key is visible
pages: /app/expenses/new, /app/expenses/1/edit
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: title «expense.form.section_items» on app-form-section.u-mt-4
wrong: "expense.form.section_items" (English title, attr, app-form-section.u-mt-4) [/app/expenses/new] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: no raw translation key   actual: the same on every page: measured values {"count":17}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/new (then the other pages listed). 3. Inspect title «expense.form.section_items» on app-form-section.u-mt-4: its title or aria-label shows a translation key.
how often: every time it was produced (2 measurements on 2 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/expenses~new__A.png · shots/ready/expenses~1~edit__A.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: expenses/new/U008, expenses/1/edit/U008

[F-082] P2 — A raw translation key is visible
pages: /app/expenses/new, /app/expenses/1/edit, /app/expenses/1/edit-request
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: title «expense.form.section_attachment» on app-form-section.u-mt-4
wrong: "expense.form.section_attachment" (English title, attr, app-form-section.u-mt-4) [/app/expenses/new] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: no raw translation key   actual: /app/expenses/new: measured values {"count":17}; /app/expenses/1/edit: measured values {"count":17}; /app/expenses/1/edit-request: measured values {"count":11}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/new (then the other pages listed). 3. Inspect title «expense.form.section_attachment» on app-form-section.u-mt-4: its title or aria-label shows a translation key.
how often: every time it was produced (6 measurements on 3 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/expenses~new__A.png · shots/ready/expenses~1~edit__A.png}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: expenses/new/U008, expenses/new/U010, expenses/1/edit/U008, … (6 in ui-audit-findings.json)

[F-083] P2 — The page itself scrolls sideways
pages: /app/expenses/1, /app/social-cases/1
where: light + dark / 1024, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: documentElement.scrollWidth − clientWidth = 62px at 1024px
wrong: documentElement.scrollWidth − clientWidth = 62px at 1024px [/app/expenses/1] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: nothing cut off; 0 px of sideways scroll   actual: the same on every page: document 1086 px wide in a 1024 px window: 62 px of sideways scroll
steps: 1. Sign in with the audit account. 2. Open /app/expenses/1 (then the other pages listed). 3. Measure the box of documentElement.scrollWidth − clientWidth = 62px at 1024px and the width its text needs (scrollWidth).
how often: every time it was produced (2 measurements on 2 pages; viewpoints C D G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/expenses~1__C.png · shots/ready/social-cases~1__C.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: expenses/1/U001, social-cases/1/U001

[F-084] P2 — Cards side by side have different heights
pages: /app/expenses/1, /app/social-cases/1
where: light + dark / 1280, 1024, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: cards that sit side by side
wrong: cards at y≈359.36: heights 216.98 (section.chart-card), 280.78 (section.chart-card) [/app/expenses/1] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: cards side by side the same height (2 px)   actual: the same on every page: measured values {"rows":1}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/1 (then the other pages listed). 3. Measure the heights of the cards that sit side by side.
how often: every time it was produced (2 measurements on 2 pages; viewpoints A B C D G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/expenses~1__A.png · shots/ready/social-cases~1__A.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: expenses/1/U003, social-cases/1/U003

[F-085] P2 — A number or Latin code does not read left-to-right inside Arabic text (outside tables)
pages: /app/expenses/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: dd «20/09/2026 3:19 PM» (key-value-list__value)
wrong: dd.key-value-list__value "20/09/2026 3:19 PM" → 20/09/2026 3:19 PM
expected: numbers and Latin codes read left-to-right inside Arabic   actual: the same on every page: measured values {"count":2}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/1. 3. Read dd «20/09/2026 3:19 PM» (key-value-list__value) as rendered (direction and isolation of the number or Latin code).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~1~A/U004.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: expenses/1/U004; 1 more place(s) with the same defect on this page are listed under the report id

[F-086] P2 — A control's label is under 4.5:1
pages: /app/expenses/1, /app/social-cases/1, /app/procurement/purchase/1, /app/procurement/maintenance/1, /app/tasks/1
where: light / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: the label «حذف» of button.p-button.p-button-danger (text colour rgb(31,27,24) on rgb(225,29,72))
wrong: 3.6:1 "حذف" button.p-button.p-button-danger[30] fg rgb(31,27,24) on rgb(225,29,72) [/app/expenses/1] | … 4 more pages with the same defect, worded per page in ui-audit-findings.json
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: /app/expenses/1: measured values {"count":1}; /app/social-cases/1: measured values {"count":3}; /app/procurement/purchase/1: measured values {"count":3}; /app/procurement/maintenance/1: measured values {"count":2}; /app/tasks/1: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/1 (then the other pages listed). 3. Measure the contrast of the label «حذف» of button.p-button.p-button-danger (text colour rgb(31,27,24) on rgb(225,29,72)).
how often: every time it was produced (8 measurements on 5 pages; viewpoints A C E G)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~1~A/U007.png · shots/findings/social-cases~1~A/U007.png}  (the same pattern for 3 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (5 pages); not seen on the others
note: report ids: expenses/1/U007, social-cases/1/U007, procurement/purchase/1/U005, … (5 in ui-audit-findings.json)

[F-087] P2 — A label's contrast is under 4.5:1 while the pointer is on it
pages: /app/expenses/1, /app/social-cases/1, /app/procurement/purchase/1, /app/procurement/maintenance/1, /app/tasks/1
where: light / 1280 / 100 % / 10 (pointer on the control)
element: the label «حذف» of button.p-button.p-button-danger
wrong: 2.7:1 "حذف" button.p-button.p-button-danger[30] (rest 3.6:1; fg rgb(31,27,24) on rgb(190,18,60)) [/app/expenses/1] | … 4 more pages with the same defect, worded per page in ui-audit-findings.json
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 2.7:1 with the pointer on it (rgb(31,27,24) on rgb(190,18,60)); 3.6:1 at rest
steps: 1. Sign in with the audit account. 2. Open /app/expenses/1 (then the other pages listed). 3. Put the pointer on the label «حذف» of button.p-button.p-button-danger. 4. Measure the label's contrast while the pointer is on it.
how often: every time it was produced (8 measurements on 5 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~1~A/U008.png · shots/findings/social-cases~1~A/U008.png}  (the same pattern for 3 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (5 pages); not seen on the others
note: report ids: expenses/1/U008, social-cases/1/U008, procurement/purchase/1/U006, … (5 in ui-audit-findings.json)

[F-088] P2 — Text under 4.5:1 after switching to the light theme
pages: /app/expenses/1, /app/social-cases/1, /app/procurement/purchase/1, /app/procurement/maintenance/1, /app/tasks/1
where: dark / 1280 / 100 % / theme switch (top-bar toggle)
element: the text «حذف» in span.p-button-label (text colour rgb(31,27,24) on rgb(225,29,72))
wrong: 3.64:1 "حذف" on span.p-button-label (fg rgb(31,27,24) on rgb(225,29,72)) [/app/expenses/1] | … 4 more pages with the same defect, worded per page in ui-audit-findings.json
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 3.64:1 (rgb(31,27,24) on rgb(225,29,72))
steps: 1. Sign in with the audit account. 2. Open /app/expenses/1 (then the other pages listed). 3. Switch the theme with the top-bar toggle. 4. Measure again in the new theme.
how often: every time it was produced (8 measurements on 5 pages; viewpoints B)
evidence: e2e/screenshots/ui-audit/{shots/ready/expenses~1__B.png · shots/ready/social-cases~1__B.png}  (the same pattern for 3 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (5 pages); not seen on the others
note: report ids: expenses/1/U009, social-cases/1/U009, procurement/purchase/1/U007, … (5 in ui-audit-findings.json)

[F-089] P2 — Text under 4.5:1 inside a dialog
pages: /app/expenses/1, /app/social-cases/1, /app/procurement/purchase, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks/1, /app/chat, /app/broadcasts
where: light / 1280 / 100 % / 8 (every control clicked; dialogs, menus, dropdowns)
element: the text «حذف» in span.p-button-label
wrong: 3.64:1 "حذف" on span.p-button-label [/app/expenses/1] | … 9 more pages with the same defect, worded per page in ui-audit-findings.json
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/1 (then the other pages listed). 3. Measure the contrast of the text «حذف» in span.p-button-label.
how often: every time it was produced (10 measurements on 10 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~1~A/U010.png · shots/findings/social-cases~1~A/U010.png}  (the same pattern for 8 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (10 pages); not seen on the others
note: report ids: expenses/1/U010, social-cases/1/U010, procurement/purchase/U005, … (10 in ui-audit-findings.json)

[F-090] P2 — A number or Latin code does not read left-to-right inside Arabic text (outside tables)
pages: /app/expenses/edit-requests/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: h1 «10 #1» (page-header__title)
wrong: h1.page-header__title "10 #1" → 10 #1
expected: numbers and Latin codes read left-to-right inside Arabic   actual: the same on every page: measured values {"count":2}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/edit-requests/1. 3. Read h1 «10 #1» (page-header__title) as rendered (direction and isolation of the number or Latin code).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~edit-requests~1~A/U003.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: expenses/edit-requests/1/U003; 1 more place(s) with the same defect on this page are listed under the report id

[F-091] P2 — Fields in one row do not share a top edge
pages: /app/expenses/1/edit-request, /app/social-cases/new, /app/social-cases/1/edit, /app/procurement/purchase/new
where: light + dark / 1280, 1024, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: the fields of the form
wrong: fields at y≈495.56: control tops 521.66 (تاريخ المصروف), 543.75 (التوجيه المحاسبي * (هذا الحقل مطلوب)) [/app/expenses/1/edit-request] | fields at y≈2262.05: control tops 2288.14 (نوع المستند), 0 (رفع الملف) [/app/social-cases/new] | fields at y≈443.44: control tops 469.53 (تفاصيل الطلب), 0 (مرفق (اختياري)) [/app/procurement/purchase/new] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: labels, fields and marks line up; one-line controls one height (1 px)   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/1/edit-request (then the other pages listed). 3. Measure label and field start edges, the tops of fields in one row, and the height of every one-line control.
how often: every time it was produced (4 measurements on 4 pages; viewpoints A B C D G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/expenses~1~edit-request__A.png · shots/ready/social-cases~new__A.png}  (the same pattern for 2 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (4 pages); not seen on the others
note: report ids: expenses/1/edit-request/U004, social-cases/new/U003, social-cases/1/edit/U003, … (4 in ui-audit-findings.json)

[F-092] P2 — A number or Latin code does not read left-to-right inside Arabic text (outside tables)
pages: /app/expenses/1/edit-request
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: span «تفاصيل المصروف #1» (chart-card__title)
wrong: span.chart-card__title "تفاصيل المصروف #1" → #1
expected: numbers and Latin codes read left-to-right inside Arabic   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/1/edit-request. 3. Read span «تفاصيل المصروف #1» (chart-card__title) as rendered (direction and isolation of the number or Latin code).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~1~edit-request~A/U006.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: expenses/1/edit-request/U006

[F-093] P2 — A raw translation key is visible
pages: /app/expenses/1/edit-request
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: title «expense.form.line_items.title» on app-form-section
wrong: "expense.form.line_items.title" (English title, attr, app-form-section)
expected: no raw translation key   actual: the same on every page: measured values {"count":11}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/1/edit-request. 3. Inspect title «expense.form.line_items.title» on app-form-section: its title or aria-label shows a translation key.
how often: every time it was produced (2 measurements on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/expenses~1~edit-request__A.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: expenses/1/edit-request/U009, expenses/1/edit-request/U010

[F-094] P2 — Focused element is not brought into the viewport
pages: /app/expenses/1/edit-request
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: textarea «سبب التعديل (يُعرض للموافق)» (u-full.p-textarea)
wrong: textarea#reason.u-full.p-textarea[37] "سبب التعديل (يُعرض للموافق)" at y 755.11
expected: Tab order; Enter / Space activate; Escape closes; focus trapped in a dialog   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/1/edit-request. 3. Press Tab until textarea «سبب التعديل (يُعرض للموافق)» (u-full.p-textarea) has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~1~edit-request~A/U011.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: expenses/1/edit-request/U011

[F-095] P2 — A menu does not open fully inside the window or does not close by Escape
pages: /app/directions
where: light / 1280 / 100 % / 8 (every control clicked; dialogs, menus, dropdowns)
element: menu of "الإجراءات" leaves the window
wrong: menu of "الإجراءات" leaves the window
expected: lists and menus open inside the window and close on Escape   actual: see "wrong"
steps: 1. Sign in with the audit account. 2. Open /app/directions. 3. Open menu of "الإجراءات" leaves the window. 4. Check that the list lies inside the window and closes on Escape.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/directions~A__*.jpg}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: directions/U004

[F-096] P2 — Icons that play the same role are not one size
pages: /app/directions
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: button.row-actions__btn: 81 icons, 14×14 / 16×16
wrong: button.row-actions__btn: 81 icons, 14×14 / 16×16
expected: icons of one role one size and square; arrows point the RTL way   actual: the same on every page: measured values {"places":1}
steps: 1. Sign in with the audit account. 2. Open /app/directions. 3. Measure the icons that play one role (button.row-actions__btn: 81 icons, 14×14 / 16×16).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/directions~A/U007.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: directions/U007

[F-097] P2 — Choosing a page size of 50 or 100 changes the pager's text but not the rows
pages: /app/directions, /app/reports/directions
where: light / 1280 / 100 % / 6 (page 2 / last page / page size)
element: the pager: its page buttons, the last-page button and the rows-per-page select
wrong: Re-measured directly (data/verify/pager~directions.json): the page buttons work — page 2, page 3 and the last page (13 rows for 176–188 of 188) each brought their own row [/app/directions] | Re-measured directly (data/verify/pager~reports~directions.json): page 2 brought its 10 rows (26–35 of 35) and the first-page button its 25. Taken from Pass 2: after choo [/app/reports/directions]
expected: page 2 / last page / page size / sorts bring the rows the pager announces   actual: /app/directions: measured values {"page2":25,"should":25}; /app/reports/directions: measured values {"page2":10,"should":10}
steps: 1. Sign in with the audit account. 2. Open /app/directions (then the other pages listed). 3. Click page 2, then the last page, then choose 50 and 100 rows per page. 4. After each click compare the pager text, the rows on screen and the request in the network tab.
how often: every time it was produced (2 measurements on 2 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/directions~A__*.jpg · shots/state/reports~directions~A__*.jpg}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: re-worded after re-measurement: the page buttons work, only the page size does not; report ids: directions/U002, reports/directions/U002

[F-098] P2 — A filter option shows a raw value instead of a name
pages: /app/reports/agents-balance, /app/reports/reconciliation, /app/reports/researchers
where: light / 1280 / 100 % / 4 / 6 (filters)
element: option «[object Object]»
wrong: option "[object Object]" [/app/reports/agents-balance] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: no "undefined" / "null" / "NaN" / "[object Object]"   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/reports/agents-balance (then the other pages listed). 3. Open the filters panel. 4. Choose an option and press Apply. 5. Compare the rows with the pager text; press Clear.
how often: every time it was produced (3 measurements on 3 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/reports~agents-balance~A__*.jpg · shots/state/reports~reconciliation~A__*.jpg}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: reports/agents-balance/U005, reports/reconciliation/U006, reports/researchers/U005

[F-099] P2 — English text in the interface
pages: /app/reports/researchers
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: control name «Abdulrahman 0 0 0 0 0.00 0%» on tr
wrong: "Abdulrahman 0 0 0 0 0.00 0%" (English control name, control, tr[43])
expected: Arabic only; no English text or raw code   actual: the same on every page: measured values {"count":14}
steps: 1. Sign in with the audit account. 2. Open /app/reports/researchers. 3. Look for English or raw text in control name «Abdulrahman 0 0 0 0 0.00 0%» on tr (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/reports~researchers__A.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/researchers/U004

[F-100] P2 — English text in the interface
pages: /app/reports/researchers
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: control name «Hussain Emad 0 0 0 0 0.00 0%» on tr
wrong: "Hussain Emad 0 0 0 0 0.00 0%" (English control name, control, tr[44])
expected: Arabic only; no English text or raw code   actual: the same on every page: measured values {"count":14}
steps: 1. Sign in with the audit account. 2. Open /app/reports/researchers. 3. Look for English or raw text in control name «Hussain Emad 0 0 0 0 0.00 0%» on tr (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/reports~researchers__A.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/researchers/U004

[F-101] P2 — English text in the interface
pages: /app/reports/researchers
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: tr «Abdulrahman 0 0 0 0 0.00 0%»
wrong: tr[43] "Abdulrahman 0 0 0 0 0.00 0%" (visible: "Abdulrahman 0 0 0 0 0.00 0%")
expected: Arabic only; no English text or raw code   actual: the same on every page: measured values {"count":4}
steps: 1. Sign in with the audit account. 2. Open /app/reports/researchers. 3. Press Tab until tr «Abdulrahman 0 0 0 0 0.00 0%» has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/reports~researchers~A/U006.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/researchers/U006

[F-102] P2 — English text in the interface
pages: /app/reports/researchers
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: tr «Hussain Emad 0 0 0 0 0.00 0%»
wrong: tr[44] "Hussain Emad 0 0 0 0 0.00 0%" (visible: "Hussain Emad 0 0 0 0 0.00 0%")
expected: Arabic only; no English text or raw code   actual: the same on every page: measured values {"count":4}
steps: 1. Sign in with the audit account. 2. Open /app/reports/researchers. 3. Press Tab until tr «Hussain Emad 0 0 0 0 0.00 0%» has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/reports~researchers~A/U006.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/researchers/U006

[F-103] P2 — A number or Latin code does not read left-to-right inside Arabic text (outside tables)
pages: /app/social-cases/1, /app/procurement/purchase/1, /app/procurement/maintenance/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: h1 «حالة اختبار ١ #1» (page-header__title)
wrong: h1.page-header__title "حالة اختبار ١ #1" → #1 [/app/social-cases/1] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: numbers and Latin codes read left-to-right inside Arabic   actual: /app/social-cases/1: measured values {"count":2}; /app/procurement/purchase/1: measured values {"count":1}; /app/procurement/maintenance/1: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/social-cases/1 (then the other pages listed). 3. Read h1 «حالة اختبار ١ #1» (page-header__title) as rendered (direction and isolation of the number or Latin code).
how often: every time it was produced (3 measurements on 3 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/social-cases~1~A/U004.png · shots/findings/procurement~purchase~1~A/U002.png}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: social-cases/1/U004, procurement/purchase/1/U002, procurement/maintenance/1/U002

[F-104] P2 — A control's label is under 4.5:1
pages: /app/social-cases/1, /app/procurement/purchase/1
where: light / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: the label «الموافقة» of button.p-button.p-button-sm (text colour rgb(255,255,255) on rgb(16,185,129))
wrong: 2.5:1 "الموافقة" button.p-button.p-button-sm[30] fg rgb(255,255,255) on rgb(16,185,129) [/app/social-cases/1] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: measured values {"count":3}
steps: 1. Sign in with the audit account. 2. Open /app/social-cases/1 (then the other pages listed). 3. Measure the contrast of the label «الموافقة» of button.p-button.p-button-sm (text colour rgb(255,255,255) on rgb(16,185,129)).
how often: every time it was produced (2 measurements on 2 pages; viewpoints A C E G)
evidence: e2e/screenshots/ui-audit/{shots/findings/social-cases~1~A/U007.png · shots/findings/procurement~purchase~1~A/U005.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: social-cases/1/U007, procurement/purchase/1/U005

[F-105] P2 — A label's contrast is under 4.5:1 while the pointer is on it
pages: /app/social-cases/1, /app/procurement/purchase/1
where: light / 1280 / 100 % / 10 (pointer on the control)
element: the label «الموافقة» of button.p-button.p-button-sm
wrong: 4.4:1 "الموافقة" button.p-button.p-button-sm[30] (rest 2.5:1; fg rgb(255,255,255) on rgb(11,138,97)) [/app/social-cases/1] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 4.4:1 with the pointer on it (rgb(255,255,255) on rgb(11,138,97)); 2.5:1 at rest
steps: 1. Sign in with the audit account. 2. Open /app/social-cases/1 (then the other pages listed). 3. Put the pointer on the label «الموافقة» of button.p-button.p-button-sm. 4. Measure the label's contrast while the pointer is on it.
how often: every time it was produced (2 measurements on 2 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/findings/social-cases~1~A/U008.png · shots/findings/procurement~purchase~1~A/U006.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: social-cases/1/U008, procurement/purchase/1/U006

[F-106] P2 — Text contrast is under 4.5:1 (3:1 for large text)
pages: /app/social-cases/1, /app/procurement/purchase/1, /app/procurement/maintenance/1
where: light / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: the text «حذف» in span.p-button-label (text colour rgb(31,27,24) on rgb(225,29,72))
wrong: 3.6:1 "حذف" on span.p-button-label (fg rgb(31,27,24) on rgb(225,29,72), 12px, control) [/app/social-cases/1] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 3.6:1 (rgb(31,27,24) on rgb(225,29,72))
steps: 1. Sign in with the audit account. 2. Open /app/social-cases/1 (then the other pages listed). 3. Measure the contrast of the text «حذف» in span.p-button-label (text colour rgb(31,27,24) on rgb(225,29,72)).
how often: every time it was produced (5 measurements on 3 pages; viewpoints A C E G)
evidence: e2e/screenshots/ui-audit/{shots/findings/social-cases~1~A/U006.png · shots/findings/procurement~purchase~1~A/U004.png}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: social-cases/1/U006, procurement/purchase/1/U004, procurement/maintenance/1/U004

[F-107] P2 — "undefined", "null", "NaN" or "[object Object]" is on screen
pages: /app/hr, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: aria-label «[object Object]» on nav.section-nav.section-nav--hr
wrong: "[object Object]" (English aria-label, attr, nav.section-nav.section-nav--hr) [/app/hr] | … 6 more pages with the same defect, worded per page in ui-audit-findings.json
expected: no "undefined" / "null" / "NaN" / "[object Object]"   actual: /app/hr: measured values {"count":1}; /app/hr/employees: measured values {"count":13}; /app/hr/employees/1/salaries: measured values {"count":13}; /app/hr/attendance: measured values {"count":17}; /app/hr/kpi: measured values {"count":13}; … 2 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/hr (then the other pages listed). 3. Look at aria-label «[object Object]» on nav.section-nav.section-nav--hr.
how often: every time it was produced (14 measurements on 7 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/hr__A.png · shots/findings/hr~A/U004.png}  (the same pattern for 12 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (7 pages); not seen on the others
note: report ids: hr/U003, hr/U004, hr/employees/U004, … (14 in ui-audit-findings.json)

[F-108] P2 — English text in the interface
pages: /app/hr/attendance, /app/hr/salaries
where: light / 1280 / 100 % / 8 (every control clicked; dialogs, menus, dropdowns)
element: 2024 (list of "dropdown trigger")؛ 2025 (list of "dropdown trigger")؛ 2026 (list of "dropdown trigger")؛ 2027 (list of "dropdown trigger")؛ 2024 (list
wrong: 2024 (list of "dropdown trigger")؛ 2025 (list of "dropdown trigger")؛ 2026 (list of "dropdown trigger")؛ 2027 (list of "dropdown trigger")؛ 2024 (list of "2026")؛ 2025 (l [/app/hr/attendance] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: Arabic only; no English text or raw code   actual: the same on every page: values in the line above: 2024, 2025, 2026, 2027, 2024, 2026
steps: 1. Sign in with the audit account. 2. Open /app/hr/attendance (then the other pages listed). 3. Look for English or raw text in 2024 (list of "dropdown trigger")؛ 2025 (list of "dropdown trigger")؛ 2026 (list of "dropdown trigger")؛ 2027 (list of "dropdown trigger")؛ 2024 (list (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (2 measurements on 2 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/hr~attendance~A__*.jpg · shots/state/hr~salaries~A__*.jpg}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: hr/attendance/U006, hr/salaries/U006

[F-109] P2 — A label's contrast is under 4.5:1 while the pointer is on it
pages: /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/chat
where: light + dark / 1280 / 100 % / 10 (pointer on the control)
element: the label «حذف» of button.row-actions__btn.row-actions__btn--danger
wrong: 4.3:1 "حذف" button.row-actions__btn.row-actions__btn--danger[42] (rest 5.7:1; fg rgb(225,29,72) on rgb(255,241,242)) [/app/procurement/purchase] | … 3 more pages with the same defect, worded per page in ui-audit-findings.json
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: /app/procurement/purchase: contrast 4.3:1 with the pointer on it (rgb(225,29,72) on rgb(255,241,242)); 5.7:1 at rest; /app/procurement/maintenance: contrast 4.3:1 with the pointer on it (rgb(225,29,72) on rgb(255,241,242)); 5.7:1 at rest; /app/procurement/suppliers: contrast 4.3:1 with the pointer on it (rgb(225,29,72) on rgb(255,241,242)); 5.7:1 at rest; /app/chat: contrast 4.3:1 with the pointer on it (rgb(225,29,72) on rgb(255,241,242)); 4.7:1 at rest
steps: 1. Sign in with the audit account. 2. Open /app/procurement/purchase (then the other pages listed). 3. Put the pointer on the label «حذف» of button.row-actions__btn.row-actions__btn--danger. 4. Measure the label's contrast while the pointer is on it.
how often: every time it was produced (9 measurements on 4 pages; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/procurement~purchase~A/U004.png · shots/findings/procurement~maintenance~A/U004.png}  (the same pattern for 2 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (4 pages); not seen on the others
note: report ids: procurement/purchase/U004, procurement/maintenance/U004, procurement/suppliers/U004, … (4 in ui-audit-findings.json)

[F-110] P2 — English text in the interface
pages: /app/procurement/purchase/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: text «equipment» on dd.key-value-list__value
wrong: "equipment" (English text, content, dd.key-value-list__value)
expected: Arabic only; no English text or raw code   actual: the same on every page: measured values {"count":2}
steps: 1. Sign in with the audit account. 2. Open /app/procurement/purchase/1. 3. Look for English or raw text in text «equipment» on dd.key-value-list__value (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/procurement~purchase~1__A.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: procurement/purchase/1/U009

[F-111] P2 — English text in the interface
pages: /app/procurement/purchase/1, /app/procurement/maintenance/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: text «medium» on dd.key-value-list__value
wrong: "medium" (English text, content, dd.key-value-list__value) [/app/procurement/purchase/1] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: Arabic only; no English text or raw code   actual: /app/procurement/purchase/1: measured values {"count":2}; /app/procurement/maintenance/1: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/procurement/purchase/1 (then the other pages listed). 3. Look for English or raw text in text «medium» on dd.key-value-list__value (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (2 measurements on 2 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/procurement~purchase~1__A.png · shots/ready/procurement~maintenance~1__A.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: procurement/purchase/1/U009, procurement/maintenance/1/U009

[F-112] P2 — A button stays enabled with nothing to send, and does nothing when clicked
pages: /app/chat
where: light / 1280 / 100 % / 8 (every control clicked; dialogs, menus, dropdowns)
element: button «إرسال» (p-button.p-button-icon-only)
wrong: button.p-button.p-button-icon-only[33] "إرسال" — no message typed
expected: every control does something visible when clicked   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/chat. 3. Click button «إرسال» (p-button.p-button-icon-only) once. 4. Watch the page, the network tab and the toasts.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/findings/chat~A/U002.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: chat/U002

[F-113] P2 — Controls of one kind are not one size: p-button.p-button-danger.p-button-sm
pages: /app/chat
where: light + dark / 360 / 100 % / 2 (ready)
element: p-button.p-button-danger.p-button-sm
wrong: small buttons: height 50.8, font 12 (design: 30px / 12px)
expected: one kind of control, one size (small button 30 px / 12 px; 1 px)   actual: the same on every page: measured values {"count":2}
steps: 1. Sign in with the audit account. 2. Open /app/chat. 3. Measure the boxes of the controls of one kind (p-button.p-button-danger.p-button-sm).
how often: every time it was produced (1 measurement on 1 page; viewpoints E F)
evidence: e2e/screenshots/ui-audit/{shots/findings/chat~E/U003.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: chat/U003; 2 more place(s) with the same defect on this page are listed under the report id

[F-114] P2 — Text under 4.5:1 after switching to the dark theme
pages: /app/chat
where: light / 1280 / 100 % / theme switch (top-bar toggle)
element: the text «نعم» in button.chat-poll-option.direction-trail__chip
wrong: 1.61:1 "نعم" on button.chat-poll-option.direction-trail__chip[52] (fg rgb(74,72,69) on rgb(42,40,37))
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 1.61:1 (rgb(74,72,69) on rgb(42,40,37))
steps: 1. Sign in with the audit account. 2. Open /app/chat. 3. Switch the theme with the top-bar toggle. 4. Measure again in the new theme.
how often: every time it was produced (2 measurements on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/ready/chat__A.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: chat/U006

[F-115] P2 — Text under 4.5:1 after switching to the light theme
pages: /app/chat
where: dark / 1280 / 100 % / theme switch (top-bar toggle)
element: the text «نعم» in button.chat-poll-option.direction-trail__chip
wrong: 1.56:1 "نعم" on button.chat-poll-option.direction-trail__chip[52] (fg rgb(190,175,167) on rgb(226,220,212))
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 1.56:1 (rgb(190,175,167) on rgb(226,220,212))
steps: 1. Sign in with the audit account. 2. Open /app/chat. 3. Switch the theme with the top-bar toggle. 4. Measure again in the new theme.
how often: every time it was produced (2 measurements on 1 page; viewpoints B)
evidence: e2e/screenshots/ui-audit/{shots/ready/chat__B.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: chat/U007

[F-116] P2 — An interactive element shows no visible focus ring when it is focused by keyboard
pages: /app/chat
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: textarea «اكتب رسالتك…» (chat-composer-input.p-textarea)
wrong: textarea.chat-composer-input.p-textarea[59] "اكتب رسالتك…" — ring rgb(255,255,255), 15px, on rgb(244,243,241): 1.11:1 (pixels; a focus indicator needs 3:1)
expected: a visible focus ring (≥ 3:1) on every focused control   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/chat. 3. Press Tab until textarea «اكتب رسالتك…» (chat-composer-input.p-textarea) has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/chat~A/U009.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: chat/U009

[F-117] P2 — A number or Latin code does not read left-to-right inside Arabic text (outside tables)
pages: /app/activity, /app/activity/mine
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: td «تم الموافقة على العهدة الشخصية #1 للموظف hossam ismaiel»
wrong: td "تم الموافقة على العهدة الشخصية #1 للموظف hossam ismaiel" → #1 [/app/activity] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: numbers and Latin codes read left-to-right inside Arabic   actual: the same on every page: measured values {"count":6}
steps: 1. Sign in with the audit account. 2. Open /app/activity (then the other pages listed). 3. Read td «تم الموافقة على العهدة الشخصية #1 للموظف hossam ismaiel» as rendered (direction and isolation of the number or Latin code).
how often: every time it was produced (2 measurements on 2 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/activity~A/U004.png · shots/findings/activity~mine~A/U004.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: activity/U004, activity/mine/U004

[F-118] P2 — English text in the interface
pages: /app/activity, /app/activity/mine
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: «approved» (raw code, td)
wrong: "approved" (raw code, td) [/app/activity] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: Arabic only; no English text or raw code   actual: the same on every page: measured values {"count":5}
steps: 1. Sign in with the audit account. 2. Open /app/activity (then the other pages listed). 3. Look for English or raw text in «approved» (raw code, td) (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (2 measurements on 2 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/activity__A.png · shots/ready/activity~mine__A.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: activity/U006, activity/mine/U006

[F-119] P2 — Controls of one kind are not one size: tile-link
pages: /app/reports
where: light + dark / 1024, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: tile-link
wrong: heights 133.2 / 142.4 (4)
expected: one kind of control, one size (small button 30 px / 12 px; 1 px)   actual: the same on every page: heights 133.2/142.4 px
steps: 1. Sign in with the audit account. 2. Open /app/reports. 3. Measure the boxes of the controls of one kind (tile-link).
how often: every time it was produced (1 measurement on 1 page; viewpoints C D G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/reports~C/U004.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/U004; 2 more place(s) with the same defect on this page are listed under the report id

[F-120] P2 — Text contrast is under 4.5:1 (3:1 for large text)
pages: /app/reports
where: light / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: the text «377,258.85» in span.dash-insight__value.u-bidi (text colour rgb(16,185,129) on rgb(248,250,252))
wrong: 2.4:1 "377,258.85" on span.dash-insight__value.u-bidi (fg rgb(16,185,129) on rgb(248,250,252), 16px, content)
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 2.4:1 (rgb(16,185,129) on rgb(248,250,252))
steps: 1. Sign in with the audit account. 2. Open /app/reports. 3. Measure the contrast of the text «377,258.85» in span.dash-insight__value.u-bidi (text colour rgb(16,185,129) on rgb(248,250,252)).
how often: every time it was produced (1 measurement on 1 page; viewpoints A C E G)
evidence: e2e/screenshots/ui-audit/{shots/findings/reports~A/U005.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/U005

[F-121] P2 — Text contrast is under 4.5:1 (3:1 for large text)
pages: /app/reports
where: light / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: the text «0.00» in span.dash-insight__value.u-bidi (text colour rgb(217,119,6) on rgb(248,250,252))
wrong: 3:1 "0.00" on span.dash-insight__value.u-bidi (fg rgb(217,119,6) on rgb(248,250,252), 16px, content)
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 3:1 (rgb(217,119,6) on rgb(248,250,252))
steps: 1. Sign in with the audit account. 2. Open /app/reports. 3. Measure the contrast of the text «0.00» in span.dash-insight__value.u-bidi (text colour rgb(217,119,6) on rgb(248,250,252)).
how often: every time it was produced (1 measurement on 1 page; viewpoints A C E G)
evidence: e2e/screenshots/ui-audit/{shots/findings/reports~A/U005.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/U005

[F-122] P2 — Text contrast is under 4.5:1 (3:1 for large text)
pages: /app/reports
where: light / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: the text «832,349.65» in span.dash-insight__value.u-bidi (text colour rgb(244,63,94) on rgb(248,250,252))
wrong: 3.5:1 "832,349.65" on span.dash-insight__value.u-bidi (fg rgb(244,63,94) on rgb(248,250,252), 16px, content)
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 3.5:1 (rgb(244,63,94) on rgb(248,250,252))
steps: 1. Sign in with the audit account. 2. Open /app/reports. 3. Measure the contrast of the text «832,349.65» in span.dash-insight__value.u-bidi (text colour rgb(244,63,94) on rgb(248,250,252)).
how often: every time it was produced (1 measurement on 1 page; viewpoints A C E G)
evidence: e2e/screenshots/ui-audit/{shots/findings/reports~A/U005.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/U005

[F-123] P2 — Text contrast is under 4.5:1 (3:1 for large text)
pages: /app/reports
where: light / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: the text «363,937.66» in span.dash-insight__value.u-bidi (text colour rgb(59,130,246) on rgb(248,250,252))
wrong: 3.5:1 "363,937.66" on span.dash-insight__value.u-bidi (fg rgb(59,130,246) on rgb(248,250,252), 16px, content)
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 3.5:1 (rgb(59,130,246) on rgb(248,250,252))
steps: 1. Sign in with the audit account. 2. Open /app/reports. 3. Measure the contrast of the text «363,937.66» in span.dash-insight__value.u-bidi (text colour rgb(59,130,246) on rgb(248,250,252)).
how often: every time it was produced (1 measurement on 1 page; viewpoints A C E G)
evidence: e2e/screenshots/ui-audit/{shots/findings/reports~A/U005.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/U005

[F-124] P2 — Text under 4.5:1 after switching to the light theme
pages: /app/reports
where: dark / 1280 / 100 % / theme switch (top-bar toggle)
element: the text «75,972.75» in span.dash-insight__value.u-bidi (text colour rgb(16,185,129) on rgb(248,250,252))
wrong: 2.42:1 "75,972.75" on span.dash-insight__value.u-bidi (fg rgb(16,185,129) on rgb(248,250,252))
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 2.42:1 (rgb(16,185,129) on rgb(248,250,252))
steps: 1. Sign in with the audit account. 2. Open /app/reports. 3. Switch the theme with the top-bar toggle. 4. Measure again in the new theme.
how often: every time it was produced (2 measurements on 1 page; viewpoints B)
evidence: e2e/screenshots/ui-audit/{shots/ready/reports__B.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/U007

[F-125] P2 — Text under 4.5:1 after switching to the light theme
pages: /app/reports
where: dark / 1280 / 100 % / theme switch (top-bar toggle)
element: the text «0.00» in span.dash-insight__value.u-bidi (text colour rgb(217,119,6) on rgb(248,250,252))
wrong: 3.04:1 "0.00" on span.dash-insight__value.u-bidi (fg rgb(217,119,6) on rgb(248,250,252))
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 3.04:1 (rgb(217,119,6) on rgb(248,250,252))
steps: 1. Sign in with the audit account. 2. Open /app/reports. 3. Switch the theme with the top-bar toggle. 4. Measure again in the new theme.
how often: every time it was produced (1 measurement on 1 page; viewpoints B)
evidence: e2e/screenshots/ui-audit/{shots/ready/reports__B.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/U007

[F-126] P2 — Text under 4.5:1 after switching to the light theme
pages: /app/reports
where: dark / 1280 / 100 % / theme switch (top-bar toggle)
element: the text «832,349.65» in span.dash-insight__value.u-bidi (text colour rgb(244,63,94) on rgb(248,250,252))
wrong: 3.51:1 "832,349.65" on span.dash-insight__value.u-bidi (fg rgb(244,63,94) on rgb(248,250,252))
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 3.51:1 (rgb(244,63,94) on rgb(248,250,252))
steps: 1. Sign in with the audit account. 2. Open /app/reports. 3. Switch the theme with the top-bar toggle. 4. Measure again in the new theme.
how often: every time it was produced (1 measurement on 1 page; viewpoints B)
evidence: e2e/screenshots/ui-audit/{shots/ready/reports__B.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/U007

[F-127] P2 — Text under 4.5:1 after switching to the light theme
pages: /app/reports
where: dark / 1280 / 100 % / theme switch (top-bar toggle)
element: the text «363,937.66» in span.dash-insight__value.u-bidi (text colour rgb(59,130,246) on rgb(248,250,252))
wrong: 3.52:1 "363,937.66" on span.dash-insight__value.u-bidi (fg rgb(59,130,246) on rgb(248,250,252))
expected: contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes   actual: the same on every page: contrast 3.52:1 (rgb(59,130,246) on rgb(248,250,252))
steps: 1. Sign in with the audit account. 2. Open /app/reports. 3. Switch the theme with the top-bar toggle. 4. Measure again in the new theme.
how often: every time it was produced (2 measurements on 1 page; viewpoints B)
evidence: e2e/screenshots/ui-audit/{shots/ready/reports__B.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/U007

[F-128] P2 — The sign-in page shows an English placeholder and, at 1280, a footer line under 4.5:1
pages: the shell (every page)
where: light + dark / 1280, 360 / 100 % / shell checks (any page)
element: the sign-in form's e-mail field (its placeholder) and the line «v1.0 — مؤسسة نجيب سليم الخيرية» under the form
wrong: placeholder="name@example.com" on the e-mail field (English) in every viewpoint; the line under the form, «v1.0 — مؤسسة نجيب سليم الخيرية», has a contrast of 1.87:1 at 1280 px (light and dark); 0 contrast failures at 360 px
expected: Arabic only; text contrast ≥ 4.5:1   actual: placeholder "name@example.com"; footer contrast 1.87:1 at 1280 px
steps: 1. Open /app/login in a fresh browser window (not signed in). 2. Look at the e-mail field's placeholder. 3. At 1280 px wide, measure the contrast of the line under the form.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B E F)
evidence: e2e/screenshots/ui-audit/shots/shell/login~A.jpg · shots/shell/login~E.jpg
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: shell/SH007, shell/SH008, shell/SH009, … (4 in ui-audit-findings.json)

[F-129] P2 — After signing in, the user is not sent back to the page that was asked for
pages: the shell (every page)
where: light / 1280 / 100 % / shell checks (any page)
element: the address a not-signed-in user is sent to, and where he lands after signing in
wrong: /app/custodies was opened while not signed in → the address became /app/login?returnUrl=%2F (the parameter holds "/" instead of "/app/custodies") → after signing in the user landed on /app/dashboard
expected: returnUrl holds the page that was asked for, and the user lands on it after signing in   actual: returnUrl = "/"; landed on /app/dashboard
steps: 1. Sign out. 2. Open /app/custodies: the address becomes /app/login?returnUrl=%2F. 3. Sign in: you land on /app/dashboard, not on /app/custodies.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: none
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: shell/SH011

[F-130] P2 — The sidebar's active item is drawn with its letters on top of each other
pages: the shell (every page)
where: light / 1280 / 100 % / 2 (ready)
element: «العهد» in the active sidebar pill on /app/custodies at 1280: the letters overlap (4× crop of the whole-page screenshot); the same word as the breadcr
wrong: «العهد» in the active sidebar pill on /app/custodies at 1280: the letters overlap (4× crop of the whole-page screenshot); the same word as the breadcrumb above it is clean. The same font and size as the breadcrumb; the browser paints it with the SemiBold face while the computed weight is 400.
expected: the label is readable at 100 % scale, as it is at 200 % and 400 %   actual: the label's layout box is right (its width equals what the browser measures for the text); the browser paints it with the same web font, weight and size as labels that render cleanly; garbled at 100 %, in the headless and in a visible Edge window; clean at 200 % and 400 % device scale and on a plain page with the same font file
steps: 1. Sign in with the audit account. 2. Open . 3. Look at the active item of the sidebar.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/verify/zoom-sidebar-active.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: shell/M025; a console warning that recurs; the page list is in UI-UX-AUDIT.md

[F-131] P2 — There is no bottom navigation on a phone
pages: the shell (every page)
where: light + dark / 360 / 100 % / shell checks (any page)
element: the bottom of a 360 px wide window
wrong: no bottom navigation on a phone at 360 px (light and dark): the only navigation is the drawer behind the menu button
expected: a bottom navigation bar on phones (the project has a component app-bottom-nav for it; it is never shown)   actual: see "wrong"
steps: 1. Sign in on a 360 px wide window. 2. Look at the bottom of any page: there is no navigation bar.
how often: every time it was produced (1 measurement on 1 page; viewpoints E F)
evidence: e2e/screenshots/ui-audit/shots/shell/sidebar-drawer~E.jpg
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: shell/SH003, shell/SH005

[F-132] P2 — Three icon-only links of the collapsed sidebar have no name
pages: the shell (every page)
where: light / 1280, 1024 / 100 % / shell checks (any page)
element: the sidebar collapsed to 64 px: the links «المشتريات والموردون», «المهام والمحادثة» and «الإدارة»
wrong: with the sidebar collapsed (64 px wide, 12 links) three icon-only links have neither a title attribute nor an aria-label — at 1280 and at 1024; the collapse toggle then says «توسيع القائمة»; the page does not scroll sideways
expected: every link has an accessible name in Arabic   actual: 3 of 12 links without a name
steps: 1. Sign in. 2. Press the sidebar's collapse toggle (the sidebar becomes 64 px wide). 3. Inspect the three icon-only links: no title, no aria-label.
how often: every time it was produced (1 measurement on 1 page; viewpoints A C)
evidence: e2e/screenshots/ui-audit/shots/shell/sidebar-collapsed~A.jpg
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: shell/SH001, shell/SH002

[F-133] P2 — On a phone the notification panel opens partly outside the window
pages: the shell (every page)
where: light + dark / 360 / 100 % / shell checks (any page)
element: the notification panel that opens from the bell in the top bar
wrong: panel 331×574 px at x 94, y 78 → its right edge is at x 425 in a 360 px window: 65 px of the panel are outside; 5 items, none marked unread; light and dark
expected: the panel lies inside the window   actual: x 94 + 331 px = 425 px in a 360 px window (65 px outside)
steps: 1. Sign in on a 360 px wide window. 2. Press the bell in the top bar. 3. Measure the panel against the window.
how often: every time it was produced (1 measurement on 1 page; viewpoints E F)
evidence: e2e/screenshots/ui-audit/shots/shell/bell~E.jpg · shots/shell/bell~F.jpg
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: shell/SH004, shell/SH006

[F-134] P2 — Pages of one kind do not keep the primary action height in one place (list)
pages: several pages of one kind
where: light / 1280 / 100 % / 2 (ready)
element: the sidebar item, the breadcrumb and the page title
wrong: 41px: treasury, custodies/tracking | 38px: custodies, expenses | 30px: custodies/mine, transfers, expenses/mine, directions, social-cases, social-cases/mine, hr/attendanc
expected: title, primary action and tabs at the same place on pages of one kind (1 px)   actual: the same on every page: values in the line above: 41, 38, 30
steps: 1. Sign in with the audit account. 2. On each page named in "wrong", compare the sidebar's active item, the breadcrumb and the page title.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: none
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: (cross-page: list)/X-E1-2

[F-135] P2 — Pages of one kind do not keep the primary action top (px below the content top) in one place (list)
pages: several pages of one kind
where: light / 1280 / 100 % / 2 (ready)
element: the sidebar item, the breadcrumb and the page title
wrong: 24px: treasury, custodies, custodies/mine, custodies/tracking, transfers, expenses/mine, directions, social-cases, social-cases/mine, hr/attendance, hr/salaries, procurem
expected: title, primary action and tabs at the same place on pages of one kind (1 px)   actual: the same on every page: values in the line above: 24, 26
steps: 1. Sign in with the audit account. 2. On each page named in "wrong", compare the sidebar's active item, the breadcrumb and the page title.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: none
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: (cross-page: list)/X-E1-1

[F-136] P2 — Pages of one kind do not keep the tab bar top (px below the content top) in one place (detail)
pages: several pages of one kind
where: light / 1280 / 100 % / 2 (ready)
element: the sidebar item, the breadcrumb and the page title
wrong: 735px: custodies/1 | 846px: social-cases/1
expected: title, primary action and tabs at the same place on pages of one kind (1 px)   actual: the same on every page: values in the line above: 735, 1, 846, 1
steps: 1. Sign in with the audit account. 2. On each page named in "wrong", compare the sidebar's active item, the breadcrumb and the page title.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: none
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: (cross-page: detail)/X-E1-5

[F-137] P2 — Pages of one kind do not keep the tab bar top (px below the content top) in one place (list)
pages: several pages of one kind
where: light / 1280 / 100 % / 2 (ready)
element: the sidebar item, the breadcrumb and the page title
wrong: 208px: custodies/mine | 210px: custodies/mine/movements | 115px: custodies/return-requests | 86px: transfers
expected: title, primary action and tabs at the same place on pages of one kind (1 px)   actual: the same on every page: values in the line above: 208, 210, 115, 86
steps: 1. Sign in with the audit account. 2. On each page named in "wrong", compare the sidebar's active item, the breadcrumb and the page title.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: none
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: (cross-page: list)/X-E1-3

[F-138] P2 — Pages of one kind do not keep the title top (px below the content top) in one place (form)
pages: several pages of one kind
where: light / 1280 / 100 % / 2 (ready)
element: the sidebar item, the breadcrumb and the page title
wrong: 24px: treasury/new, treasury/transfer, treasury/1/edit, custodies/new, custodies/1/edit, transfers/new, expenses/new, expenses/1/edit-request, social-cases/new, social-ca
expected: title, primary action and tabs at the same place on pages of one kind (1 px)   actual: the same on every page: values in the line above: 24, 1, 1, 1, 1, 1
steps: 1. Sign in with the audit account. 2. On each page named in "wrong", compare the sidebar's active item, the breadcrumb and the page title.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: none
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: (cross-page: form)/X-E1-4

[F-139] P3 — Text is ellipsized and nothing shows the full text (no title / aria-label)
pages: /app/dashboard
where: light + dark / 1280 / 100 % / 2 (ready)
element: 7 element(s), 0 in table cells. span.dash-activity__text "تصدير expenses بصيغة xlsx (176 صف)" (206.47px wide, needs 216px); span.dash-activity__text "
wrong: 7 element(s), 0 in table cells. span.dash-activity__text "تصدير expenses بصيغة xlsx (176 صف)" (206.47px wide, needs 216px); span.dash-activity__text "تصدير expenses بصيغة
expected: nothing cut off; 0 px of sideways scroll   actual: the same on every page: 206.47 px wide, the text needs 216 px (96 %)
steps: 1. Sign in with the audit account. 2. Open /app/dashboard. 3. Measure the box of 7 element(s), 0 in table cells. span.dash-activity__text "تصدير expenses بصيغة xlsx (176 صف)" (206.47px wide, needs 216px); span.dash-activity__text " and the width its text needs (scrollWidth).
how often: every time it was produced (1 measurement on 1 page; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/dashboard~A/U009.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: dashboard/U009

[F-140] P3 — Text is ellipsized and nothing shows the full text (no title / aria-label)
pages: /app/dashboard, /app/reports
where: light + dark / 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: 2 element(s), 0 in table cells. span "المصروفات" (40.67px wide, needs 61px); span "تحويل أموال" (40.66px wide, needs 67px)
wrong: 2 element(s), 0 in table cells. span "المصروفات" (40.67px wide, needs 61px); span "تحويل أموال" (40.66px wide, needs 67px) [/app/dashboard] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: nothing cut off; 0 px of sideways scroll   actual: /app/dashboard: 40.67 px wide, the text needs 61 px (67 %); /app/reports: 83 px wide, the text needs 112 px (74 %)
steps: 1. Sign in with the audit account. 2. Open /app/dashboard (then the other pages listed). 3. Measure the box of 2 element(s), 0 in table cells. span "المصروفات" (40.67px wide, needs 61px); span "تحويل أموال" (40.66px wide, needs 67px) and the width its text needs (scrollWidth).
how often: every time it was produced (2 measurements on 2 pages; viewpoints C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/dashboard__C.png · shots/ready/reports__E.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: dashboard/U011, reports/U011

[F-141] P3 — Text is ellipsized and nothing shows the full text (no title / aria-label)
pages: /app/dashboard, /app/custodies/1, /app/transfers, /app/expenses, /app/hr/kpi, /app/tasks/1, /app/chat, /app/notifications, /app/settings
where: light + dark / 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: 4 element(s), 0 in table cells. span.topbar__crumb.topbar__crumb--current "الرئيسية" (42px wide, needs 44px); span "إنشاء عهدة جديدة" (83px wide, need
wrong: 4 element(s), 0 in table cells. span.topbar__crumb.topbar__crumb--current "الرئيسية" (42px wide, needs 44px); span "إنشاء عهدة جديدة" (83px wide, needs 101px); span "الحا [/app/dashboard] | … 8 more pages with the same defect, worded per page in ui-audit-findings.json
expected: nothing cut off; 0 px of sideways scroll   actual: /app/dashboard: 42 px wide, the text needs 44 px (95 %); /app/custodies/1: 19.09 px wide, the text needs 28 px (68 %); /app/transfers: 42 px wide, the text needs 53 px (79 %); /app/expenses: 42 px wide, the text needs 61 px (69 %); /app/hr/kpi: 68 px wide, the text needs 73 px (93 %); … 4 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/dashboard (then the other pages listed). 3. Measure the box of 4 element(s), 0 in table cells. span.topbar__crumb.topbar__crumb--current "الرئيسية" (42px wide, needs 44px); span "إنشاء عهدة جديدة" (83px wide, need and the width its text needs (scrollWidth).
how often: every time it was produced (9 measurements on 9 pages; viewpoints C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/dashboard~E/U012.png · shots/findings/custodies~1~E/U012.png}  (the same pattern for 7 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (9 pages); not seen on the others
note: report ids: dashboard/U012, custodies/1/U012, transfers/U004, … (9 in ui-audit-findings.json)

[F-142] P3 — The organisation's name in the sidebar is cut to "…" and no tooltip shows it in full
pages: /app/dashboard, /app/treasury, /app/treasury/new, /app/treasury/transfer, /app/treasury/1, /app/treasury/1/edit, /app/custodies, /app/custodies/new, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/custodies/1/edit, /app/transfers, /app/transfers/new, /app/transfers/1, /app/expenses, /app/expenses/new, /app/expenses/mine, /app/expenses/1, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/expenses/1/edit-request, /app/directions, /app/reports/agents-balance, /app/reports/case-expenses, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/new, /app/social-cases/mine, /app/social-cases/1, /app/social-cases/1/edit, /app/hr, /app/hr/employees, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salaries/1, /app/hr/salaries/1/edit, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/purchase/new, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/new, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks, /app/tasks/new, /app/tasks/1, /app/chat, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/users/new, /app/users/1, /app/users/1/edit, /app/settings, /app/profile, /app/reports
where: light + dark / 1280, 1024, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: span «مؤسسة نجيب سليم للأعمال الخيرية» (sidebar__brand-name)
wrong: span.sidebar__brand-name "مؤسسة نجيب سليم للأعمال الخيرية" (179px wide, needs 218px) [/app/dashboard] | … 71 more pages with the same defect, worded per page in ui-audit-findings.json
expected: nothing cut off; 0 px of sideways scroll   actual: the same on every page: 179 px wide, the text needs 218 px (82 %)
steps: 1. Sign in with the audit account. 2. Open /app/dashboard (then the other pages listed). 3. Measure the box of span «مؤسسة نجيب سليم للأعمال الخيرية» (sidebar__brand-name) and the width its text needs (scrollWidth).
how often: every time it was produced (72 measurements on 72 pages; viewpoints A B C D G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/dashboard~A/U010.png · shots/findings/treasury~A/U010.png}  (the same pattern for 70 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (72 pages); not seen on the others
note: report ids: dashboard/U010, treasury/U010, treasury/new/U004, … (72 in ui-audit-findings.json)

[F-143] P3 — Gaps between siblings of one group are not equal
pages: /app/dashboard
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: section.bento__widget (flex container)
wrong: section.bento__widget (flex, 5 children): gaps 12, 12, 24, 12
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/dashboard. 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/dashboard~A/U013.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: dashboard/U013

[F-144] P3 — English words inside Arabic text (resource names shown raw)
pages: /app/dashboard, /app/expenses/new, /app/expenses/1/edit, /app/expenses/1/edit-request, /app/hr, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase/new, /app/procurement/maintenance/new, /app/profile
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: span «تصدير expenses بصيغة xlsx (176 صف)» (dash-activity__text)
wrong: span.dash-activity__text "تصدير expenses بصيغة xlsx (176 صف)" → expenses [/app/dashboard] | p.field__hint "PDF أو JPG أو PNG أو DOC أو DOCX — بحد أقصى 2 ميجابايت — رفع ملف جديد " → JPG, PNG, DOC, DOCX [/app/expenses/new] | a.section-nav__link "مؤشرات الأداء الرئيسية (KPI)" → KPI [/app/hr] | … 11 more pages with the same defect, worded per page in ui-audit-findings.json
expected: Arabic only; no English text or raw code   actual: /app/dashboard: measured values {"count":8}; /app/expenses/new: measured values {"count":1}; /app/expenses/1/edit: measured values {"count":1}; /app/expenses/1/edit-request: measured values {"count":1}; /app/hr: measured values {"count":1}; … 9 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/dashboard (then the other pages listed). 3. Look for English or raw text in span «تصدير expenses بصيغة xlsx (176 صف)» (dash-activity__text) (visible text, accessible name, title, aria-label, options).
how often: every time it was produced (14 measurements on 14 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/dashboard~A/U014.png · shots/findings/expenses~new~A/U016.png}  (the same pattern for 12 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (14 pages); not seen on the others
note: report ids: dashboard/U014, expenses/new/U016, expenses/1/edit/U015, … (14 in ui-audit-findings.json)

[F-145] P3 — An unstyled frame is painted on first open
pages: /app/dashboard, /app/treasury, /app/treasury/new, /app/treasury/transfer, /app/treasury/1, /app/treasury/1/edit, /app/custodies, /app/custodies/new, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/custodies/1/edit, /app/transfers, /app/transfers/new, /app/transfers/1, /app/expenses, /app/expenses/new, /app/expenses/mine, /app/expenses/1, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/expenses/1/edit-request, /app/directions, /app/reports/agents-balance, /app/reports/case-expenses, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/new, /app/social-cases/mine, /app/social-cases/1, /app/social-cases/1/edit, /app/hr, /app/hr/employees, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salaries/1, /app/hr/salaries/1/edit, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/purchase/new, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/new, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks, /app/tasks/new, /app/tasks/1, /app/chat, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/users/new, /app/users/1, /app/users/1/edit, /app/settings, /app/profile, /app/forbidden, /app/not-found, /app/reports
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 1 (first open / loading)
element: the whole page in the first frames after the first paint
wrong: 4 frame(s) (~40ms) with content on screen and the stylesheet not yet loaded (first at 102ms) [/app/dashboard] | … 73 more pages with the same defect, worded per page in ui-audit-findings.json
expected: no unstyled frame after the first paint   actual: /app/dashboard: 4 frame(s), about 40 ms; /app/treasury: 4 frame(s), about 44 ms; /app/treasury/new: 1 frame(s), about 17 ms; /app/treasury/transfer: 3 frame(s), about 35 ms; /app/treasury/1: 4 frame(s), about 38 ms; … 69 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/dashboard (then the other pages listed). 3. Record the first frames of the page (screencast, one frame per picture). 4. Look for a frame with content before the stylesheet is loaded.
how often: every time it was produced (74 measurements on 74 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/dashboard__A.png · shots/ready/dashboard__D.png}  (the same pattern for 127 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (74 pages); not seen on the others
note: report ids: dashboard/U015, dashboard/U016, treasury/U012, … (129 in ui-audit-findings.json)

[F-146] P3 — The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name)
pages: /app/dashboard, /app/treasury, /app/treasury/new, /app/treasury/transfer, /app/treasury/1, /app/treasury/1/edit, /app/custodies, /app/custodies/new, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/custodies/1/edit, /app/transfers, /app/transfers/new, /app/transfers/1, /app/expenses, /app/expenses/new, /app/expenses/mine, /app/expenses/1, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/expenses/1/edit-request, /app/directions, /app/reports/agents-balance, /app/reports/case-expenses, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/new, /app/social-cases/mine, /app/social-cases/1, /app/social-cases/1/edit, /app/hr, /app/hr/employees, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salaries/1, /app/hr/salaries/1/edit, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/purchase/new, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/new, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks, /app/tasks/new, /app/tasks/1, /app/chat, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/users/new, /app/users/1, /app/users/1/edit, /app/settings, /app/profile, /app/reports
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: button.topbar__icon-btn.user-chip[24] visible "مط محمد طارق مدير +3" — announced "قائمة المستخدم"
wrong: button.topbar__icon-btn.user-chip[24] visible "مط محمد طارق مدير +3" — announced "قائمة المستخدم" [/app/dashboard] | … 71 more pages with the same defect, worded per page in ui-audit-findings.json
expected: an accessible name, in Arabic, containing the visible label   actual: /app/dashboard: measured values {"count":6}; /app/treasury: measured values {"count":3}; /app/treasury/new: measured values {"count":1}; /app/treasury/transfer: measured values {"count":1}; /app/treasury/1: measured values {"count":7}; … 67 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/dashboard (then the other pages listed). 3. Press Tab until button.topbar__icon-btn.user-chip[24] visible "مط محمد طارق مدير +3" — announced "قائمة المستخدم" has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (72 measurements on 72 pages; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/dashboard~A/U017.png · shots/findings/treasury~A/U017.png}  (the same pattern for 70 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (72 pages); not seen on the others
note: report ids: dashboard/U017, treasury/U017, treasury/new/U006, … (72 in ui-audit-findings.json)

[F-147] P3 — The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name)
pages: /app/dashboard
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: button.chart-ranked__row[42] visible "مرتبات وبدلات 193,050.00 58%" — announced "مرتبات وبدلات — 193,050.00"
wrong: button.chart-ranked__row[42] visible "مرتبات وبدلات 193,050.00 58%" — announced "مرتبات وبدلات — 193,050.00"
expected: an accessible name, in Arabic, containing the visible label   actual: the same on every page: measured values {"count":6}
steps: 1. Sign in with the audit account. 2. Open /app/dashboard. 3. Press Tab until button.chart-ranked__row[42] visible "مرتبات وبدلات 193,050.00 58%" — announced "مرتبات وبدلات — 193,050.00" has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (5 measurements on 1 page; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/dashboard~A/U017.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: dashboard/U017

[F-148] P3 — Write actions are still offered to a user who has every ability set to false
pages: /app/dashboard, /app/treasury, /app/treasury/new, /app/treasury/transfer, /app/treasury/1, /app/treasury/1/edit, /app/custodies/new, /app/custodies/1/edit, /app/expenses/new, /app/expenses/1, /app/expenses/1/edit, /app/expenses/1/edit-request, /app/directions, /app/social-cases/new, /app/social-cases/1/edit, /app/hr/employees, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salaries/1/edit, /app/procurement/purchase, /app/procurement/purchase/new, /app/procurement/purchase/1, /app/procurement/maintenance/new, /app/procurement/suppliers, /app/tasks/new, /app/chat, /app/broadcasts, /app/users/new, /app/users/1, /app/users/1/edit, /app/settings, /app/profile
where: light / 1280 / 100 % / 11 (role-limited view)
element: the write actions that stay on the page for a role without the ability (named in "wrong")
wrong: with /me answering false for all abilities, these actions remain on the page: إنشاء عهدة جديدة [/app/dashboard] | with /me answering false for all abilities, these actions remain on the page: تحويل بين الخزائن، تسجيل مصروف [/app/treasury] | with /me answering false for all abilities, these actions remain on the page: حفظ [/app/treasury/new] | … 32 more pages with the same defect, worded per page in ui-audit-findings.json
expected: a role sees only the actions its abilities allow   actual: /app/dashboard: measured values {"count":1}; /app/treasury: measured values {"count":2}; /app/treasury/new: measured values {"count":1}; /app/treasury/transfer: measured values {"count":1}; /app/treasury/1: measured values {"count":1}; … 30 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/dashboard (then the other pages listed). 3. Look at the write actions that stay on the page for a role without the ability (named in "wrong").
how often: every time it was produced (35 measurements on 35 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/dashboard~A__*.jpg · shots/state/treasury~A__*.jpg}  (the same pattern for 33 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (35 pages); not seen on the others
note: report ids: dashboard/U018, treasury/U018, treasury/new/U007, … (35 in ui-audit-findings.json)

[F-149] P3 — Numbers or dates are not formatted one way
pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/1, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: pager 1: Arabic-Indic digits in the page numbers / rows-per-page ("٢٥", "١") but Western digits in "إظهار 1 إلى 3 من 3": 1
wrong: pager 1: Arabic-Indic digits in the page numbers / rows-per-page ("٢٥", "١") but Western digits in "إظهار 1 إلى 3 من 3": 1 [/app/treasury] | … 35 more pages with the same defect, worded per page in ui-audit-findings.json
expected: numbers and dates formatted one way   actual: /app/treasury: values in the line above: 1, 1, 3, 3, 1; /app/treasury/1: values in the line above: 1, 1, 25, 309, 1; /app/custodies: values in the line above: 1, 1, 25, 48, 1; /app/custodies/mine: values in the line above: 1, 0, 0, 0, 1; /app/custodies/mine/movements: values in the line above: 1, 0, 0, 0, 1; … 31 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Read the numbers and dates on the page: digits used, thousands separator, date order.
how often: every time it was produced (36 measurements on 36 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/treasury__A.png · shots/ready/treasury~1__A.png}  (the same pattern for 34 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (36 pages); not seen on the others
note: report ids: treasury/U011, treasury/1/U013, custodies/U016, … (36 in ui-audit-findings.json)

[F-150] P3 — The layout shifts after content has appeared
pages: /app/treasury, /app/treasury/1, /app/custodies/1, /app/expenses/1, /app/expenses/1/edit, /app/expenses/1/edit-request, /app/reports/researchers, /app/social-cases/new, /app/hr/kpi, /app/procurement/maintenance/new, /app/users/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 1 (first open / loading)
element: the blocks that move after the content has appeared
wrong: 0.00023 at 1067ms (source unknown); 0.11194 at 1367ms (div.ledger-table) [/app/treasury] | 0.13735 at 1752ms (app-async-page.) [/app/custodies/1] | 0.03136 at 1238ms (div.skeleton-card.ng-star-inserted, button.p-ripple.p-button); 0.03373 at 1252ms (div.skeleton-card.ng-star-inserted, button.p-ripple.p-button); 0.0018 [/app/expenses/1/edit-request] | … 8 more pages with the same defect, worded per page in ui-audit-findings.json
expected: layout shift < 0.01 after content   actual: /app/treasury: layout-shift score 0.00023 at 1067 ms; /app/treasury/1: layout-shift score 0.00022 at 717 ms; /app/custodies/1: layout-shift score 0.00011 at 1384 ms; /app/expenses/1: layout-shift score 0.00021 at 1331 ms; /app/expenses/1/edit: layout-shift score 0.00033 at 1322 ms; … 6 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Record the Layout Shift API entries after the content has appeared.
how often: every time it was produced (11 measurements on 11 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/treasury__A.png · shots/ready/treasury~1__A.png}  (the same pattern for 11 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (11 pages); not seen on the others
note: report ids: treasury/U014, treasury/1/U016, custodies/1/U016, … (13 in ui-audit-findings.json)

[F-151] P3 — The height jumps from skeleton to content
pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/transfers/1, /app/expenses, /app/expenses/mine, /app/expenses/1, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/expenses/1/edit-request, /app/directions, /app/reports/agents-balance, /app/reports/case-expenses, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/mine, /app/social-cases/1, /app/hr, /app/hr/attendance, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/tasks, /app/tasks/1, /app/notifications, /app/activity, /app/activity/mine, /app/users, /app/reports
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 1 (first open / loading)
element: the skeleton and the content that replaces it
wrong: skeleton 734px → content 1187.9px [/app/treasury] | … 40 more pages with the same defect, worded per page in ui-audit-findings.json
expected: skeleton and content the same height   actual: /app/treasury: skeleton 734 px → content 1187.9 px (difference 453.9 px); /app/treasury/1: skeleton 734 px → content 1788 px (difference 1054 px); /app/custodies: skeleton 734 px → content 1511.3 px (difference 777.3 px); /app/custodies/mine: skeleton 734 px → content 965.1 px (difference 231.1 px); /app/custodies/mine/movements: skeleton 734 px → content 738.5 px (difference 4.5 px); … 36 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Measure the skeleton's height, then the content's height.
how often: every time it was produced (41 measurements on 41 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/treasury__E.png · shots/ready/treasury~1__A.png}  (the same pattern for 39 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (41 pages); not seen on the others
note: report ids: treasury/U015, treasury/1/U017, custodies/U020, … (41 in ui-audit-findings.json)

[F-152] P3 — A disabled control stays in the Tab order
pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/1, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: button «First Page» (p-paginator-first)
wrong: button.p-disabled.p-paginator-first[57] "First Page" [/app/treasury] | … 35 more pages with the same defect, worded per page in ui-audit-findings.json
expected: Tab order; Enter / Space activate; Escape closes; focus trapped in a dialog   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Press Tab until button «First Page» (p-paginator-first) has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (36 measurements on 36 pages; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/treasury~A/U016.png · shots/findings/treasury~1~A/U018.png}  (the same pattern for 34 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (36 pages); not seen on the others
note: report ids: treasury/U016, treasury/1/U018, custodies/U021, … (36 in ui-audit-findings.json)

[F-153] P3 — The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name)
pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: button.p-paginator-page.p-paginator-page-selected[59] visible "١" — announced "1"
wrong: button.p-paginator-page.p-paginator-page-selected[59] visible "١" — announced "1" [/app/treasury] | … 32 more pages with the same defect, worded per page in ui-audit-findings.json
expected: an accessible name, in Arabic, containing the visible label   actual: /app/treasury: measured values {"count":3}; /app/treasury/1: measured values {"count":7}; /app/custodies: measured values {"count":4}; /app/custodies/movements: measured values {"count":7}; /app/custodies/return-requests: measured values {"count":3}; … 28 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Press Tab until button.p-paginator-page.p-paginator-page-selected[59] visible "١" — announced "1" has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (63 measurements on 33 pages; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/treasury~A/U017.png · shots/findings/treasury~1~A/U019.png}  (the same pattern for 31 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (33 pages); not seen on the others
note: report ids: treasury/U017, treasury/1/U019, custodies/U022, … (33 in ui-audit-findings.json)

[F-154] P3 — The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name)
pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: span.p-select-label[62] visible "٢٥" — announced "Rows per page"
wrong: span.p-select-label[62] visible "٢٥" — announced "Rows per page" [/app/treasury] | … 32 more pages with the same defect, worded per page in ui-audit-findings.json
expected: an accessible name, in Arabic, containing the visible label   actual: /app/treasury: measured values {"count":3}; /app/treasury/1: measured values {"count":7}; /app/custodies: measured values {"count":4}; /app/custodies/movements: measured values {"count":7}; /app/custodies/return-requests: measured values {"count":3}; … 28 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury (then the other pages listed). 3. Press Tab until span.p-select-label[62] visible "٢٥" — announced "Rows per page" has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (35 measurements on 33 pages; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/treasury~A/U017.png · shots/findings/treasury~1~A/U019.png}  (the same pattern for 31 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (33 pages); not seen on the others
note: report ids: treasury/U017, treasury/1/U019, custodies/U022, … (33 in ui-audit-findings.json)

[F-155] P3 — A pager is still drawn under an empty list
pages: /app/treasury/1, /app/custodies, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/social-cases/1, /app/hr/employees, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/broadcasts, /app/activity, /app/activity/mine, /app/reports
where: light / 1280 / 100 % / 3 (no record at all)
element: the pager under the empty list
wrong: 1 table(s) with no record still show the pager ("إظهار 0 إلى 0 من 0" with its arrows and page size) [/app/treasury/1] | … 17 more pages with the same defect, worded per page in ui-audit-findings.json
expected: filter / sort / page size resets to page 1; no pager under an empty list   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/treasury/1 (then the other pages listed). 3. Make the page's list request answer an empty list (the audit did it from the test side). 4. Read what the page shows where the list was.
how often: every time it was produced (18 measurements on 18 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/treasury~1~A__*.jpg · shots/state/custodies~A__*.jpg}  (the same pattern for 16 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (18 pages); not seen on the others
note: report ids: treasury/1/U014, custodies/U017, custodies/mine/movements/U008, … (18 in ui-audit-findings.json)

[F-156] P3 — Clearing the search restores the rows but the address keeps the search
pages: /app/treasury/1, /app/custodies, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/broadcasts, /app/activity, /app/users
where: light / 1280 / 100 % / 4 (no results for a filter)
element: the address bar
wrong: after "مسح الفلاتر": 25 rows, address still /app/treasury/1?q=%D8%B2%D8%B2%D8%B2%D8%B2%20%D9%83%D9%83%D9%83%D9%83 — a reload would show "no results" again [/app/treasury/1] | after "مسح الفلاتر": 25 rows, address still /app/custodies?q=%D8%B2%D8%B2%D8%B2%D8%B2%20%D9%83%D9%83%D9%83%D9%83 — a reload would show "no results" again [/app/custodies] | after "مسح الفلاتر": 25 rows, address still /app/custodies/movements?q=%D8%B2%D8%B2%D8%B2%D8%B2%20%D9%83%D9%83%D9%83%D9%83 — a reload would show "no results" again [/app/custodies/movements] | … 26 more pages with the same defect, worded per page in ui-audit-findings.json
expected: search and filter in the address; clearing removes them; they bring their rows   actual: /app/treasury/1: values in the line above: 25, 1, 8, 2, 8, 2; /app/custodies: values in the line above: 25, 8, 2, 8, 2, 8; /app/custodies/movements: values in the line above: 25, 8, 2, 8, 2, 8; /app/custodies/return-requests: values in the line above: 9, 8, 2, 8, 2, 8; /app/custodies/tracking: values in the line above: 48, 8, 2, 8, 2, 8; … 24 more pages in ui-audit-findings.json
steps: 1. Sign in with the audit account. 2. Open /app/treasury/1 (then the other pages listed). 3. Search for a word that matches no row. 4. Press «مسح الفلاتر». 5. Read the address bar.
how often: every time it was produced (29 measurements on 29 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/treasury~1~A__*.jpg · shots/state/custodies~A__*.jpg}  (the same pattern for 27 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (29 pages); not seen on the others
note: report ids: treasury/1/U020, custodies/U023, custodies/movements/U021, … (29 in ui-audit-findings.json)

[F-157] P3 — The page size chosen in the pager is not kept after a reload
pages: /app/custodies
where: light / 1280 / 100 % / 6 (back / forward / reload)
element: the list after Back / forward / reload
wrong: Re-measured directly (data/verify/size-reload~custodies.json): after a reload the list shows its 25 rows again; the pager's page size is back to 25. Pass 2's 'rows 25 → 0
expected: back / forward / reload keep the list state   actual: the same on every page: values in the line above: 25, 25, 2, 25, 0
steps: 1. Sign in with the audit account. 2. Open /app/custodies. 3. Go to page 2 / change the page size, open a detail, press Back, then reload. 4. Compare rows and pager with before.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/custodies~A__*.jpg}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: reworded after re-measurement; report ids: custodies/U013

[F-158] P3 — Gaps between siblings of one group are not equal
pages: /app/custodies/mine, /app/custodies/mine/movements, /app/social-cases/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: p-paginator.p-paginator (flex container)
wrong: p-paginator.p-paginator (flex, 6 children): gaps 4, 4, 8, 4, 4 [/app/custodies/mine] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/custodies/mine (then the other pages listed). 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (3 measurements on 3 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/custodies~mine__A.png · shots/ready/custodies~mine~movements__A.png}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: custodies/mine/U006, custodies/mine/movements/U006, social-cases/1/U014

[F-159] P3 — Numbers or dates are not formatted one way
pages: /app/custodies/movements, /app/transfers/1, /app/hr/salaries/1, /app/procurement/purchase/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: 4+ integer digits, no thousands separator, with decimals: 1; pager 1: Arabic-Indic digits in the page numbers / rows-per-page ("٢٥", "١ ٢ ٣ ٤ ٥") but 
wrong: 4+ integer digits, no thousands separator, with decimals: 1; pager 1: Arabic-Indic digits in the page numbers / rows-per-page ("٢٥", "١ ٢ ٣ ٤ ٥") but Western digits in "إ [/app/custodies/movements] | … 3 more pages with the same defect, worded per page in ui-audit-findings.json
expected: numbers and dates formatted one way   actual: /app/custodies/movements: values in the line above: 4, 1, 1, 1, 25, 257; /app/transfers/1: values in the line above: 4, 1, 2; /app/hr/salaries/1: values in the line above: 4, 3; /app/procurement/purchase/1: values in the line above: 4, 1, 1
steps: 1. Sign in with the audit account. 2. Open /app/custodies/movements (then the other pages listed). 3. Read the numbers and dates on the page: digits used, thousands separator, date order.
how often: every time it was produced (4 measurements on 4 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/custodies~movements__A.png · shots/ready/transfers~1__A.png}  (the same pattern for 2 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (4 pages); not seen on the others
note: report ids: custodies/movements/U014, transfers/1/U005, hr/salaries/1/U005, … (4 in ui-audit-findings.json)

[F-160] P3 — In the «حركات العهدة» dialog the four amounts are stacked as full-width cards and the table under them needs scrolling
pages: /app/custodies/tracking
where: light / 1280 / 100 % / 8 (every control clicked; dialogs, menus, dropdowns)
element: cards that sit side by side
wrong: The dialog opens about 720 px wide: المبلغ / إجمالي المصروف / إجمالي المرتجع / إجمالي المتبقي are four separate full-width cards (about 100 px each, the icon at one end a
expected: cards side by side the same height (2 px)   actual: the same on every page: measured values {"cards": 4, "dialog_width_px": 720}
steps: 1. Sign in with the audit account. 2. Open /app/custodies/tracking. 3. Measure the heights of the cards that sit side by side.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/custodies~tracking~A__dialog-017.jpg}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: custodies/tracking/M028

[F-161] P3 — Gaps between siblings of one group are not equal
pages: /app/expenses, /app/reports/reconciliation
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: app-async-page (block, 3 children): gaps 12, 16
wrong: app-async-page (block, 3 children): gaps 12, 16 [/app/expenses] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/expenses (then the other pages listed). 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (2 measurements on 2 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/expenses__A.png · shots/ready/reports~reconciliation__A.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: expenses/U016, reports/reconciliation/U010

[F-162] P3 — A gap between groups is not on the 8/12/16/24 scale
pages: /app/expenses/new, /app/expenses/1/edit, /app/expenses/1/edit-request
where: dark / 360 / 100 % / 2 (ready)
element: div.line-items__row: 10px (children input.p-inputtext[41], p-inputnumber.p-inputnumber.p-inputnumber-stacked, div.line-items__cell-price, p-button)
wrong: div.line-items__row: 10px (children input.p-inputtext[41], p-inputnumber.p-inputnumber.p-inputnumber-stacked, div.line-items__cell-price, p-button) [/app/expenses/new] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/new (then the other pages listed). 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (3 measurements on 3 pages; viewpoints F)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~new~F/U015.png · shots/findings/expenses~1~edit~F/U013.png}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: expenses/new/U015, expenses/1/edit/U013, expenses/1/edit-request/U016

[F-163] P3 — Gaps between siblings of one group are not equal
pages: /app/expenses/new
where: dark / 360 / 100 % / 2 (ready)
element: div.line-items__row (grid, 4 children): gaps -35.8, 10, 8
wrong: div.line-items__row (grid, 4 children): gaps -35.8, 10, 8
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/new. 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (1 measurement on 1 page; viewpoints F)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~new~F/U014.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: expenses/new/U014

[F-164] P3 — A date field shows ISO (2026-11-27) while every list and detail shows dd/mm/yyyy (20/09/2026)
pages: /app/expenses/new
where: light / 1280 / 100 % / 2 (ready)
element: The date picker input reads 2026-11-27; the tables on /app/custodies/1 and /app/expenses/1 read 20/09/2026 and 20/09/2026 3:19 PM. Two date formats fo
wrong: The date picker input reads 2026-11-27; the tables on /app/custodies/1 and /app/expenses/1 read 20/09/2026 and 20/09/2026 3:19 PM. Two date formats for one thing.
expected: numbers and dates formatted one way   actual: the same on every page: measured values {"formats": 2}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/new. 3. Read the numbers and dates on the page: digits used, thousands separator, date order.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/expenses~new~A__form-errors.jpg}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: expenses/new/M002

[F-165] P3 — Gaps between siblings of one group are not equal
pages: /app/expenses/mine, /app/social-cases/mine
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: div.empty-state (flex container)
wrong: div.empty-state (flex, 5 children): gaps 8, 8, 8, 16 [/app/expenses/mine] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/mine (then the other pages listed). 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (2 measurements on 2 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~mine~A/U005.png · shots/findings/social-cases~mine~A/U004.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: expenses/mine/U005, social-cases/mine/U004

[F-166] P3 — Gaps between siblings of one group are not equal
pages: /app/expenses/1/edit, /app/expenses/1/edit-request
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: div.u-column.u-gap-2 (flex container)
wrong: div.u-column.u-gap-2 (flex, 4 children): gaps 8, 8, 16 [/app/expenses/1/edit] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/1/edit (then the other pages listed). 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (2 measurements on 2 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~1~edit~A/U012.png · shots/findings/expenses~1~edit-request~A/U015.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: expenses/1/edit/U012, expenses/1/edit-request/U015

[F-167] P3 — An icon is squeezed out of square by its box
pages: /app/expenses/1/edit, /app/expenses/1/edit-request
where: light + dark / 360 / 100 % / 2 (ready)
element: div.line-items__warning: 1 icons, 12.16×14 (not square: squeezed by its box)
wrong: div.line-items__warning: 1 icons, 12.16×14 (not square: squeezed by its box) [/app/expenses/1/edit] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: icons of one role one size and square; arrows point the RTL way   actual: the same on every page: measured values {"places":1}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/1/edit (then the other pages listed). 3. Measure the icons that play one role (div.line-items__warning: 1 icons, 12.16×14 (not square: squeezed by its box)).
how often: every time it was produced (2 measurements on 2 pages; viewpoints E F)
evidence: e2e/screenshots/ui-audit/{shots/findings/expenses~1~edit~E/U014.png · shots/findings/expenses~1~edit-request~E/U017.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: expenses/1/edit/U014, expenses/1/edit-request/U017

[F-168] P3 — Table rows take focus but Enter and Space do nothing on them (focusable without being operable)
pages: /app/expenses/edit-requests, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/hr/salaries, /app/procurement/suppliers, /app/broadcasts, /app/activity, /app/activity/mine, /app/reports
where: light / 1280 / 100 % / 10 (keyboard focus)
element: Enter on a row: "10 حسام إسماعيل 150.01 150.00 موافق عليه"
wrong: Enter on a row: "10 حسام إسماعيل 150.01 150.00 موافق عليه" [/app/expenses/edit-requests] | Enter on a row: "مستوى 1 زكاة zakat — 4,400.00 5 880.00 —" [/app/reports/directions] | Enter on a row: "مورد النور للأجهزة 01234567891 — 3" [/app/procurement/suppliers] | … 11 more pages with the same defect, worded per page in ui-audit-findings.json
expected: Tab order; Enter / Space activate; Escape closes; focus trapped in a dialog   actual: the same on every page: measured values {"count":2}
steps: 1. Sign in with the audit account. 2. Open /app/expenses/edit-requests (then the other pages listed). 3. Press Tab until Enter on a row: "10 حسام إسماعيل 150.01 150.00 موافق عليه" has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (14 measurements on 14 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/expenses~edit-requests~A__*.jpg · shots/state/directions~A__*.jpg}  (the same pattern for 12 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (14 pages); not seen on the others
note: report ids: expenses/edit-requests/U015, directions/U020, reports/agents-balance/U015, … (14 in ui-audit-findings.json)

[F-169] P3 — The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name)
pages: /app/reports/directions, /app/reports/items, /app/reports
where: light + dark / 1280 / 100 % / 10 (keyboard focus)
element: button.chart-legend__item[31] visible "زكاة 4,400.00 · 47%" — announced "زكاة — 4,400.00"
wrong: button.chart-legend__item[31] visible "زكاة 4,400.00 · 47%" — announced "زكاة — 4,400.00" [/app/reports/directions] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: an accessible name, in Arabic, containing the visible label   actual: /app/reports/directions: measured values {"count":7}; /app/reports/items: measured values {"count":9}; /app/reports: measured values {"count":7}
steps: 1. Sign in with the audit account. 2. Open /app/reports/directions (then the other pages listed). 3. Press Tab until button.chart-legend__item[31] visible "زكاة 4,400.00 · 47%" — announced "زكاة — 4,400.00" has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.
how often: every time it was produced (12 measurements on 3 pages; viewpoints A B)
evidence: e2e/screenshots/ui-audit/{shots/findings/reports~directions~A/U018.png · shots/findings/reports~items~A/U015.png}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: reports/directions/U018, reports/items/U015, reports/U021

[F-170] P3 — A gap between groups is not on the 8/12/16/24 scale
pages: /app/social-cases
where: light + dark / 360 / 100 % / 2 (ready)
element: div.filter-chips: 36.1px (children span.filter-chips__title, button.filter-chips__chip.filter-chips__chip--active[28], button.filter-chips__chip[29], 
wrong: div.filter-chips: 36.1px (children span.filter-chips__title, button.filter-chips__chip.filter-chips__chip--active[28], button.filter-chips__chip[29], button.filter-chips_
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/social-cases. 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (1 measurement on 1 page; viewpoints E F)
evidence: e2e/screenshots/ui-audit/{shots/findings/social-cases~E/U011.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: social-cases/U009

[F-171] P3 — Gaps between siblings of one group are not equal
pages: /app/social-cases
where: light + dark / 360 / 100 % / 2 (ready)
element: div.filter-chips (flex container)
wrong: div.filter-chips (flex, 5 children): gaps 36.14, 8, -302, 8
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":2}
steps: 1. Sign in with the audit account. 2. Open /app/social-cases. 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (1 measurement on 1 page; viewpoints E F)
evidence: e2e/screenshots/ui-audit/{shots/findings/social-cases~E/U010.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: social-cases/U008; 1 more place(s) with the same defect on this page are listed under the report id

[F-172] P3 — One status is called by two names: the chip and the row
pages: /app/social-cases
where: light / 1280 / 100 % / 6 (status chips)
element: the status chip and the row's status word
wrong: chip "حالات معلقة (1)" / row stamp «قيد الانتظار»
expected: one concept, one name   actual: the same on every page: measured values {"count":1}
steps: 1. Sign in with the audit account. 2. Open /app/social-cases. 3. Click each status chip in turn. 4. After each click compare the chip's number, the pager total and the rows on screen.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/social-cases~A__*.jpg}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: social-cases/U011

[F-173] P3 — Gaps between siblings of one group are not equal
pages: /app/social-cases/new, /app/social-cases/1/edit
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: form (block, 10 children): gaps 16, 16, 16, 16, 24.19, 1.8, 16, 16, 16
wrong: form (block, 10 children): gaps 16, 16, 16, 16, 24.19, 1.8, 16, 16, 16 [/app/social-cases/new] | … 1 more page with the same defect, worded per page in ui-audit-findings.json
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/social-cases/new (then the other pages listed). 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (2 measurements on 2 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/social-cases~new__A.png · shots/ready/social-cases~1~edit__A.png}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: social-cases/new/U009, social-cases/1/edit/U009

[F-174] P3 — A gap between groups is not on the 8/12/16/24 scale
pages: /app/hr/salaries/1, /app/procurement/purchase/1, /app/procurement/maintenance/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: div.print-sheet: 20px (children app-page-header, div.u-mb-4, app-key-value-list)
wrong: div.print-sheet: 20px (children app-page-header, div.u-mb-4, app-key-value-list) [/app/hr/salaries/1] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/hr/salaries/1 (then the other pages listed). 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (3 measurements on 3 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/hr~salaries~1~A/U004.png · shots/findings/procurement~purchase~1~A/U012.png}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: hr/salaries/1/U004, procurement/purchase/1/U012, procurement/maintenance/1/U012

[F-175] P3 — Gaps between siblings of one group are not equal
pages: /app/hr/salaries/1, /app/procurement/purchase/1, /app/procurement/maintenance/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: div.print-sheet (block, 3 children): gaps 20, 16
wrong: div.print-sheet (block, 3 children): gaps 20, 16 [/app/hr/salaries/1] | … 2 more pages with the same defect, worded per page in ui-audit-findings.json
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: /app/hr/salaries/1: measured values {"groups":2}; /app/procurement/purchase/1: measured values {"groups":1}; /app/procurement/maintenance/1: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/hr/salaries/1 (then the other pages listed). 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (3 measurements on 3 pages; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/hr~salaries~1~A/U003.png · shots/findings/procurement~purchase~1~A/U011.png}  (the same pattern for 1 more page or viewpoint)
checked elsewhere: the same defect on every page listed above (3 pages); not seen on the others
note: report ids: hr/salaries/1/U003, procurement/purchase/1/U011, procurement/maintenance/1/U011

[F-176] P3 — Text is ellipsized and nothing shows the full text (no title / aria-label)
pages: /app/procurement/purchase
where: light + dark / 360 / 100 % / 2 (ready)
element: 1 element(s), 1 in table cells.
wrong: 1 element(s), 1 in table cells.
expected: nothing cut off; 0 px of sideways scroll   actual: the same on every page: 1 element(s)
steps: 1. Sign in with the audit account. 2. Open /app/procurement/purchase. 3. Measure the box of 1 element(s), 1 in table cells. and the width its text needs (scrollWidth).
how often: every time it was produced (1 measurement on 1 page; viewpoints E F)
evidence: e2e/screenshots/ui-audit/{shots/ready/procurement~purchase__E.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: procurement/purchase/U010

[F-177] P3 — Gaps between siblings of one group are not equal
pages: /app/tasks/1
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: section.form-section.u-mt-4 (flex container)
wrong: section.form-section.u-mt-4 (flex, 3 children): gaps 16, 32
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/tasks/1. 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/tasks~1~A/U011.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: tasks/1/U011

[F-178] P3 — A gap between groups is not on the 8/12/16/24 scale
pages: /app/chat
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: div.chat__poll: 5.4px (children strong.u-small, p-button, p-button, div.u-flex-between)
wrong: div.chat__poll: 5.4px (children strong.u-small, p-button, p-button, div.u-flex-between)
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":3}
steps: 1. Sign in with the audit account. 2. Open /app/chat. 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/chat~A/U013.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: chat/U013; 2 more place(s) with the same defect on this page are listed under the report id

[F-179] P3 — Gaps between siblings of one group are not equal
pages: /app/chat
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: div.chat__poll (block, 4 children): gaps 4.8, 5.39, 3.39
wrong: div.chat__poll (block, 4 children): gaps 4.8, 5.39, 3.39
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":3}
steps: 1. Sign in with the audit account. 2. Open /app/chat. 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/chat~A/U012.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: chat/U012; 2 more place(s) with the same defect on this page are listed under the report id

[F-180] P3 — An icon is squeezed out of square by its box
pages: /app/chat
where: light + dark / 360 / 100 % / 2 (ready)
element: button.p-button.p-button-danger: 2 icons, 12.14×16 (not square: squeezed by its box)
wrong: button.p-button.p-button-danger: 2 icons, 12.14×16 (not square: squeezed by its box)
expected: icons of one role one size and square; arrows point the RTL way   actual: the same on every page: measured values {"places":1}
steps: 1. Sign in with the audit account. 2. Open /app/chat. 3. Measure the icons that play one role (button.p-button.p-button-danger: 2 icons, 12.14×16 (not square: squeezed by its box)).
how often: every time it was produced (1 measurement on 1 page; viewpoints E F)
evidence: e2e/screenshots/ui-audit/{shots/findings/chat~E/U014.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: chat/U014

[F-181] P3 — A gap between groups is not on the 8/12/16/24 scale
pages: /app/profile
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: app-profile-page: 20px (children app-page-header, section.form-section, form, form…)
wrong: app-profile-page: 20px (children app-page-header, section.form-section, form, form…)
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/profile. 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/profile__A.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: profile/U009

[F-182] P3 — Gaps between siblings of one group are not equal
pages: /app/profile
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: app-profile-page (inline, 6 children): gaps 20, 16, 0, 16, 0
wrong: app-profile-page (inline, 6 children): gaps 20, 16, 0, 16, 0
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/profile. 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/ready/profile__A.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: profile/U008

[F-183] P3 — A limited role is redirected instead of seeing the page
pages: /app/forbidden, /app/not-found
where: light / 1280 / 100 % / 11 (role-limited view)
element: the address a limited role is sent to
wrong: allFalse → /app/forbidden; agent → /app/forbidden; researcher → /app/forbidden; accountant → /app/forbidden [/app/forbidden] | allFalse → /app/not-found; agent → /app/not-found; researcher → /app/not-found; accountant → /app/not-found [/app/not-found]
expected: a role sees only the actions its abilities allow   actual: see "wrong"
steps: 1. Sign in with the audit account. 2. Open /app/forbidden (then the other pages listed). 3. Sign in with a role that lacks the ability (the audit answered GET /me with all abilities false, then the agent, researcher and accountant profiles, from the test side). 4. List the write actions still on the page.
how often: every time it was produced (2 measurements on 2 pages; viewpoints A)
evidence: e2e/screenshots/ui-audit/{shots/state/forbidden~A__*.jpg · shots/state/not-found~A__*.jpg}
checked elsewhere: the same defect on every page listed above (2 pages); not seen on the others
note: report ids: forbidden/U003, not-found/U003

[F-184] P3 — A gap between groups is not on the 8/12/16/24 scale
pages: /app/reports
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: section.bento__widget.bento__widget--full: 20px (children div.chart-card__head, app-data-table, p.u-muted.u-small)
wrong: section.bento__widget.bento__widget--full: 20px (children div.chart-card__head, app-data-table, p.u-muted.u-small)
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":1}
steps: 1. Sign in with the audit account. 2. Open /app/reports. 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/reports~A/U013.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/U013

[F-185] P3 — Gaps between siblings of one group are not equal
pages: /app/reports
where: light + dark / 1280, 1024, 360, 1280 (1024 CSS px at 125 %) / 100 %, 125 % / 2 (ready)
element: section.bento__widget.bento__widget--wide (flex container)
wrong: section.bento__widget.bento__widget--wide (flex, 3 children): gaps 12, 24
expected: equal gaps on the 8 / 12 / 16 / 24 scale (1 px)   actual: the same on every page: measured values {"groups":3}
steps: 1. Sign in with the audit account. 2. Open /app/reports. 3. Measure the gaps between the siblings of one group.
how often: every time it was produced (1 measurement on 1 page; viewpoints A B C D E F G H)
evidence: e2e/screenshots/ui-audit/{shots/findings/reports~A/U012.png}
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: reports/U012; 2 more place(s) with the same defect on this page are listed under the report id

[F-186] P3 — Console warning on 40 pages: a font file is preloaded and never used (assets/fonts/cairo-700-arabic.woff2)
pages: 40 pages (the list is in UI-UX-AUDIT.md, "Console warnings")
where: any viewpoint / 2 (ready)
element: the browser console
wrong: The resource assets/fonts/cairo-700-arabic.woff2 was preloaded using link preload but not used within a few seconds from the window's load event. Plea
expected: no console or page error, no failed request   actual: the same on every page: measured values { "pages": 40, "visits": 133 }
steps: 1. Sign in with the audit account. 2. Open any page with the browser console open. 3. Read the warning.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: none
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: shell/W1; a console warning that recurs; the page list is in UI-UX-AUDIT.md

[F-187] P3 — A signed-in user who opens /app/login is left on the sign-in page
pages: the shell (every page)
where: light / 1280 / 100 % / shell checks (any page)
element: the address /app/login while signed in
wrong: signed in, /app/login → /app/login: the sign-in page is shown to a user who is already signed in
expected: a signed-in user who opens /app/login is sent to the dashboard   actual: stayed on /app/login
steps: 1. Sign in. 2. Open /app/login. 3. The sign-in page is shown.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: none
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: shell/SH012

[F-188] P3 — The same area is called by different words in the sidebar, the breadcrumb and the page title
pages: several pages of one kind
where: light / 1280 / 100 % / 2 (ready)
element: the sidebar item, the breadcrumb and the page title
wrong: treasury/new: sidebar «الخزينة», title «إنشاء خزينة جديدة», breadcrumb «الخزينة › إضافة»
expected: one concept, one name   actual: see "wrong"
steps: 1. Sign in with the audit account. 2. On each page named in "wrong", compare the sidebar's active item, the breadcrumb and the page title.
how often: every time it was produced (1 measurement on 1 page; viewpoints A)
evidence: none
checked elsewhere: the same check ran on every page where it applies; seen only here
note: report ids: (cross-page)/X-G5-1; 31 more place(s) with the same defect on this page are listed under the report id

D. THE SAME DEFECT ON SEVERAL PAGES
------------------------------------
F-001 — When the server fails the page shows no error state and no Retry — only a toast — 45 pages: /app/dashboard, /app/treasury, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/transfers, /app/transfers/new, /app/transfers/1, /app/expenses, /app/expenses/new, /app/expenses/mine, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/1/edit-request, /app/reports/agents-balance, /app/reports/case-expenses, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/mine, /app/hr, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/purchase/new, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/chat, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
F-002 — The filters panel does not work as it announces — 3 pages: /app/treasury, /app/reports/directions, /app/reports/governorates
F-004 — Submitting the empty form gives no feedback — 10 pages: /app/treasury/new, /app/treasury/transfer, /app/custodies/new, /app/expenses/new, /app/social-cases/new, /app/hr/employees/new, /app/procurement/purchase/new, /app/procurement/maintenance/new, /app/tasks/new, /app/users/new
F-006 — The filters panel does not work as it announces — 3 pages: /app/custodies, /app/custodies/1, /app/expenses/edit-requests/1
F-007 — The pager changes but the table does not load the rows it announces — 3 pages: /app/custodies, /app/custodies/movements, /app/expenses
F-008 — A control does nothing when it is clicked — 2 pages: /app/expenses/1/edit, /app/expenses/1/edit-request
F-010 — Save does nothing on the form as the record loads it, and says nothing — 2 pages: /app/social-cases/1/edit, /app/users/1/edit
F-012 — The primary action's label is drawn with its letters on top of each other — unreadable at 100% scale — 20 pages: /app/dashboard, /app/custodies, /app/custodies/mine, /app/custodies/tracking, /app/custodies/1, /app/transfers, /app/expenses, /app/expenses/mine, /app/directions, /app/social-cases, /app/social-cases/mine, /app/social-cases/1, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/notifications, /app/broadcasts
F-013 — Text is cut off: ellipsized to less than 60% of what it needs — 2 pages: /app/dashboard, /app/reports
F-018 — A label's contrast is under 4.5:1 while the pointer is on it — 45 pages: /app/dashboard, /app/treasury/transfer, /app/treasury/1, /app/custodies, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/1, /app/transfers/new, /app/expenses, /app/expenses/new, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/expenses/1/edit-request, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/new, /app/social-cases/1/edit, /app/hr/employees, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salaries/1/edit, /app/hr/salary-history, /app/procurement/purchase/new, /app/procurement/maintenance/new, /app/tasks/new, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users/new, /app/users/1, /app/users/1/edit, /app/profile, /app/reports
F-019 — English text in the interface — 55 pages: /app/dashboard, /app/treasury, /app/treasury/transfer, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/transfers/new, /app/expenses, /app/expenses/new, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/expenses/1/edit-request, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/new, /app/social-cases/1, /app/social-cases/1/edit, /app/hr/employees, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salaries/1/edit, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/purchase/new, /app/procurement/maintenance, /app/procurement/maintenance/new, /app/procurement/suppliers, /app/tasks, /app/tasks/new, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/users/new, /app/users/1, /app/users/1/edit, /app/profile, /app/reports
F-021 — Controls of one kind are not one size: icon button "إجراءات إضافية" — 3 pages: /app/treasury, /app/custodies, /app/expenses
F-022 — A label's contrast is under 4.5:1 while the pointer is on it — 6 pages: /app/treasury, /app/custodies/tracking, /app/procurement/purchase, /app/procurement/maintenance, /app/tasks, /app/users
F-023 — English text in the interface — 37 pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/1, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
F-024 — English text in the interface — 37 pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/1, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
F-025 — English text in the interface — 37 pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/1, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
F-026 — English text in the interface — 37 pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/1, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
F-027 — English text in the interface — 37 pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/1, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
F-030 — The "no records at all" state is not the designed onboarding — 6 pages: /app/treasury, /app/custodies/movements, /app/custodies/1, /app/expenses/edit-requests/1, /app/procurement/purchase, /app/tasks
F-032 — Text is cut off: ellipsized to less than 60% of what it needs — 61 pages: /app/treasury/new, /app/treasury/transfer, /app/treasury/1, /app/treasury/1/edit, /app/custodies/new, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1/edit, /app/transfers/new, /app/transfers/1, /app/expenses/new, /app/expenses/mine, /app/expenses/1, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/expenses/1/edit-request, /app/directions, /app/reports/agents-balance, /app/reports/case-expenses, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/new, /app/social-cases/mine, /app/social-cases/1, /app/social-cases/1/edit, /app/hr, /app/hr/employees, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salaries/1, /app/hr/salaries/1/edit, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/purchase/new, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/new, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks/new, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/users/new, /app/users/1, /app/users/1/edit, /app/profile, /app/reports
F-033 — An interactive element shows no visible focus ring when it is focused by keyboard — 13 pages: /app/treasury/new, /app/treasury/1/edit, /app/social-cases/new, /app/social-cases/1/edit, /app/hr/employees/new, /app/hr/employees/1/edit, /app/procurement/purchase/new, /app/procurement/maintenance/new, /app/tasks/new, /app/users/new, /app/users/1/edit, /app/settings, /app/profile
F-034 — Fields of one form do not share one height — 17 pages: /app/treasury/transfer, /app/custodies/new, /app/transfers/new, /app/expenses/new, /app/expenses/1/edit, /app/expenses/1/edit-request, /app/social-cases/new, /app/social-cases/1/edit, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/salaries/1/edit, /app/procurement/purchase/new, /app/procurement/maintenance/new, /app/tasks/new, /app/users/new, /app/users/1/edit, /app/profile
F-035 — An interactive element shows no visible focus ring when it is focused by keyboard — 2 pages: /app/treasury/transfer, /app/tasks/1
F-036 — An interactive element has no accessible name — 4 pages: /app/treasury/transfer, /app/transfers/new, /app/expenses/new, /app/users/1
F-037 — The form lets the user leave with unsaved changes and no warning — 8 pages: /app/treasury/transfer, /app/custodies/new, /app/transfers/new, /app/expenses/1/edit-request, /app/tasks/new, /app/tasks/1, /app/users/new, /app/users/1/edit
F-043 — Text contrast is under 4.5:1 (3:1 for large text) — 8 pages: /app/treasury/1, /app/custodies/1, /app/expenses/1, /app/social-cases/1, /app/procurement/purchase/1, /app/procurement/maintenance/1, /app/tasks/1, /app/reports
F-047 — Controls of one kind are not one size: p-button.p-button-secondary.p-button-small — 4 pages: /app/custodies, /app/expenses, /app/social-cases, /app/hr/salary-history
F-048 — Rows of one table do not carry the same controls in the same size (table 1 "عوامل التصفية العروض المندوب المبلغ (ج.م") — 7 pages: /app/custodies, /app/custodies/return-requests, /app/expenses, /app/directions, /app/reports/directions, /app/reports/reconciliation, /app/users
F-052 — An interactive element shows no visible focus ring when it is focused by keyboard — 5 pages: /app/custodies/new, /app/custodies/1/edit, /app/transfers/new, /app/expenses/1/edit-request, /app/hr/salaries/1/edit
F-053 — English text in the interface — 11 pages: /app/custodies/new, /app/expenses/new, /app/expenses/1/edit, /app/expenses/1/edit-request, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/hr/employees/new, /app/hr/employees/1/edit, /app/procurement/purchase/new, /app/tasks/new
F-056 — A number or Latin code does not read left-to-right inside Arabic text (table 1 "عوامل التصفية التاريخ والوقت نوع الحركة ") — 3 pages: /app/custodies/movements, /app/activity, /app/activity/mine
F-057 — A filter passed in the address brings no rows although the list has records — 3 pages: /app/custodies/movements, /app/hr/employees/1/salaries, /app/procurement/suppliers
F-059 — A visual state does not hold in this viewpoint — 9 pages: /app/custodies/movements, /app/custodies/tracking, /app/expenses, /app/expenses/edit-requests, /app/directions, /app/reports/agents-balance, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers
F-061 — A dialog is not centred / does not fit / does not close / does not give focus back — 17 pages: /app/custodies/tracking, /app/expenses, /app/expenses/mine, /app/expenses/1, /app/directions, /app/social-cases/1, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/procurement/purchase, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks/1, /app/chat, /app/broadcasts
F-062 — A dialog is not centred / does not fit / does not close / does not give focus back — 17 pages: /app/custodies/tracking, /app/expenses, /app/expenses/mine, /app/expenses/1, /app/directions, /app/social-cases/1, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/procurement/purchase, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks/1, /app/chat, /app/broadcasts
F-063 — A dialog is not centred / does not fit / does not close / does not give focus back — 17 pages: /app/custodies/tracking, /app/expenses, /app/expenses/mine, /app/expenses/1, /app/directions, /app/social-cases/1, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/procurement/purchase, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks/1, /app/chat, /app/broadcasts
F-068 — Text under 4.5:1 after switching to the light theme — 3 pages: /app/custodies/1, /app/social-cases/1, /app/procurement/purchase/1
F-070 — The current page is not the one item marked active in the sidebar — 3 pages: /app/transfers, /app/transfers/new, /app/transfers/1
F-071 — English text in the interface — 2 pages: /app/transfers/new, /app/expenses/new
F-074 — Browser back, forward or reload loses the list state — 3 pages: /app/expenses, /app/directions, /app/activity
F-075 — An interactive element shows no visible focus ring when it is focused by keyboard — 4 pages: /app/expenses/new, /app/expenses/1/edit, /app/reports/directions, /app/reports/governorates
F-076 — An interactive element shows no visible focus ring when it is focused by keyboard — 5 pages: /app/expenses/new, /app/expenses/1/edit, /app/reports/directions, /app/reports/governorates, /app/reports/items
F-077 — English text in the interface — 3 pages: /app/expenses/new, /app/expenses/1/edit, /app/expenses/1/edit-request
F-078 — A raw translation key is visible — 3 pages: /app/expenses/new, /app/expenses/1/edit, /app/expenses/1/edit-request
F-079 — A raw translation key is visible — 2 pages: /app/expenses/new, /app/expenses/1/edit
F-080 — A raw translation key is visible — 2 pages: /app/expenses/new, /app/expenses/1/edit
F-081 — A raw translation key is visible — 2 pages: /app/expenses/new, /app/expenses/1/edit
F-082 — A raw translation key is visible — 3 pages: /app/expenses/new, /app/expenses/1/edit, /app/expenses/1/edit-request
F-083 — The page itself scrolls sideways — 2 pages: /app/expenses/1, /app/social-cases/1
F-084 — Cards side by side have different heights — 2 pages: /app/expenses/1, /app/social-cases/1
F-086 — A control's label is under 4.5:1 — 5 pages: /app/expenses/1, /app/social-cases/1, /app/procurement/purchase/1, /app/procurement/maintenance/1, /app/tasks/1
F-087 — A label's contrast is under 4.5:1 while the pointer is on it — 5 pages: /app/expenses/1, /app/social-cases/1, /app/procurement/purchase/1, /app/procurement/maintenance/1, /app/tasks/1
F-088 — Text under 4.5:1 after switching to the light theme — 5 pages: /app/expenses/1, /app/social-cases/1, /app/procurement/purchase/1, /app/procurement/maintenance/1, /app/tasks/1
F-089 — Text under 4.5:1 inside a dialog — 10 pages: /app/expenses/1, /app/social-cases/1, /app/procurement/purchase, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks/1, /app/chat, /app/broadcasts
F-091 — Fields in one row do not share a top edge — 4 pages: /app/expenses/1/edit-request, /app/social-cases/new, /app/social-cases/1/edit, /app/procurement/purchase/new
F-097 — Choosing a page size of 50 or 100 changes the pager's text but not the rows — 2 pages: /app/directions, /app/reports/directions
F-098 — A filter option shows a raw value instead of a name — 3 pages: /app/reports/agents-balance, /app/reports/reconciliation, /app/reports/researchers
F-103 — A number or Latin code does not read left-to-right inside Arabic text (outside tables) — 3 pages: /app/social-cases/1, /app/procurement/purchase/1, /app/procurement/maintenance/1
F-104 — A control's label is under 4.5:1 — 2 pages: /app/social-cases/1, /app/procurement/purchase/1
F-105 — A label's contrast is under 4.5:1 while the pointer is on it — 2 pages: /app/social-cases/1, /app/procurement/purchase/1
F-106 — Text contrast is under 4.5:1 (3:1 for large text) — 3 pages: /app/social-cases/1, /app/procurement/purchase/1, /app/procurement/maintenance/1
F-107 — "undefined", "null", "NaN" or "[object Object]" is on screen — 7 pages: /app/hr, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history
F-108 — English text in the interface — 2 pages: /app/hr/attendance, /app/hr/salaries
F-109 — A label's contrast is under 4.5:1 while the pointer is on it — 4 pages: /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/chat
F-111 — English text in the interface — 2 pages: /app/procurement/purchase/1, /app/procurement/maintenance/1
F-117 — A number or Latin code does not read left-to-right inside Arabic text (outside tables) — 2 pages: /app/activity, /app/activity/mine
F-118 — English text in the interface — 2 pages: /app/activity, /app/activity/mine
F-140 — Text is ellipsized and nothing shows the full text (no title / aria-label) — 2 pages: /app/dashboard, /app/reports
F-141 — Text is ellipsized and nothing shows the full text (no title / aria-label) — 9 pages: /app/dashboard, /app/custodies/1, /app/transfers, /app/expenses, /app/hr/kpi, /app/tasks/1, /app/chat, /app/notifications, /app/settings
F-142 — The organisation's name in the sidebar is cut to "…" and no tooltip shows it in full — 72 pages: /app/dashboard, /app/treasury, /app/treasury/new, /app/treasury/transfer, /app/treasury/1, /app/treasury/1/edit, /app/custodies, /app/custodies/new, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/custodies/1/edit, /app/transfers, /app/transfers/new, /app/transfers/1, /app/expenses, /app/expenses/new, /app/expenses/mine, /app/expenses/1, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/expenses/1/edit-request, /app/directions, /app/reports/agents-balance, /app/reports/case-expenses, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/new, /app/social-cases/mine, /app/social-cases/1, /app/social-cases/1/edit, /app/hr, /app/hr/employees, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salaries/1, /app/hr/salaries/1/edit, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/purchase/new, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/new, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks, /app/tasks/new, /app/tasks/1, /app/chat, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/users/new, /app/users/1, /app/users/1/edit, /app/settings, /app/profile, /app/reports
F-144 — English words inside Arabic text (resource names shown raw) — 14 pages: /app/dashboard, /app/expenses/new, /app/expenses/1/edit, /app/expenses/1/edit-request, /app/hr, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase/new, /app/procurement/maintenance/new, /app/profile
F-145 — An unstyled frame is painted on first open — 74 pages: /app/dashboard, /app/treasury, /app/treasury/new, /app/treasury/transfer, /app/treasury/1, /app/treasury/1/edit, /app/custodies, /app/custodies/new, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/custodies/1/edit, /app/transfers, /app/transfers/new, /app/transfers/1, /app/expenses, /app/expenses/new, /app/expenses/mine, /app/expenses/1, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/expenses/1/edit-request, /app/directions, /app/reports/agents-balance, /app/reports/case-expenses, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/new, /app/social-cases/mine, /app/social-cases/1, /app/social-cases/1/edit, /app/hr, /app/hr/employees, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salaries/1, /app/hr/salaries/1/edit, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/purchase/new, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/new, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks, /app/tasks/new, /app/tasks/1, /app/chat, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/users/new, /app/users/1, /app/users/1/edit, /app/settings, /app/profile, /app/forbidden, /app/not-found, /app/reports
F-146 — The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name) — 72 pages: /app/dashboard, /app/treasury, /app/treasury/new, /app/treasury/transfer, /app/treasury/1, /app/treasury/1/edit, /app/custodies, /app/custodies/new, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/custodies/1/edit, /app/transfers, /app/transfers/new, /app/transfers/1, /app/expenses, /app/expenses/new, /app/expenses/mine, /app/expenses/1, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/expenses/1/edit-request, /app/directions, /app/reports/agents-balance, /app/reports/case-expenses, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/new, /app/social-cases/mine, /app/social-cases/1, /app/social-cases/1/edit, /app/hr, /app/hr/employees, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salaries/1, /app/hr/salaries/1/edit, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/purchase/new, /app/procurement/purchase/1, /app/procurement/maintenance, /app/procurement/maintenance/new, /app/procurement/maintenance/1, /app/procurement/suppliers, /app/tasks, /app/tasks/new, /app/tasks/1, /app/chat, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/users/new, /app/users/1, /app/users/1/edit, /app/settings, /app/profile, /app/reports
F-148 — Write actions are still offered to a user who has every ability set to false — 35 pages: /app/dashboard, /app/treasury, /app/treasury/new, /app/treasury/transfer, /app/treasury/1, /app/treasury/1/edit, /app/custodies/new, /app/custodies/1/edit, /app/expenses/new, /app/expenses/1, /app/expenses/1/edit, /app/expenses/1/edit-request, /app/directions, /app/social-cases/new, /app/social-cases/1/edit, /app/hr/employees, /app/hr/employees/new, /app/hr/employees/1/edit, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salaries/1/edit, /app/procurement/purchase, /app/procurement/purchase/new, /app/procurement/purchase/1, /app/procurement/maintenance/new, /app/procurement/suppliers, /app/tasks/new, /app/chat, /app/broadcasts, /app/users/new, /app/users/1, /app/users/1/edit, /app/settings, /app/profile
F-149 — Numbers or dates are not formatted one way — 36 pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/1, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
F-150 — The layout shifts after content has appeared — 11 pages: /app/treasury, /app/treasury/1, /app/custodies/1, /app/expenses/1, /app/expenses/1/edit, /app/expenses/1/edit-request, /app/reports/researchers, /app/social-cases/new, /app/hr/kpi, /app/procurement/maintenance/new, /app/users/1
F-151 — The height jumps from skeleton to content — 41 pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/transfers/1, /app/expenses, /app/expenses/mine, /app/expenses/1, /app/expenses/1/edit, /app/expenses/edit-requests, /app/expenses/edit-requests/1, /app/expenses/1/edit-request, /app/directions, /app/reports/agents-balance, /app/reports/case-expenses, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/mine, /app/social-cases/1, /app/hr, /app/hr/attendance, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/tasks, /app/tasks/1, /app/notifications, /app/activity, /app/activity/mine, /app/users, /app/reports
F-152 — A disabled control stays in the Tab order — 36 pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/mine, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/social-cases/1, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
F-153 — The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name) — 33 pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
F-154 — The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name) — 33 pages: /app/treasury, /app/treasury/1, /app/custodies, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/notifications, /app/broadcasts, /app/activity, /app/activity/mine, /app/users, /app/reports
F-155 — A pager is still drawn under an empty list — 18 pages: /app/treasury/1, /app/custodies, /app/custodies/mine/movements, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/social-cases/1, /app/hr/employees, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/broadcasts, /app/activity, /app/activity/mine, /app/reports
F-156 — Clearing the search restores the rows but the address keeps the search — 29 pages: /app/treasury/1, /app/custodies, /app/custodies/movements, /app/custodies/return-requests, /app/custodies/tracking, /app/custodies/1, /app/expenses, /app/expenses/edit-requests, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/social-cases, /app/hr/employees, /app/hr/employees/1/salaries, /app/hr/attendance, /app/hr/kpi, /app/hr/salaries, /app/hr/salary-history, /app/procurement/purchase, /app/procurement/maintenance, /app/procurement/suppliers, /app/tasks, /app/broadcasts, /app/activity, /app/users
F-158 — Gaps between siblings of one group are not equal — 3 pages: /app/custodies/mine, /app/custodies/mine/movements, /app/social-cases/1
F-159 — Numbers or dates are not formatted one way — 4 pages: /app/custodies/movements, /app/transfers/1, /app/hr/salaries/1, /app/procurement/purchase/1
F-161 — Gaps between siblings of one group are not equal — 2 pages: /app/expenses, /app/reports/reconciliation
F-162 — A gap between groups is not on the 8/12/16/24 scale — 3 pages: /app/expenses/new, /app/expenses/1/edit, /app/expenses/1/edit-request
F-165 — Gaps between siblings of one group are not equal — 2 pages: /app/expenses/mine, /app/social-cases/mine
F-166 — Gaps between siblings of one group are not equal — 2 pages: /app/expenses/1/edit, /app/expenses/1/edit-request
F-167 — An icon is squeezed out of square by its box — 2 pages: /app/expenses/1/edit, /app/expenses/1/edit-request
F-168 — Table rows take focus but Enter and Space do nothing on them (focusable without being operable) — 14 pages: /app/expenses/edit-requests, /app/directions, /app/reports/agents-balance, /app/reports/directions, /app/reports/governorates, /app/reports/items, /app/reports/reconciliation, /app/reports/researchers, /app/hr/salaries, /app/procurement/suppliers, /app/broadcasts, /app/activity, /app/activity/mine, /app/reports
F-169 — The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name) — 3 pages: /app/reports/directions, /app/reports/items, /app/reports
F-173 — Gaps between siblings of one group are not equal — 2 pages: /app/social-cases/new, /app/social-cases/1/edit
F-174 — A gap between groups is not on the 8/12/16/24 scale — 3 pages: /app/hr/salaries/1, /app/procurement/purchase/1, /app/procurement/maintenance/1
F-175 — Gaps between siblings of one group are not equal — 3 pages: /app/hr/salaries/1, /app/procurement/purchase/1, /app/procurement/maintenance/1
F-183 — A limited role is redirected instead of seeing the page — 2 pages: /app/forbidden, /app/not-found

E. THE FOUR KNOWN ITEMS
------------------------
1. Form fields wider than their card on phones under 394 px: still present — 19 form pages at 360 px with a control beyond its card, by up to 13 px.
2. Wide tables wider than their card: still present (by design) — 7 of 36 tables scroll inside their card at 1280.
3. Tables on phones stay scrollable tables: still present (owner decision open) — 36 of 36 tables scroll sideways at 360.
4. Two names stored in English: still present — "Abdulrahman" ×4 and "Hussain Emad" ×4 on 2 pages at 1280 / 360 (reports/researchers, users) and among the options of 8 dropdowns (custodies, expenses, hr/employees/1/edit, hr/employees/new, social-cases/1/edit, social-cases/new, tasks/new, transfers/new). Not counted as findings.

F. NOT CHECKED
--------------
In general:
- Real browser zoom: G / H are emulated (1024×640 CSS at 125 % device scale).
- A real phone, a real screen reader, a real keyboard-only session on a physical machine: keyboard behaviour was measured with Playwright key events in headless Edge; accessible names are those the DOM exposes, not what a screen reader announces.
- Print output and export files (Excel / PDF / attachments): the export, payslip, download and print requests were answered with a fake file by the guard, so the files were never opened.
- Every write: save, delete, approve, reject, transfer, mark-as-read were answered by the guard. What the app shows after a real successful save (message, list refresh) and the server's own validation messages were not observed.
- "Save view" on the server (if any): the panel was opened, nothing was saved.
- E-mails or notifications actually sent, multi-user effects, concurrent edits.
- The Blade (non-SPA) pages of the same Laravel app: out of scope.
- Performance over a network: everything ran on localhost, so loading times are lower bounds.
- The brief's server on :8000 was running but its request log was not captured; the audit used three instances of its own (:8010, :8011, :8012) whose logs are complete.
- Contrast was computed from the computed colours (alpha layers composited); focus rings from the computed outline and from the pixels of a crop.
- Ten pages had their states captured while another program used 4 to 11 of the 12 cores (28 Nov 01:00–02:45 local): custodies, custodies/mine/movements, custodies/movements, custodies/return-requests, custodies/tracking, custodies/1, custodies/1/edit, transfers, transfers/new, transfers/1. They opened in under 60 s and were kept; timing-sensitive waits in their click and dialog steps are less reliable than elsewhere.
- Pages half-written when the session was interrupted (a machine restart at 00:02, interruptions at 00:53 and 02:28) were captured again from the start.

Per page — states that were tried and failed:
- /app/treasury: state 6: locator.getAttribute: Timeout 15000ms exceeded. Call log: - waiting for locator('.p-datatable-thead th').nth(2)[2
- /app/transfers/1: state 6: locator.innerText: Timeout 45000ms exceeded. Call log: - waiting for locator('main [role="tab"]').first()
- /app/reports/agents-balance: state 5: no row matched the words tried (no rows for this word)
- /app/reports/reconciliation: state 5: no row matched the words tried (no rows for this word)
- /app/reports/researchers: state 5: no row matched the words tried (no rows for this word)
- /app/social-cases: state 5: no row matched the words tried (no rows for this word) | state 6: locator.getAttribute: Timeout 45000ms exceeded. Call log: - waiting for locator('.p-datatable-thead th').nth(3)[2
- /app/users: state 6: locator.getAttribute: Timeout 45000ms exceeded. Call log: - waiting for locator('.p-datatable-thead th').nth(3)[2

Skipped because the page has nothing to measure for that state (page lists):
- state 9: no form on this page — 52 pages: dashboard, treasury, treasury/1, custodies, custodies/mine, custodies/mine/movements, custodies/movements, custodies/return-requests, custodies/tracking, custodies/1, transfers, transfers/1, expenses, expenses/mine, expenses/1, expenses/edit-requests, expenses/edit-requests/1, directions, reports/agents-balance, reports/case-expenses, reports/directions, reports/governorates, reports/items, reports/reconciliation, reports/researchers, social-cases, social-cases/mine, social-cases/1, hr, hr/employees, hr/employees/1/salaries, hr/attendance, hr/kpi, hr/salaries, hr/salaries/1, hr/salary-history, procurement/purchase, procurement/purchase/1, procurement/maintenance, procurement/maintenance/1, procurement/suppliers, tasks, chat, notifications, broadcasts, activity, activity/mine, users, users/1, forbidden, not-found, reports
- state 5: the step was not recorded for this page — 44 pages: dashboard, treasury/new, treasury/transfer, treasury/1/edit, custodies/new, custodies/mine, custodies/mine/movements, custodies/1/edit, transfers, transfers/new, transfers/1, expenses/new, expenses/mine, expenses/1, expenses/1/edit, expenses/edit-requests/1, expenses/1/edit-request, reports/case-expenses, social-cases/new, social-cases/mine, social-cases/1, social-cases/1/edit, hr, hr/employees/new, hr/employees/1/edit, hr/salaries/1, hr/salaries/1/edit, procurement/purchase/new, procurement/purchase/1, procurement/maintenance/new, procurement/maintenance/1, tasks/new, tasks/1, chat, notifications, activity/mine, users/new, users/1, users/1/edit, settings, profile, forbidden, not-found, reports
- state 4: no rows on this page — 42 pages: dashboard, treasury/new, treasury/transfer, treasury/1/edit, custodies/new, custodies/mine, custodies/1/edit, transfers, transfers/new, transfers/1, expenses/new, expenses/mine, expenses/1, expenses/1/edit, expenses/1/edit-request, reports/case-expenses, social-cases/new, social-cases/mine, social-cases/1, social-cases/1/edit, hr, hr/employees/new, hr/employees/1/edit, hr/salaries/1, hr/salaries/1/edit, procurement/purchase/new, procurement/purchase/1, procurement/maintenance/new, procurement/maintenance/1, tasks/new, tasks/1, chat, notifications, activity/mine, users/new, users/1, users/1/edit, settings, profile, forbidden, not-found, reports
- state 6: no pager / no rows — 37 pages: dashboard, treasury/new, treasury/transfer, treasury/1/edit, custodies/new, custodies/mine, custodies/1/edit, transfers/new, expenses/new, expenses/mine, expenses/1/edit, expenses/edit-requests/1, reports/case-expenses, social-cases/new, social-cases/mine, social-cases/1/edit, hr, hr/employees/new, hr/employees/1/edit, hr/salaries/1, hr/salaries/1/edit, procurement/purchase/new, procurement/purchase/1, procurement/maintenance/new, procurement/maintenance/1, tasks/new, tasks/1, chat, activity/mine, users/new, users/1, users/1/edit, settings, profile, forbidden, not-found, reports
- state 3: nothing on this page to measure for it — 34 pages: treasury/new, treasury/transfer, treasury/1/edit, custodies/new, custodies/1/edit, transfers/new, transfers/1, expenses/new, expenses/1, expenses/1/edit, expenses/1/edit-request, social-cases/new, social-cases/1/edit, hr, hr/employees/new, hr/employees/1/edit, hr/employees/1/salaries, hr/salaries/1, hr/salaries/1/edit, hr/salary-history, procurement/purchase/new, procurement/purchase/1, procurement/maintenance/new, procurement/maintenance/1, tasks/new, tasks/1, chat, users/new, users/1, users/1/edit, settings, profile, forbidden, not-found
- state 7: the page made no request the audit could fail — 11 pages: treasury/new, treasury/transfer, custodies/new, social-cases/new, hr/employees/new, procurement/maintenance/new, tasks/new, users/new, profile, forbidden, not-found
- state 9: the step was not recorded for this page — 7 pages: treasury/1/edit, custodies/1/edit, expenses/1/edit, expenses/1/edit-request, social-cases/1/edit, hr/salaries/1/edit, users/1/edit
- state 5: no search term of the first row could be tried — 2 pages: reports/governorates, procurement/maintenance
- state 8: no dialog on this page — 2 pages: forbidden, not-found

G. NOT SURE
------------
Findings the audit is not certain are defects; the engineer judges. Given by F-number and title.
- F-008 — A control does nothing when it is clicked (2 pages): "إزالة" on the only line of the expense edit forms may be meant to stay inert (a form keeps one line), but it says nothing.
- F-009 — A control does nothing when it is clicked (1 page): «توسيع الكل» on /app/directions leaves 27 collapsed nodes collapsed (measured directly); whether anything on that page is meant to expand is for the engineer to say.
- F-010 — Save does nothing on the form as the record loads it, and says nothing (2 pages): The records social case 1 and user 1 open with required fields invalid; whether the data or the validators are wrong was not judged.
- F-012 — The primary action's label is drawn with its letters on top of each other — unreadable at 100% scale (20 pages): Certain that it is visible (seen in a visible Edge window at 100 %); the trigger was not found: same web font, weight and size as labels that render cleanly; clean at 200 % / 400 % device scale and on a plain page with the same font file.
- F-014 — Padding is not the same in every card of one kind, or not the same on its four sides (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-015 — A number or Latin code does not read left-to-right inside Arabic text (outside tables) (1 page): Some of these come from stored text (an English name, a code like "#48") inside Arabic sentences; which ones are a formatting problem and which are data is for the engineer to say.
- F-021 — Controls of one kind are not one size: icon button "إجراءات إضافية" (3 pages): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-028 — A raw translation key is visible (1 page): Translation keys appear as title / aria-label attributes (hover text and screen-reader names), not as visible text.
- F-029 — A raw translation key is visible (1 page): Translation keys appear as title / aria-label attributes (hover text and screen-reader names), not as visible text.
- F-037 — The form lets the user leave with unsaved changes and no warning (8 pages): Only some forms warn (social-cases/1/edit does; eight others do not). Whether every form must warn is a product decision; the inconsistency is measured.
- F-038 — Controls of one kind are not one size: icon button "dropdown trigger" (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-039 — Controls of one kind are not one size: p-select-dropdown (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-040 — Controls of one kind are not one size: p-select-label (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-041 — A number or Latin code does not read left-to-right inside Arabic text (outside tables) (1 page): Some of these come from stored text (an English name, a code like "#48") inside Arabic sentences; which ones are a formatting problem and which are data is for the engineer to say.
- F-042 — A number or Latin code does not read left-to-right inside Arabic text (table 1 "حركات الخزينة") (1 page): Some of these come from stored text (an English name, a code like "#48") inside Arabic sentences; which ones are a formatting problem and which are data is for the engineer to say.
- F-047 — Controls of one kind are not one size: p-button.p-button-secondary.p-button-small (4 pages): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-048 — Rows of one table do not carry the same controls in the same size (table 1 "عوامل التصفية العروض المندوب المبلغ (ج.م") (7 pages): Rows that offer a different number of actions depending on their state: every control keeps one size. Marked P3 by the audit.
- F-050 — A control lies outside the viewport (1 page): The «إرسال الطلب» button starts 2 px outside the 360 px window on /app/custodies/new: a small overflow, by the 0 px rule a defect.
- F-051 — A number or Latin code does not read left-to-right inside Arabic text (outside tables) (1 page): Some of these come from stored text (an English name, a code like "#48") inside Arabic sentences; which ones are a formatting problem and which are data is for the engineer to say.
- F-055 — A number or Latin code does not read left-to-right inside Arabic text (outside tables) (1 page): Some of these come from stored text (an English name, a code like "#48") inside Arabic sentences; which ones are a formatting problem and which are data is for the engineer to say.
- F-056 — A number or Latin code does not read left-to-right inside Arabic text (table 1 "عوامل التصفية التاريخ والوقت نوع الحركة ") (3 pages): Some of these come from stored text (an English name, a code like "#48") inside Arabic sentences; which ones are a formatting problem and which are data is for the engineer to say.
- F-057 — A filter passed in the address brings no rows although the list has records (3 pages): Whether the filter value the audit put in the address (the first option of the page's own filters panel) is one the server should answer with rows was not judged.
- F-069 — A raw translation key is visible (1 page): Translation keys appear as title / aria-label attributes (hover text and screen-reader names), not as visible text.
- F-072 — Controls of one kind are not one size: p-button.p-button-outlined.p-button-sm (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-073 — Controls of one kind are not one size: p-button.p-button-sm.p-button-soft (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-074 — Browser back, forward or reload loses the list state (3 pages): On the pages whose pager is broken (custodies, custodies/movements, expenses) this is a consequence of the pager defect; on the others the page size is not kept after a reload (25 rows again).
- F-078 — A raw translation key is visible (3 pages): Translation keys appear as title / aria-label attributes (hover text and screen-reader names), not as visible text.
- F-079 — A raw translation key is visible (2 pages): Translation keys appear as title / aria-label attributes (hover text and screen-reader names), not as visible text.
- F-080 — A raw translation key is visible (2 pages): Translation keys appear as title / aria-label attributes (hover text and screen-reader names), not as visible text.
- F-081 — A raw translation key is visible (2 pages): Translation keys appear as title / aria-label attributes (hover text and screen-reader names), not as visible text.
- F-082 — A raw translation key is visible (3 pages): Translation keys appear as title / aria-label attributes (hover text and screen-reader names), not as visible text.
- F-085 — A number or Latin code does not read left-to-right inside Arabic text (outside tables) (1 page): Some of these come from stored text (an English name, a code like "#48") inside Arabic sentences; which ones are a formatting problem and which are data is for the engineer to say.
- F-090 — A number or Latin code does not read left-to-right inside Arabic text (outside tables) (1 page): Some of these come from stored text (an English name, a code like "#48") inside Arabic sentences; which ones are a formatting problem and which are data is for the engineer to say.
- F-092 — A number or Latin code does not read left-to-right inside Arabic text (outside tables) (1 page): Some of these come from stored text (an English name, a code like "#48") inside Arabic sentences; which ones are a formatting problem and which are data is for the engineer to say.
- F-093 — A raw translation key is visible (1 page): Translation keys appear as title / aria-label attributes (hover text and screen-reader names), not as visible text.
- F-096 — Icons that play the same role are not one size (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-103 — A number or Latin code does not read left-to-right inside Arabic text (outside tables) (3 pages): Some of these come from stored text (an English name, a code like "#48") inside Arabic sentences; which ones are a formatting problem and which are data is for the engineer to say.
- F-112 — A button stays enabled with nothing to send, and does nothing when clicked (1 page): The chat's «إرسال» stays enabled with an empty message and does nothing: acceptable to some, a dead control by the rule.
- F-113 — Controls of one kind are not one size: p-button.p-button-danger.p-button-sm (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-117 — A number or Latin code does not read left-to-right inside Arabic text (outside tables) (2 pages): Some of these come from stored text (an English name, a code like "#48") inside Arabic sentences; which ones are a formatting problem and which are data is for the engineer to say.
- F-119 — Controls of one kind are not one size: tile-link (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-130 — The sidebar's active item is drawn with its letters on top of each other (1 page): Certain that it is visible (seen in a visible Edge window at 100 %); the trigger was not found: same web font, weight and size as labels that render cleanly; clean at 200 % / 400 % device scale and on a plain page with the same font file.
- F-134 — Pages of one kind do not keep the primary action height in one place (list) (1 page): Certain that it is visible (seen in a visible Edge window at 100 %); the trigger was not found: same web font, weight and size as labels that render cleanly; clean at 200 % / 400 % device scale and on a plain page with the same font file.
- F-135 — Pages of one kind do not keep the primary action top (px below the content top) in one place (list) (1 page): Certain that it is visible (seen in a visible Edge window at 100 %); the trigger was not found: same web font, weight and size as labels that render cleanly; clean at 200 % / 400 % device scale and on a plain page with the same font file.
- F-136 — Pages of one kind do not keep the tab bar top (px below the content top) in one place (detail) (1 page): What counts as pages of "one kind" is the audit's grouping (list, form, detail, report).
- F-137 — Pages of one kind do not keep the tab bar top (px below the content top) in one place (list) (1 page): What counts as pages of "one kind" is the audit's grouping (list, form, detail, report).
- F-138 — Pages of one kind do not keep the title top (px below the content top) in one place (form) (1 page): What counts as pages of "one kind" is the audit's grouping (list, form, detail, report).
- F-143 — Gaps between siblings of one group are not equal (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-144 — English words inside Arabic text (resource names shown raw) (14 pages): Resource names in the activity feed ("expenses", "custodies", "xlsx", "pdf") come from the stored data; whether they should be translated is a product decision.
- F-145 — An unstyled frame is painted on first open (74 pages): Measured from the first-open frame series in a fresh browser context; whether a user sees the unstyled frame on a warm cache was not measured.
- F-146 — The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name) (72 pages): WCAG 2.5.3 (label in name): the user chip, the pager's page digits (Arabic-Indic «١» announced as "1") and chart legend items. Technically a mismatch; how much a screen-reader user is hindered was not tested (no screen reader).
- F-147 — The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name) (1 page): WCAG 2.5.3 (label in name): the user chip, the pager's page digits (Arabic-Indic «١» announced as "1") and chart legend items. Technically a mismatch; how much a screen-reader user is hindered was not tested (no screen reader).
- F-148 — Write actions are still offered to a user who has every ability set to false (35 pages): The rule-limited view was produced by answering GET /me from the test side with all abilities false and with three role profiles; whether a real user with one of those roles can reach the page at all, and whether the server refuses the action, was not tested (writes never reached the server).
- F-150 — The layout shifts after content has appeared (11 pages): Layout-shift scores above 0.01 measured with the Layout Shift API; small and late (hints and buttons).
- F-151 — The height jumps from skeleton to content (41 pages): A skeleton shorter than the content it is replaced by: a layout jump by the rule (I5); whether it disturbs users was not measured.
- F-152 — A disabled control stays in the Tab order (36 pages): The pager's «First page» / «Previous page» buttons carry PrimeNG's p-disabled class on page 1 but remain focusable. They do nothing when activated there. Whether they should be disabled or simply not focusable is a design decision.
- F-153 — The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name) (33 pages): WCAG 2.5.3 (label in name): the user chip, the pager's page digits (Arabic-Indic «١» announced as "1") and chart legend items. Technically a mismatch; how much a screen-reader user is hindered was not tested (no screen reader).
- F-154 — The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name) (33 pages): WCAG 2.5.3 (label in name): the user chip, the pager's page digits (Arabic-Indic «١» announced as "1") and chart legend items. Technically a mismatch; how much a screen-reader user is hindered was not tested (no screen reader).
- F-155 — A pager is still drawn under an empty list (18 pages): A pager reading «0 إلى 0 من 0» under an empty list: a design decision as much as a defect.
- F-156 — Clearing the search restores the rows but the address keeps the search (29 pages): After «مسح الفلاتر» the rows return but the address keeps ?q=…: a reload shows "no results" again. Whether the address must follow is a design decision.
- F-158 — Gaps between siblings of one group are not equal (3 pages): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-161 — Gaps between siblings of one group are not equal (2 pages): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-162 — A gap between groups is not on the 8/12/16/24 scale (3 pages): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-163 — Gaps between siblings of one group are not equal (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-165 — Gaps between siblings of one group are not equal (2 pages): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-166 — Gaps between siblings of one group are not equal (2 pages): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-168 — Table rows take focus but Enter and Space do nothing on them (focusable without being operable) (14 pages): Table rows take focus but Enter and Space do nothing: the rows may not be meant to be operated from the keyboard.
- F-169 — The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name) (3 pages): WCAG 2.5.3 (label in name): the user chip, the pager's page digits (Arabic-Indic «١» announced as "1") and chart legend items. Technically a mismatch; how much a screen-reader user is hindered was not tested (no screen reader).
- F-170 — A gap between groups is not on the 8/12/16/24 scale (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-171 — Gaps between siblings of one group are not equal (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-173 — Gaps between siblings of one group are not equal (2 pages): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-174 — A gap between groups is not on the 8/12/16/24 scale (3 pages): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-175 — Gaps between siblings of one group are not equal (3 pages): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-177 — Gaps between siblings of one group are not equal (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-178 — A gap between groups is not on the 8/12/16/24 scale (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-179 — Gaps between siblings of one group are not equal (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-181 — A gap between groups is not on the 8/12/16/24 scale (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-182 — Gaps between siblings of one group are not equal (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-183 — A limited role is redirected instead of seeing the page (2 pages): The rule-limited view was produced by answering GET /me from the test side with all abilities false and with three role profiles; whether a real user with one of those roles can reach the page at all, and whether the server refuses the action, was not tested (writes never reached the server).
- F-184 — A gap between groups is not on the 8/12/16/24 scale (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-185 — Gaps between siblings of one group are not equal (1 page): Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.
- F-186 — Console warning on 40 pages: The resource assets/fonts/cairo-700-arabic.woff2 was preloaded using link preload but not used within a few se (1 page): A console warning about a preloaded font that is not used: harmless to users; listed because the brief counts console warnings.
- Outside the audit, for information only — the application's own log (storage/logs/laravel.log) holds, from 27 Nov 02:23–12:08, before the audit began: 19 × "Call to undefined relationship [decidedBy] on model [App\Models\CustodyTransfer]", 5 × 'Class "App\Http\Controllers\Api\V1\Controller" not found', 3 × the first from the test suite. None of these was produced during the audit.
- Withdrawn after a direct re-measurement (not a finding): the pager of /app/treasury/1 — 16 of 16 page clicks and both page sizes brought the rows announced.

H. COUNTS
----------
- Findings of this handoff (section C, one per defect): P0 0 / P1 11 / P2 127 / P3 50 — total 188.
- The same defects counted per page, as in ui-audit-findings.json and UI-UX-AUDIT.md: 0 P0 / 70 P1 / 482 P2 / 571 P3 — total 1123.
- Pages with at least one finding: 74 of the 74 route pages, plus the shell.
- Distinct defects after grouping (section D): 188; 95 of them appear on more than one page, 93 on one page.

I. WHAT I CHANGED IN THE REPOSITORY
-------------------------------------
No existing file was modified and no application code was changed. git status shows three modified files that were already modified before the audit and were not touched: CHANGELOG-REDESIGN.md, frontend/src/styles/02-primeng/_dark-overrides.scss, frontend/src/styles/02-primeng/_polish.scss.
Created:
- docs/audits/UI-UX-AUDIT.md — the report (per page: checks table with numbers, findings, screenshots).
- docs/audits/ui-audit-findings.json — every page-finding (1,123) with its numbers and evidence.
- docs/audits/UI-UX-AUDIT-PROGRESS.md — the page list with the status of each pass.
- docs/audits/HANDOFF.md — this handoff.
- frontend/e2e/audit/ — 45 files (the audit scripts and tools, listed in section A): lib/clicker.ts, lib/env.ts, lib/guard.ts, lib/interact-inpage.ts, lib/interact.ts, lib/measure.ts, lib/runner.ts, lib/runtime.ts, lib/serverlog.ts, lib/states.ts, p0-guard.audit.ts, p1-ready.audit.ts, p2-states.audit.ts, p2b-verify.audit.ts, p3-shell.audit.ts, p4-crops.audit.ts, p4b-closeup.audit.ts, p4c-label-cause.audit.ts, p4d-text-grid.audit.ts, p4e-fonts-used.audit.ts, p4f-headed.audit.ts, playwright.config.ts, tools/add-manual-extra.mjs, tools/add-manual-label-findings.mjs, tools/analyze-inter.mjs, tools/analyze-states.mjs, tools/analyze.mjs, tools/cpu-line.ps1, tools/cpu-sample.ps1, tools/crop_zoom.py, tools/db-fingerprint.php, tools/db-users-check.php, tools/disturbed.mjs, tools/focus_pixels.py, tools/handoff.mjs, tools/header_montage.py, tools/logtally.mjs, tools/p2summary.mjs, tools/progress.mjs, tools/pw-processes.ps1, tools/report.mjs, tools/show.mjs, tools/triage-groups.mjs, tools/triage.mjs, tools/zoom_montage.py.
- frontend/e2e/screenshots/ui-audit/ — everything captured (not tracked by git: frontend/.gitignore line 14, /e2e/screenshots): shots/ (2,298 PNG / JPEG), frames/ (8,669 frames), data/ (raw measurements and the analyzers' output), logs/ (guard proof, server-log tally, database fingerprints, cpu samples, the three server logs — 8010: about 190 MB), auth/ (the stored sign-in states), pw/ (Playwright's own output).
- Written by the application itself while it was used, not by the audit scripts: storage/logs/laravel.log (29 error lines during the audit hours: 26 × the treasury sort error — a finding in section C — and 3 × "Maximum execution time of 30 seconds exceeded" during a sign-in while seven runners shared the machine), the sessions table and storage/framework (179 sign-ins), and the "remember me" token of the audit account (section A).
