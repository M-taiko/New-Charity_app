import { test, type Browser, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { OUT, fileSafe, vpByName, type Viewport } from './lib/env';
import { openContext, saveJson } from './lib/runner';
import { installRuntime } from './lib/runtime';
import { gotoSettle, settleFast, shootJpeg } from './lib/states';
import { hoverSet } from './lib/interact';

/**
 * PASS 4 — a cropped close-up of every finding (brief §6: "plus a cropped
 * close-up for every finding").
 *
 * Reads docs/audits/ui-audit-findings.json. For each finding whose evidence
 * is a page state the audit can reach again (the ready state, the pointer on
 * a control, keyboard focus), it opens that page in that viewpoint, finds the
 * element the finding names (its CSS descriptor and its text), and takes a
 * crop around it → shots/findings/<page>~<vp>/<finding id>.png. Findings of
 * the other states keep the state screenshots Pass 2 already took.
 *
 *   npx playwright test -c e2e/audit/playwright.config.ts p4-crops --workers=2
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const DOCS = resolve(OUT, '../../../../docs/audits');
const findings = JSON.parse(readFileSync(resolve(DOCS, 'ui-audit-findings.json'), 'utf8')).findings as Any[];
const SKIP_STATE = new Set(['states', 'theme-switch']);

/** the first element a finding's detail names: its CSS descriptor and, when there is one, its quoted text */
function targetOf(finding: Any): { selector: string; text: string | null } | null {
  for (const line of [finding.detail, ...(finding.moreDetails ?? [])].flatMap((d: string) => String(d ?? '').split('\n'))) {
    const m = /^\s*([a-z][a-z0-9]*)((?:#[\w-]+|\.[\w-]+)*)(?:\[\d+\])?\s+(?:"([^"]*)"|—)/.exec(line);
    if (!m) continue;
    const selector = `${m[1]}${m[2]}`;
    return { selector, text: m[3] && m[3].trim() && m[3] !== '(none)' ? m[3].trim() : null };
  }
  // a line that only names an element
  const m2 = /([a-z][a-z0-9]*(?:#[\w-]+|\.[\w-]+)+)(?:\[\d+\])?\s*(?:$|[ :—(])/.exec(String(finding.detail ?? '').split('\n')[0] ?? '');
  return m2 ? { selector: m2[1], text: null } : null;
}

async function locate(page: Page, t: { selector: string; text: string | null }): Promise<Any | null> {
  const base = page.locator(t.selector);
  if (!(await base.count())) return null;
  if (t.text) {
    const withText = base.filter({ hasText: t.text });
    if (await withText.count()) return withText.first();
    const short = t.text.split(/[\s:،(]+/).filter((w) => w.length >= 3)[0];
    if (short) {
      const loose = base.filter({ hasText: short });
      if (await loose.count()) return loose.first();
    }
  }
  const visible = base.filter({ visible: true });
  return (await visible.count()) ? visible.first() : base.first();
}

async function crop(page: Page, loc: Any, path: string): Promise<boolean> {
  const box = await loc.boundingBox();
  if (!box || box.width < 2 || box.height < 2) return false;
  const vp = page.viewportSize() ?? { width: 1280, height: 800 };
  await loc.scrollIntoViewIfNeeded().catch(() => undefined);
  await page.waitForTimeout(120);
  const b = (await loc.boundingBox()) ?? box;
  const pad = 18;
  const x = Math.max(0, b.x - pad);
  const y = Math.max(0, b.y - pad);
  const width = Math.min(vp.width - x, b.width + pad * 2);
  const height = Math.min(vp.height - y, Math.max(b.height + pad * 2, 56));
  if (width < 8 || height < 8) return false;
  await page.screenshot({ path, clip: { x, y, width, height } });
  return true;
}

// the same key the report generator computes for a finding: what it says, not its number
const normTitle = (t: unknown) => String(t ?? '').replace(/\([^)]*\)/g, '').replace(/\d+(\.\d+)?/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
const cropKeyOf = (f: Any): string => `${f.check}|${normTitle(f.title)}|${String(f.detail ?? '').slice(0, 80)}|${(f.vps ?? [f.vp])[0]}|${f.state}`;

test.describe('pass 4 — crops of findings', () => {
  test.describe.configure({ mode: 'default' });
  const byPage = new Map<string, Any[]>();
  for (const f of findings) {
    if (SKIP_STATE.has(f.state) || String(f.page ?? '').startsWith('(')) continue;
    if (!/^[a-z0-9/-]+\/?$/.test(String(f.page)) && !/^(dashboard|forbidden|not-found|reports|profile|settings|chat)$/.test(String(f.page))) continue;
    byPage.set(f.page, [...(byPage.get(f.page) ?? []), f]);
  }
  for (const [page, list] of byPage) {
    test(`crops ${page}`, async ({ browser }) => {
      const done: Record<string, string> = {};
      const byVp = new Map<string, Any[]>();
      for (const f of list) {
        const vpName = (f.vps ?? [f.vp])[0];
        byVp.set(vpName, [...(byVp.get(vpName) ?? []), f]);
      }
      for (const [vpName, fs] of byVp) {
        const vp = vpByName(vpName);
        const dir = resolve(OUT, 'shots/findings', `${fileSafe(page)}~${vpName}`);
        mkdirSync(dir, { recursive: true });
        const { page: p, context, guard } = await openContext(browser, vp, { staticFromDisk: true });
        try {
          await gotoSettle(p, `/app/${page}`, guard);
          await p.evaluate(() => document.fonts.ready);
          await p.waitForTimeout(400);
          for (const f of fs) {
            const t = targetOf(f);
            if (!t) { done[cropKeyOf(f)] = '(no element named)'; continue; }
            if (f.state === 'hover' || f.state === 'keyboard') {
              // the pointer / the focus is part of the evidence: find the control, hover or focus it, then crop
              const loc = await locate(p, t);
              if (!loc) { done[cropKeyOf(f)] = '(element not found)'; continue; }
              await loc.scrollIntoViewIfNeeded().catch(() => undefined);
              if (f.state === 'hover') { const b = await loc.boundingBox(); if (b) await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(260); }
              else { await loc.focus().catch(() => undefined); await p.waitForTimeout(200); }
              const ok = await crop(p, loc, resolve(dir, `${f.id}.png`));
              done[cropKeyOf(f)] = ok ? `e2e/screenshots/ui-audit/shots/findings/${fileSafe(page)}~${vpName}/${f.id}.png` : '(too small to crop)';
              continue;
            }
            const loc = await locate(p, t);
            if (!loc) { done[cropKeyOf(f)] = '(element not found)'; continue; }
            const ok = await crop(p, loc, resolve(dir, `${f.id}.png`));
            done[cropKeyOf(f)] = ok ? `e2e/screenshots/ui-audit/shots/findings/${fileSafe(page)}~${vpName}/${f.id}.png` : '(too small to crop)';
          }
        } finally {
          saveJson(resolve(OUT, 'data/shell', `crops-${fileSafe(page)}.json`), done);
          await context.close().catch(() => undefined);
        }
      }
      void settleFast;
      void hoverSet;
      void shootJpeg;
      console.log(`[crops] ${page}: ${Object.values(done).filter((v) => v.endsWith('.png')).length} of ${list.length} findings cropped`);
    });
  }
  if (findings.length === 0) test('no findings to crop', () => { void statSync; void readdirSync; void rmSync; void existsSync; void dirname; void pathToFileURL; });
});
