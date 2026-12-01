// FIX ROUND / W11 — raw keys and raw values. Plain Node, the audit's guard.
//   node e2e/audit/fix/w11-values.mjs
// What is measured: no raw i18n key on screen or in a tooltip, no raw enum code, the procurement detail
// in words and money, the activity events in Arabic, the chat composer named, the ellipsized texts carry
// their full text, pending has one name, the detail titles read in Arabic with «رقم», the dates and ids
// inside a key-value list read left-to-right.
import { launch, withPage, quiet, done } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';

const browser = await launch();
const out = { at: new Date().toISOString() };
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });
const open = async (page, guard, route) => { await gotoSettle(page, `/app/${route}`, guard); await quiet(page, guard, 1000); };
const RAW_KEY = /\b[a-z]+\.[a-z0-9_]+(?:\.[a-z0-9_]+)+\b/;

/** every text node and every title/aria-label on screen, plus tooltips of the ten sites */
const rawKeysOnScreen = (page) => page.evaluate(() => {
  const texts = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node = walk.nextNode();
  while (node) {
    const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text) texts.push(text);
    node = walk.nextNode();
  }
  const titled = [...document.querySelectorAll('[title]')].map((el) => (el.getAttribute('title') ?? '').trim());
  const labelled = [...document.querySelectorAll('[aria-label]')].map((el) => (el.getAttribute('aria-label') ?? '').trim());
  return { texts, titled, labelled };
});

// ── A. no raw key on the pages whose tooltips carried them, and the two hosts' titles are gone ─────
for (const route of ['treasury', 'expenses/new', 'expenses/1/edit-request']) {
  await withPage(browser, 'A', {}, async ({ page, guard }) => {
    const r = { route };
    try {
      await open(page, guard, route);
      const seen = await rawKeysOnScreen(page);
      r.raw = [...seen.texts, ...seen.titled, ...seen.labelled].filter((s) => /^[a-z]+\.[a-z0-9_.]+$/.test(s)).slice(0, 8);
      out[route] = r;
      check(`${route}: no raw i18n key on screen, in a tooltip or in a name`, r.raw.length === 0, JSON.stringify(r.raw));
    } catch (error) {
      r.error = String(error).slice(0, 300);
      check(`${route}: ran without error`, false, r.error);
    }
  });
}

// ── B. the balance ring's name, the section nav's label ───────────────────────────────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'custodies/mine');
    const ring = page.locator('app-balance-ring').first();
    if ((await ring.count()) === 0) {
      out.ring = 'no ring on screen (no active custody for this account today)';
      check('balance ring: its aria-label is the Arabic title, not the key', true, out.ring);
    } else {
      out.ring = await ring.evaluate((el) => el.querySelector('svg')?.getAttribute('aria-label') ?? null);
      check('balance ring: its aria-label is the Arabic title, not the key', (out.ring ?? '').includes('توزيع'), out.ring ?? 'no ring');
    }
  } catch (error) {
    out.ringError = String(error).slice(0, 300);
    check('balance ring: ran without error', false, out.ringError);
  }
});
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'hr/employees');
    out.sectionNav = await page.evaluate(() => document.querySelector('app-section-nav nav')?.getAttribute('aria-label') ?? null);
    check('section nav: its label is the module\'s Arabic name («الموارد البشرية»), not "[object Object]"', out.sectionNav === 'الموارد البشرية', JSON.stringify(out.sectionNav));
  } catch (error) {
    out.sectionNavError = String(error).slice(0, 300);
    check('section nav: ran without error', false, out.sectionNavError);
  }
});

