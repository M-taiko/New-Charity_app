import type { Page } from '@playwright/test';
import { resolve } from 'node:path';
import { BASE } from './env';
import { mkdirSync } from 'node:fs';
import { OUT, fileSafe } from './env';
import type { Guard } from './guard';
import { snap, diff, aim, shootJpeg, closeAll, gotoSettle, settleFast, measureAll, dialogInfo, type Snap } from './states';
import { overlaysNow } from './measure';

/**
 * The clicker: every control of the page's content is really clicked, once,
 * from the page's ready state; what each click did is recorded and classified.
 * Every write is answered by the request guard — nothing reaches the server.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export interface ClickRecord {
  id: number;
  name: string;
  el: string;
  /** the control's stable address, so a later viewpoint can find it again */
  path?: string;
  kind: string;
  effect: string;
  detail: string[];
  navigated?: Any;
  dialog?: Any;
  menu?: Any;
  options?: Any;
  dead?: boolean;
  coveredBy?: string | null;
  skipped?: string;
  writes: { m: string; p: string }[];
  requests: { m: string; p: string; s?: number }[];
}

const waitQuiet = async (page: Page, guard: { inFlight(): number }, max = 1900): Promise<void> => {
  const start = Date.now();
  let quiet = 0;
  while (Date.now() - start < max) {
    if (guard.inFlight() === 0) quiet += 60;
    else quiet = 0;
    if (quiet >= 250 && Date.now() - start > 380) return;
    await page.waitForTimeout(60);
  }
};

const ledgerSince = (guard: Guard, from: number) => guard.ledger.slice(from);

const park = async (page: Page, hit: Any): Promise<void> => {
  await page.mouse.move(Math.round(hit.vw / 2), 2).catch(() => undefined);
};

/** click a control at the centre of what is really visible of it */
export const clickTarget = async (page: Page, target: number | { id?: number; path?: string; el?: string }): Promise<{ ok: boolean; hit?: Any }> => {
  const hit = (await aim(page, target)) as Any;
  if (!hit || !hit.ok || !hit.self) return { ok: false, hit };
  await park(page, hit);
  await page.mouse.click(hit.cx, hit.cy);
  return { ok: true, hit };
};

/** a control that repeats is sampled: first two and last one of each kind */
const strip = (el: string): string => String(el).replace(/\[\d+\]/g, '').replace(/#[\w-]+/g, '');

const describeLanding = async (page: Page, guard: Guard): Promise<Any> => {
  await waitQuiet(page, guard, 6000);
  const s = await snap(page);
  const h1 = await page.locator('main .page-header__title').first().innerText({ timeout: 2500 }).catch(() => '');
  return { to: s.url, finalUrl: page.url().replace(/^https?:\/\/[^/]+\/app/, ''), title: h1.replace(/\s+/g, ' ').trim().slice(0, 80), errors: s.errors, errorPage: /\/(forbidden|not-found)/.test(s.url) || /\/login/.test(s.url), overlays: s.overlays.map((o) => `${o.type}:${String(o.header ?? '').slice(0, 40)}`), rows: s.rows, mainChars: s.len };
};

const readOptions = async (page: Page): Promise<Any> => {
  const ov = (await page.evaluate(overlaysNow)) as Any[];
  const list = ov.find((o) => o.type === 'overlay' || o.type === 'menu' || o.role === 'listbox');
  if (!list) return null;
  const items = (await page.evaluate(() => [...document.querySelectorAll('.p-select-option, .p-multiselect-option, [role="option"], .p-datepicker table td span, .p-datepicker-month, .p-datepicker-year, .p-datepicker-button')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)))) as string[];
  return { type: list.role ?? list.type, el: list.el, header: String(list.header ?? '').slice(0, 60), items: items.slice(0, 60), fullyInsideViewport: list.fullyInsideViewport, rect: { x: list.x, y: list.y, w: list.w, h: list.h }, vw: await page.evaluate(() => window.innerWidth), vh: await page.evaluate(() => window.innerHeight) };
};

