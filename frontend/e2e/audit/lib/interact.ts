import type { Page } from '@playwright/test';
import { enumerateTargets, boxOfId } from './measure';
import { prepTarget, focusNow, unfocusBoxes, themeProbeInstall, themeProbeRead, themePaintNow } from './interact-inpage';
import { installRuntime } from './runtime';

/**
 * Interaction measurements — the Node half: drives the real mouse and
 * keyboard and stores what the page answered. Verdicts are the analyzer's.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export interface HoverRow {
  id: number;
  name: string;
  el: string;
  kind: string;
  before: Any;
  hover: Any;
  press: Any | null;
  after: Any;
  skipped?: string;
  coveredBy?: string | null;
}

const stripIds = (el: string): string => String(el).replace(/\[\d+\]/g, '');

/**
 * Hover, press and release every interactive control of the page (the mouse
 * really moves; a press is released over the page's corner, so no click
 * reaches the control). Controls that repeat (25 rows with the same button)
 * are sampled: the first two and the last one of each kind.
 */
export async function hoverSet(page: Page, options: { root?: string; max?: number; shell?: boolean } = {}): Promise<{ rows: HoverRow[]; total: number }> {
  await page.evaluate(installRuntime);
  const all = (await page.evaluate(enumerateTargets, { root: options.root, shell: options.shell ?? false })) as Any[];
  const bySig = new Map<string, Any[]>();
  for (const t of all) {
    const sig = `${stripIds(t.el)}|${t.kind}`;
    bySig.set(sig, [...(bySig.get(sig) ?? []), t]);
  }
  const picked: Any[] = [];
  for (const list of bySig.values()) picked.push(...(list.length > 3 ? [list[0], list[1], list[list.length - 1]] : list));
  picked.sort((a, b) => a.y - b.y || a.x - b.x);
  const targets = options.max ? picked.slice(0, options.max) : picked;
  const rows: HoverRow[] = [];
  await page.mouse.move(1, 1);
  for (const t of targets) {
    const prep = (await page.evaluate(prepTarget, t.id)) as Any;
    if (!prep.ok) {
      rows.push({ id: t.id, name: t.name, el: t.el, kind: t.kind, before: null, hover: null, press: null, after: null, skipped: prep.why ?? 'not visible', coveredBy: null });
      continue;
    }
    if (!prep.self) {
      // the hit is an ancestor of the control: the control itself lets pointer events through (disabled / pointer-events: none)
      const ghost = !!prep.ancestorHit;
      rows.push({ id: t.id, name: t.name, el: t.el, kind: t.kind, before: null, hover: null, press: null, after: null, skipped: ghost ? 'not hit-testable' : 'covered', coveredBy: ghost ? null : prep.hit, pointerEvents: prep.pointerEvents });
      continue;
    }
    const before = (await page.evaluate(boxOfId, t.id)) as Any;
    await page.mouse.move(prep.cx, prep.cy, { steps: 3 });
    await page.waitForTimeout(190);
    const hover = (await page.evaluate(boxOfId, t.id)) as Any;
    let press: Any = null;
    const pressable = t.kind === 'button' || t.kind === 'tab' || t.kind === 'menuitem';
    if (pressable) {
      await page.mouse.down();
      await page.waitForTimeout(90);
      press = (await page.evaluate(boxOfId, t.id)) as Any;
      // release over the page's corner: the click lands on a common ancestor, not on the control
      await page.mouse.move(2, prep.vh - 2, { steps: 2 });
      await page.mouse.up();
    } else {
      await page.mouse.move(2, prep.vh - 2, { steps: 2 });
    }
    await page.waitForTimeout(210);
    const after = (await page.evaluate(boxOfId, t.id)) as Any;
    await page.evaluate(() => { window.getSelection()?.removeAllRanges(); });
    rows.push({ id: t.id, name: t.name, el: t.el, kind: t.kind, before, hover, press, after });
    const stillSame = await page.evaluate(() => location.pathname + location.search);
    if (!page.url().endsWith(stillSame)) break;
  }
  await page.mouse.move(1, 1);
  return { rows, total: all.length };
}