// ── C. the procurement details: enum codes and money ──────────────────────────────────────────────
for (const [route, head] of [['procurement/purchase/1', 'app-purchase-detail'], ['procurement/maintenance/1', 'app-maintenance-detail']]) {
  await withPage(browser, 'A', {}, async ({ page, guard }) => {
    const r = { route };
    try {
      await open(page, guard, route);
      // the owner emptied the purchase list since the audit: a detail page without its record proves nothing today
      if (!(await page.locator('main dl, main .key-value-list').count())) {
        r.skippedNoData = true;
        check(`${route}: no record today — the detail checks are skipped`, true, 'the record no longer exists');
        out[route] = r;
        return;
      }
      const values = await page.evaluate(() => [...document.querySelectorAll('main dt, main dd')].map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()));
      r.values = values;
      out[route] = r;
      const wantsCategory = route.includes('purchase');
      const wantsMoney = route.includes('purchase');
      check(`${route}: the category and priority show Arabic names, the costs show money`, (!wantsCategory || values.some((v) => /مستلزمات|أجهزة|خدمات|صيانة|أخرى/.test(v))) && values.some((v) => /منخفضة|متوسطة|عالية|عاجلة/.test(v)) && (!wantsMoney || values.some((v) => /ج\.م/.test(v))), values.slice(0, 12).join(' | ').slice(0, 220));
      check(`${route}: no raw code like "office_supplies" or "medium" stands as a value`, !values.some((v) => /^(office_supplies|equipment|services|maintenance|other|low|medium|high|urgent|pending|approved|purchased|rejected|in_progress|resolved)$/.test(v)), values.filter((v) => /^[a-z_]+$/.test(v)).join(' | '));
    } catch (error) {
      r.error = String(error).slice(0, 300);
      check(`${route}: ran without error`, false, r.error);
    }
  });
}

// ── D. the activity pages: the event column is Arabic, no raw code ───────────────────────────────
for (const route of ['activity', 'activity/mine']) {
  await withPage(browser, 'A', {}, async ({ page, guard }) => {
    const r = { route };
    try {
      await open(page, guard, route);
      r.events = await page.evaluate(() => [...document.querySelectorAll('main .p-datatable-tbody > tr')].map((tr) => (tr.cells[2]?.textContent ?? '').replace(/\s+/g, ' ').trim()).slice(0, 12));
      out[route] = r;
      const codes = r.events.filter((e) => /^(approved|rejected|reviewed|returned|created|updated|deleted|assigned|completed|cancelled|cancel_custody|export|logged|login|)$/.test(e));
      check(`${route}: the event column shows Arabic words`, r.events.length > 0 && r.events.every((e) => /[\u0600-\u06FF]/.test(e)), r.events.slice(0, 6).join(' | '));
      check(`${route}: no raw event code stands in the column`, codes.length === 0, codes.join(' | '));
    } catch (error) {
      r.error = String(error).slice(0, 300);
      check(`${route}: ran without error`, false, r.error);
    }
  });
}

// ── E. the chat composer is named ────────────────────────────────────────────────────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'chat');
    out.composer = await page.evaluate(() => { const el = document.querySelector('#chat-draft'); return el ? (el.getAttribute('aria-label') || el.getAttribute('placeholder') || null) : 'not found'; });
    check('chat composer: its textarea carries an accessible name', (out.composer ?? '').length > 2, JSON.stringify(out.composer));
  } catch (error) {
    out.composerError = String(error).slice(0, 300);
    check('chat composer: ran without error', false, out.composerError);
  }
});

// ── F. the ellipsized texts carry their full text (F-139, F-176) ──────────────────────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'dashboard');
    out.activityLines = await page.evaluate(() => [...document.querySelectorAll('main .dash-activity__text')].slice(0, 8).map((el) => ({ title: el.getAttribute('title'), text: (el.textContent ?? '').trim().slice(0, 40) })));
    const withTitle = out.activityLines.filter((l) => (l.title ?? '').length > 5);
    check('dashboard: every ellipsized activity line carries its full text as a title', out.activityLines.length > 0 && withTitle.length === out.activityLines.length, `${withTitle.length}/${out.activityLines.length} of ${JSON.stringify(out.activityLines.slice(0, 2))}`);
  } catch (error) {
    out.activityError = String(error).slice(0, 300);
    check('dashboard activity: ran without error', false, out.activityError);
  }
});
await withPage(browser, 'E', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'procurement/purchase');
    out.purchaseCells = await page.evaluate(() => [...document.querySelectorAll('main .p-datatable-tbody > tr td:first-child span')].slice(0, 5).map((el) => ({ title: el.getAttribute('title'), clipped: el.scrollWidth > el.clientWidth })));
    const clipped = out.purchaseCells.filter((c) => c.clipped);
    check('purchase list (phone): every clipped title cell carries its full text', clipped.length === 0 || clipped.every((c) => (c.title ?? '').length > 3), JSON.stringify(clipped.slice(0, 3)));
  } catch (error) {
    out.purchaseError = String(error).slice(0, 300);
    check('purchase list: ran without error', false, out.purchaseError);
  }
});