/** a generic filler for the inputs of a form / dialog, so that a guarded Save can be exercised */
export const fillRequired = async (page: Page, scope: string, guard: Guard): Promise<string[]> => {
  const log: string[] = [];
  for (let round = 0; round < 3; round++) {
    const fields = (await page.evaluate((sc) => {
      const A = (window as Any).__uiAudit;
      const root = document.querySelector(sc) as HTMLElement | null;
      if (!root) return [];
      const out: Any[] = [];
      const seen = new Set<Element>();
      const wanted = [...root.querySelectorAll('.field--invalid, .ng-invalid:not(.ng-pristine)'), ...root.querySelectorAll('.field')].filter((f) => f.closest('.field') === null || f.classList.contains('field'));
      for (const f of wanted) {
        const field = f.classList.contains('field') ? f : (f.closest('.field') ?? f);
        if (seen.has(field)) continue;
        const marked = field.classList.contains('field--invalid') || !!field.querySelector('.ng-invalid:not(.ng-pristine)') || !!field.querySelector('.field__required');
        if (!marked) continue;
        seen.add(field);
        const control = field.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), textarea, p-select, p-datepicker, p-inputnumber, [role="combobox"]') as HTMLElement | null;
        if (!control || (control as HTMLInputElement).disabled) continue;
        const tag = control.tagName.toLowerCase();
        const type = (control.getAttribute('type') ?? tag).toLowerCase();
        const lab = (field.querySelector('.field__label')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 30);
        const value0 = (control as HTMLInputElement).value ?? '';
        // a field that already has a value (an edit form) is left as it is
        if (value0 && !/select|combobox|datepicker/.test(tag)) continue;
        A.tag(document);
        const id = control.hasAttribute('data-audit-id') ? Number(control.getAttribute('data-audit-id')) : null;
        if (id === null) continue;
        out.push({ id, type, lab, value: (control as HTMLInputElement).value ?? '' });
      }
      return out;
    }, scope)) as Any[];
    if (!fields.length) return log;
    let progressed = false;
    for (const f of fields) {
      const hit = (await aim(page, f.id)) as Any;
      if (!hit || !hit.ok || !hit.self) continue;
      if (/text|textarea|search|email|url|tel|password|number/.test(f.type) && !f.value) {
        await page.mouse.click(hit.cx, hit.cy);
        await page.keyboard.type(f.type === 'number' ? '1' : f.type === 'date' ? '2026-01-15' : 'نص تجريبي للتدقيق');
        progressed = true;
        log.push(`typed into "${f.lab}"`);
      } else if (/select|combobox|datepicker/.test(f.type) || f.type === 'p-select' || f.type === 'p-datepicker' || f.type === 'p-multiselect') {
        await page.mouse.click(hit.cx, hit.cy);
        await page.waitForTimeout(350);
        const opt = page.locator('.p-select-option, .p-multiselect-option, [role="option"]').first();
        if (await opt.count()) {
          await opt.click({ timeout: 1500 }).catch(() => undefined);
          progressed = true;
          log.push(`chose the first option of "${f.lab}"`);
        }
        await page.keyboard.press('Escape').catch(() => undefined);
      }
    }
    if (!progressed) break;
    await page.waitForTimeout(250);
  }
  return log;
};

const focusIsOpener = async (page: Page, id: number): Promise<boolean> => page.evaluate((i) => { const a = document.activeElement as HTMLElement | null; return !!a && a.getAttribute('data-audit-id') === String(i); }, id);

const dialogsOpen = async (page: Page): Promise<Any[]> => ((await page.evaluate(overlaysNow)) as Any[]).filter((o) => o.type === 'dialog');

