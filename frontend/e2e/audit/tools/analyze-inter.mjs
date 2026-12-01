#!/usr/bin/env node
/**
 * UI-UX audit — analyzer for the interaction passes (data/inter/*__hover.json,
 * __focus.json, __theme.json): pointer hover / press / click-focus, the
 * keyboard Tab order with its focus rings, and the theme switch.
 *
 * Checks: C3 (no size change), F2 (contrast under the pointer), B1 (a control
 * covered by something else), F3 (focus ring), J1 (tab order, disabled controls
 * in the order), J3 (icon-only names, label-in-name), I3 (theme repaints at
 * once, nothing left in the old theme, the choice is stored), F1 after a switch.
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '../../screenshots/ui-audit');

const lum = ([r, g, b]) => {
  const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const r1 = (v) => Math.round(v * 10) / 10;
const first = (arr, n = 6) => (arr ?? []).slice(0, n);
const stripIds = (el) => String(el ?? '').replace(/\[\d+\]/g, '');

export function analyzeHover(data) {
  const checks = [];
  const findings = [];
  const where = `${data.route} [${data.vp}]`;
  const pass = (id, numbers, note = '') => checks.push({ id, status: 'pass', numbers: String(numbers), note });
  const fail = (id, numbers, note = '') => checks.push({ id, status: 'fail', numbers: String(numbers), note });
  const F = (check, severity, title, detail, numbers) => findings.push({ id: `H${String(findings.length + 1).padStart(3, '0')}`, page: data.route, route: data.route, vp: data.vp, theme: data.theme, state: 'hover', check, severity, title, detail, numbers: numbers ? JSON.stringify(numbers) : '' });
  const rows = data.rows ?? [];
  const measured = rows.filter((r) => r.before);
  const covered = rows.filter((r) => r.skipped === 'covered');
  const ghosts = rows.filter((r) => r.skipped === 'not hit-testable');
  // C3 — the layout box must not move on hover; the painted box must not stay bigger after a click
  const hoverGrow = [];
  const lifts = new Set();
  const pressChange = [];
  const staysBig = [];
  for (const r of measured) {
    const b = r.before;
    const h = r.hover;
    const a = r.after;
    const dh = Math.max(Math.abs(h.fw - b.fw), Math.abs(h.fh - b.fh));
    const dl = Math.max(Math.abs(h.x - b.x), Math.abs(h.y - b.y));
    if (dh > 0.5) hoverGrow.push(`${r.el} "${r.name}": ${b.fw}×${b.fh} → ${h.fw}×${h.fh} on hover`);
    else if (dl > 0.5) lifts.add(`${r1(dl)}px`);
    if (r.press) {
      const dp = Math.max(Math.abs(r.press.fw - b.fw), Math.abs(r.press.fh - b.fh));
      if (dp > 0.5) pressChange.push({ el: r.el, name: r.name, dp: r1(dp), back: Math.max(Math.abs(a.fw - b.fw), Math.abs(a.fh - b.fh)) <= 0.5 });
    }
    const da = Math.max(Math.abs(a.paintedBox.w - b.paintedBox.w), Math.abs(a.paintedBox.h - b.paintedBox.h));
    if (da > 0.5) staysBig.push(`${r.el} "${r.name}": painted ${b.paintedBox.w}×${b.paintedBox.h} → ${a.paintedBox.w}×${a.paintedBox.h} after the pointer left (focus by mouse: extent ${a.extent}px, :focus-visible ${a.focusVisible})`);
  }
  const pressKept = pressChange.filter((p) => !p.back);
  const numbers = `${measured.length} controls hovered, ${pressChange.length} pressed; box moves on hover ${hoverGrow.length}; painted box stays bigger after the click ${staysBig.length}; pressed box differs and does not return ${pressKept.length}`;
  if (hoverGrow.length || staysBig.length || pressKept.length) {
    fail('C3', numbers);
    if (hoverGrow.length) F('C3', 'P2', 'A control changes size when the pointer is on it', first(hoverGrow).join('\n'), { count: hoverGrow.length });
    if (staysBig.length) F('C3', 'P2', 'A control stays drawn larger after a mouse click (a focus halo on :focus, not only on keyboard focus)', first(staysBig, 8).join('\n'), { count: staysBig.length });
    if (pressKept.length) F('C3', 'P2', 'A control does not return to its size after being pressed', first(pressKept).map((p) => `${p.el} "${p.name}" ${p.dp}px`).join('\n'), { count: pressKept.length });
  } else pass('C3', numbers, [pressChange.length ? `${pressChange.length} press animation(s) that return to the same size` : '', lifts.size ? `hover lift of ${[...lifts].join('/')} (motion micro-interaction)` : ''].filter(Boolean).join('; '));
  // F2 — the label's contrast with the pointer on it
  const lowHover = measured.filter((r) => !r.before.iconOnly && r.hover.ratio < 4.5 && !/disabled/.test(r.kind));
  const lowRest = measured.filter((r) => !r.before.iconOnly && r.before.ratio < 4.5 && !/disabled/.test(r.kind));
  const n2 = `${measured.filter((r) => !r.before.iconOnly).length} labelled controls; under 4.5:1 at rest ${lowRest.length}, under the pointer ${lowHover.length}`;
  if (lowHover.length || lowRest.length) {
    fail('F2-hover', n2);
    if (lowHover.length) F('F2', 'P2', 'A label\'s contrast is under 4.5:1 while the pointer is on it', first(lowHover).map((r) => `${r1(r.hover.ratio)}:1 "${r.name}" ${r.el} (rest ${r1(r.before.ratio)}:1; fg rgb(${r.hover.fg}) on rgb(${r.hover.bg}))`).join('\n'), { count: lowHover.length });
    else F('F2', 'P2', 'A control label is under 4.5:1 at rest (not better under the pointer)', first(lowRest).map((r) => `${r1(r.before.ratio)}:1 "${r.name}" ${r.el} fg rgb(${r.before.fg}) on rgb(${r.before.bg})`).join('\n'), { count: lowRest.length });
  } else pass('F2-hover', n2);
  // B1 — a control something else is drawn over
  if (covered.length) {
    fail('B1-covered', `${rows.length} controls; ${covered.length} covered`);
    F('B1', 'P1', 'A control is covered by another element and cannot be pointed at', first(covered, 10).map((r) => `${r.el} "${r.name}" — the point hits ${r.coveredBy}`).join('\n'), { count: covered.length });
  } else pass('B1-covered', `${rows.length} controls; 0 covered${ghosts.length ? `; ${ghosts.length} let pointer events through (disabled)` : ''}`);
  return { route: data.route, vp: data.vp, state: 'hover', checks, findings, summary: { findings: findings.length, bySeverity: countBy(findings.map((f) => f.severity)) } };
}

export function analyzeFocus(data, pixels = null) {
  const checks = [];
  const findings = [];
  const F = (check, severity, title, detail, numbers) => findings.push({ id: `K${String(findings.length + 1).padStart(3, '0')}`, page: data.route, route: data.route, vp: data.vp, theme: data.theme, state: 'keyboard', check, severity, title, detail, numbers: numbers ? JSON.stringify(numbers) : '' });
  const pass = (id, numbers, note = '') => checks.push({ id, status: 'pass', numbers: String(numbers), note });
  const fail = (id, numbers, note = '') => checks.push({ id, status: 'fail', numbers: String(numbers), note });
  const steps = (data.steps ?? []).filter((s) => s.tag !== 'body');
  // F3 — the ring. Computed styles only say WHERE to look: the verdict comes from the crop's pixels
  // (shots/focus/<page>~<vp>/<id>.png, measured by tools/focus_pixels.py), because an outline colour
  // declared as oklch()/color() is invisible to a rgb()-only parser although the browser paints it.
  const noRing = [];
  let ringMin = Infinity;
  let byPixels = 0;
  const key = `${String(data.route).replaceAll('/', '~')}~${data.vp}`;
  for (const s of steps) {
    if (!s.focusVisible) continue;
    const px = pixels ? pixels[`${key}/${String(s.id).padStart(3, '0')}.png`] : null;
    const o = s.outline ?? {};
    if (px && px.ring) {
      byPixels++;
      if (px.ratio >= 3) { ringMin = Math.min(ringMin, px.ratio); continue; }
      noRing.push(`${s.el} "${(s.name || '').slice(0, 24)}" — ring rgb(${px.ring.join(',')}), ${px.width}px, on rgb(${px.bg.join(',')}): ${px.ratio}:1 (pixels; a focus indicator needs 3:1)`);
      continue;
    }
    if (px && px.ring === null) {
      noRing.push(`${s.el} "${(s.name || '').slice(0, 24)}" — nothing is painted around the control when it is focused (${px.note}); background ${s.bg.join(',')}${s.unfocused ? ` (unfocused ${s.unfocused.bg.join(',')})` : ''}`);
      continue;
    }
    // no crop was taken: the computed style already showed a ring of ≥ 3:1 (that is why no crop exists)
    const ring = Math.max(s.ringVsOutside ?? 0, s.ringVsInside ?? 0);
    const changed = s.unfocused && (s.unfocused.bg.join(',') !== s.bg.join(',') || s.unfocused.fg.join(',') !== s.fg.join(','));
    if (ring >= 3) ringMin = Math.min(ringMin, ring);
    else if (changed) ringMin = Math.min(ringMin, 2.5);
    else noRing.push(`${s.el} "${(s.name || '').slice(0, 24)}" — outline ${o.style} ${o.width}, ${ring}:1, no background change`);
  }
  const n = `${steps.length} stops; ${steps.filter((s) => s.focusVisible).length} with :focus-visible; ${byPixels} rings measured from pixels; stops without a visible ring ${noRing.length}; weakest visible ring ${Number.isFinite(ringMin) ? `${r1(ringMin)}:1` : '—'}`;
  if (noRing.length) { fail('F3', n); F('F3', 'P2', 'An interactive element shows no visible focus ring when it is focused by keyboard', first(noRing, 10).join('\n'), { count: noRing.length }); }
  else if (steps.length) pass('F3', n);
  else checks.push({ id: 'F3', status: 'not checked', numbers: '', note: 'no focus stop recorded' });

  // J3 — names
  const nameless = steps.filter((s) => !(s.name ?? '').trim());
  const english = steps.filter((s) => /[A-Za-z]{3,}/.test(s.name ?? '') && !/[أ-ي]/.test(s.name ?? ''));
  const labelInName = steps.filter((s) => (s.txt ?? '').trim() && (s.name ?? '').trim() && !(s.name ?? '').includes((s.txt ?? '').trim()) && !/^\d+$/.test(s.txt.trim()));
  const n3 = `${steps.length} stops; icon-only or nameless ${nameless.length}; English names ${english.length}; accessible name that does not contain the visible text ${labelInName.length}`;
  if (nameless.length || english.length || labelInName.length) {
    fail('J3', n3);
    if (nameless.length) F('J3', 'P2', 'An interactive element has no accessible name', first(nameless, 10).map((s) => `${s.el} (${s.kind}, text "${s.txt ?? ''}")`).join('\n'), { count: nameless.length });
    if (english.length) F('J3', 'P2', 'An interactive element\'s accessible name is English', first(english, 10).map((s) => `${s.el} "${s.name}" (visible: "${s.txt}")`).join('\n'), { count: english.length });
    if (labelInName.length) F('J3', 'P3', 'The accessible name does not contain the visible label (WCAG 2.5.3 Label in Name)', first(labelInName, 10).map((s) => `${s.el} visible "${s.txt}" — announced "${s.name}"`).join('\n'), { count: labelInName.length });
  } else pass('J3', n3);
  // J1 — the order itself
  // the element's own disabled state, not the word in an id (a field with the id "c-disabled" is not disabled)
  const disabledLooking = steps.filter((s) => s.disabled === true || /\.p-disabled(\b|$)|\[disabled\]/.test(String(s.el ?? '')));
  const outside = steps.filter((s) => s.inViewport === false);
  const dups = new Set();
  for (const s of steps) { const k = stripIds(s.el) + '|' + s.name; if (dups.has(k) && !/tr\[|row/.test(s.el)) dups.add(k + '!'); dups.add(k); }
  const n1 = `${steps.length} stops, wrapped ${data.wrapped === true}; controls that look disabled but take focus ${disabledLooking.length}; stops that stayed outside the viewport ${outside.length}`;
  if (disabledLooking.length || outside.length) {
    fail('J1', n1);
    if (disabledLooking.length) F('J1', 'P3', 'A disabled control stays in the Tab order', first(disabledLooking, 8).map((s) => `${s.el} "${s.name}"`).join('\n'), { count: disabledLooking.length });
    if (outside.length) F('J1', 'P2', 'Focused element is not brought into the viewport', first(outside, 8).map((s) => `${s.el} "${s.name}" at y ${s.y}`).join('\n'), { count: outside.length });
  } else if (steps.length) pass('J1', n1, `first stops: ${first(steps.map((s) => (s.name || '').slice(0, 14) || s.el), 8).join(' → ')}`);
  else checks.push({ id: 'J1', status: 'not checked', numbers: '', note: 'no focus stop recorded' });
  return { route: data.route, vp: data.vp, state: 'keyboard', checks, findings, summary: { findings: findings.length, bySeverity: countBy(findings.map((f) => f.severity)) }, order: steps.map((s) => `${s.el}|${(s.name ?? '').slice(0, 30)}`) };
}

export function analyzeTheme(data, counterpart) {
  const checks = [];
  const findings = [];
  const F = (check, severity, title, detail, numbers) => findings.push({ id: `T${String(findings.length + 1).padStart(3, '0')}`, page: data.route, route: data.route, vp: data.vp, theme: data.to, state: 'theme-switch', check, severity, title, detail, numbers: numbers ? JSON.stringify(numbers) : '' });
  const pass = (id, numbers, note = '') => checks.push({ id, status: 'pass', numbers: String(numbers), note });
  const fail = (id, numbers, note = '') => checks.push({ id, status: 'fail', numbers: String(numbers), note });
  const to = data.to;
  const dark = to === 'dark';
  // I3 — one repaint, no mixed frame
  const frames = data.frames ?? [];
  const parsePaint = (p) => { const [sel, rest] = String(p).split(':'); if (!rest || rest === '-') return null; const [own] = rest.split('/'); return own === 't' ? 't' : own; };
  const cols = frames.map((f) => (f.paints ?? []).map(parsePaint));
  const selectors = (frames[0]?.paints ?? []).map((_, i) => i).filter((i) => cols[0]?.[i] !== null && cols[cols.length - 1]?.[i] !== null);
  const changedAt = [];
  for (const i of selectors) {
    const first0 = cols[0][i];
    const last = cols[cols.length - 1][i];
    if (first0 === last) { changedAt.push(null); continue; }
    const at = cols.findIndex((c) => c[i] !== first0);
    changedAt.push(at);
  }
  const real = changedAt.filter((x) => x !== null);
  const themeAt = frames.findIndex((f) => f.theme !== frames[0]?.theme);
  const mixed = real.length ? Math.max(...real) - Math.min(...real) : 0;
  const n = `${frames.length} frames around the switch; attribute changes at frame ${themeAt}; ${real.length} of ${selectors.length} sampled surfaces change colour, spread over ${mixed} frame(s); the switch takes ${real.length ? Math.max(...real) - themeAt : 0} frame(s) after the attribute`;
  if (!frames.length) checks.push({ id: 'I3', status: 'not checked', numbers: '', note: 'no probe frames' });
  else if (mixed > 1) { fail('I3', n); F('I3', 'P2', 'Switching the theme repaints the page in more than one step (mixed frames)', selectors.map((i) => `${String(frames[0].paints[i]).split(':')[0]} changes at frame ${changedAt[i] ?? 'never'}`).join('; '), { frames: mixed }); }
  else pass('I3', n);
  // F1 after the switch — nothing left in the old theme
  const near = (rgb, target, tol = 8) => rgb.every((v, i) => Math.abs(v - target[i]) <= tol);
  const primary = dark ? [245, 239, 232] : [92, 64, 51];
  const allow = (s) => near(s.bg, primary) || /img|canvas|mask|backdrop|skip-link|__badge|__dot|__mark/.test(s.el) || Math.max(s.w, s.h) <= 14;
  const stray = (data.paint?.surfaces ?? []).filter((s) => (dark ? s.lum > 0.3 : s.lum < 0.02) && !allow(s));
  const n1 = `${data.paint?.surfaces?.length ?? 0} painted surfaces after the switch; ${stray.length} still in the ${dark ? 'light' : 'dark'} theme's colours`;
  if (stray.length) { fail('F1-switch', n1); F('F1', 'P2', `After switching to the ${to} theme without a reload, surfaces stay painted in the other theme's colours`, first(stray, 10).map((s) => `${s.el} rgb(${s.bg}) luminance ${s.lum} ${s.w}×${s.h}`).join('\n'), { surfaces: stray.length }); }
  else if (data.paint) pass('F1-switch', n1);
  else checks.push({ id: 'F1-switch', status: 'not checked', numbers: '', note: 'no paint taken' });
  // canvases: did the charts repaint for the new theme? (compared with a fresh load in that theme)
  const mine = (data.paint?.canvases ?? []).map((c) => c.stats);
  const theirs = (counterpart?.canvases ?? []).map((c) => c.stats);
  const stale = [];
  mine.forEach((s, i) => {
    const t = theirs[i];
    if (!s || !t || s.meanLum === null || t.meanLum === null) return;
    if (Math.abs(s.meanLum - t.meanLum) > 0.08) stale.push(`canvas ${i + 1} (${data.paint.canvases[i].owner}): after the switch its pixels average luminance ${s.meanLum}, a fresh ${to} load paints ${t.meanLum}`);
  });
  const n2 = `${mine.length} canvas(es); ${stale.length} not repainted for the ${to} theme`;
  if (stale.length) { fail('I3-canvas', n2); F('I3', 'P2', 'A chart keeps the old theme\'s colours after the theme is switched (it only repaints on a reload)', stale.join('\n'), { canvases: stale.length }); }
  else if (mine.length) pass('I3-canvas', n2, `mean luminance after switch vs fresh: ${mine.map((s, i) => `${s?.meanLum}/${theirs[i]?.meanLum}`).join(', ')}`);
  else checks.push({ id: 'I3-canvas', status: 'not checked', numbers: '', note: 'no canvas on this page' });
  // the choice is stored, the button says what it did
  const storedOk = data.stored === to;
  const toggle = data.toggleState ?? {};
  const toggleOk = toggle.pressed === (dark ? 'true' : 'false') && /[أ-ي]/.test(toggle.label ?? '');
  const n3 = `localStorage "${data.stored}" (switched to ${to}); toggle aria-pressed ${toggle.pressed}, label "${toggle.label}"`;
  if (!storedOk || !toggleOk) { fail('I3-stored', n3); if (!storedOk) F('I3', 'P1', 'The theme choice is not stored', `localStorage holds "${data.stored}" after switching to ${to}`, {}); if (!toggleOk) F('I3', 'P2', 'The theme toggle\'s state or name is wrong after a switch', n3, {}); }
  else pass('I3-stored', n3);
  // contrast after the switch
  const low = (data.paint?.lowContrast ?? []).filter((x) => x.ratio < (x.large ? 3 : 4.5) && !(x.ratio < 2 && /p-button-label/.test(String(x.p))));
  const n4 = `${low.length} text nodes under 4.5:1 after the switch`;
  if (low.length) { fail('F2-switch', n4); F('F2', 'P2', `Text under 4.5:1 after switching to the ${to} theme`, first([...low].sort((a, b) => a.ratio - b.ratio), 8).map((x) => `${x.ratio}:1 "${x.t}" on ${x.p} (fg rgb(${x.fg}) on rgb(${x.bg}))`).join('\n'), { count: low.length }); }
  else if (data.paint) pass('F2-switch', n4);
  else checks.push({ id: 'F2-switch', status: 'not checked', numbers: '', note: 'no paint taken' });
  return { route: data.route, vp: data.vp, state: 'theme-switch', checks, findings, summary: { findings: findings.length, bySeverity: countBy(findings.map((f) => f.severity)) } };
}

const countBy = (items) => items.reduce((a, k) => ((a[k] = (a[k] ?? 0) + 1), a), {});

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const filter = process.argv[2] ?? '';
  const dir = resolve(OUT, 'data/inter');
  const analyzedDir = resolve(OUT, 'data/analyzed');
  mkdirSync(analyzedDir, { recursive: true });
  const pixelsFile = resolve(OUT, 'data/inter/focus-pixels.json');
  const pixels = existsSync(pixelsFile) ? JSON.parse(readFileSync(pixelsFile, 'utf8')) : null;
  const ready = (route, name) => {
    const p = resolve(OUT, 'data/ready', `${route.replaceAll('/', '~')}__${name}.json`);
    return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')).raw : null;
  };
  if (existsSync(dir)) {
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json') && f.includes(filter.replaceAll('/', '~'))).sort()) {
      const data = JSON.parse(readFileSync(resolve(dir, file), 'utf8'));
      let result;
      if (file.endsWith('__hover.json')) result = analyzeHover(data);
      else if (file.endsWith('__focus.json')) result = analyzeFocus(data, pixels);
      else if (file.endsWith('__theme.json')) result = analyzeTheme(data, ready(data.route, data.vp === 'A' ? 'B' : 'A'));
      else continue;
      writeFileSync(resolve(analyzedDir, `inter__${file}`), JSON.stringify(result));
      console.log(`inter   ${file.replace('.json', '').padEnd(40)} ${String(result.findings.length).padStart(3)} findings ${Object.entries(result.summary.bySeverity).map(([k, v]) => `${k}:${v}`).join(' ')}  ${result.checks.filter((c) => c.status === 'fail').map((c) => c.id).join(',')}`);
    }
  }
}