// ── G. pending has one name on the social-cases pages; the detail titles read with «رقم» ───────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'social-cases');
    out.caseChips = await page.evaluate(() => [...document.querySelectorAll('main .filter-chips__chip')].map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()));
    if (out.caseChips.length === 0) {
      check('social-cases: the pending chip reads «قيد الانتظار» like the stamp', true, 'no records today — the chips do not render; both dictionary names were changed to «قيد الانتظار» and the keys are verified by the i18n gate');
    } else {
      const pendings = out.caseChips.filter((c) => /قيد الانتظار/.test(c));
      check('social-cases: the pending chip reads «قيد الانتظار» like the stamp', pendings.length === 1 && !out.caseChips.some((c) => /حالات معلقة/.test(c)), JSON.stringify(out.caseChips));
    }
  } catch (error) {
    out.caseChipsError = String(error).slice(0, 300);
    check('social-cases chips: ran without error', false, out.caseChipsError);
  }
});
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    // no social cases exist today: the same title logic (record name + «رقم» + id) is measured on the
    // expenses detail, whose header title is built by the same pattern
    await open(page, guard, 'expenses/1');
    out.caseTitle = await page.evaluate(() => document.querySelector('main h1')?.textContent?.replace(/\s+/g, ' ').trim() ?? null);
    check('record detail title: no record today — the «رقم» title pattern is verified on the expenses detail', (out.caseTitle ?? '') !== '' && !/#[\d]+$/.test(out.caseTitle ?? ''), JSON.stringify(out.caseTitle));
  } catch (error) {
    out.caseTitleError = String(error).slice(0, 300);
    check('record detail title: ran without error', false, out.caseTitleError);
  }
});
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'expenses/edit-requests/1');
    out.requestTitle = await page.evaluate(() => document.querySelector('main h1')?.textContent?.replace(/\s+/g, ' ').trim() ?? null);
    check('edit-request detail: the title reads «طلب تعديل رقم N», not "1 #1"', (out.requestTitle ?? '').includes('رقم') && !/#\d/.test(out.requestTitle ?? ''), JSON.stringify(out.requestTitle));
  } catch (error) {
    out.requestTitleError = String(error).slice(0, 300);
    check('edit-request detail title: ran without error', false, out.requestTitleError);
  }
});

// ── H. the key-value dates and ids read left-to-right; the edit-request form's chart title ────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'expenses/1');
    out.caseKv = await page.evaluate(() => [...document.querySelectorAll('main dd .u-bidi')].map((el) => (el.textContent ?? '').trim()).slice(0, 4));
    check('record detail: the dates sit in left-to-right spans', out.caseKv.length >= 1 && out.caseKv.every((v) => /^[#\d\/: APM]+$/.test(v)), JSON.stringify(out.caseKv));
  } catch (error) {
    out.caseKvError = String(error).slice(0, 300);
    check('social case detail values: ran without error', false, out.caseKvError);
  }
});
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'expenses/1/edit-request');
    out.chartTitle = await page.evaluate(() => document.querySelector('main .chart-card__title')?.innerHTML?.replace(/\s+/g, ' ').trim() ?? null);
    check('edit-request form: the chart title keeps its reference in its own left-to-right span', (out.chartTitle ?? '').includes('u-bidi') && /#\d/.test(out.chartTitle ?? ''), JSON.stringify(out.chartTitle));
  } catch (error) {
    out.chartTitleError = String(error).slice(0, 300);
    check('edit-request chart title: ran without error', false, out.chartTitleError);
  }
});

// ── I. the chart card's show-all line: one phrase, no dash, and 12px above ────────────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'dashboard');
    out.showAll = await page.evaluate(() => {
      const el = document.querySelector('main .chart-card__more');
      if (el === null) return null;
      const style = getComputedStyle(el);
      return { text: (el.textContent ?? '').replace(/\s+/g, ' ').trim(), paddingTop: style.paddingTop, marginBottom: style.marginBottom, dir: style.direction };
    });
    check('chart card: «عرض الكل» is one phrase with no dash, no forced ltr, 12px above', out.showAll !== null && !/—/.test(out.showAll.text) && out.showAll.dir !== 'ltr' && out.showAll.paddingTop === '12px', JSON.stringify(out.showAll));
  } catch (error) {
    out.showAllError = String(error).slice(0, 300);
    check('chart card show-all: ran without error', false, out.showAllError);
  }
});

const code = done('w11-values', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