/** an opened dialog: geometry, then closed three ways, then its confirm flow with the write answered by the guard */
async function handleDialog(page: Page, guard: Guard, opener: { id: number; name: string; el: string; path?: string }, record: ClickRecord, tag: string, theme: string): Promise<void> {
  await waitQuiet(page, guard);
  // the drawer animates in: wait until it is really on screen before it is measured
  for (let i = 0; i < 20 && !(await page.locator('.p-dialog').first().isVisible().catch(() => false)); i++) await page.waitForTimeout(120);
  await page.waitForTimeout(350);
  const info = await dialogInfo(page);
  const measure = await measureAll(page, theme);
  mkdirSync(resolve(OUT, 'shots/state'), { recursive: true });
  const shot = `shots/state/${tag}__dialog-${String(opener.id).padStart(3, '0')}.jpg`;
  await shootJpeg(page, resolve(OUT, shot));
  const d: Any = { header: info?.header, text: info?.text?.slice(0, 300), x: info?.x, y: info?.y, w: info?.w, h: info?.h, centreDx: info?.centreDx, centreDy: info?.centreDy, fitsViewport: info?.fitsViewport, drawer: info?.drawer, flushStart: info?.flushStart, fullHeight: info?.fullHeight, contentFits: info?.contentFits, footerButtons: info?.footerButtons?.map((b: Any) => ({ name: b.name, h: b.h, w: b.w, filled: b.filled })), close: info?.close ? { name: info.close.name, w: info.close.w, h: info.close.h } : null, active: info?.active, focusables: info?.focusables?.length, shot, measure: { lowContrast: measure.text.lowContrast.filter((x: Any) => !x.ratioOk && x.ov).slice(0, 12), overlaps: measure.overlaps.pairs.filter((p: Any) => p.cat === 'block').slice(0, 12), english: measure.attrs.filter((a: Any) => a.el.includes('p-dialog') && !/[أ-ي]/.test(a.v) && /[A-Za-z]{2,}/.test(a.v)).slice(0, 8), clipped: measure.clipped.filter((c: Any) => /dialog/.test(c.clipper ?? '')).slice(0, 8), ellipsis: measure.ellipsis.filter((c: Any) => !c.inTable).slice(0, 8), surfaces: measure.surfaces.filter((s: Any) => s.ov).slice(0, 20) } };
  record.dialog = d;
  // focus trap: Tab stays inside while the dialog is open
  const trap: string[] = [];
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() => !!document.activeElement?.closest('.p-dialog, [role="dialog"]'));
    trap.push(inside ? 'in' : 'OUT');
    if (!inside) break;
  }
  d.focusTrap = trap.join('');
  // (a) Escape
  await page.keyboard.press('Escape');
  await page.waitForTimeout(380);
  d.closedBy = { escape: (await dialogsOpen(page)).length === 0 };
  d.focusReturn = { escape: await focusIsOpener(page, opener.id) };
  // (b) the close button
  if (d.closedBy.escape) {
    const again = await clickTarget(page, opener.id);
    if (again.ok) {
      await waitQuiet(page, guard, 1800);
      const open = (await dialogsOpen(page))[0];
      if (open?.close) {
        await page.mouse.click(open.close.x + open.close.w / 2, open.close.y + open.close.h / 2);
        await page.waitForTimeout(380);
        d.closedBy.closeButton = (await dialogsOpen(page)).length === 0;
        d.focusReturn.closeButton = await focusIsOpener(page, opener.id);
        if (!d.closedBy.closeButton) await closeAll(page);
      } else {
        d.closedBy.closeButton = 'no close button';
        await closeAll(page);
      }
    }
  }
  // (c) a click outside
  if (d.closedBy.escape) {
    const again = await clickTarget(page, opener.id);
    if (again.ok) {
      await waitQuiet(page, guard, 1800);
      const open = (await dialogsOpen(page))[0];
      if (open) {
        const vw = await page.evaluate(() => window.innerWidth);
        const vh = await page.evaluate(() => window.innerHeight);
        const px = open.x > 40 ? Math.max(2, open.x - 12) : open.x + open.w + 12 < vw - 2 ? open.x + open.w + 12 : 2;
        const py = Math.max(2, Math.min(vh - 2, open.y > 40 ? open.y - 12 : open.y + open.h + 12 > vh - 2 ? 2 : open.y + open.h + 12));
        await page.mouse.click(px, py);
        await page.waitForTimeout(380);
        d.closedBy.outsideClick = (await dialogsOpen(page)).length === 0;
        d.focusReturn.outsideClick = await focusIsOpener(page, opener.id);
        if (!d.closedBy.outsideClick) await closeAll(page);
      }
    }
  }
  // (d) the confirm flow — the write is answered by the guard
  {
    const before = guard.ledger.length;
    const wBefore = guard.writes.length;
    const again = await clickTarget(page, opener.id);
    if (again.ok) {
      await waitQuiet(page, guard, 1800);
      const open = (await dialogsOpen(page))[0];
      if (open) {
        d.confirm = { filled: await fillRequired(page, '.p-dialog', guard) };
        const confirmBtn = [...(open.footerButtons ?? [])].reverse().find((b: Any) => !b.disabled);
        if (confirmBtn) {
          const hit = (await aim(page, confirmBtn.id)) as Any;
          if (hit?.self) {
            await page.mouse.click(hit.cx, hit.cy);
            await waitQuiet(page, guard, 3000);
            await page.waitForTimeout(500);
            const s = await snap(page);
            d.confirm.button = confirmBtn.name;
            d.confirm.writes = guard.writes.slice(wBefore).map((w) => `${w.method} ${w.path}`);
            d.confirm.toast = s.toasts;
            d.confirm.closed = (await dialogsOpen(page)).length === 0;
            d.confirm.requests = ledgerSince(guard, before).filter((e) => !e.path.startsWith('/app/')).map((e) => `${e.method} ${e.path}${e.search} → ${e.kind === 'mock' ? 'answered by the guard' : e.status}`);
            d.confirm.overlayAfter = (await page.evaluate(overlaysNow) as Any[]).map((o) => `${o.type}:${String(o.header ?? '').slice(0, 40)}`);
            d.confirm.rows = s.rows;
          }
        } else d.confirm = { ...d.confirm, button: 'no enabled footer button' };
        await closeAll(page);
      }
    }
  }
}

