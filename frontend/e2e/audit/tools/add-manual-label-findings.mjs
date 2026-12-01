#!/usr/bin/env node
/**
 * Adds (or replaces) the findings that were confirmed by eye and by the browser's own font report, which the
 * geometric measurement cannot see: the primary action's label drawn with its letters on top of each other.
 * Idempotent: entries with `source` "primary-action-label" / "sidebar-active-label" are replaced, others kept.
 *
 *   node frontend/e2e/audit/tools/add-manual-label-findings.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '../../screenshots/ui-audit');
const file = resolve(OUT, 'data/manual-findings.json');
const current = JSON.parse(readFileSync(file, 'utf8'));

// page, the label as the browser measures it, the viewpoints in which it was seen, extra evidence
const PAGES = [
  ['dashboard', 'إنشاء عهدة جديدة', ['A'], 1], ['custodies', 'إنشاء عهدة لمستخدم', ['A', 'E'], 1], ['custodies/mine', 'طلب عهدة جديدة', ['A', 'B'], 1],
  ['custodies/tracking', 'إنشاء عهدة جديدة', ['A'], 1], ['custodies/1', 'طلب عهدة جديدة', ['A'], 1], ['transfers', 'طلب تحويل جديد', ['A'], 1],
  ['expenses', 'تسجيل مصروف جديد', ['A'], 1], ['expenses/mine', 'مصروف جديد', ['A'], 2], ['directions', 'إضافة مستوى أول', ['A'], 2],
  ['social-cases', 'إضافة حالة اجتماعية جديدة', ['A'], 2], ['social-cases/mine', 'إنشاء حالة جديدة', ['A'], 2], ['social-cases/1', 'حذف', ['A'], 2],
  ['hr/attendance', 'إضافة السجل', ['A'], 3], ['hr/kpi', 'إضافة المؤشر', ['A'], 3], ['hr/salaries', 'حساب المرتبات', ['A'], 3],
  ['procurement/purchase', 'طلب شراء جديد', ['A'], 3], ['procurement/maintenance', 'إبلاغ عن مشكلة', ['A'], 3], ['procurement/suppliers', 'إضافة مورد', ['A'], 3],
  ['notifications', 'تعليم الكل كمقروء', ['A'], 4], ['broadcasts', 'إرسال رسالة عاجلة', ['A'], 4],
];
const TITLE = "The primary action's label is drawn with its letters on top of each other — unreadable at 100% scale";
const WHAT = 'Measured on this button: its layout box is right (the label\'s width equals what the browser measures for the text), and the browser\'s own font report (DevTools protocol CSS.getPlatformFontsForNode) names for it the same web font, weight and size as for labels that render cleanly (a form\'s Save button, the light button beside it on /app/expenses). Changing the label\'s font family, weight, white-space or font-synthesis one at a time changes nothing; it is the same 20 s after the page opened, in the light and the dark theme and on the phone width, and in a visible (not headless) Edge window. It is clean at 200 % and 400 % device scale, and the same words are clean on a plain page with the same font file. What exactly triggers it was not found.';

const made = PAGES.map(([page, label, vps, montage]) => ({
  source: 'primary-action-label', page, vps, check: 'B1', severity: 'P2', state: 'ready', title: TITLE,
  detail: `«${label}» in the dark button at the start end of the page header: the words overlap and the label cannot be read. ${WHAT}`,
  evidence: `e2e/screenshots/ui-audit/shots/verify/header-montage-A-${montage}.png`,
  numbers: '{"device_scale": 1, "layout_box": "correct", "painted_font": "same as clean labels"}',
}));
const extra = [
  { source: 'primary-action-label', page: 'custodies', vps: ['A'], check: 'B1', severity: 'P2', state: 'ready', title: 'The same button in a visible Edge window and in close-ups: garbled at 100 %, clean at 400 %', detail: `Seen by eye in four captures of the same button: headless 100 % («إنشاء عهدة لمستخدم» garbled, 9 s / 13 s / 20 s after the page opened), headed 100 % (garbled), headless 200 % and 400 % (clean). ${WHAT}`, evidence: 'e2e/screenshots/ui-audit/shots/verify/primary-zoom-garbled-1.png', numbers: '{"captures": 5}' },
  { source: 'primary-action-label', page: 'expenses', vps: ['A'], check: 'B1', severity: 'P2', state: 'ready', title: 'The same button in a visible Edge window: garbled at 100 %', detail: `«تسجيل مصروف جديد» garbled in the visible window and in the headless captures; «مصروف سريع» beside it clean in both. ${WHAT}`, evidence: 'e2e/screenshots/ui-audit/shots/verify/headed~expenses~2.png', numbers: '{"headed": "garbled", "beside it": "clean"}' },
  { source: 'sidebar-active-label', page: 'shell', vps: ['A'], check: 'B1', severity: 'P2', state: 'ready', title: "The sidebar's active item is drawn with its letters on top of each other", detail: '«العهد» in the active sidebar pill on /app/custodies at 1280: the letters overlap (4× crop of the whole-page screenshot); the same word as the breadcrumb above it is clean. The same font and size as the breadcrumb; the browser paints it with the SemiBold face while the computed weight is 400.', evidence: 'e2e/screenshots/ui-audit/shots/verify/zoom-sidebar-active.png', numbers: '{"computed_weight": 400, "painted_face": "SemiBold"}' },
];
const kept = (current.findings ?? []).filter((f) => !['primary-action-label', 'sidebar-active-label'].includes(f.source));
current.findings = [...kept, ...made, ...extra];
current._note += ' Entries with a `source` were added by tools/add-manual-label-findings.mjs from measured close-ups; they are replaced, not duplicated, on each run.';
writeFileSync(file, JSON.stringify(current, null, 2));
console.log(`manual findings: ${current.findings.length} (${made.length + extra.length} about the garbled labels, ${kept.length} others)`);
