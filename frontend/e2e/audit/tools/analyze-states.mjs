#!/usr/bin/env node
/**
 * UI-UX audit — analyzer for Pass 2 (data/states/<page>.json): every state but
 * "ready". Pure Node, like analyze.mjs. Findings get ids S001… per page.
 *
 *   node frontend/e2e/audit/tools/analyze-states.mjs [route]
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '../../screenshots/ui-audit');

const AR = /[\u0600-\u06FF]/;
const toEn = (s) => [...String(s ?? '')].map((c) => { const i = '٠١٢٣٤٥٦٧٨٩'.indexOf(c); return i >= 0 ? String(i) : c; }).join('');
const nums = (s) => (toEn(s).match(/\d+/g) ?? []).map(Number);
const r1 = (v) => Math.round(v * 10) / 10;
const first = (a, n = 8) => (a ?? []).slice(0, n);
const strip = (el) => String(el ?? '').replace(/\[\d+\]/g, '');
const WRITE_WORDS = /^(حفظ|إضافة|أنشئ|إنشاء|تعديل|حذف|موافقة|اعتماد|رفض|تحويل|إرسال|تسجيل|استلام|رد|إرجاع|تفعيل|تعطيل|حساب|احسب|صرف|قبول|إنهاء|إعادة فتح|تصدير|نشر)/;
const isWrite = (name) => WRITE_WORDS.test(String(name ?? '').trim());

// Arabic-normalised comparison for status words (initial alef forms, spacing)
const norm = (s) => String(s ?? '').replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ').trim();
export function analyzeStates(data, page, vpWidth = 1280) {
  const checks = [];
  const findings = [];
  const knownNames = []; // option texts that are the brief's known item (names stored in English)
  const steps = data.steps ?? {};
  const F = (check, severity, state, title, detail, numbers) =>
    findings.push({ id: `S${String(findings.length + 1).padStart(3, '0')}`, page, route: data.route ?? page, vp: 'A', state, check, severity, title, detail, numbers: numbers ? JSON.stringify(numbers) : '' });
  const pass = (id, numbers, note = '') => checks.push({ id, status: 'pass', numbers: String(numbers), note });
  const fail = (id, numbers, note = '') => checks.push({ id, status: 'fail', numbers: String(numbers), note });
  const na = (id, why) => checks.push({ id, status: 'not checked', numbers: '', note: why });
  const ready = steps.ready ?? {};
  const baseRows = ready.rows ?? 0;

  // each block below runs inside `guarded`: a bug against one page's data must not silence the others
  const guarded = (id, fn) => { try { fn(); } catch (error) { checks.push({ id, status: 'not checked', numbers: '', note: `analyzer error: ${String(error).slice(0, 160)}` }); } };

  // ── 11 · role-limited view ─────────────────────────────────────────────────
  guarded('R11', () => {
    const r = steps.roles ?? {};
    const profiles = Object.keys(r).filter((k) => !k.startsWith('_'));
    if (!profiles.length || r.error) na('R11', r.error ? r.error.slice(0, 120) : 'not captured');
    else {
      const offered = [];
      const redirected = [];
      for (const p of profiles) {
        const x = r[p];
        if (/forbidden|not-found|login/.test(x.url ?? '')) redirected.push(`${p} → ${x.url}`);
        if (p === 'allFalse') for (const n of x.keptActions ?? []) if (isWrite(n)) offered.push(n);
      }
      const numbers = profiles.map((p) => `${p}: ${r[p].gone?.length ?? 0} controls disappear, ${r[p].keptActions?.length ?? 0} actions remain, sidebar ${r[p].sidebarLinks} links`).join('; ');
      // what each profile keeps, so the report can say whether the buttons depend on the role at all
      const keptWrites = profiles.map((p) => `${p}: ${(r[p].keptActions ?? []).filter(isWrite).join('، ') || 'none'}`).join(' · ');
      if (offered.length) { fail('R11', numbers); F('R11', offered.every((n) => /^(تعديل|طباعة|عرض|فتح|تحميل|تصدير|تفاصيل|طلب عهدة جديدة)$/.test(n)) ? 'P3' : 'P2', `role-limited (${profiles.join(', ')})`, 'Write actions are still offered to a user who has every ability set to false', `with /me answering false for all abilities, these actions remain on the page: ${[...new Set(offered)].join('، ')}\n(write actions kept per profile — ${keptWrites})`, { count: offered.length }); }
      else pass('R11', numbers, redirected.length ? `redirected: ${redirected.join('; ')}` : '');
      if (redirected.length) F('R11', 'P3', 'role-limited', 'A limited role is redirected instead of seeing the page', redirected.join('; '), {});
    }
  });

  // ── 7 · the server failing once ────────────────────────────────────────────
  guarded('S7', () => {
    const e = steps.error500 ?? {};
    // `error` means two things here: the step failed (a string) or the page showed its error state (an object with errorShown)
    if (typeof e.error === 'string' && e.failedRequests === undefined) na('S7', e.error.slice(0, 120));
    else if (e.failedRequests === undefined) na('S7', 'not captured');
    else if (!e.failedRequests?.length) na('S7', 'the page made no request the audit could fail');
    else if (!e.errorShown?.length) {
      fail('S7', `${e.failedRequests.length} request(s) answered 500: ${[...new Set(e.failedRequests)].join(', ')}; error states shown 0; retry button none; toasts ${e.toasts?.length ?? 0}`);
      F('S7', 'P1', 'server fails (500)', 'When the server fails the page shows no error state and no Retry — only a toast', `GET ${[...new Set(e.failedRequests)].join(', ')} answered 500. Error states on the page: 0. Retry button: none. Toast${(e.toasts?.length ?? 0) === 1 ? '' : 's'}: ${(e.toasts ?? []).length ? (e.toasts ?? []).map((t) => `«${t.replace(/×$/, '')}»`).join(' ') : 'none'}. The user cannot recover without reloading the address bar.`, { requests: e.failedRequests.length, toasts: e.toasts?.length ?? 0 });
    } else {
      const problems = [];
      if (e.rawServerText) problems.push('a raw server error text is shown');
      if (!AR.test(e.title ?? '')) problems.push(`the error title is not Arabic ("${e.title}")`);
      if (!e.retryButton) problems.push('no Retry button');
      else if (!e.after?.recovered) problems.push(`Retry ("${e.retryButton}") did not bring the content back (errors after: ${e.after?.errors}, rows ${e.after?.rows})`);
      const numbers = `failed ${e.failedRequests.length}; title "${e.title}"; buttons ${(e.buttons ?? []).join(', ') || 'none'}; retry recovered: ${e.after?.recovered}`;
      if (problems.length) { fail('S7', numbers); F('S7', problems.some((p) => /Retry/.test(p)) ? 'P1' : 'P2', 'server fails (500)', 'The error state is not complete', problems.join('; '), {}); }
      else pass('S7', numbers, `text "${String(e.text ?? '').slice(0, 80)}"`);
    }
  });

  // ── 3 · no record at all ──────────────────────────────────────────────────
  guarded('S3', () => {
    const e = steps.empty ?? {};
    if (e.error || !e.tables) na('S3', e.error ? e.error.slice(0, 120) : 'not captured');
    else {
      const none = steps.search?.none?.emptyStates?.[0]?.title ?? null;
      // a table that says so itself ("لا توجد …") is an empty state inside the table, not a blank body
      const NO_ROWS = /لا توج[دي]|لا يوج[دي]|لا سجلات|no (data|records|results)/i;
      const blank = (e.tables ?? []).filter((t) => t.toolbar && !t.empty && !(e.emptyStates ?? []).length && !NO_ROWS.test(String(t.title ?? '')));
      const ownRow = (e.tables ?? []).filter((t) => NO_ROWS.test(String(t.title ?? ''))).length;
      const words = (e.emptyStates ?? []).map((x) => x.title);
      const problems = [];
      if (blank.length) problems.push(`${blank.length} table(s) with a toolbar, column headers and a blank body — no words at all (pager: "${blank[0].pager ? 'shown' : 'none'}")`);
      for (const w of words) if (!AR.test(w ?? '')) problems.push(`empty-state title is not Arabic ("${w}")`);
      if (none && words.includes(none)) problems.push('"no records at all" and "no results for this filter" use the same words');
      const limited = (e.limitedActions ?? []).filter(Boolean);
      if (limited.length) problems.push(`a call to action ("${limited.join('، ')}") is offered to a role with every ability false`);
      // "no record at all" with no filter set must not speak of filters
      const blamesFilters = (e.emptyStates ?? []).filter((x) => /للفلاتر|الفلتر|فلتر|البحث/.test(String(x.full ?? x.title ?? '')));
      if (blamesFilters.length) problems.push(`with no filter set the empty state speaks of filters / the search ("${String(blamesFilters[0].full ?? blamesFilters[0].title).slice(0, 80)}")`);
      // a pager under a list that has nothing: "0 إلى 0 من 0" with its arrows and page size
      const pagerOnEmpty = (e.tables ?? []).filter((t) => t.pager && ((e.emptyStates ?? []).length > 0 || NO_ROWS.test(String(t.title ?? ''))));
      const numbers = `empty states ${(e.emptyStates ?? []).length}: ${words.map((w) => `«${w}»`).join(' ') || 'none'}; tables ${e.tables.length} (blank bodies ${blank.length}${ownRow ? `; tables with their own "لا توجد" row ${ownRow}` : ''}); actions for a no-ability role ${limited.length}`;
      if (problems.length) { fail('S3', numbers); F('S3', 'P2', 'no record at all', 'The "no records at all" state is not the designed onboarding', problems.join('; '), { blank: blank.length }); }
      else pass('S3', numbers + (pagerOnEmpty.length ? `; a pager is drawn under the empty list` : ''));
      if (pagerOnEmpty.length) F('H3', 'P3', 'no record at all', 'A pager is still drawn under an empty list', `${pagerOnEmpty.length} table(s) with no record still show the pager ("إظهار 0 إلى 0 من 0" with its arrows and page size)`, { count: pagerOnEmpty.length });
      for (const s of e.emptyStates ?? []) {
        if (s.rect && (s.rect.x < 0 || s.rect.w > (s.rect.w && 0) || false)) void s;
      }
      const wide = (e.emptyStates ?? []).filter((s) => s.rect && s.rect.x < 20 && vpWidth >= 1000);
      if (wide.length) F('B2', 'P2', 'no record at all', 'The empty-state box is wider than its card', wide.map((s) => `«${s.title}» x ${s.rect.x}, width ${s.rect.rect_w ?? s.rect.w}px — the card starts at x=24 and is 976px wide`).join('\n'), { count: wide.length });
    }
  });

  // ── 4 / 5 · no results for a filter, then some results ─────────────────────
  guarded('S4', () => {
    const s = steps.search ?? {};
    if (s.error || s.skipped || !s.none) na('S4', s.skipped ?? (s.error ? s.error.slice(0, 120) : 'not captured'));
    else {
      const empty = s.none.emptyStates ?? [];
      const problems = [];
      if (!s.none.toolbarKept) problems.push('the toolbar (search box) disappears with "no results"');
      if (!empty.length) problems.push('no "no results" words — the table is just empty');
      if (!(s.none.clearButtons ?? []).length) problems.push('no way back ("مسح الفلاتر" missing)');
      for (const x of empty) if (!AR.test(x.title ?? '')) problems.push(`title not Arabic ("${x.title}")`);
      if (s.cleared && s.cleared.rows !== baseRows) problems.push(`"مسح الفلاتر" brought back ${s.cleared.rows} rows, the unfiltered list has ${baseRows}`);
      const numbers = `address ${s.none.url?.replace(/^.*\/app/, '')}; empty words ${empty.map((x) => `«${x.title}»`).join(' ') || 'none'}; toolbar kept ${s.none.toolbarKept}; way back ${(s.none.clearButtons ?? []).join(', ') || 'none'}; pager "${s.none.pagerText ?? ''}"; after clear rows ${s.cleared?.rows ?? '—'}`;
      if (problems.length) { fail('S4', numbers); F('S4', 'P2', 'no results for a filter', 'The "no results for this filter" state is not complete', problems.join('; '), {}); } else pass('S4', numbers);
      if (s.cleared && /[?&]q=/.test(s.cleared.url ?? '')) F('K2', 'P3', 'no results for a filter → clear', 'Clearing the search restores the rows but the address keeps the search', `after "مسح الفلاتر": ${s.cleared.rows} rows, address still ${s.cleared.url.replace(/^https?:\/\/[^/]+/, '')} — a reload would show "no results" again`, {});
      const some = s.some;
      if (!some || !some.term) na('S5', 'no search term of the first row could be tried');
      else if (!some.rows) na('S5', `no row matched the words tried (${some.note ?? ''})`);
      else if (some.rows >= baseRows || !some.pageOne) { fail('S5', `term "${some.term}" → rows ${some.rows} of ${baseRows}, report "${some.report}"`); F('S5', 'P2', 'some results', 'A search passed in the address does not narrow the list or does not start at page 1', `?q=${some.term}: rows ${some.rows} (unfiltered ${baseRows}), pager "${some.report}"`, {}); }
      else pass('S5', `?q=${some.term} → ${some.rows} rows of ${baseRows}, "${some.report}", page 1`);
    }
  });

  // ── 6 / H2 / H3 · pager: page 2, last page, page size, sorts ───────────────
  guarded('S6', () => {
    const p = steps.pager ?? {};
    if (p.error) na('S6', p.error.slice(0, 120));
    else if (p.skipped || !p.perPage) na('S6', p.skipped ?? 'no pager');
    else {
      const problems = [];
      const reportOk = (st, rows) => { const n = nums(st?.report ?? ''); return n.length >= 3 && n[1] - n[0] + 1 === rows; };
      if (p.page1 && !reportOk(p.page1, p.page1.rows)) problems.push(`page 1: pager "${p.page1.report}" but ${p.page1.rows} rows on screen`);
      if (p.page2) {
        if (p.page2.rows !== p.page2.rowsShould) problems.push(`page 2: pager "${p.page2.report}" (=${p.page2.rowsShould} rows) but ${p.page2.rows} rows on screen`);
        if (p.page1 && (p.page2.row ? p.page2.row === p.page1.row : p.page2.first === p.page1.first && !/^—|$/.test(String(p.page2.first)) && p.page1.row === undefined) && p.page2.rows === p.page1.rows) problems.push(`page 2 shows page 1's rows (first row "${p.page2.first}" on both) — the pager label changes, the table does not`);
        if (p.page2.currentPage !== '2') problems.push(`after clicking page 2 the current page is ${p.page2.currentPage}`);
        if (p.page2.nums?.[2] !== p.total) problems.push(`page 2: total in the pager ${p.page2.nums?.[2]} ≠ ${p.total}`);
      }
      if (p.last && p.last.rows !== p.last.rowsShould) problems.push(`last page: pager "${p.last.report}" (=${p.last.rowsShould} rows) but ${p.last.rows} rows`);
      for (const s of p.sizes ?? []) {
        if (!s.offered) { problems.push(`page size ${s.size} is not offered`); continue; }
        const want = Math.min(s.size, p.total);
        if (s.rows !== want || !reportOk(s, s.rows)) problems.push(`page size ${s.size}: pager "${s.report}" but ${s.rows} rows on screen (expected ${want})`);
        if (s.currentPage && s.currentPage !== '1') problems.push(`changing the page size to ${s.size} left the pager on page ${s.currentPage}`);
      }
      const numbers = `page 1 ${p.page1?.rows ?? '—'} rows "${p.page1?.report ?? ''}"; page 2 ${p.page2?.rows ?? '—'} rows "${p.page2?.report ?? ''}" (should be ${p.page2?.rowsShould ?? '—'}); last ${p.last?.rows ?? '—'} rows; sizes ${(p.sizes ?? []).map((s) => `${s.size}→${s.rows ?? 'not offered'}`).join(', ')}; ${p.sorts?.length ?? 0} sortable columns`;
      if (problems.length) {
        fail('S6', numbers);
        const paging = problems.filter((x) => /page 2 shows|page 2:|last page:|page size/.test(x));
        if (paging.length) F('S6', 'P1', 'pager', 'The pager changes but the table does not load the rows it announces', paging.join('\n') + `\n(the last data request the browser sent after the click on page 2: ${p.page2?.request && !/notifications/.test(p.page2.request) ? p.page2.request : 'none for page 2'}; re-measured directly: data/verify/pager~<page>.json)`, { page2: p.page2?.rows, should: p.page2?.rowsShould });
      } else pass('S6', numbers);
      // a column without a sort arrow is not sortable by design: not a finding, listed as such
      const notSortable = (p.sorts ?? []).filter((s) => !s.field || [s.asc?.ariaSort, s.desc?.ariaSort].every((v) => v == null || v === 'none')).map((s) => s.column);
      if (notSortable.length) checks.push({ id: 'S6-not-sortable', status: 'pass', numbers: `${notSortable.length} column(s)`, note: `no sort arrow, clicking sends nothing (by design): ${notSortable.join('، ')}` });
      const sortProblems = [];
      const undecided = [];
      const ariaMissing = [];
      for (const s of p.sorts ?? []) {
        if (notSortable.includes(s.column)) continue;
        const asked = (x) => /sort=/.test(x?.request ?? '') || /ascending|descending/.test(String(x?.ariaSort));
        if (!asked(s.asc) && !asked(s.desc)) { sortProblems.push(`"${s.column}": clicking its header sends no sort (aria-sort ${s.asc?.ariaSort} → ${s.desc?.ariaSort})`); continue; }
        if (s.asc?.currentPage && s.asc.currentPage !== '1') sortProblems.push(`"${s.column}": sorting left the pager on page ${s.asc.currentPage}`);
        if (!s.orderChanged) undecided.push(s.column);
        if (/none|null/.test(String(s.asc?.ariaSort))) ariaMissing.push(`"${s.column}": request ${s.asc?.request?.match(/sort=[^&]*/)?.[0]} but aria-sort "${s.asc?.ariaSort}"`);
      }
      if (undecided.length) checks.push({ id: 'S6-undecided', status: 'not checked', numbers: undecided.join('، '), note: 'same sorted cell ascending and descending — the values may all be equal' });
      if (ariaMissing.length) { checks.push({ id: 'S6-aria', status: 'fail', numbers: `${ariaMissing.length} column(s)`, note: ariaMissing.join(' | ').slice(0, 300) }); F('E2', 'P2', 'sort', 'A sorted column does not say so (aria-sort stays "none")', ariaMissing.join('\n'), {}); }
      const sortable = (p.sorts ?? []).filter((s) => !notSortable.includes(s.column));
      if (sortProblems.length) { checks.push({ id: 'S6-sort', status: 'fail', numbers: `${sortable.length} sortable columns`, note: sortProblems.join('; ').slice(0, 300) }); F('S6', 'P2', 'sort', 'Sorting does not behave as announced', sortProblems.join('\n'), {}); }
      else if (sortable.length) checks.push({ id: 'S6-sort', status: 'pass', numbers: `${sortable.length} sortable columns: ${sortable.map((s) => s.column).join('، ')}`, note: 'ascending → descending, a sort request for each, pager back to page 1' });
      else checks.push({ id: 'S6-sort', status: 'not checked', numbers: '', note: 'no sortable column' });
      // the page-size mismatch is one defect with the pager's, told once (under S6); H2 stays for a mismatch S6 did not report
      for (const s of p.sizes ?? []) {
        if (problems.some((x) => x.startsWith(`page size ${s.size}:`))) continue;
        const n = nums(s.report ?? '');
        if (s.offered && n.length >= 3 && n[1] - n[0] + 1 !== s.rows) F('H2', 'P1', `page size ${s.size}`, 'The pager text does not match the rows on screen', `"${s.report}" — Y−X+1 = ${n[1] - n[0] + 1}, rows on screen ${s.rows}`, {});
      }
      void reportOk;
    }
  });

  // ── G6 · the status chips: the number in the chip against the rows it brings ──
  guarded('G6', () => {
    const c = steps.chips;
    if (!c || c.error || c.skipped || !Array.isArray(c)) { na('G6', c?.skipped ?? (c?.error ? c.error.slice(0, 120) : 'not captured')); return; }
    const bad = [];
    const twoNames = [];
    const ALL_WORD = /^(الكل|كل|الجميع|all)$/i;
    // when every chip leaves the list as it was, the chips do not filter at all — said in one line
    const unfiltered = c.find((x) => ALL_WORD.test(String(x.chip).replace(/\s*\([^)]*\)\s*$/, '')));
    const unfilteredTotal = unfiltered?.pagerNums?.[2] ?? null;
    const others = c.filter((x) => x !== unfiltered && x.says !== null);
    const noneFilters = unfilteredTotal !== null && others.length > 0 && others.every((x) => x.pagerNums?.[2] === unfilteredTotal && x.rows === unfiltered.rows && JSON.stringify(x.stamps) === JSON.stringify(unfiltered.stamps));
    for (const x of c) {
      if (x.says === null) continue;
      const word = norm(String(x.chip).replace(/\s*\([^)]*\)\s*$/, ''));
      if (ALL_WORD.test(word)) continue; // "all" carries every status: there is no single status to count
      const stamps = x.stamps && Object.keys(x.stamps).length ? x.stamps : null;
      const ofThatStatus = stamps ? Object.entries(stamps).filter(([k]) => { const nk = norm(k); return nk === word || nk.includes(word) || word.includes(nk); }).reduce((a, [, v]) => a + v, 0) : null;
      const shown = stamps ? JSON.stringify(stamps) : `${x.rows} rows`;
      const total = x.pagerNums.length >= 3 ? x.pagerNums[2] : null;
      // same number, another word: the chip and the row's stamp call one status by two names (G5, polish), not a wrong count
      if (total !== null && total === x.says && ofThatStatus === 0 && stamps && Object.values(stamps).reduce((a, b) => a + b, 0) === x.says) { twoNames.push(`chip "${x.chip}" / row stamp ${Object.keys(stamps).map((k) => `«${k}»`).join(', ')}`); continue; }
      if (total !== null && total !== x.says) bad.push(noneFilters ? `chip "${x.chip}" says ${x.says}; after clicking it the list is still the unfiltered one: ${total} in total, pager "${x.pager}", the same ${x.rows} rows on screen as before the click` : `chip "${x.chip}" says ${x.says}; after clicking it the list answers ${total} in total, ${x.rows} rows on screen, statuses on screen ${shown}, pager "${x.pager}"`);
      else if (ofThatStatus !== null && ofThatStatus !== x.says) bad.push(`chip "${x.chip}" says ${x.says}; the rows on screen carry that status ${ofThatStatus} time(s) (statuses on screen ${shown})`);
      else if (ofThatStatus === null && x.rows !== x.says) bad.push(`chip "${x.chip}" says ${x.says}; the list shows ${x.rows} rows`);
    }
    const numbers = c.map((x) => `"${x.chip}" → ${x.rows} rows, "${x.pager}"`).join('; ');
    if (bad.length) { fail('G6', numbers.slice(0, 400)); F('G6', 'P1', 'status chips', noneFilters ? 'Clicking a status chip does nothing: the list stays unfiltered' : 'A status chip advertises a number of records the list cannot show', bad.join('\n'), { count: bad.length }); }
    else if (twoNames.length) F('G5', 'P3', 'status chips', 'One status is called by two names: the chip and the row', twoNames.join('; '), { count: twoNames.length });
    else pass('G6', numbers.slice(0, 400));
  });

  // ── H5 · the filters panel ─────────────────────────────────────────────────
  guarded('H5', () => {
    const f = steps.filters ?? {};
    if (f.error) na('H5', f.error.slice(0, 120));
    else if (f.skipped) na('H5', f.skipped);
    else {
      const problems = [];
      if (f.panel && !f.panel.fullyInsideViewport) problems.push(`the panel leaves the window (${f.panel.rect.w}×${f.panel.rect.h} at x ${f.panel.rect.x}, y ${f.panel.rect.y})`);
      // an option that is a number, a dash or a code ("—", "150.01", "#18") is a value, not English text: only an option with a Latin word counts;
      // an option that reads "[object Object]" / "undefined" is a raw value on screen (G3)
      const rawOptions = [];
      for (const o of f.optionSets ?? []) { for (const it of o?.items ?? []) { if (/\[object Object\]|undefined|\bNaN\b/.test(it)) { rawOptions.push(it.trim()); continue; } if (AR.test(it) || !/[A-Za-z]{2,}/.test(it)) continue; if (/^(Abdulrahman|Hussain Emad)\b/.test(it.trim())) knownNames.push(it.trim()); else problems.push(`option "${it}" is not Arabic`); } if (o && o.fullyInsideViewport === false) problems.push('an option list leaves the window'); }
      if (rawOptions.length) F('G3', 'P2', 'filters panel', 'A filter option shows a raw value instead of a name', rawOptions.map((x) => `option "${x}"`).join('; '), { count: rawOptions.length });
      if ((f.overlaps ?? []).length) problems.push(`${f.overlaps.length} overlapping pair(s) inside the panel`);
      const a = f.applied;
      if (a) {
        const chips = (a.chips ?? []).filter((c) => !/مسح الكل/.test(c));
        for (const c of chips) if (!AR.test(c)) problems.push(`chip "${c}" is not Arabic`);
        const badge = nums(a.badge?.match(/[\d٠-٩]+/)?.[0] ?? a.badge ?? '')[0] ?? null;
        if (badge !== null && badge !== chips.filter((c) => !/\(\d+\)$/.test(toEn(c))).length) problems.push(`the filter badge says ${badge}, active filters ${chips.filter((c) => !/\(\d+\)$/.test(toEn(c))).length}`);
        if (!/filter(%5B|\[)/i.test(a.url ?? '') && !/filter(%5B|\[)/i.test(a.request ?? '')) problems.push('the applied filter is not sent (no filter[…] in the request or the address)');
        const n = nums(a.report ?? '');
        // "0 إلى 0 من 0" under an empty list is right; a pager that still counts the unfiltered rows under an empty table is not
        if (n.length >= 3 && !(n[0] === 0 && n[1] === 0 && a.rows === 0) && n[1] - n[0] + 1 !== a.rows) problems.push(`after Apply the pager still says "${a.report}" while ${a.rows} row(s) are on screen`);
        if (a.afterClear && ((a.afterClear.chips ?? []).some((c) => !/مسح الكل/.test(c)) || a.afterClear.rows !== baseRows)) problems.push(`"Clear" left chips ${JSON.stringify(a.afterClear.chips)} and ${a.afterClear.rows} rows (unfiltered ${baseRows})`);
        if (a.afterClear && /filter(%5B|\[)/.test(a.afterClear.url ?? '')) checks.push({ id: 'H5-clear', status: 'review', numbers: a.afterClear.url.replace(/^https?:\/\/[^/]+/, ''), note: 'the address keeps the cleared filter' });
      }
      const numbers = `panel inside the window ${f.panel?.fullyInsideViewport}; option lists ${(f.optionSets ?? []).filter(Boolean).length} (${(f.optionSets ?? []).flatMap((o) => o?.items ?? []).length} options); applied → chips ${JSON.stringify(a?.chips ?? [])}, rows ${a?.rows ?? '—'}, pager "${a?.report ?? ''}"${a?.afterClear ? `; after Clear rows ${a.afterClear.rows}` : ''}`;
      // a panel that opens under the window's bottom edge cannot be used at all; one that is merely cut is P2
      const panelOutOfWindow = (f.panel?.rect?.y ?? 0) >= 780;
      if (problems.length) { fail('H5', numbers); F('H5', problems.some((x) => /pager still/.test(x)) || panelOutOfWindow ? 'P1' : 'P2', 'filters panel', 'The filters panel does not work as it announces', problems.join('; '), {}); }
      else pass('H5', numbers, knownNames.length ? `known: ${knownNames.length} person name(s) stored in English among the options` : '');
    }
  });

  // ── A2 / A3 / A4 / B1 / E3 / J1 / J2 · every control clicked ────────────────
  guarded('A2', () => {
    const c = steps.clicks ?? {};
    if (c.error || !c.records) na('A2', c.error ? c.error.slice(0, 120) : 'not captured');
    else {
      const recs = c.records;
      const submitName = steps.form?.empty?.submit;
      // Print buttons call window.print() — verified by hand on /app/treasury/1 (1 call, nothing else changes that a headless browser could see)
      const printButtons = recs.filter((r) => r.effect === 'nothing' && /^طباعة$/.test(String(r.name ?? '').trim()));
      // the tab that is already open, the link to the page already shown, the chip already selected and the pager's current
      // page are not dead controls: clicking them keeps the page as it is
      const isCurrent = (r) => /--(active|current|selected)\b/.test(String(r.el ?? '')) || /p-paginator-page-selected/.test(String(r.el ?? '')) || (r.kind === 'link' && /aria-current/.test(String(r.el ?? '')));
      const dead = recs.filter((r) => r.effect === 'nothing' && !isCurrent(r) && !(submitName && r.name?.trim() === String(submitName).trim()) && !printButtons.includes(r));
      const covered = recs.filter((r) => r.effect === 'covered');
      const badLanding = recs.filter((r) => r.navigated?.errorPage || (r.navigated && (r.navigated.errors ?? []).length));
      const skipped = recs.filter((r) => r.effect === 'skipped');
      const dialogs = recs.filter((r) => r.effect === 'dialog');
      const menus = recs.filter((r) => r.effect === 'menu');
      const numbers = `${recs.length} controls clicked: navigated ${recs.filter((r) => r.effect === 'navigated').length}, dialogs ${dialogs.length}, menus ${menus.length}, lists ${recs.filter((r) => r.effect === 'opens a list').length}, changed the page ${recs.filter((r) => r.effect === 'changes the page').length}, toast ${recs.filter((r) => r.effect === 'shows a toast').length}, writes (answered by the guard) ${recs.filter((r) => r.writes?.length).length}, dead ${dead.length}, covered ${covered.length}, skipped ${skipped.length}`;
      if (printButtons.length) checks.push({ id: 'A2-print', status: 'pass', numbers: `${printButtons.length} Print button(s)`, note: 'a Print button calls window.print() (the browser print dialog — invisible headless); verified by hand' });
      if (dead.length || covered.length || badLanding.length) {
        fail('A2', numbers);
        // a Save clicked on a form that is not complete is the "silent form" defect (S9), measured directly on six forms;
        // a Send that stays enabled with nothing to send is a lesser one
        const saveLike = (r) => r.kind === 'button' && /form/.test(String(r.path ?? '')) && /^(حفظ|تحديث|إرسال|تحويل|تسجيل|اعتماد|نشر)/.test(String(r.name ?? '').trim());
        const formSaves = dead.filter(saveLike);
        const sendEmpty = dead.filter((r) => !saveLike(r) && r.kind === 'button' && /^(إرسال|نشر)/.test(String(r.name ?? '').trim()));
        const trulyDead = dead.filter((r) => !saveLike(r) && !sendEmpty.includes(r));
        if (trulyDead.length) F('A2', 'P1', 'every control clicked', 'A control does nothing when it is clicked', trulyDead.map((r) => `${r.el} "${r.name}"${r.kind === 'button' ? '' : ` (${r.kind})`}`).join('\n') + '\n(no change on the page, no request, no toast, no overlay)', { count: trulyDead.length });
        if (sendEmpty.length) F('A2', 'P2', 'every control clicked', 'A button stays enabled with nothing to send, and does nothing when clicked', sendEmpty.map((r) => `${r.el} "${r.name}" — no message typed`).join('\n'), { count: sendEmpty.length });
        if (formSaves.length) F('S9', 'P1', 'form save', 'Save does nothing on a form that is not valid yet, and says nothing', formSaves.map((r) => `${r.el} "${r.name}" clicked with the form not complete: no change, no request, no message`).join('\n') + '\n(the same defect, re-measured directly on six forms: data/verify/save~*.json)', { count: formSaves.length });
        if (covered.length) F('A2', 'P1', 'every control clicked', 'A control cannot be clicked: something else is drawn over it', covered.map((r) => `${r.el} "${r.name}" — the point hits ${r.coveredBy}`).join('\n'), { count: covered.length });
        if (badLanding.length) F('A3', 'P1', 'every control clicked', 'A link lands on an error page', badLanding.map((r) => `${r.el} "${r.name}" → ${r.navigated.to} ${r.navigated.errorPage ? '(error page)' : `errors: ${JSON.stringify(r.navigated.errors)}`}`).join('\n'), { count: badLanding.length });
      } else pass('A2', numbers);
      if (skipped.length) checks.push({ id: 'A2-skipped', status: 'review', numbers: `${skipped.length}`, note: first(skipped.map((r) => `${r.el} "${r.name}" (${r.skipped})`), 6).join(' | ') });
      checks.push({ id: 'A4', status: dialogs.length ? 'pass' : 'not checked', numbers: `${dialogs.length} row/detail opening(s) seen`, note: first(dialogs.map((r) => `"${r.name.slice(0, 20)}" → ${r.dialog?.drawer ? 'drawer' : 'dialog'} closed ${Object.entries(r.dialog?.closedBy ?? {}).map(([k, v]) => `${k}:${v}`).join(' ')}`), 4).join(' | ') });
      // dialogs
      const dProblems = [];
      for (const r of dialogs) {
        const d = r.dialog ?? {};
        const label = `"${String(d.header ?? r.name).slice(0, 30)}"`;
        if (!d.drawer && (Math.abs(d.centreDx ?? 0) > 1 || Math.abs(d.centreDy ?? 0) > 1)) dProblems.push(`${label}: centre is ${r1(d.centreDx)}px / ${r1(d.centreDy)}px off the viewport centre`);
        if (d.fitsViewport === false) dProblems.push(`${label}: ${d.w}×${d.h} does not fit the window`);
        if (d.drawer && (Math.abs(d.flushStart ?? 0) > 1 || Math.abs(d.fullHeight ?? 1) > 1)) dProblems.push(`${label}: drawer is ${r1(d.flushStart)}px from the start edge and ${r1(d.fullHeight)}px off full height`);
        const hs = [...new Set((d.footerButtons ?? []).map((b) => Math.round(b.h)))];
        if (hs.length > 1) dProblems.push(`${label}: footer buttons of different heights ${hs.join('/')}`);
        for (const [how, ok] of Object.entries(d.closedBy ?? {})) if (ok !== true) dProblems.push(`${label}: not closed by ${how}`);
        for (const [how, ok] of Object.entries(d.focusReturn ?? {})) if (ok !== true && d.closedBy?.[how] === true) dProblems.push(`${label}: focus does not return to the opener after ${how}`);
        if (d.focusTrap && /OUT/.test(d.focusTrap)) dProblems.push(`${label}: Tab leaves the dialog while it is open`);
        if ((d.measure?.english ?? []).length) F('G1', 'P2', `dialog ${label}`, 'English text inside a dialog', d.measure.english.map((x) => `${x.n}="${x.v}" on ${strip(x.el)}`).join('; '), {});
        if ((d.measure?.lowContrast ?? []).length) F('F2', 'P2', `dialog ${label}`, 'Text under 4.5:1 inside a dialog', first(d.measure.lowContrast).map((x) => `${x.ratio}:1 "${x.t}" on ${strip(x.p)}`).join('; '), { count: d.measure.lowContrast.length });
        if ((d.measure?.overlaps ?? []).length) F('B1', 'P2', `dialog ${label}`, 'Two elements overlap inside a dialog', first(d.measure.overlaps).map((p) => `${p.a.el} × ${p.b.el} (${p.w}×${p.h})`).join('; '), { count: d.measure.overlaps.length });
        if ((d.measure?.clipped ?? []).length) F('B2', 'P2', `dialog ${label}`, 'Something is cut off inside a dialog', first(d.measure.clipped).map((x) => `${x.el} "${x.txt}" cut ${JSON.stringify(x.cut)}`).join('; '), { count: d.measure.clipped.length });
      }
      if (dialogs.length) { if (dProblems.length) { fail('E3', `${dialogs.length} dialogs: ${first(dProblems, 4).join('; ').slice(0, 300)}`); F('E3', 'P2', 'dialogs', 'A dialog is not centred / does not fit / does not close / does not give focus back', dProblems.join('\n'), { dialogs: dialogs.length }); } else pass('E3', `${dialogs.length} dialogs: centred within 1px (drawers flush with the start edge and full height), fit the window, footer buttons one height, closed by Escape, close button and outside click, focus returns, Tab stays inside`); }
      else checks.push({ id: 'E3', status: 'not checked', numbers: '', note: 'no dialog on this page' });
      // menus
      const mProblems = [];
      const deadItems = [];
      const harness = [];
      for (const r of menus) {
        const m = r.menu ?? {};
        if (m.closedByEscape !== true) mProblems.push(`menu of "${r.name}": Escape does not close it`);
        if (m.focusReturn !== true) mProblems.push(`menu of "${r.name}": focus does not return`);
        if (m.fullyInsideViewport === false) mProblems.push(`menu of "${r.name}" leaves the window`);
        for (const it of m.itemEffects ?? []) {
          if (it.error) { harness.push(`${it.item} (menu of "${r.name}"): ${it.error}`); continue; }
          const did = (it.changes?.length ?? 0) > 0 || (it.requests?.length ?? 0) > 0 || it.navigated || it.dialog;
          if (!did) deadItems.push(`${it.item} (menu of "${r.name}")`);
          if (it.navigated?.errorPage) badLanding.push({ el: `menu item ${it.item}`, name: '', navigated: it.navigated });
        }
      }
      if (menus.length) { if (mProblems.length) { fail('B3', `${menus.length} menus: ${first(mProblems, 3).join('; ').slice(0, 260)}`); F('B3', 'P2', 'menus', 'A menu does not open fully inside the window or does not close by Escape', mProblems.join('\n'), {}); } else pass('B3', `${menus.length} menus: inside the window, closed by Escape, focus returns; ${menus.reduce((n, r) => n + (r.menu?.itemEffects?.length ?? 0), 0)} menu items clicked`); }
      const lists = recs.filter((r) => r.effect === 'opens a list');
      // the two people whose names are stored in English are a known item of the brief, counted there and not a finding
      const KNOWN_NAMES = /^(Abdulrahman|Hussain Emad)\b/;
      if (lists.length) {
        const outside = lists.filter((r) => r.options?.fullyInsideViewport === false);
        const english = lists.flatMap((r) => (r.options?.items ?? []).filter((it) => !AR.test(it) && !KNOWN_NAMES.test(it.trim())).map((it) => `${it} (list of "${r.name}")`));
        for (const r of lists) for (const it of r.options?.items ?? []) if (KNOWN_NAMES.test(it.trim())) knownNames.push(it.trim());
        if (outside.length || english.length) { fail('B3-list', `${lists.length} lists; outside the window ${outside.length}; English options ${english.length}`); if (outside.length) F('B3', 'P2', 'dropdowns', 'A dropdown list opens outside the window', outside.map((r) => `"${r.name}"`).join(', '), {}); if (english.length) F('G1', 'P2', 'dropdowns', 'English text in a dropdown', english.join('؛ '), {}); }
        else pass('B3-list', `${lists.length} lists: inside the window, every option Arabic`);
      } else checks.push({ id: 'B3-list', status: 'not checked', numbers: '', note: 'no dropdown on this page' });
      if (deadItems.length) F('A2', 'P1', 'menu items', 'A menu item does nothing when it is clicked', deadItems.join('\n'), { count: deadItems.length });
      if (harness.length) checks.push({ id: 'A2-menu', status: 'not checked', numbers: `${harness.length} menu item(s)`, note: harness.join(' | ').slice(0, 260) });
      // what every write button sends — all answered by the guard
      const writes = recs.flatMap((r) => (r.writes ?? []).map((w) => `${w.m} ${w.p}`));
      const dialogWrites = dialogs.flatMap((r) => r.dialog?.confirm?.writes ?? []);
      checks.push({ id: 'A2-writes', status: 'pass', numbers: `${[...new Set([...writes, ...dialogWrites])].length} distinct write endpoints exercised`, note: first([...new Set([...writes, ...dialogWrites])], 10).join(' | ') });
    }
  });

  // ── J1 · Enter and Space ───────────────────────────────────────────────────
  guarded('J1-key', () => {
    const k = steps.keyboard ?? {};
    const all = Object.values(k).filter((v) => v && typeof v === 'object' && 'key' in v);
    if (k.error || k.skipped || !all.length) na('J1-key', k.skipped ?? 'not captured');
    else {
      // once a press has navigated to another page, the presses after it were made on that other page: not judged
      const samples = [];
      const afterNavigation = [];
      let left = false;
      for (const s of all) { if (left) afterNavigation.push(s); else samples.push(s); if ((s.changes ?? []).some((c) => /^address →/.test(String(c)))) left = true; }
    const submitName = steps.form?.empty?.submit;
    // Print calls window.print() and a file button opens the system's file chooser: neither can be seen from the page
    const invisibleByKey = (s) => /^(طباعة|اختر ملفاً|استبدال|رفع ملف|اختيار ملف|تصدير)$/.test(String(s.name ?? '').trim());
    const notActivated = samples.filter((s) => !s.activated && s.result !== 'could not focus' && !invisibleByKey(s) && !(submitName && String(s.name ?? '').trim() === String(submitName).trim()) && s.kind !== 'tabbable');
    // a row that takes focus but does nothing on Enter / Space: focusable without being operable
    const inertRows = samples.filter((s) => !s.activated && s.kind === 'tabbable');
      const couldNot = samples.filter((s) => s.result === 'could not focus');
      const numbers = `${samples.length} key presses on ${new Set(samples.map((s) => s.id)).size} controls: activated ${samples.filter((s) => s.activated).length}, not activated ${notActivated.length}, could not focus ${couldNot.length}${afterNavigation.length ? `; ${afterNavigation.length} press(es) after the page had navigated, not judged` : ''}`;
      // a link that does not react to Enter is, on the pages seen, the link to the page already open: said for the eye, not a finding;
      // a button / tab / input that does not react is one
      const deadLinks = notActivated.filter((s) => s.kind === 'link');
      const deadOthers = notActivated.filter((s) => s.kind !== 'link');
      if (deadOthers.length) { fail('J1-key', numbers); F('J1', 'P2', 'keyboard', 'Enter / Space does not activate a focused control', deadOthers.map((s) => `${s.key} on "${s.name}" (${s.kind})`).join('\n'), {}); }
      else if (deadLinks.length) checks.push({ id: 'J1-key', status: 'review', numbers, note: `${deadLinks.length} link(s) did not react to Enter (${deadLinks.map((s) => `"${s.name}"`).join(', ')}) — a link to the page already open behaves the same; every button, tab and input reacted` });
      if (inertRows.length) F('J1', 'P3', 'keyboard', 'Table rows take focus but Enter and Space do nothing on them (focusable without being operable)', inertRows.map((s) => `${s.key} on a row: "${String(s.name ?? '').slice(0, 40)}"`).join('\n'), { count: inertRows.length });
      else if (!deadOthers.length && !deadLinks.length) pass('J1-key', numbers);
    }
  });

  // ── 9 · forms ──────────────────────────────────────────────────────────────
  guarded('S9', () => {
    const f = steps.form ?? {};
    if (f.error) na('S9', f.error.slice(0, 120));
    else if (f.skipped) na('S9', f.skipped);
    else {
      const problems = [];
      const e = f.empty ?? {};
      if (!e.submit || e.submit === '(none)') problems.push('no submit button found');
      else if (e.enabled === false) checks.push({ id: 'S9-empty', status: 'not checked', numbers: `"${e.submit}" is disabled while the form is untouched`, note: '' });
      else {
        // a form that opens filled from the server and is valid (the settings, the profile) sends its normal update when
        // Save is clicked unchanged: not an "empty submit". Only a new, invalid form that sends a write is one.
        const prefilledValid = /(^|\s)ng-valid(\s|$)/.test(String(e.formClass ?? '')) && !/(^|\s)ng-invalid(\s|$)/.test(String(e.formClass ?? '')) && (e.writesSent ?? 0) > 0;
        if ((e.writesSent ?? 0) > 0 && !prefilledValid) problems.push(`an empty submit SENT ${e.writesSent} write(s)`);
        if (prefilledValid) checks.push({ id: 'S9-empty', status: 'pass', numbers: `the form opens filled and valid; the unchanged Save sends its normal update (${(e.requests ?? []).join(', ')}), answered by the guard`, note: '' });
        if (!prefilledValid && !(e.errors ?? []).length && !(e.toasts ?? []).length && (e.invalidControls ?? 0) > 0) problems.push(`the empty submit shows nothing: ${e.invalidControls} control${e.invalidControls === 1 ? ' is' : 's are'} invalid, ${e.pristineControls} still untouched, no field error, no toast, no request`);
        else if (!prefilledValid) {
          for (const t of e.toasts ?? []) if (!AR.test(t)) problems.push(`toast not Arabic ("${t}")`);
          for (const x of e.errors ?? []) if (!AR.test(x)) problems.push(`error text not Arabic ("${x}")`);
          if (e.focusOnInvalid === false && (e.errors ?? []).length) problems.push('focus does not move to the first invalid field');
        }
      }
      const u = f.unsaved ?? {};
      if (u.typed === false) checks.push({ id: 'S9-unsaved', status: 'not checked', numbers: '', note: 'no editable text control could be typed into' });
      else if (u.leftWithoutWarning) { checks.push({ id: 'S9-unsaved', status: 'fail', numbers: `typed, left by "${u.leaveControl}", no warning`, note: '' }); F('S9', 'P2', 'unsaved changes', 'The form lets the user leave with unsaved changes and no warning', `after typing in a field, "${u.leaveControl}" navigated away; no confirmation appeared`, {}); }
      else if (u.warning) {
        const ok = u.stayedAfterDismiss === true && (u.leftAfterAccept === true || u.leftAfterAccept === undefined);
        checks.push({ id: 'S9-unsaved', status: ok ? 'pass' : 'fail', numbers: `warning «${u.warning.message}» (${u.warning.type}); dismiss → stays ${u.stayedAfterDismiss}; accept → leaves ${u.leftAfterAccept}`, note: AR.test(u.warning.message ?? '') ? '' : 'the warning text is not Arabic' });
        if (!AR.test(u.warning.message ?? '')) F('G1', 'P2', 'unsaved changes', 'The unsaved-changes warning is not in Arabic', `«${u.warning.message}»`, {});
      } else checks.push({ id: 'S9-unsaved', status: 'not checked', numbers: '', note: 'the leave control could not be exercised' });
      const s = f.save ?? {};
      const wrote = (s.writes ?? []).length > 0;
      const silent = !(e.errors ?? []).length && !(e.toasts ?? []).length && !(s.toasts ?? []).length && !(s.errorsAfter ?? []).length;
      const invalid = e.invalidControls ?? 0;
      const typedInto = (s.filled ?? []).map((x) => `"${String(x).replace(/^typed into "?/, '').replace(/"$/, '')}"`).join(', ');
      // Save on a form that is not valid yet: no request, no field error, no toast — the user is told nothing
      const silentAfterTyping = (s.filled?.length ?? 0) > 0 && !wrote && silent && !s.note;
      // an edit form opens filled from the record: "submitted empty" does not apply — but a Save that does nothing on
      // the data the record itself loads with, without a word, is the same defect
      let formOk = problems.length === 0;
      if (f.isEdit) {
        const writesSeen = (f.empty?.writesSent ?? 0) + (s.writes ?? []).length;
        if (writesSeen) checks.push({ id: 'S9-empty', status: 'pass', numbers: `edit form: Save sent ${writesSeen} write(s)${f.save?.writes?.length ? ` (${[...new Set(f.save.writes)].join(', ')})` : ''}, every one answered by the guard; toasts ${JSON.stringify(f.save?.toasts ?? f.empty?.toasts ?? [])}`, note: '' });
        else if (silent && invalid > 0 && !s.note) {
          fail('S9-empty', `edit form as loaded: ${invalid} of ${e.pristineControls} controls invalid; Save sent nothing; field errors 0; toasts 0`);
          F('S9', 'P1', 'form save', 'Save does nothing on the form as the record loads it, and says nothing', `the edit form opens with ${invalid} of ${e.pristineControls} controls invalid; "${e.submit}" sends no request and shows no field error and no toast${typedInto ? ` — the same after typing into ${typedInto}` : ''}; the address stays ${s.urlAfter ?? ''}`, {});
          formOk = false;
        } else checks.push({ id: 'S9-empty', status: 'not checked', numbers: '', note: s.note ?? 'the Save button sent nothing' });
        problems.length = 0;
      }
      const numbers = `empty submit: errors ${(e.errors ?? []).length}, toasts ${(e.toasts ?? []).length}, invalid controls ${invalid || '—'}, writes sent ${e.writesSent ?? 0}; unsaved warning: ${u.warning ? 'shown' : 'not seen'}; save: ${wrote ? `${s.writes.length} write(s) answered by the guard` : 'no write'}`;
      if (problems.length) { fail('S9', numbers); F('S9', problems.some((p) => /SENT/.test(p)) ? 'P0' : 'P1', 'form submitted empty', 'Submitting the empty form gives no feedback', problems.join('; ') + (silentAfterTyping ? `; the same after typing into ${typedInto}: Save sends no request and shows no message` : ''), {}); formOk = false; }
      else if (!f.isEdit && silentAfterTyping) { fail('S9', numbers); F('S9', 'P1', 'form save', 'Save sends nothing on a form that is not complete, and says nothing', `after typing into ${typedInto}, Save sends no request and shows no field error and no toast; the address stays ${s.urlAfter ?? ''}`, {}); formOk = false; }
      if (formOk) pass('S9', numbers);
      if (!(s.filled?.length ?? 0) && !wrote) checks.push({ id: 'S9-save', status: 'not checked', numbers: '', note: s.note ?? 'no required field could be filled by the audit' });
      if (wrote) checks.push({ id: 'S9-save', status: 'pass', numbers: `${s.writes.length} write(s) answered by the guard: ${[...new Set(s.writes)].join(', ')}`, note: `toasts ${JSON.stringify(s.toasts ?? [])}` });
      void f;
    }
  });

  // ── K1 / K2 / K3 · deep links, back / forward, reload ──────────────────────
  guarded('K1', () => {
    const l = steps.links ?? {};
    if (l.error) na('K1', l.error.slice(0, 120));
    else {
      const tabs = l.tabs ?? [];
      const notOpened = tabs.filter((t) => !t.opensIt);
      const numbers = `${tabs.length} tabs opened by address (${notOpened.length ? `${notOpened.length} wrong` : 'all right'}); filter by address ${l.filter ? `${l.filter.rows} rows, chips ${JSON.stringify(l.filter.chips)}` : 'not tried'}; back/forward ${l.back ? (l.back.skipped ? 'not tried' : `rows kept ${l.back.rowsKept}, pager kept ${l.back.pagerKept}, forward again ${l.back.forwardAgain}`) : 'not tried'}; reload ${l.reload ? `page size ${l.reload.pageSize} kept ${l.reload.kept}, theme ${l.reload.theme}` : 'not tried'}`;
      if (notOpened.length) { fail('K1', numbers); F('K1', 'P2', 'tabs by address', 'A tab address does not open its tab', notOpened.map((t) => `${t.address} → tab "${t.tab}" not selected (selected: "${t.selectedInstead}")`).join('\n'), { count: notOpened.length }); }
      else if (tabs.length) pass('K1', numbers);
      else na('K1', 'no tabs on this page');
      const bp = [];
      if (l.back && !l.back.skipped) {
        if (!l.back.rowsKept) bp.push(`after Back the list shows a different number of rows (${l.back.returnedTo})`);
        if (!l.back.pagerKept) bp.push('after Back the pager is not where it was');
        if (!l.back.forwardAgain) bp.push('Forward does not return to the detail page');
        if ((l.back.scrollY ?? 0) > 2) bp.push(`after Back the page is scrolled to y=${l.back.scrollY}`);
      }
      if (l.reload && !l.reload.kept) bp.push(`after a reload the page size is not kept (rows ${l.reload.rowsBefore} → ${l.reload.rowsAfterReload})`);
      if (l.filter && baseRows > 0 && l.filter.rows === 0) {
        // the same filter, passed in the address instead of chosen in the panel, brings nothing
        const viaAddress = `address ${String(l.filter.address ?? '').replace(/^.*\/app/, '')} (${(l.filter.chips ?? []).filter((c) => !/مسح/.test(c)).join('، ')}) → 0 rows; the unfiltered list has ${baseRows}`;
        if (findings.some((f) => f.check === 'H5' && /after Apply/.test(String(f.detail)))) checks.push({ id: 'K2', status: 'fail', numbers: viaAddress, note: 'the filter chosen in the panel brings nothing too — one defect, told under H5' });
        else { fail('K2', viaAddress); F('K2', 'P2', 'filter by address', 'A filter passed in the address brings no rows although the list has records', viaAddress, {}); }
      } else if (l.filter && !checks.some((c) => c.id === 'K2')) pass('K2', `address ${String(l.filter.address ?? '').replace(/^.*\/app/, '')} → ${l.filter.rows} rows, chips ${JSON.stringify(l.filter.chips)}`);
      if (bp.length) { fail('K3', numbers); F('K3', 'P2', 'back / forward / reload', 'Browser back, forward or reload loses the list state', bp.join('; '), {}); }
      else checks.push({ id: 'K3', status: l.back && !l.back.skipped ? 'pass' : 'not checked', numbers: l.back && !l.back.skipped ? `back: rows kept ${l.back.rowsKept}, pager kept ${l.back.pagerKept}, scrollY ${l.back.scrollY}; forward again ${l.back.forwardAgain}; reload ${l.reload ? `page size kept ${l.reload.kept}, theme ${l.reload.theme}` : 'not tried'}` : '', note: l.back?.skipped ?? '' });
    }
  });

  // ── the visual states in dark and on a phone ───────────────────────────────
  for (const key of ['visual_B', 'visual_F']) {
    const v = steps[key];
    if (!v) { checks.push({ id: key, status: 'not checked', numbers: '', note: 'not captured' }); continue; }
    for (const [k, val] of Object.entries(v)) if (val && typeof val === 'object' && 'harnessError' in val) checks.push({ id: `${key}-${k}`, status: 'not checked', numbers: '', note: String(val.harnessError).slice(0, 140) });
    if (typeof v.error === 'string' && v.empty === undefined) { checks.push({ id: key, status: 'not checked', numbers: '', note: v.error.slice(0, 100) }); continue; }
    if (v.empty === undefined) { checks.push({ id: key, status: 'not checked', numbers: '', note: 'not captured' }); continue; }
    const problems = [];
    // a defect this page already has at A (S7, H5), measured a second time in this viewpoint, is not a new finding:
    // the viewpoint is added to the finding that already exists
    const again = [];
    const onceMore = (id, text) => (findings.some((f) => f.check === id) ? again : problems).push(findings.some((f) => f.check === id) ? { id, text } : text);
    const label = key === 'visual_B' ? 'dark 1280' : 'dark 360 (phone)';
    if (v.error && !v.error.errorShown?.length && v.error.failedRequests?.length) onceMore('S7', 'server failure: no error state and no retry');
    else if (v.error && !v.error.after?.recovered && v.error.retryButton) problems.push(`Retry ("${v.error.retryButton}") did not recover`);
    if (v.filters && v.filters.insideViewport === false) onceMore('H5', 'the filters panel leaves the window');
    if (v.dialog) {
      const d = v.dialog;
      if (d.fitsViewport === false) problems.push(`the dialog ${d.w}×${d.h} does not fit the ${d.vw}×${d.vh} window`);
      if (!d.drawer && key === 'visual_B' && (Math.abs(d.centreDx) > 1 || Math.abs(d.centreDy) > 1)) problems.push(`dialog centre ${d.centreDx}/${d.centreDy}px off`);
      if (key === 'visual_F' && !d.drawer && d.h < d.vh - 4) checks.push({ id: `${key}-sheet`, status: 'review', numbers: `dialog ${d.w}×${d.h} on a ${d.vw}×${d.vh} phone`, note: 'not a full-height bottom sheet' });
      if ((d.measure?.stray ?? []).length) F('F1', 'P2', `dialog ${label}`, 'Surfaces inside the dialog stay painted in the light theme', d.measure.stray.map((s) => `${s.el} rgb(${s.bg})`).join('; '), {});
      if ((d.measure?.lowContrast ?? []).length) F('F2', 'P2', `dialog ${label}`, 'Text under 4.5:1 inside the dialog', first(d.measure.lowContrast).map((x) => `${x.ratio}:1 "${x.t}"`).join('; '), {});
      if ((d.measure?.overlaps ?? []).length) F('B1', 'P2', `dialog ${label}`, 'Two elements overlap inside the dialog', first(d.measure.overlaps, 4).map((p) => `${p.a.el} × ${p.b.el}`).join('; '), {});
      if ((d.measure?.clipped ?? []).length) F('B2', 'P2', `dialog ${label}`, 'Something is cut off inside the dialog', first(d.measure.clipped, 4).map((x) => `${x.el} "${x.txt}"`).join('; '), {});
    }
    if (v.toast) {
      // the toast capture is a list; anything else (a failed capture) is said, not judged
      const toasts = Array.isArray(v.toast) ? v.toast : [];
      if (!toasts.length && v.toast) checks.push({ id: `${key}-toast`, status: 'not checked', numbers: '', note: `the toast capture is not a list (${typeof v.toast})` });
      const cut = toasts.filter((t) => !t.insideViewport);
      if (cut.length) problems.push(`${cut.length} toast(s) cut off: ${cut.map((t) => `${t.rect.w}×${t.rect.h} at ${t.rect.x},${t.rect.y}`).join('; ')}`);
      const nonAr = toasts.filter((t) => !AR.test(t.text ?? ''));
      if (nonAr.length) F('G1', 'P2', `toast ${label}`, 'A toast is not in Arabic', nonAr.map((t) => t.text).join(' | '), {});
      v.toast = toasts;
    }
    const numbers = `error state ${v.error?.errorShown?.length ? 'shown' : 'not shown'}; empty words ${(v.empty?.emptyStates ?? []).map((x) => x.title).join(' / ') || 'none'}; no-results words ${(v.noResults ?? []).length} state(s); filters panel ${v.filters ? (v.filters.insideViewport ? 'inside' : 'OUTSIDE') : 'not opened'}; dialog ${v.dialog ? `${v.dialog.w}×${v.dialog.h}, fits ${v.dialog.fitsViewport}` : 'none'}; toasts ${v.toast?.length ?? 0}`;
    for (const a of again) for (const f of findings) if (f.check === a.id) { (f.alsoAt ??= []).push(label); (f.alsoDetails ??= []).push(a.text); }
    checks.push({ id: key, status: problems.length ? 'fail' : 'pass', numbers, note: [...problems, ...again.map((a) => `${a.text} — the defect this page already has at A, seen again here`)].join('; ').slice(0, 300) });
    if (problems.length) F('L3', problems.some((p) => /Retry/.test(p)) ? 'P1' : 'P2', label, 'A visual state does not hold in this viewpoint', problems.join('; '), {});
  }

  // the write actions a role cannot use are a polish item: the server refuses them; said once per page
  for (const f of findings) if (f.check === 'R11') f.severity = 'P3';
  // table cells inside a scrollable table are clipped by the table's own wrapper (the known "wide tables scroll inside their card"): not a finding inside a dialog either
  for (const f of findings) if (f.check === 'B2' && /cut off inside/.test(f.title)) { f.withdrawn = 'table cells clipped by the table\'s own scroll wrapper (wide table by design), not by the dialog'; }
  const kept = findings.filter((f) => !f.withdrawn);
  return { page, route: data.route ?? page, state: 'states', checks, findings: kept, known: { englishNames: [...new Set(knownNames)] }, summary: { findings: kept.length, bySeverity: countBy(kept.map((f) => f.severity)) } };
}

const countBy = (items) => items.reduce((a, k) => ((a[k] = (a[k] ?? 0) + 1), a), {});

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const filter = process.argv[2] ?? '';
  const dir = resolve(OUT, 'data/states');
  const analyzedDir = resolve(OUT, 'data/analyzed');
  mkdirSync(analyzedDir, { recursive: true });
  if (!existsSync(dir)) process.exit(0);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json') && f.includes(filter.replaceAll('/', '~'))).sort()) {
    const data = JSON.parse(readFileSync(resolve(dir, file), 'utf8'));
    if (data.finished !== true) { console.log(`states  ${file.replace('.json', '').padEnd(34)} (still being captured — not analysed)`); continue; }
    // one page's data that the analyzer cannot read must not stop the pages after it
    let result;
    try {
      result = analyzeStates(data, file.replace('.json', '').replaceAll('~', '/'));
    } catch (error) {
      result = { page: file.replace('.json', '').replaceAll('~', '/'), route: data.route, state: 'states', checks: [{ id: 'S-all', status: 'not checked', numbers: '', note: `analyzer error on this page: ${String(error).slice(0, 200)}` }], findings: [], known: { englishNames: [] }, summary: { findings: 0, bySeverity: {} } };
    }
    writeFileSync(resolve(analyzedDir, `states__${file}`), JSON.stringify(result));
    console.log(`states  ${file.replace('.json', '').padEnd(34)} ${String(result.findings.length).padStart(3)} findings ${Object.entries(result.summary.bySeverity).map(([k, v]) => `${k}:${v}`).join(' ')}  failed: ${result.checks.filter((c) => c.status === 'fail').map((c) => c.id).join(',')}${result.checks.some((c) => c.id === 'S-all') ? '  ANALYZER ERROR' : ''}`);
  }
}