async function handleMenu(page: Page, guard: Guard, opener: { id: number; name: string; el: string; path?: string }, record: ClickRecord, tag: string, base: string): Promise<void> {
  const open = (await page.evaluate(overlaysNow)) as Any[];
  const menu = open.find((o) => o.type === 'menu');
  if (!menu) return;
  mkdirSync(resolve(OUT, 'shots/state'), { recursive: true });
  const shot = `shots/state/${tag}__menu-${String(opener.id).padStart(3, '0')}.jpg`;
  await shootJpeg(page, resolve(OUT, shot));
  record.menu = { header: String(menu.header ?? '').slice(0, 60), items: (menu.buttons ?? []).map((b: Any) => b.name), fullyInsideViewport: menu.fullyInsideViewport, rect: { x: menu.x, y: menu.y, w: menu.w, h: menu.h }, shot, itemEffects: [] };
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  record.menu.closedByEscape = (await page.evaluate(overlaysNow) as Any[]).every((o) => o.type !== 'menu');
  record.menu.focusReturn = await focusIsOpener(page, opener.id);
  const items = (menu.buttons ?? []).filter((b: Any) => !b.disabled).slice(0, 8);
  const downloads: string[] = [];
  const onDownload = (d: Any): void => { downloads.push(String(d.suggestedFilename?.() ?? 'file')); };
  page.on('download', onDownload);
  for (const [index, item] of items.entries()) {
    // an item may have navigated away: come back to the page before the menu is opened again
    if (page.url().replace(/^https?:\/\/[^/]+\/app\//, '') !== base) await gotoSettle(page, base, guard);
    const again = await clickTarget(page, opener.id);
    if (!again.ok) { record.menu.itemEffects.push({ item: item.name, error: 'the control could not be clicked again' }); break; }
    await page.waitForTimeout(320);
    // the menu is built again on every opening: read it again and take the item by position
    const fresh = ((await page.evaluate(overlaysNow)) as Any[]).find((o) => o.type === 'menu');
    const target = fresh?.buttons?.filter((b: Any) => !b.disabled)[index];
    if (!target) { record.menu.itemEffects.push({ item: item.name, error: 'the menu did not reopen' }); break; }
    const dBefore = downloads.length;
    const hit = (await aim(page, target.id)) as Any;
    const before = guard.ledger.length;
    const pre = await snap(page);
    if (hit?.self) await page.mouse.click(hit.cx, hit.cy);
    await waitQuiet(page, guard, 2400);
    const post = await snap(page);
    const changes = diff(pre, post);
    const req = ledgerSince(guard, before).filter((e) => !e.path.startsWith('/app/'));
    if (downloads.length > dBefore) changes.push(`a download started: ${downloads[downloads.length - 1]}`);
    const effect: Any = { item: item.name, changes, requests: req.map((e) => `${e.method} ${e.path}${e.search} → ${e.kind === 'mock' ? 'answered by the guard' : e.status}`), writes: guard.writes.slice(guard.writes.length - req.filter((e) => e.kind === 'mock' && e.method !== 'GET').length).map((w) => `${w.method} ${w.path}`) };
    const dialog = (await dialogsOpen(page))[0];
    if (dialog) {
      const sub: ClickRecord = { id: item.id, name: item.name, el: item.el, kind: 'menuitem', effect: 'dialog', detail: [], writes: [], requests: [] };
      await handleDialog(page, guard, { id: item.id, name: item.name, el: item.el }, sub, tag, 'light');
      effect.dialog = sub.dialog;
    }
    if (post.url !== pre.url) effect.navigated = await describeLanding(page, guard);
    record.menu.itemEffects.push(effect);
    await closeAll(page);
  }
  page.removeListener('download', onDownload);
  if (downloads.length) record.menu.downloads = [...downloads];
}

export interface ClickerResult {
  records: ClickRecord[];
  dialogs: number;
  dead: number;
  covered: number;
}

export async function clickAll(page: Page, guard: Guard, base: string, tag: string, theme: string, options: { max?: number; skip?: (t: Any) => boolean; state?: Snap } = {}): Promise<ClickerResult> {
  const { sampledTargets } = await import('./states');
  const targets = (await sampledTargets(page)).filter((t: Any) => !(options.skip ?? (() => false))(t)).slice(0, options.max ?? 120);
  const records: ClickRecord[] = [];
  const baseSnap = options.state ?? (await snap(page));
  let needsReset = false;
  // a file picker is a real effect of a click (the browser opens no dialog under Playwright)
  const choosers: Any[] = [];
  const onChooser = (fc: Any): void => { choosers.push(fc); };
  page.on('filechooser', onChooser);
  for (const t of targets) {
    const record: ClickRecord = { id: t.id, name: t.name, el: t.el, path: t.path, kind: t.kind, effect: '', detail: [], writes: [], requests: [] };
    records.push(record);
    // start every click from the page's ready state (same address, same rows, same text)
    if (needsReset) {
      await page.goto(base.startsWith('http') ? base : `${BASE}/app/${base}`, { waitUntil: 'commit' });
      await settleFast(page, guard);
      needsReset = false;
    }
    const hit = (await aim(page, t)) as Any;
    if (!hit || !hit.ok) { record.effect = 'skipped'; record.skipped = 'not visible'; continue; }
    if (!hit.self && hit.ancestorHit) { record.effect = 'skipped'; record.skipped = 'pointer-events: none (disabled)'; continue; }
    if (!hit.self) { record.effect = 'covered'; record.coveredBy = hit.hit; continue; }
    const before = guard.ledger.length;
    const beforeWrites = guard.writes.length;
    const beforeChoosers = choosers.length;
    const pre = await snap(page);
    await park(page, hit);
    await page.mouse.click(hit.cx, hit.cy);
    await waitQuiet(page, guard);
    await page.waitForTimeout(160);
    const post = await snap(page);
    const changes = diff(pre, post);
    const req = ledgerSince(guard, before).filter((e) => !e.path.startsWith('/app/'));
    record.requests = req.map((e) => ({ m: e.method, p: `${e.path}${e.search}`.slice(0, 140), s: e.status }));
    record.writes = guard.writes.slice(beforeWrites).map((w) => ({ m: w.method, p: w.path }));
    record.detail = changes.slice(0, 14);
    const newOverlays = post.overlays.filter((o) => !pre.overlays.some((p) => p.el === o.el));
    const navigated = post.url.split('?')[0] !== pre.url.split('?')[0];
    if (navigated) {
      record.effect = 'navigated';
      record.navigated = await describeLanding(page, guard);
      needsReset = true;
      continue;
    }
    const dialog = newOverlays.find((o) => o.type === 'dialog');
    if (dialog) {
      record.effect = 'dialog';
      await handleDialog(page, guard, { id: t.id, name: t.name, el: t.el, path: t.path }, record, tag, theme);
      await closeAll(page);
      needsReset = true;
      continue;
    }
    const menu = newOverlays.find((o) => o.type === 'menu');
    if (menu) {
      record.effect = 'menu';
      await handleMenu(page, guard, { id: t.id, name: t.name, el: t.el, path: t.path }, record, tag, base);
      needsReset = true;
      continue;
    }
    const list = newOverlays.find((o) => o.type === 'overlay');
    if (list) {
      record.effect = 'opens a list';
      record.options = await readOptions(page);
      record.detail.push(`options (${record.options?.items?.length ?? 0}): ${(record.options?.items ?? []).slice(0, 25).join(' | ')}`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(220);
      await closeAll(page);
      continue;
    }
    if (record.writes.length) record.effect = 'writes (answered by the guard)';
    else if (post.toasts.length > pre.toasts.length) record.effect = 'shows a toast';
    else if (changes.length) record.effect = 'changes the page';
    else if (req.length) record.effect = 'requests data';
    else if (choosers.length > beforeChoosers) record.effect = 'opens a file picker';
    else if (/^(input|select|textarea|combobox|tabbable|editable)/.test(t.kind)) record.effect = 'takes focus';
    else {
      // nothing observable: is the picture really identical?
      record.effect = 'nothing';
      record.dead = true;
    }
    // tooltips, panels, expanded menus left open are closed before the next control
    await closeAll(page);
    const now = await snap(page);
    if (now.url !== baseSnap.url || now.rows !== baseSnap.rows || now.hash !== baseSnap.hash) needsReset = true;
  }
  page.removeListener('filechooser', onChooser);
  return { records, dialogs: records.filter((r) => r.effect === 'dialog').length, dead: records.filter((r) => r.dead).length, covered: records.filter((r) => r.effect === 'covered').length };
}

/** Enter and Space on a focused control do what a click does (a sample per page) */
export async function keyboardSample(page: Page, guard: Guard, base: string, tag: string, sample: Any[]): Promise<Any[]> {
  const out: Any[] = [];
  for (const t of sample) {
    for (const key of ['Enter', 'Space']) {
      if (t.kind === 'link' && key === 'Space') continue;
      await gotoSettle(page, base, guard);
      const before = guard.ledger.length;
      const pre = await snap(page);
      await aim(page, t);
      const focused = await page.evaluate((id) => { const el = document.querySelector(`[data-audit-id="${id}"]`) as HTMLElement | null; if (!el) return false; el.focus(); return document.activeElement === el; }, t.id);
      if (!focused) { out.push({ id: t.id, name: t.name, key, result: 'could not focus' }); continue; }
      await page.keyboard.press(key);
      await waitQuiet(page, guard);
      const post = await snap(page);
      const changes = diff(pre, post);
      const req = ledgerSince(guard, before).filter((e) => !e.path.startsWith('/app/'));
      out.push({ id: t.id, name: t.name, kind: t.kind, key, activated: changes.length > 0 || req.length > 0, changes: changes.slice(0, 6) });
      await closeAll(page);
    }
  }
  void tag;
  return out;
}

export { strip, waitQuiet, describeLanding, readOptions };