/** Tab through the whole page once; record every stop and its focus ring */
export async function tabThrough(page: Page, options: { max?: number; cropDir?: string } = {}): Promise<{ steps: Any[]; wrapped: boolean; exhausted: boolean }> {
  const max = options.max ?? 220;
  await page.evaluate(installRuntime);
  // Chrome tabs from its "focus navigation starting point": a real click on the empty middle of
  // the top bar puts that point at the top of the page, where a user starts (measured: a Tab
  // after a blur() started after the LAST control and left the document)
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.click(Math.floor(page.viewportSize()?.width ?? 1280) / 2, 32);
  const steps: Any[] = [];
  let firstKey: string | null = null;
  let wrapped = false;
  let leftDocument = false;
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const f = (await page.evaluate(focusNow)) as Any;
    // past the last control Chrome's focus leaves the document for one stop (the browser chrome);
    // the next Tab re-enters at the FIRST element — continue there, but never twice in a row
    if (f.tag === 'body') {
      if (leftDocument) break;
      leftDocument = true;
      continue;
    }
    leftDocument = false;
    // a crop is kept only where the ring is not clearly visible — those are the stops to look at
    if (options.cropDir && f.focusVisible && f.w > 0 && f.h > 0) {
      const o = f.outline ?? {};
      const ringOk = o.style && o.style !== 'none' && parseFloat(o.width) > 0 && Math.max(f.ringVsOutside ?? 0, f.ringVsInside ?? 0) >= 3;
      if (!ringOk) {
        const vpSize = page.viewportSize() ?? { width: 1280, height: 800 };
        const clip = { x: Math.max(0, f.x - 14), y: Math.max(0, f.y - 14), width: Math.max(8, Math.min(vpSize.width, f.w + 28)), height: Math.max(8, Math.min(vpSize.height, f.h + 28)) };
        clip.width = Math.min(clip.width, vpSize.width - clip.x);
        clip.height = Math.min(clip.height, vpSize.height - clip.y);
        const file = `${String(f.id).padStart(3, '0')}.png`;
        await page.screenshot({ path: `${options.cropDir}/${file}`, clip }).catch(() => undefined);
        f.crop = file;
      }
    }
    const key = `${f.el}`;
    if (firstKey === null) firstKey = key;
    else if (key === firstKey) { wrapped = true; break; }
    steps.push(f);
  }
  await page.evaluate(() => { const el = document.activeElement as HTMLElement | null; if (el && el !== document.body) el.blur(); window.scrollTo(0, 0); });
  const ids = steps.filter((s) => s.id).map((s) => s.id);
  const unfocused = ids.length ? ((await page.evaluate(unfocusBoxes, [...new Set(ids)])) as Any[]) : [];
  const byId = new Map<number, Any>();
  for (const u of unfocused) if (u) byId.set(u.id, u);
  for (const s of steps) s.unfocused = byId.get(s.id) ?? null;
  return { steps, wrapped, exhausted: !wrapped && steps.length >= max };
}

/** switch the theme with the real toggle button, then reload without the seed: does the choice survive? */
export async function themeToggle(page: Page, guard: { inFlight(): number }): Promise<Any> {
  await page.evaluate(installRuntime);
  await page.evaluate(themeProbeInstall);
  await page.waitForTimeout(80);
  const from = (await page.evaluate(() => document.documentElement.getAttribute('data-theme'))) as string | null;
  await page.locator('.theme-toggle').first().click();
  await page.waitForTimeout(750);
  const frames = (await page.evaluate(themeProbeRead)) as Any[];
  await page.waitForTimeout(400);
  const paint = (await page.evaluate(themePaintNow)) as Any;
  const toggleState = (await page.evaluate(() => { const b = document.querySelector('.theme-toggle') as HTMLElement | null; return b ? { pressed: b.getAttribute('aria-pressed'), label: b.getAttribute('aria-label'), icon: b.querySelector('use')?.getAttribute('href') ?? null } : null; })) as Any;
  // what the app stored (the storage index.html and ThemeService restore from)
  const stored = (await page.evaluate(() => localStorage.getItem('naguib-selim.theme'))) as string | null;
  return { from, to: paint.theme, toggleState, frames, paint, stored };
}
